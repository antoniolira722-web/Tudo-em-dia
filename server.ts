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

  // Billing routes (Stripe Checkout server-side integration + config status)
  const resolveSafeOrigin = (req: express.Request): string => {
    const candidates = [process.env.APP_URL, req.headers.origin];
    for (const raw of candidates) {
      if (typeof raw === 'string' && raw.trim()) {
        try {
          const parsed = new URL(raw.trim());
          if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
            return parsed.origin;
          }
        } catch {
          // ignore malformed origin
        }
      }
    }
    const host = req.headers.host || `localhost:${port}`;
    return `https://${host}`;
  };

  app.get('/api/billing/status', (_req, res) => {
    res.json({
      stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY?.trim()),
    });
  });

  app.post('/api/billing/create-checkout', async (req, res) => {
    try {
      const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
      if (!stripeKey) {
        res.status(503).json({
          stripeConfigured: false,
          error:
            'Checkout automático por cartão (Stripe) ainda não foi configurado no servidor. Utilize a opção Pix abaixo.',
        });
        return;
      }

      const { planCycle, userEmail, userId, amount } = req.body as {
        planCycle?: unknown;
        userEmail?: unknown;
        userId?: unknown;
        amount?: unknown;
      };

      if (planCycle !== 'monthly' && planCycle !== 'annual') {
        res.status(400).json({ error: 'Ciclo de plano inválido.' });
        return;
      }

      if (
        typeof userEmail !== 'string' ||
        userEmail.length < 3 ||
        userEmail.length > 150 ||
        !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(userEmail.trim())
      ) {
        res.status(400).json({ error: 'E-mail de usuário inválido para cobrança.' });
        return;
      }

      if (typeof userId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(userId)) {
        res.status(400).json({ error: 'Identificador de conta inválido.' });
        return;
      }

      const origin = resolveSafeOrigin(req);
      const priceId =
        planCycle === 'annual'
          ? process.env.STRIPE_PRICE_ANNUAL?.trim()
          : process.env.STRIPE_PRICE_MONTHLY?.trim();

      const fallbackBrl = planCycle === 'annual' ? 179 : 19.9;
      const numericAmount =
        typeof amount === 'number' && Number.isFinite(amount) && amount >= 1 && amount <= 10000
          ? Math.round(amount * 100)
          : Math.round(fallbackBrl * 100);

      const params = new URLSearchParams();
      params.set('mode', 'subscription');
      params.set('customer_email', userEmail.trim().toLowerCase());
      params.set('client_reference_id', userId);
      params.set('success_url', `${origin}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`);
      params.set('cancel_url', `${origin}/?checkout=canceled`);
      params.set('metadata[userId]', userId);
      params.set('metadata[planCycle]', planCycle);

      if (priceId) {
        params.set('line_items[0][price]', priceId);
        params.set('line_items[0][quantity]', '1');
      } else {
        params.set('line_items[0][quantity]', '1');
        params.set('line_items[0][price_data][currency]', 'brl');
        params.set('line_items[0][price_data][unit_amount]', String(numericAmount));
        params.set(
          'line_items[0][price_data][product_data][name]',
          planCycle === 'annual' ? 'Tudo em Dia Pro (Anual)' : 'Tudo em Dia Pro (Mensal)',
        );
        params.set(
          'line_items[0][price_data][recurring][interval]',
          planCycle === 'annual' ? 'year' : 'month',
        );
      }

      const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${stripeKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
      });

      const stripeJson = (await stripeRes.json()) as {
        id?: string;
        url?: string;
        error?: { message?: string };
      };

      if (!stripeRes.ok || !stripeJson.url) {
        console.error('Stripe checkout creation failed:', stripeJson.error?.message);
        res.status(502).json({
          error: 'Não foi possível iniciar o checkout no Stripe agora. Tente via Pix ou novamente em instantes.',
        });
        return;
      }

      res.json({
        checkoutUrl: stripeJson.url,
        sessionId: stripeJson.id,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('Billing checkout error:', message);
      res.status(500).json({ error: 'Erro interno ao preparar a cobrança.' });
    }
  });

  app.post('/api/billing/verify-session', async (req, res) => {
    try {
      const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
      if (!stripeKey) {
        res.status(503).json({ paid: false, error: 'Stripe não configurado no servidor.' });
        return;
      }

      const { sessionId } = req.body as { sessionId?: unknown };
      if (typeof sessionId !== 'string' || !/^cs_(test|live)_[a-zA-Z0-9]+$/.test(sessionId)) {
        res.status(400).json({ paid: false, error: 'Sessão de pagamento inválida.' });
        return;
      }

      const stripeRes = await fetch(
        `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${stripeKey}`,
          },
        },
      );

      const stripeJson = (await stripeRes.json()) as {
        payment_status?: string;
        status?: string;
        amount_total?: number;
        customer_email?: string;
        metadata?: { planCycle?: string; userId?: string };
      };

      if (!stripeRes.ok) {
        res.status(502).json({ paid: false, error: 'Não foi possível verificar o pagamento.' });
        return;
      }

      res.json({
        paid: stripeJson.payment_status === 'paid' && stripeJson.status === 'complete',
        planCycle: stripeJson.metadata?.planCycle === 'annual' ? 'annual' : 'monthly',
        amountTotal: typeof stripeJson.amount_total === 'number' ? stripeJson.amount_total / 100 : 0,
        customerEmail: stripeJson.customer_email ?? '',
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('Billing verify error:', message);
      res.status(500).json({ paid: false, error: 'Erro ao validar a sessão de pagamento.' });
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
