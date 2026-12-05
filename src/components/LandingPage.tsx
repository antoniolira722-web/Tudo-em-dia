import { ArrowRight, Check, ChevronDown, Gift, LogIn } from 'lucide-react';
import { useState } from 'react';
import { BillingSettings } from '../types/subscription';
import { formatBRL } from '../utils/format';
import { PWAInstallButton } from './PWAInstallButton';

interface LandingPageProps {
  isSignedIn: boolean;
  signingIn: boolean;
  authError: string | null;
  billingSettings: BillingSettings;
  onSignInWithGoogle: () => void;
  onContinueLocal: () => void;
  onEnterApp: () => void;
}

const FAQ_ITEMS = [
  {
    q: 'Preciso baixar o aplicativo na Play Store ou App Store?',
    a: 'Não. O Tudo em Dia funciona direto no navegador e pode ser instalado na tela inicial do Android e do iPhone como um aplicativo leve, em tela cheia, sem ocupar espaço.',
  },
  {
    q: 'Como funciona o lançamento por foto da conta?',
    a: 'Basta apontar a câmera do celular ou enviar um boleto, cupom fiscal ou filipeta de cartão. O sistema identifica estabelecimento, valor, data, categoria e até divide compras parceladas nos próximos meses automaticamente.',
  },
  {
    q: 'Meus dados financeiros ficam privados?',
    a: 'Sim. Cada conta Google possui seu próprio espaço isolado na nuvem. Nenhum outro usuário consegue visualizar seus lançamentos, metas ou saldos, e você pode exportar backup em JSON quando quiser.',
  },
  {
    q: 'Posso começar de graça ou usar um acesso de brinde?',
    a: 'Sim! O plano gratuito inclui lançamentos mensais, gráficos e fotos de contas para você experimentar. Quem recebe um convite de brinde VIP basta entrar com o e-mail Google aprovado para desbloquear o Pro na hora.',
  },
];

