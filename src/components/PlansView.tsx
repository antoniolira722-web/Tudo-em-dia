import { User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  Check,
  Copy,
  CreditCard,
  Gift,
  LogIn,
  QrCode,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { OperationType, db, handleFirestoreError } from '../firebase';
import {
  BillingSettings,
  EffectiveAccess,
  SubscriptionRequest,
} from '../types/subscription';
import { formatBRL, formatDateShort } from '../utils/format';

interface PlansViewProps {
  user: User | null;
  access: EffectiveAccess;
  billingSettings: BillingSettings;
  monthTxCount: number;
  monthScanCount: number;
  onSignIn: () => void;
  onOpenAdmin: () => void;
  onNotify: (msg: string) => void;
}

export function PlansView({
  user,
  access,
  billingSettings,
  monthTxCount,
  monthScanCount,
  onSignIn,
  onOpenAdmin,
  onNotify,
}: PlansViewProps) {
  const [cycle, setCycle] = useState<'monthly' | 'annual'>('monthly');
  const [stripeConfigured, setStripeConfigured] = useState(false);
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [showPixBox, setShowPixBox] = useState(false);
  const [payerNote, setPayerNote] = useState('');
  const [submittingPix, setSubmittingPix] = useState(false);
  const [copiedPix, setCopiedPix] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [myRequests, setMyRequests] = useState<SubscriptionRequest[]>([]);

  useEffect(() => {
    let active = true;
    fetch('/api/billing/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { stripeConfigured?: boolean } | null) => {
        if (active && data) {
          setStripeConfigured(Boolean(data.stripeConfigured));
        }
      })
      .catch(() => {
        // Ignore if status check fails offline
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!user || !user.emailVerified) {
      setMyRequests([]);
      return;
    }

    const q = query(
      collection(db, 'subscription_requests'),
      where('userId', '==', user.uid),
      limit(10),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: SubscriptionRequest[] = snap.docs.map((d) => {
          const data = d.data();
          const ts = data.createdAt as { toMillis?: () => number } | undefined;
          return {
            id: d.id,
            userId: String(data.userId ?? ''),
            userEmail: String(data.userEmail ?? ''),
            userName: String(data.userName ?? ''),
            planCycle: data.planCycle === 'annual' ? 'annual' : 'monthly',
            amount: Number(data.amount ?? 0),
            paymentMethod: data.paymentMethod === 'stripe' ? 'stripe' : 'pix',
            payerNote: String(data.payerNote ?? ''),
            status:
              data.status === 'approved'
                ? 'approved'
                : data.status === 'rejected'
                  ? 'rejected'
                  : 'pending',
            adminNote: String(data.adminNote ?? ''),
            createdAtMs: typeof ts?.toMillis === 'function' ? ts.toMillis() : 0,
          };
        });
        list.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setMyRequests(list);
      },
      () => {
        setMyRequests([]);
      },
    );

    return unsub;
  }, [user]);

  const activePrice =
    cycle === 'annual' ? billingSettings.annualPrice : billingSettings.monthlyPrice;
  const equivalentMonthly = billingSettings.annualPrice / 12;
  const annualSavingsPct =
    billingSettings.monthlyPrice > 0
      ? Math.max(
          0,
          Math.round(
            (1 - billingSettings.annualPrice / (billingSettings.monthlyPrice * 12)) * 100,
          ),
        )
      : 0;

  const hasPendingRequest = myRequests.some((r) => r.status === 'pending');

  const handleStripeCheckout = async () => {
    if (!user || !user.email) {
      onSignIn();
      return;
    }
    setCheckoutBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/billing/create-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planCycle: cycle,
          userEmail: user.email,
          userId: user.uid,
          amount: activePrice,
        }),
      });
      const json = (await res.json()) as { checkoutUrl?: string; error?: string };
      if (!res.ok || !json.checkoutUrl) {
        setErrorMsg(json.error || 'Não foi possível iniciar o pagamento agora.');
        setShowPixBox(true);
        return;
      }
      window.location.assign(json.checkoutUrl);
    } catch {
      setErrorMsg('Falha de conexão ao iniciar checkout. Você pode usar o pagamento via Pix.');
      setShowPixBox(true);
    } finally {
      setCheckoutBusy(false);
    }
  };

  const handleCopyPix = async () => {
    if (!billingSettings.pixKey) return;
    try {
      await navigator.clipboard.writeText(billingSettings.pixKey);
      setCopiedPix(true);
      onNotify('Chave Pix copiada.');
      window.setTimeout(() => setCopiedPix(false), 2500);
    } catch {
      onNotify('Selecione e copie a chave Pix exibida.');
    }
  };

  const handleSubmitPixRequest = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !user.email) {
      onSignIn();
      return;
    }
    setSubmittingPix(true);
    setErrorMsg(null);
    const reqId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const path = `subscription_requests/${reqId}`;
    try {
      await setDoc(doc(db, 'subscription_requests', reqId), {
        userId: user.uid,
        userEmail: user.email.trim().toLowerCase(),
        userName: (user.displayName || user.email.split('@')[0] || 'Usuário').slice(0, 100),
        planCycle: cycle,
        amount: Math.max(0.01, Math.round(activePrice * 100) / 100),
        paymentMethod: 'pix',
        payerNote: payerNote.trim().slice(0, 200),
        status: 'pending',
        adminNote: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setPayerNote('');
      setShowPixBox(false);
      onNotify('Solicitação enviada! Assim que o pagamento for confirmado, seu acesso Pro será liberado.');
    } catch (error) {
      setErrorMsg('Não foi possível registrar sua solicitação agora.');
      handleFirestoreError(error, OperationType.CREATE, path);
    } finally {
      setSubmittingPix(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Current account & plan status strip */}
      <section className="rounded-[18px] border border-[#e4ebe4] bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#5a6b62]">
              Situação da sua conta
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2.5">
              <h2 className="text-[20px] font-extrabold tracking-[-0.02em] text-[#20352d]">
                {access.tierLabel}
              </h2>
              {access.isComped && (
                <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#2d7255]">
                  <Gift className="h-4 w-4" aria-hidden="true" />
                  Cortesia aprovada
                </span>
              )}
              {access.isAdmin && (
                <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#2d7255]">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  Proprietário
                </span>
              )}
            </div>
            <p className="mt-1 text-[13px] text-[#5a6b62]">
              {access.isAdmin
                ? 'Você tem acesso total e controle de assinaturas e brindes pelo Painel Admin.'
                : access.isComped
                  ? `${access.compedNote || 'Acesso Pro liberado sem custo como brinde.'} ${
                      access.expiresAt
                        ? `Válido até ${formatDateShort(access.expiresAt)}.`
                        : 'Acesso vitalício.'
                    }`
                  : access.isPaid
                    ? `Todos os recursos Pro estão liberados na sua conta.${
                        access.expiresAt ? ` Renovação em ${formatDateShort(access.expiresAt)}.` : ''
                      }`
                    : `Uso neste mês: ${monthTxCount} de ${billingSettings.freeTxLimit} lançamentos · ${monthScanCount} de ${billingSettings.freeScanLimit} fotos de contas.`}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            {access.isAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-2 rounded-[10px] bg-[#20352d] px-4 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#2d7255]"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Abrir Painel Admin
              </button>
            )}
            {!user && (
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-2 rounded-[10px] bg-[#2d7255] px-4 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#205840]"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                Entrar com Google
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Billing cycle toggle */}
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-[22px] font-extrabold tracking-[-0.02em] text-[#20352d]">
            Escolha o plano ideal para você
          </h2>
          <p className="mt-1 text-[14px] text-[#5a6b62]">
            Comece gratuitamente ou desbloqueie lançamentos e leitura de contas por foto sem limites.
          </p>
        </div>

        <div
          className="inline-flex items-center gap-1 rounded-[10px] bg-[#e9efe9] p-1"
          role="group"
          aria-label="Periodicidade da assinatura"
        >
          <button
            type="button"
            onClick={() => setCycle('monthly')}
            className={`rounded-[7px] px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${
              cycle === 'monthly'
                ? 'bg-white text-[#20352d] shadow-[0_1px_2px_rgba(32,53,45,0.08)]'
                : 'text-[#5a6b62] hover:text-[#20352d]'
            }`}
          >
            Mensal
          </button>
          <button
            type="button"
            onClick={() => setCycle('annual')}
            className={`rounded-[7px] px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${
              cycle === 'annual'
                ? 'bg-white text-[#20352d] shadow-[0_1px_2px_rgba(32,53,45,0.08)]'
                : 'text-[#5a6b62] hover:text-[#20352d]'
            }`}
          >
            Anual{annualSavingsPct > 0 ? ` (-${annualSavingsPct}%)` : ''}
          </button>
        </div>
      </div>

      {/* Pricing cards */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Free tier */}
        <section className="flex flex-col justify-between rounded-[18px] border border-[#e4ebe4] bg-white p-6">
          <div>
            <p className="text-[13px] font-semibold text-[#5a6b62]">Gratuito</p>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="font-mono text-[34px] font-extrabold tabular-nums tracking-[-0.03em] text-[#20352d]">
                R$ 0
              </span>
              <span className="text-[13px] text-[#5a6b62]">/ para sempre</span>
            </div>
            <p className="mt-2 text-[13px] text-[#5a6b62]">
              Ideal para começar a organizar suas finanças pessoais do dia a dia.
            </p>

            <ul className="mt-6 space-y-3 border-t border-[#eff3ef] pt-5 text-[14px] text-[#20352d]">
              <li className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2d7255]" aria-hidden="true" />
                <span>Até {billingSettings.freeTxLimit} lançamentos por mês</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2d7255]" aria-hidden="true" />
                <span>
                  Até {billingSettings.freeScanLimit} leituras de contas e comprovantes por foto/mês
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2d7255]" aria-hidden="true" />
                <span>Gráficos de fluxo de caixa, categorias e vencimentos</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2d7255]" aria-hidden="true" />
                <span>Sincronização em nuvem e aplicativo instalável no celular</span>
              </li>
            </ul>
          </div>

          <div className="mt-6 border-t border-[#eff3ef] pt-5">
            <div className="rounded-[10px] bg-[#f5f7f3] px-4 py-2.5 text-center text-[13px] font-semibold text-[#5a6b62]">
              {!access.isPro ? 'Seu plano atual' : 'Incluído no seu acesso Pro'}
            </div>
          </div>
        </section>

        {/* Pro tier */}
        <section className="flex flex-col justify-between rounded-[18px] border-2 border-[#2d7255] bg-white p-6">
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[#2d7255]">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Tudo em Dia Pro
              </p>
              {cycle === 'annual' && annualSavingsPct > 0 && (
                <span className="text-[12px] font-semibold text-[#2d7255]">
                  Economize {annualSavingsPct}% no anual
                </span>
              )}
            </div>

            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="font-mono text-[34px] font-extrabold tabular-nums tracking-[-0.03em] text-[#20352d]">
                {formatBRL(activePrice)}
              </span>
              <span className="text-[13px] text-[#5a6b62]">
                / {cycle === 'annual' ? 'ano' : 'mês'}
              </span>
            </div>

            <p className="mt-1.5 text-[13px] text-[#5a6b62]">
              {cycle === 'annual'
                ? `Equivalente a ${formatBRL(equivalentMonthly)} por mês. Controle completo sem limites.`
                : 'Acesso completo para controlar tudo com foto de contas ilimitada e sem restrições.'}
            </p>

            <ul className="mt-6 space-y-3 border-t border-[#eff3ef] pt-5 text-[14px] text-[#20352d]">
              <li className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2d7255]" aria-hidden="true" />
                <span>Lançamentos de receitas, despesas e parcelas ilimitados</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2d7255]" aria-hidden="true" />
                <span>
                  Leitura ilimitada por foto de boletos, cupons fiscais e comprovantes de cartão
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2d7255]" aria-hidden="true" />
                <span>Metas de economia e limites mensais por categoria sem restrições</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2d7255]" aria-hidden="true" />
                <span>Backup JSON completo, sincronização em tempo real e suporte prioritário</span>
              </li>
            </ul>
          </div>

          <div className="mt-6 space-y-3 border-t border-[#eff3ef] pt-5">
            {access.isPro ? (
              <div className="rounded-[10px] bg-[#e8f2eb] px-4 py-3 text-center text-[13px] font-semibold text-[#205840]">
                {access.isComped
                  ? 'Acesso Pro liberado como Brinde VIP'
                  : access.isAdmin
                    ? 'Acesso Pro ativo (Administrador)'
                    : 'Sua assinatura Pro está ativa'}
              </div>
            ) : !user ? (
              <button
                type="button"
                onClick={onSignIn}
                className="flex w-full items-center justify-center gap-2 rounded-[11px] bg-[#2d7255] px-4 py-3 text-[14px] font-semibold text-white transition-colors hover:bg-[#205840]"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                Entrar com Google para assinar
              </button>
            ) : (
              <>
                {stripeConfigured && (
                  <button
                    type="button"
                    disabled={checkoutBusy}
                    onClick={() => void handleStripeCheckout()}
                    className="flex w-full items-center justify-center gap-2 rounded-[11px] bg-[#2d7255] px-4 py-3 text-[14px] font-semibold text-white transition-colors hover:bg-[#205840] disabled:opacity-60"
                  >
                    <CreditCard className="h-4 w-4" aria-hidden="true" />
                    {checkoutBusy
                      ? 'Abrindo pagamento seguro...'
                      : `Assinar no cartão (${formatBRL(activePrice)})`}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setShowPixBox((v) => !v);
                    setErrorMsg(null);
                  }}
                  className={`flex w-full items-center justify-center gap-2 rounded-[11px] px-4 py-3 text-[14px] font-semibold transition-colors ${
                    stripeConfigured
                      ? 'border border-[#cde0d3] bg-[#f2f8f4] text-[#205840] hover:bg-[#e8f2eb]'
                      : 'bg-[#2d7255] text-white hover:bg-[#205840]'
                  }`}
                >
                  <QrCode className="h-4 w-4" aria-hidden="true" />
                  {showPixBox
                    ? 'Ocultar pagamento via Pix'
                    : `Assinar via Pix (${formatBRL(activePrice)})`}
                </button>
              </>
            )}

            {errorMsg && (
              <p
                role="alert"
                className="rounded-[10px] border border-[#efd2cf] bg-[#fdf0ef] px-3.5 py-2.5 text-[12px] font-medium text-[#a7433d]"
              >
                {errorMsg}
              </p>
            )}

            {hasPendingRequest && !access.isPro && (
              <p className="rounded-[10px] border border-[#e7dac4] bg-[#fbf6ee] px-3.5 py-2.5 text-[12px] font-medium text-[#8a5219]">
                Você já possui uma solicitação de assinatura em análise. Assim que aprovada, o Pro
                será ativado automaticamente.
              </p>
            )}
          </div>
        </section>
      </div>

      {/* Inline Pix checkout & confirmation form */}
      {showPixBox && user && !access.isPro && (
        <section className="rounded-[18px] border border-[#cde0d3] bg-white p-5 sm:p-6">
          <h3 className="text-[17px] font-bold tracking-[-0.02em] text-[#20352d]">
            Pagamento via Pix · {cycle === 'annual' ? 'Plano Pro Anual' : 'Plano Pro Mensal'} (
            {formatBRL(activePrice)})
          </h3>
          <p className="mt-1 text-[13px] text-[#5a6b62]">
            Faça o Pix usando a chave abaixo e informe o comprovante ou seu nome para liberação
            rápida pelo administrador.
          </p>

          <div className="mt-4 rounded-[12px] bg-[#f5f7f3] p-4">
            {billingSettings.pixKey ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-[12px] font-semibold text-[#5a6b62]">
                    Chave Pix · {billingSettings.pixBeneficiary || 'Tudo em Dia'}
                  </p>
                  <p className="mt-0.5 break-all font-mono text-[15px] font-bold text-[#20352d]">
                    {billingSettings.pixKey}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyPix()}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-[9px] border border-[#cde0d3] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#205840] hover:bg-[#e8f2eb]"
                >
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  {copiedPix ? 'Copiada!' : 'Copiar chave Pix'}
                </button>
              </div>
            ) : (
              <p className="text-[13px] text-[#5a6b62]">
                A chave Pix está sendo configurada. Envie sua solicitação abaixo ou fale com{' '}
                <strong className="text-[#20352d]">
                  {billingSettings.supportContact || 'antoniolira722@gmail.com'}
                </strong>{' '}
                para concluir sua assinatura.
              </p>
            )}
          </div>

          <form onSubmit={(e) => void handleSubmitPixRequest(e)} className="mt-4 space-y-3">
            <div>
              <label
                htmlFor="pix-payer-note"
                className="mb-1 block text-[12px] font-semibold text-[#4c5e54]"
              >
                Observação ou identificação do pagamento (opcional)
              </label>
              <input
                id="pix-payer-note"
                type="text"
                maxLength={200}
                value={payerNote}
                onChange={(e) => setPayerNote(e.target.value)}
                placeholder="Ex.: Pix feito hoje às 14h30 pelo banco Nubank"
                className="w-full rounded-[10px] border border-[#dce4dc] px-3.5 py-2.5 text-[14px] text-[#20352d] focus:border-[#2d7255] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowPixBox(false)}
                className="rounded-[10px] border border-[#dce4dc] px-4 py-2.5 text-[13px] font-semibold text-[#5a6b62] hover:bg-[#f5f7f3]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submittingPix}
                className="rounded-[10px] bg-[#2d7255] px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-[#205840] disabled:opacity-60"
              >
                {submittingPix ? 'Enviando...' : 'Já fiz o Pix · Enviar para aprovação'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* User's own request history */}
      {myRequests.length > 0 && (
        <section className="rounded-[18px] border border-[#e4ebe4] bg-white p-5 sm:p-6">
          <h3 className="text-[16px] font-bold tracking-[-0.02em] text-[#20352d]">
            Suas solicitações de assinatura
          </h3>
          <div className="mt-3 divide-y divide-[#eff3ef]">
            {myRequests.map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
              >
                <div>
                  <p className="text-[14px] font-semibold text-[#20352d]">
                    Plano Pro {req.planCycle === 'annual' ? 'Anual' : 'Mensal'} ·{' '}
                    <span className="font-mono tabular-nums">{formatBRL(req.amount)}</span>
                  </p>
                  <p className="mt-0.5 text-[12px] text-[#5a6b62]">
                    Via {req.paymentMethod === 'stripe' ? 'Cartão (Stripe)' : 'Pix'}
                    {req.payerNote ? ` · ${req.payerNote}` : ''}
                    {req.adminNote ? ` · Retorno: ${req.adminNote}` : ''}
                  </p>
                </div>
                <span
                  className={`text-[13px] font-semibold ${
                    req.status === 'approved'
                      ? 'text-[#2d7255]'
                      : req.status === 'rejected'
                        ? 'text-[#a7433d]'
                        : 'text-[#a65b25]'
                  }`}
                >
                  {req.status === 'approved'
                    ? 'Aprovada'
                    : req.status === 'rejected'
                      ? 'Recusada'
                      : 'Em análise'}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
