import 'dotenv/config';
import { GoogleGenAI, Type } from '@google/genai';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'application/pdf',
]);

const VALID_EXPENSE_CATEGORIES = new Set([
  'moradia',
  'alimentacao',
  'transporte',
  'saude',
  'lazer',
  'educacao',
  'assinaturas',
  'outros',
]);

const VALID_INCOME_CATEGORIES = new Set([
  'salario',
  'freelance',
  'investimentos',
  'outros_ganhos',
]);

const VALID_PAYMENT_METHODS = new Set([
  'pix',
  'credit',
  'debit',
  'boleto',
  'transfer',
  'cash',
]);

function createAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sanitizeDate(raw: unknown, fallback: string): string {
  if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
    const [y, m, d] = raw.trim().split('-').map(Number);
    if (y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return raw.trim();
    }
  }
  return fallback;
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '14mb' }));

  app.post('/api/scan-bill', async (req, res) => {
    try {
      const { imageBase64, mimeType, today } = req.body as {
        imageBase64?: unknown;
        mimeType?: unknown;
        today?: unknown;
      };

      if (typeof imageBase64 !== 'string' || imageBase64.length < 20) {
        res.status(400).json({ error: 'Envie uma foto ou arquivo válido da conta.' });
        return;
      }

      if (typeof mimeType !== 'string' || !ALLOWED_MIME_TYPES.has(mimeType)) {
        res.status(400).json({
          error: 'Formato não suportado. Envie uma imagem (JPG, PNG, WebP) ou PDF.',
        });
        return;
      }

      // Limit base64 string to ~13MB (~9.5MB binary)
      if (imageBase64.length > 13_500_000) {
        res.status(413).json({
          error: 'Arquivo muito grande. Tente uma foto mais nítida ou menor que 9 MB.',
        });
        return;
      }

      const ai = createAiClient();
      if (!ai) {
        res.status(500).json({
          error: 'Chave da API não configurada no servidor (Settings > Secrets).',
        });
        return;
      }

      const fallbackDate =
        typeof today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(today)
          ? today
          : new Date().toISOString().slice(0, 10);

      const prompt = [
        'Você é um especialista em leitura de contas, boletos, faturas, notas/cupons fiscais e comprovantes de cartão de crédito e débito (filipetas de maquininha Cielo, Rede, Stone, PagBank, Getnet, Mercado Pago, SumUp e comprovantes de app de banco) no Brasil.',
        `Data de referência de hoje: ${fallbackDate}.`,
        'Analise a imagem ou documento enviado e extraia os dados financeiros para registro no aplicativo Tudo em Dia.',
        'Regras:',
        '- title: nome curto e claro em português do estabelecimento ou conta (máximo 60 caracteres). Decodifique abreviações comuns de maquininha (ex: "AUTO POSTO ..." -> "Posto ...", "DROG ..." -> "Drogaria ...", "SUPERM ..." -> "Supermercado ...").',
        '- amount: valor TOTAL da compra ou da conta como número positivo em Reais (ex: 218.45). Se for parcelado no cartão (ex: 3x de R$ 100,00), retorne o valor TOTAL da compra (300.00). Se não houver valor legível, retorne 0.',
        '- type: "expense" para compras no cartão de crédito/débito, boletos, contas, cupons fiscais ou pagamentos feitos; "income" somente se ficar claro que é recebimento/salário/estorno/depósito recebido.',
        '- category: escolha exatamente uma entre moradia (luz, água, gás, aluguel, condomínio, internet), alimentacao (mercado, açougue, restaurante, padaria, lanchonete, delivery), transporte (posto/combustível, uber, 99, pedágio, estacionamento, oficina), saude (farmácia, drogaria, consulta, exame, plano de saúde), lazer (cinema, viagens, bares, entretenimento), educacao (escola, faculdade, curso, livraria), assinaturas (streaming, software, telefonia/celular), outros, ou para receitas: salario, freelance, investimentos, outros_ganhos.',
        '- date: data da compra (para comprovantes de cartão de crédito/débito e cupons fiscais) ou data de vencimento (para boletos/faturas a pagar), no formato YYYY-MM-DD. Se o ano não aparecer, assuma o ano da data de referência.',
        '- paymentMethod: "credit" se o comprovante indicar CRÉDITO / CRÉDITO À VISTA / CRÉDITO PARCELADO / fatura de cartão; "debit" se indicar DÉBITO / VISA ELECTRON / MAESTRO / ELO DÉBITO; "pix" para comprovante Pix; "boleto" para boletos/contas de consumo; "transfer" para TED/DOC/transferência; "cash" para dinheiro.',
        '- status: "paid" para comprovantes de compra aprovada no cartão de crédito ou débito, cupons fiscais e comprovantes Pix; "pending" apenas para boletos/contas/faturas ainda a vencer.',
        '- recurring: true se for uma conta mensal recorrente típica (luz, água, internet, aluguel, condomínio, plano de saúde, assinatura, celular), false para compras avulsas no cartão.',
        '- installments: número inteiro de parcelas (1 para compras à vista, débito, Pix ou boletos; 2 a 24 se o comprovante de cartão de crédito indicar parcelamento, ex: "PARCELADO 3X" -> 3).',
        '- confidence: "high" se valor e estabelecimento/descrição estiverem claramente legíveis; "medium" se algum campo precisou ser inferido; "low" se a foto estiver borrada, cortada ou não parecer um comprovante/conta.',
        '- summary: frase curta em português (até 90 caracteres) resumindo o que foi identificado (ex: "Compra aprovada no cartão de débito em Supermercado Extra" ou "Crédito parcelado em 3x na Drogaria São Paulo").',
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: imageBase64,
              },
            },
            { text: prompt },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              amount: { type: Type.NUMBER },
              type: { type: Type.STRING, enum: ['expense', 'income'] },
              category: {
                type: Type.STRING,
                enum: [
                  'moradia',
                  'alimentacao',
                  'transporte',
                  'saude',
                  'lazer',
                  'educacao',
                  'assinaturas',
                  'outros',
                  'salario',
                  'freelance',
                  'investimentos',
                  'outros_ganhos',
                ],
              },
              date: { type: Type.STRING },
              paymentMethod: {
                type: Type.STRING,
                enum: ['pix', 'credit', 'debit', 'boleto', 'transfer', 'cash'],
              },
              status: { type: Type.STRING, enum: ['paid', 'pending'] },
              recurring: { type: Type.BOOLEAN },
              installments: { type: Type.INTEGER },
              confidence: { type: Type.STRING, enum: ['high', 'medium', 'low'] },
              summary: { type: Type.STRING },
            },
            required: [
              'title',
              'amount',
              'type',
              'category',
              'date',
              'paymentMethod',
              'status',
              'recurring',
              'installments',
              'confidence',
              'summary',
            ],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({
          error: 'Não foi possível ler os dados da imagem. Tente outra foto com boa iluminação.',
        });
        return;
      }

      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      const type = parsed.type === 'income' ? 'income' : 'expense';
      const rawCat = typeof parsed.category === 'string' ? parsed.category : '';
      const category =
        type === 'income'
          ? VALID_INCOME_CATEGORIES.has(rawCat)
            ? rawCat
            : 'outros_ganhos'
          : VALID_EXPENSE_CATEGORIES.has(rawCat)
            ? rawCat
            : 'outros';

      const paymentMethod =
        typeof parsed.paymentMethod === 'string' && VALID_PAYMENT_METHODS.has(parsed.paymentMethod)
          ? parsed.paymentMethod
          : 'boleto';

      const amountNum = typeof parsed.amount === 'number' && Number.isFinite(parsed.amount)
        ? Math.max(0, Math.round(parsed.amount * 100) / 100)
        : 0;

      const title =
        typeof parsed.title === 'string' && parsed.title.trim().length > 0
          ? parsed.title.trim().slice(0, 80)
          : 'Conta escaneada';

      const status = parsed.status === 'paid' ? 'paid' : 'pending';
      const recurring = Boolean(parsed.recurring);
      const rawInstallments =
        typeof parsed.installments === 'number' && Number.isFinite(parsed.installments)
          ? Math.round(parsed.installments)
          : 1;
      const installments =
        paymentMethod === 'credit' && rawInstallments >= 2 && rawInstallments <= 24
          ? rawInstallments
          : 1;
      const confidence =
        parsed.confidence === 'high' || parsed.confidence === 'medium' || parsed.confidence === 'low'
          ? parsed.confidence
          : 'medium';
      const summary =
        typeof parsed.summary === 'string' && parsed.summary.trim().length > 0
          ? parsed.summary.trim()
          : 'Dados extraídos da imagem enviada.';

      res.json({
        transaction: {
          title,
          amount: amountNum,
          type,
          category,
          date: sanitizeDate(parsed.date, fallbackDate),
          paymentMethod,
          status,
          recurring,
        },
        installments,
        confidence,
        summary,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('Error scanning bill:', message);

      if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
        res.status(403).json({
          error: 'Verifique a chave da API em Settings > Secrets para ativar a leitura por foto.',
        });
        return;
      }
      if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
        res.status(429).json({
          error: 'Limite temporário de leituras atingido. Aguarde alguns instantes e tente novamente.',
        });
        return;
      }

      res.status(500).json({
        error: 'Não foi possível analisar esta foto agora. Tente novamente com uma imagem mais nítida.',
      });
    }
  });

  const isProduction =
    process.env.NODE_ENV === 'production' || path.basename(__filename) === 'server.js';

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distPath, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Tudo em Dia server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