export function LandingPage({
  isSignedIn,
  signingIn,
  authError,
  billingSettings,
  onSignInWithGoogle,
  onContinueLocal,
  onEnterApp,
}: LandingPageProps) {
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [scannerImgFailed, setScannerImgFailed] = useState(false);

  const activePrice =
    billingCycle === 'annual' ? billingSettings.annualPrice : billingSettings.monthlyPrice;
  const annualMonthlyEq = billingSettings.annualPrice / 12;
  const savingsPct =
    billingSettings.monthlyPrice > 0
      ? Math.max(
          0,
          Math.round(
            (1 - billingSettings.annualPrice / (billingSettings.monthlyPrice * 12)) * 100,
          ),
        )
      : 0;

  const handlePrimaryAction = () => {
    if (isSignedIn) {
      onEnterApp();
    } else {
      onSignInWithGoogle();
    }
  };

  return (
    <div className="min-h-screen bg-[#f5f7f3] text-[#20352d]">
      {/* Top Bar: strict 3-zone contract */}
      <header className="border-b border-[#e4ebe4] bg-[#f5f7f3]">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-8 px-4 py-4 sm:px-8">
          {/* Zone 1: Brand mark */}
          <a
            href="#inicio"
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap"
          >
            <span className="relative block h-10 w-10 shrink-0 overflow-hidden rounded-[10px]">
              <img
                src="/assets/aistudio/image_d09b9079.png"
                alt="Logo Tudo em Dia"
                referrerPolicy="no-referrer"
                className="pointer-events-none absolute -left-[93%] -top-[58%] h-[276%] w-[276%] max-w-none mix-blend-multiply"
              />
            </span>
            <span className="font-display text-[18px] font-extrabold tracking-[-0.03em] text-[#20352d]">
              Tudo em Dia
            </span>
          </a>

          {/* Zone 2: 4 concise single-line nav links */}
          <nav
            aria-label="Navegação da página"
            className="hidden items-center gap-7 text-[14px] font-medium text-[#5a6b62] md:flex"
          >
            <a
              href="#recursos"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#20352d] hover:underline underline-offset-4"
            >
              Recursos
            </a>
            <a
              href="#como-funciona"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#20352d] hover:underline underline-offset-4"
            >
              Como funciona
            </a>
            <a
              href="#planos"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#20352d] hover:underline underline-offset-4"
            >
              Planos
            </a>
            <a
              href="#duvidas"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#20352d] hover:underline underline-offset-4"
            >
              Dúvidas
            </a>
          </nav>

          {/* Zone 3: 1 Primary CTA */}
          <button
            type="button"
            disabled={signingIn}
            onClick={handlePrimaryAction}
            className="inline-flex shrink-0 items-center gap-2 rounded-[10px] bg-[#2d7255] px-4 py-2 text-[13px] font-semibold text-white whitespace-nowrap transition-colors hover:bg-[#205840] disabled:opacity-60"
          >
            {isSignedIn ? (
              <>
                Voltar ao aplicativo
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </>
            ) : (
              <>
                <LogIn className="h-4 w-4" aria-hidden="true" />
                {signingIn ? 'Abrindo...' : 'Entrar com Google'}
              </>
            )}
          </button>
        </div>
      </header>

      <main id="inicio">
        {/* HERO SECTION: Proposition + Single Dominant Editorial Visual */}
        <section className="mx-auto max-w-[1200px] px-4 pb-12 pt-10 sm:px-8 sm:pt-14 lg:pb-16 lg:pt-14">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:items-center lg:gap-12">
            {/* Hero copy & CTA */}
            <div className="flex flex-col justify-center">
              <p className="text-[13px] font-semibold text-[#2d7255]">
                Controle financeiro pessoal · Celular e computador
              </p>

              <h1 className="mt-3 max-w-xl font-display text-[clamp(2.2rem,4vw,3.45rem)] font-extrabold leading-[1.08] tracking-[-0.035em] text-[#20352d] [text-wrap:balance]">
                Suas contas, gastos e metas no lugar certo.
              </h1>

              <p className="mt-4 max-w-lg text-[16px] leading-[1.6] text-[#5a6b62]">
                Organize receitas, despesas e vencimentos em gráficos claros — e registre boletos,
                cupons fiscais e comprovantes de cartão apenas tirando uma foto pelo celular.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={handlePrimaryAction}
                  className="inline-flex items-center justify-center gap-2.5 rounded-[12px] bg-[#2d7255] px-6 py-3.5 text-[15px] font-semibold text-white transition-colors hover:bg-[#205840] disabled:opacity-60 whitespace-nowrap"
                >
                  {isSignedIn ? (
                    <>
                      Abrir meu painel
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </>
                  ) : (
                    <>
                      <LogIn className="h-4 w-4" aria-hidden="true" />
                      {signingIn ? 'Abrindo login Google...' : 'Começar grátis com Google'}
                    </>
                  )}
                </button>

                {!isSignedIn && (
                  <button
                    type="button"
                    onClick={onContinueLocal}
                    className="py-2 text-[14px] font-semibold text-[#4c5e54] underline-offset-4 transition-colors hover:text-[#20352d] hover:underline whitespace-nowrap"
                  >
                    Testar sem criar conta
                  </button>
                )}
              </div>

              {authError && (
                <p
                  role="alert"
                  className="mt-4 max-w-md rounded-[10px] border border-[#efd2cf] bg-[#fdf0ef] px-3.5 py-2.5 text-[13px] font-medium text-[#a7433d]"
                >
                  {authError}
                </p>
              )}

              <p className="mt-5 text-[13px] text-[#6d7c73]">
                Sem cartão de crédito para começar · Sincronizado na nuvem · Instalável no celular
              </p>
            </div>

            {/* Dominant Hero Visual — Real Mobile App Screen */}
            <div className="relative flex flex-col items-center justify-center overflow-hidden rounded-[24px] border border-[#dce4dc] bg-gradient-to-br from-[#e8f2eb] via-[#f2f7f3] to-[#dceae0] px-6 py-8 sm:px-10 sm:py-10">
              {!heroImgFailed ? (
                <div className="w-full max-w-[272px] overflow-hidden rounded-[22px] border border-[#c8d6cb] bg-[#f5f7f3] shadow-[0_24px_56px_rgba(32,53,45,0.16)] sm:max-w-[296px]">
                  <img
                    src="/assets/aistudio/image_b24d135d.png"
                    alt="Tela real do aplicativo Tudo em Dia no celular exibindo lançamento rápido com leitura de conta por foto, categorias editáveis e visão geral das finanças"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="-mb-[6.5%] block h-auto w-full"
                  />
                </div>
              ) : (
                <div className="flex min-h-[340px] w-full flex-col items-center justify-center p-8 text-center">
                  <img
                    src="/assets/aistudio/image_d09b9079.png"
                    alt="Tudo em Dia — Controle financeiro"
                    referrerPolicy="no-referrer"
                    className="h-36 w-36 object-contain mix-blend-multiply"
                  />
                </div>
              )}
              <p className="mt-4 text-center text-[12px] font-medium text-[#4c5e54]">
                Tela real do Tudo em Dia no celular · Leitura de contas por foto e sincronização na nuvem
              </p>
            </div>
          </div>

          {/* Full-width 3-column proof bar below hero split */}
          <div className="mt-10 grid grid-cols-1 gap-6 border-t border-[#e4ebe4] pt-8 sm:grid-cols-3">
            <div>
              <p className="font-mono text-[13px] font-semibold text-[#2d7255]">01 · Câmera inteligente</p>
              <p className="mt-1 text-[15px] font-bold text-[#20352d]">
                Leitura de contas e cartões por foto
              </p>
              <p className="mt-1 text-[13px] leading-relaxed text-[#5a6b62]">
                Boletos, cupons fiscais e compras parceladas viram lançamentos organizados em
                segundos.
              </p>
            </div>
            <div>
              <p className="font-mono text-[13px] font-semibold text-[#2d7255]">02 · Nuvem segura</p>
              <p className="mt-1 text-[15px] font-bold text-[#20352d]">
                Sincronizado no celular e no PC
              </p>
              <p className="mt-1 text-[13px] leading-relaxed text-[#5a6b62]">
                Lance na rua pelo smartphone e consulte seus gráficos completos no computador na
                mesma hora.
              </p>
            </div>
            <div>
              <p className="font-mono text-[13px] font-semibold text-[#2d7255]">03 · Sem burocracia</p>
              <p className="mt-1 text-[15px] font-bold text-[#20352d]">
                Instalável direto na tela inicial
              </p>
              <p className="mt-1 text-[13px] leading-relaxed text-[#5a6b62]">
                Funciona no Android e no iPhone como aplicativo nativo, leve e pronto para o dia a
                dia.
              </p>
            </div>
          </div>
        </section>

        {/* CAPABILITIES BENTO GRID (#recursos) */}
        <section id="recursos" className="border-t border-[#e4ebe4] bg-white py-16 sm:py-20">
          <div className="mx-auto max-w-[1200px] px-4 sm:px-8">
            <div className="max-w-2xl">
              <p className="text-[13px] font-semibold text-[#2d7255]">Recursos principais</p>
              <h2 className="mt-1.5 font-display text-[28px] font-extrabold leading-[1.15] tracking-[-0.03em] text-[#20352d] sm:text-[36px] [text-wrap:balance]">
                Feito para economizar seu tempo e dar clareza ao seu mês.
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Feature 01 (Wide asymmetric col-span-2 with photo) */}
              <article className="grid grid-cols-1 overflow-hidden rounded-[20px] border border-[#e4ebe4] bg-[#f8faf7] md:grid-cols-2 lg:col-span-2">
                <div className="flex flex-col justify-between p-6 sm:p-8">
                  <div>
                    <p className="font-mono text-[12px] font-semibold text-[#2d7255]">01.</p>
                    <h3 className="mt-2 text-[22px] font-bold leading-snug tracking-[-0.02em] text-[#20352d]">
                      Tire foto do boleto, cupom ou cartão e pronto
                    </h3>
                    <p className="mt-3 text-[14px] leading-relaxed text-[#5a6b62]">
                      Chega de digitar cada compra. Fotografe a filipeta da maquininha, o cupom do
                      mercado ou a conta de luz — o Tudo em Dia preenche valor, categoria, data e
                      ainda separa parcelas no cartão nos meses seguintes.
                    </p>
                  </div>
                  <p className="mt-6 border-t border-[#e4ebe4] pt-4 text-[12px] font-medium text-[#4c5e54]">
                    Compatível com Pix · Crédito parcelado · Débito · Boletos · PDF
                  </p>
                </div>

                <div className="min-h-[240px] bg-[#e9efe9]">
                  {!scannerImgFailed ? (
                    <img
                      src="/src/assets/images/scanner_receipt_desk_1796482011037.jpg"
                      alt="Mão fotografando conta e cupom fiscal com smartphone sobre mesa de madeira clara"
                      referrerPolicy="no-referrer"
                      onError={() => setScannerImgFailed(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center p-6 text-center text-[13px] font-medium text-[#5a6b62]">
                      Leitura instantânea de contas e comprovantes por foto
                    </div>
                  )}
                </div>
              </article>

              {/* Feature 02 (col-span-1) */}
              <article className="flex flex-col justify-between rounded-[20px] border border-[#e4ebe4] bg-[#f8faf7] p-6 sm:p-8">
                <div>
                  <p className="font-mono text-[12px] font-semibold text-[#2d7255]">02.</p>
                  <h3 className="mt-2 text-[20px] font-bold leading-snug tracking-[-0.02em] text-[#20352d]">
                    Gráficos que explicam o seu mês de verdade
                  </h3>
                  <p className="mt-3 text-[14px] leading-relaxed text-[#5a6b62]">
                    Compare receitas e despesas dos últimos 6 meses, clique em qualquer categoria
                    para filtrar gastos e veja exatamente quanto ainda pode gastar sem estourar o
                    orçamento.
                  </p>
                </div>
                <div className="mt-6 space-y-2 border-t border-[#e4ebe4] pt-4 text-[13px] font-medium text-[#20352d]">
                  <p>Fluxo de caixa mensal e diário</p>
                  <p>Distribuição por categoria clicável</p>
                  <p>Comparativo de orçamento vs. gasto real</p>
                </div>
              </article>

              {/* Feature 03 (col-span-1) */}
              <article className="flex flex-col justify-between rounded-[20px] border border-[#e4ebe4] bg-[#f8faf7] p-6 sm:p-8">
                <div>
                  <p className="font-mono text-[12px] font-semibold text-[#2d7255]">03.</p>
                  <h3 className="mt-2 text-[20px] font-bold leading-snug tracking-[-0.02em] text-[#20352d]">
                    Vencimentos em dia, sem multas nem juros
                  </h3>
                  <p className="mt-3 text-[14px] leading-relaxed text-[#5a6b62]">
                    Acompanhe contas atrasadas, contas que vencem hoje e compromissos dos próximos
                    dias. Pagou? Um toque marca como quitada e atualiza o saldo na hora.
                  </p>
                </div>
                <p className="mt-6 border-t border-[#e4ebe4] pt-4 text-[12px] font-medium text-[#4c5e54]">
                  Filtro rápido: Com pendentes vs. Apenas pagos
                </p>
              </article>

              {/* Feature 04 (Wide col-span-2) */}
              <article className="flex flex-col justify-between rounded-[20px] border border-[#e4ebe4] bg-[#20352d] p-6 text-white sm:p-8 lg:col-span-2">
                <div className="max-w-xl">
                  <p className="font-mono text-[12px] font-semibold text-[#a7d7bc]">04.</p>
                  <h3 className="mt-2 text-[22px] font-bold leading-snug tracking-[-0.02em] text-white">
                    Metas de economia e controle total dos seus limites
                  </h3>
                  <p className="mt-3 text-[14px] leading-relaxed text-white/80">
                    Defina tetos de gasto para moradia, alimentação, transporte e lazer, crie metas
                    pessoais como reserva de emergência ou viagem e registre cada aporte com calma.
                    O sistema começa 100% limpo, apenas com os seus números reais.
                  </p>
                </div>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-5">
                  <span className="text-[13px] text-white/80">
                    Dados protegidos na sua conta Google · Backup JSON disponível a qualquer momento
                  </span>
                  <PWAInstallButton />
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* HOW IT WORKS (#como-funciona) */}
        <section id="como-funciona" className="mx-auto max-w-[1200px] px-4 py-16 sm:px-8 sm:py-20">
          <div className="max-w-xl">
            <p className="text-[13px] font-semibold text-[#2d7255]">Como funciona</p>
            <h2 className="mt-1.5 font-display text-[28px] font-extrabold leading-[1.15] tracking-[-0.03em] text-[#20352d] sm:text-[34px] [text-wrap:balance]">
              Comece a organizar sua vida financeira em menos de um minuto.
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-8 md:grid-cols-3">
            <div className="border-t border-[#d5dfd6] pt-5">
              <p className="font-mono text-[13px] font-bold text-[#2d7255]">01</p>
              <h3 className="mt-2 text-[17px] font-bold text-[#20352d]">
                Entre com seu e-mail Google
              </h3>
              <p className="mt-2 text-[14px] leading-relaxed text-[#5a6b62]">
                Sem formulários longos nem senhas extras para decorar. Sua conta na nuvem fica
                pronta na hora.
              </p>
            </div>

            <div className="border-t border-[#d5dfd6] pt-5">
              <p className="font-mono text-[13px] font-bold text-[#2d7255]">02</p>
              <h3 className="mt-2 text-[17px] font-bold text-[#20352d]">
                Fotografe ou lance em segundos
              </h3>
              <p className="mt-2 text-[14px] leading-relaxed text-[#5a6b62]">
                No celular, o lançamento rápido e o botão de foto da conta já ficam no topo da tela
                para registrar na hora.
              </p>
            </div>

            <div className="border-t border-[#d5dfd6] pt-5">
              <p className="font-mono text-[13px] font-bold text-[#2d7255]">03</p>
              <h3 className="mt-2 text-[17px] font-bold text-[#20352d]">
                Acompanhe tudo em dia
              </h3>
              <p className="mt-2 text-[14px] leading-relaxed text-[#5a6b62]">
                Visualize saldo, próximos vencimentos, gastos por categoria e evolução das suas
                metas sem esforço.
              </p>
            </div>
          </div>
        </section>

        {/* PRICING SECTION (#planos) */}
        <section id="planos" className="border-t border-[#e4ebe4] bg-white py-16 sm:py-20">
          <div className="mx-auto max-w-[1200px] px-4 sm:px-8">
            <div className="flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-end">
              <div className="max-w-xl">
                <p className="text-[13px] font-semibold text-[#2d7255]">Planos simples</p>
                <h2 className="mt-1.5 font-display text-[28px] font-extrabold leading-[1.15] tracking-[-0.03em] text-[#20352d] sm:text-[36px] [text-wrap:balance]">
                  Comece grátis e evolua quando precisar de recursos ilimitados.
                </h2>
              </div>

              <div
                className="inline-flex items-center gap-1 rounded-[10px] bg-[#e9efe9] p-1"
                role="group"
                aria-label="Periodicidade do plano"
              >
                <button
                  type="button"
                  onClick={() => setBillingCycle('monthly')}
                  className={`rounded-[7px] px-3.5 py-1.5 text-[13px] font-semibold whitespace-nowrap transition-colors ${
                    billingCycle === 'monthly'
                      ? 'bg-white text-[#20352d] shadow-[0_1px_2px_rgba(32,53,45,0.08)]'
                      : 'text-[#5a6b62] hover:text-[#20352d]'
                  }`}
                >
                  Mensal
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle('annual')}
                  className={`rounded-[7px] px-3.5 py-1.5 text-[13px] font-semibold whitespace-nowrap transition-colors ${
                    billingCycle === 'annual'
                      ? 'bg-white text-[#20352d] shadow-[0_1px_2px_rgba(32,53,45,0.08)]'
                      : 'text-[#5a6b62] hover:text-[#20352d]'
                  }`}
                >
                  Anual{savingsPct > 0 ? ` (-${savingsPct}%)` : ''}
                </button>
              </div>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Free Plan */}
              <div className="flex flex-col justify-between rounded-[20px] border border-[#e4ebe4] bg-[#f8faf7] p-6 sm:p-8">
                <div>
                  <p className="text-[14px] font-semibold text-[#5a6b62]">Plano Gratuito</p>
                  <div className="mt-2 flex items-baseline gap-1.5">
                    <span className="font-mono text-[36px] font-extrabold tabular-nums tracking-[-0.03em] text-[#20352d]">
                      R$ 0
                    </span>
                    <span className="text-[13px] text-[#5a6b62]">/ para sempre</span>
                  </div>
                  <p className="mt-2 text-[14px] text-[#5a6b62]">
                    Ideal para experimentar o aplicativo e organizar suas contas essenciais.
                  </p>

                  <ul className="mt-6 space-y-3 border-t border-[#e4ebe4] pt-5 text-[14px] text-[#20352d]">
                    <li className="flex items-start gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2d7255]" aria-hidden="true" />
                      <span>Até {billingSettings.freeTxLimit} lançamentos por mês</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2d7255]" aria-hidden="true" />
                      <span>
                        Até {billingSettings.freeScanLimit} leituras de contas por foto por mês
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2d7255]" aria-hidden="true" />
                      <span>Gráficos mensais, agenda de contas e nuvem sincronizada</span>
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={signingIn}
                  onClick={handlePrimaryAction}
                  className="mt-7 w-full rounded-[11px] border border-[#d5dfd6] bg-white px-5 py-3 text-[14px] font-semibold text-[#20352d] transition-colors hover:bg-[#e8f2eb] disabled:opacity-60"
                >
                  {isSignedIn ? 'Ir para o aplicativo' : 'Criar conta gratuita'}
                </button>
              </div>

              {/* Pro Plan */}
              <div className="flex flex-col justify-between rounded-[20px] border-2 border-[#2d7255] bg-white p-6 sm:p-8">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[14px] font-bold text-[#2d7255]">Tudo em Dia Pro</p>
                    {billingCycle === 'annual' && savingsPct > 0 && (
                      <span className="text-[12px] font-semibold text-[#2d7255]">
                        Economize {savingsPct}% no plano anual
                      </span>
                    )}
                  </div>
                  <div className="mt-2 flex items-baseline gap-1.5">
                    <span className="font-mono text-[36px] font-extrabold tabular-nums tracking-[-0.03em] text-[#20352d]">
                      {formatBRL(activePrice)}
                    </span>
                    <span className="text-[13px] text-[#5a6b62]">
                      / {billingCycle === 'annual' ? 'ano' : 'mês'}
                    </span>
                  </div>
                  <p className="mt-2 text-[14px] text-[#5a6b62]">
                    {billingCycle === 'annual'
                      ? `Equivalente a ${formatBRL(annualMonthlyEq)}/mês. Sem limites para controlar tudo.`
                      : 'Uso ilimitado de lançamentos, fotos de contas, metas e limites mensais.'}
                  </p>

                  <ul className="mt-6 space-y-3 border-t border-[#eff3ef] pt-5 text-[14px] text-[#20352d]">
                    <li className="flex items-start gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2d7255]" aria-hidden="true" />
                      <span>Lançamentos de receitas, despesas e parcelas ilimitados</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2d7255]" aria-hidden="true" />
                      <span>Leitura ilimitada por foto de boletos, cupons e cartões</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2d7255]" aria-hidden="true" />
                      <span>Metas de economia, limites por categoria e pagamento fácil via Pix</span>
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={signingIn}
                  onClick={handlePrimaryAction}
                  className="mt-7 w-full rounded-[11px] bg-[#2d7255] px-5 py-3 text-[14px] font-semibold text-white transition-colors hover:bg-[#205840] disabled:opacity-60"
                >
                  {isSignedIn ? 'Gerenciar meu plano' : 'Entrar e assinar o Pro'}
                </button>
              </div>
            </div>

            {/* Complimentary VIP mention */}
            <div className="mt-6 flex flex-col items-start justify-between gap-3 rounded-[16px] bg-[#e8f2eb] px-5 py-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <Gift className="mt-0.5 h-5 w-5 shrink-0 text-[#2d7255]" aria-hidden="true" />
                <p className="text-[13px] leading-relaxed text-[#20352d]">
                  <strong>Recebeu um convite de brinde?</strong> Basta entrar com o e-mail Google
                  aprovado pelo administrador que o acesso Pro é liberado automaticamente sem custo.
                </p>
              </div>
              {!isSignedIn && (
                <button
                  type="button"
                  onClick={onSignInWithGoogle}
                  className="shrink-0 text-[13px] font-semibold text-[#205840] hover:underline whitespace-nowrap"
                >
                  Entrar agora
                </button>
              )}
            </div>
          </div>
        </section>

        {/* FAQ (#duvidas) */}
        <section id="duvidas" className="mx-auto max-w-[820px] px-4 py-16 sm:px-8 sm:py-20">
          <div className="text-center">
            <p className="text-[13px] font-semibold text-[#2d7255]">Dúvidas frequentes</p>
            <h2 className="mt-1.5 font-display text-[26px] font-extrabold tracking-[-0.03em] text-[#20352d] sm:text-[32px]">
              Respostas diretas antes de começar
            </h2>
          </div>

          <div className="mt-8 divide-y divide-[#dce4dc] border-y border-[#dce4dc]">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="py-4">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 text-left text-[15px] font-bold text-[#20352d]"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#5a6b62] transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && (
                    <p className="mt-2.5 pr-6 text-[14px] leading-relaxed text-[#5a6b62]">
                      {item.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* FINAL CTA */}
        <section className="mx-auto max-w-[1200px] px-4 pb-16 sm:px-8">
          <div className="rounded-[22px] border border-[#dce4dc] bg-white px-6 py-10 text-center sm:px-12 sm:py-14">
            <div className="mx-auto flex h-24 w-44 items-center justify-center overflow-hidden">
              <img
                src="/assets/aistudio/image_d09b9079.png"
                alt="Tudo em Dia — Controle financeiro"
                referrerPolicy="no-referrer"
                className="h-44 w-44 max-w-none object-contain mix-blend-multiply"
              />
            </div>
            <h2 className="mx-auto mt-3 max-w-xl font-display text-[26px] font-extrabold leading-[1.15] tracking-[-0.03em] text-[#20352d] sm:text-[32px] [text-wrap:balance]">
              Pronto para deixar suas contas tudo em dia?
            </h2>
            <p className="mx-auto mt-2.5 max-w-md text-[15px] text-[#5a6b62]">
              Comece hoje gratuitamente no celular ou computador e acompanhe seu dinheiro com calma.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                disabled={signingIn}
                onClick={handlePrimaryAction}
                className="inline-flex items-center gap-2 rounded-[11px] bg-[#2d7255] px-6 py-3 text-[14px] font-semibold text-white transition-colors hover:bg-[#205840] disabled:opacity-60 whitespace-nowrap"
              >
                {isSignedIn ? 'Voltar ao aplicativo' : 'Começar grátis com Google'}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <PWAInstallButton />
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#e4ebe4] bg-[#f5f7f3] py-8 text-center text-[12px] text-[#6d7c73]">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-8">
          <p>Tudo em Dia · Controle financeiro pessoal na nuvem e instalável no celular.</p>
          <p className="mt-1 text-[#5a6b62]">
            Desenvolvido por{' '}
            <strong className="font-semibold text-[#20352d]">Antonio de Lira</strong>
          </p>
        </div>
      </footer>
    </div>
  );
}
