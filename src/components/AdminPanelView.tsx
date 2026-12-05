import {
  Check,
  Copy,
  ExternalLink,
  Gift,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useAdminStore } from '../hooks/useAdminStore';
import {
  BillingSettings,
  PRIMARY_ADMIN_EMAIL,
  UserProfileRecord,
  addDaysISO,
  isDateExpired,
} from '../types/subscription';
import { formatBRL, formatDateShort } from '../utils/format';

interface AdminPanelViewProps {
  adminEmail: string;
  billingSettings: BillingSettings;
  onNotify: (msg: string) => void;
  onPreviewLanding?: () => void;
}

type AdminTab = 'gifts' | 'users' | 'requests' | 'settings';

export function AdminPanelView({
  adminEmail,
  billingSettings,
  onNotify,
  onPreviewLanding,
}: AdminPanelViewProps) {
  const {
    users,
    invites,
    requests,
    loading,
    grantCompedToUser,
    activatePaidUser,
    revokeUserAccess,
    createCompedInvite,
    toggleCompedInvite,
    deleteCompedInvite,
    approveSubscriptionRequest,
    rejectSubscriptionRequest,
    saveBillingSettings,
  } = useAdminStore(true, adminEmail);

  const [tab, setTab] = useState<AdminTab>('gifts');

  // Gift invite form state
  const [giftEmail, setGiftEmail] = useState('');
  const [giftNote, setGiftNote] = useState('Brinde VIP sem custo');
  const [giftDuration, setGiftDuration] = useState<'lifetime' | '30d' | '90d' | '365d' | 'custom'>(
    'lifetime',
  );
  const [giftCustomDate, setGiftCustomDate] = useState('');
  const [giftBusy, setGiftBusy] = useState(false);
  const [giftError, setGiftError] = useState<string | null>(null);

  // User search & filter
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'free' | 'active' | 'comped'>('all');
  const [busyUid, setBusyUid] = useState<string | null>(null);

  // Billing settings form
  const [monthlyPrice, setMonthlyPrice] = useState(String(billingSettings.monthlyPrice));
  const [annualPrice, setAnnualPrice] = useState(String(billingSettings.annualPrice));
  const [pixKey, setPixKey] = useState(billingSettings.pixKey);
  const [pixBeneficiary, setPixBeneficiary] = useState(billingSettings.pixBeneficiary);
  const [supportContact, setSupportContact] = useState(billingSettings.supportContact);
  const [freeTxLimit, setFreeTxLimit] = useState(String(billingSettings.freeTxLimit));
  const [freeScanLimit, setFreeScanLimit] = useState(String(billingSettings.freeScanLimit));
  const [savingSettings, setSavingSettings] = useState(false);
  const [stripeConfigured, setStripeConfigured] = useState(false);

  useEffect(() => {
    setMonthlyPrice(String(billingSettings.monthlyPrice));
    setAnnualPrice(String(billingSettings.annualPrice));
    setPixKey(billingSettings.pixKey);
    setPixBeneficiary(billingSettings.pixBeneficiary);
    setSupportContact(billingSettings.supportContact);
    setFreeTxLimit(String(billingSettings.freeTxLimit));
    setFreeScanLimit(String(billingSettings.freeScanLimit));
  }, [billingSettings]);

  useEffect(() => {
    fetch('/api/billing/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { stripeConfigured?: boolean } | null) => {
        if (d) setStripeConfigured(Boolean(d.stripeConfigured));
      })
      .catch(() => {});
  }, []);

  const stats = useMemo(() => {
    const paidUsers = users.filter(
      (u) => u.accessStatus === 'active' && u.plan === 'pro' && !isDateExpired(u.expiresAt),
    );
    const compedUsers = users.filter(
      (u) => u.accessStatus === 'comped' && !isDateExpired(u.expiresAt),
    );
    const activeInvites = invites.filter((i) => i.active && !isDateExpired(i.expiresAt));
    const pendingRequests = requests.filter((r) => r.status === 'pending');

    const estimatedMrr = paidUsers.reduce((acc, u) => {
      if (u.billingCycle === 'annual') return acc + billingSettings.annualPrice / 12;
      return acc + billingSettings.monthlyPrice;
    }, 0);

    // Unique comped emails (union of active invites + comped users)
    const compedEmailSet = new Set<string>([
      ...activeInvites.map((i) => i.email.toLowerCase()),
      ...compedUsers.map((u) => u.email.toLowerCase()),
    ]);

    return {
      totalUsers: users.length,
      paidCount: paidUsers.length,
      compedCount: compedEmailSet.size,
      pendingCount: pendingRequests.length,
      estimatedMrr,
    };
  }, [users, invites, requests, billingSettings]);

  const filteredUsers = useMemo(() => {
    const term = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userFilter === 'free' && u.plan === 'pro' && !isDateExpired(u.expiresAt)) return false;
      if (userFilter === 'active' && (u.accessStatus !== 'active' || isDateExpired(u.expiresAt))) {
        return false;
      }
      if (userFilter === 'comped' && (u.accessStatus !== 'comped' || isDateExpired(u.expiresAt))) {
        return false;
      }
      if (!term) return true;
      return (
        u.displayName.toLowerCase().includes(term) ||
        u.email.toLowerCase().includes(term) ||
        u.compedNote.toLowerCase().includes(term)
      );
    });
  }, [users, userSearch, userFilter]);

  const resolveGiftExpiresAt = (): string => {
    if (giftDuration === 'lifetime') return '';
    if (giftDuration === '30d') return addDaysISO(30);
    if (giftDuration === '90d') return addDaysISO(90);
    if (giftDuration === '365d') return addDaysISO(365);
    return giftCustomDate;
  };

  const handleGrantByEmail = async (e: FormEvent) => {
    e.preventDefault();
    setGiftError(null);
    const cleaned = giftEmail.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleaned)) {
      setGiftError('Digite um e-mail Google válido (ex.: nome@gmail.com).');
      return;
    }
    setGiftBusy(true);
    try {
      await createCompedInvite(cleaned, giftNote, resolveGiftExpiresAt());
      setGiftEmail('');
      setGiftNote('Brinde VIP sem custo');
      setGiftDuration('lifetime');
      setGiftCustomDate('');
      onNotify(`Brinde aprovado para ${cleaned}! O acesso Pro já está liberado.`);
    } catch (err: unknown) {
      setGiftError(err instanceof Error ? err.message : 'Não foi possível aprovar este brinde.');
    } finally {
      setGiftBusy(false);
    }
  };

  const handleQuickGiftUser = async (target: UserProfileRecord) => {
    setBusyUid(target.uid);
    try {
      await grantCompedToUser(target, 'Brinde aprovado no painel admin', '');
      onNotify(`Brinde VIP vitalício liberado para ${target.displayName}.`);
    } finally {
      setBusyUid(null);
    }
  };

  const handleQuickActivatePaid = async (
    target: UserProfileRecord,
    cycle: 'monthly' | 'annual',
  ) => {
    setBusyUid(target.uid);
    try {
      await activatePaidUser(target, cycle, '');
      onNotify(
        `Plano Pro ${cycle === 'annual' ? 'Anual' : 'Mensal'} ativado para ${target.displayName}.`,
      );
    } finally {
      setBusyUid(null);
    }
  };

  const handleQuickRevoke = async (target: UserProfileRecord) => {
    setBusyUid(target.uid);
    try {
      await revokeUserAccess(target);
      onNotify(`${target.displayName} voltou para o Plano Gratuito.`);
    } finally {
      setBusyUid(null);
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const mPrice = Number.parseFloat(monthlyPrice.replace(',', '.'));
      const aPrice = Number.parseFloat(annualPrice.replace(',', '.'));
      const txLim = Number.parseInt(freeTxLimit, 10);
      const scanLim = Number.parseInt(freeScanLimit, 10);

      await saveBillingSettings({
        monthlyPrice: Number.isFinite(mPrice) && mPrice >= 0 ? mPrice : 19.9,
        annualPrice: Number.isFinite(aPrice) && aPrice >= 0 ? aPrice : 179,
        pixKey,
        pixBeneficiary,
        supportContact,
        freeTxLimit: Number.isFinite(txLim) && txLim >= 1 ? txLim : 30,
        freeScanLimit: Number.isFinite(scanLim) && scanLim >= 0 ? scanLim : 3,
      });
      onNotify('Configurações de planos e cobrança salvas.');
    } finally {
      setSavingSettings(false);
    }
  };

  const pendingRequests = requests.filter((r) => r.status === 'pending');
  const resolvedRequests = requests.filter((r) => r.status !== 'pending');

  return (
    <div className="space-y-6">
      {/* Header strip */}
      <section className="rounded-[18px] border border-[#d6e2ed] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.06em] text-[#1e73b8]">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Painel Administrativo
            </p>
            <h2 className="mt-1 text-[22px] font-extrabold tracking-[-0.02em] text-[#172a3a]">
              Controle de assinaturas, usuários e brindes
            </h2>
            <p className="mt-0.5 text-[13px] text-[#55697b]">
              Aprove acessos gratuitos como brinde, confirme pagamentos Pix e ajuste os preços dos
              planos em tempo real.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onPreviewLanding && (
              <button
                type="button"
                onClick={onPreviewLanding}
                className="inline-flex items-center gap-1.5 rounded-[9px] border border-[#d6e2ed] bg-white px-3 py-2 text-[12px] font-semibold text-[#172a3a] hover:bg-[#f4f8fc]"
              >
                <ExternalLink className="h-3.5 w-3.5 text-[#1e73b8]" aria-hidden="true" />
                Ver página de divulgação
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const shareUrl = `${window.location.origin}/?pagina=divulgacao`;
                void navigator.clipboard
                  ?.writeText(shareUrl)
                  .then(() => onNotify('Link da página de divulgação copiado!'))
                  .catch(() => onNotify(shareUrl));
              }}
              className="inline-flex items-center gap-1.5 rounded-[9px] border border-[#b8dcf6] bg-[#eff6fd] px-3 py-2 text-[12px] font-semibold text-[#165b94] hover:bg-[#e6f3fc]"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              Copiar link de divulgação
            </button>
          </div>
        </div>

        {/* 4 architectural KPI blocks */}
        <div className="mt-5 grid grid-cols-2 gap-4 border-t border-[#edf3f8] pt-5 lg:grid-cols-4">
          <div>
            <p className="text-[12px] font-medium text-[#55697b]">Usuários cadastrados</p>
            <p className="mt-1 font-mono text-[26px] font-bold tabular-nums text-[#172a3a]">
              {stats.totalUsers}
            </p>
          </div>
          <div>
            <p className="text-[12px] font-medium text-[#55697b]">Assinantes pagos</p>
            <p className="mt-1 font-mono text-[26px] font-bold tabular-nums text-[#1e73b8]">
              {stats.paidCount}
            </p>
            <p className="text-[11px] font-mono tabular-nums text-[#55697b]">
              MRR est. {formatBRL(stats.estimatedMrr)}
            </p>
          </div>
          <div>
            <p className="text-[12px] font-medium text-[#55697b]">Brindes VIP ativos</p>
            <p className="mt-1 font-mono text-[26px] font-bold tabular-nums text-[#165b94]">
              {stats.compedCount}
            </p>
          </div>
          <div>
            <p className="text-[12px] font-medium text-[#55697b]">Pedidos pendentes</p>
            <p
              className={`mt-1 font-mono text-[26px] font-bold tabular-nums ${
                stats.pendingCount > 0 ? 'text-[#a65b25]' : 'text-[#172a3a]'
              }`}
            >
              {stats.pendingCount}
            </p>
          </div>
        </div>
      </section>

      {/* Admin navigation tabs */}
      <div className="flex flex-wrap items-center gap-6 border-b border-[#e1eaf2]">
        {(
          [
            { id: 'gifts', label: 'Brindes (Acesso Grátis)', icon: Gift },
            { id: 'users', label: `Usuários (${users.length})`, icon: Users },
            {
              id: 'requests',
              label:
                stats.pendingCount > 0
                  ? `Pedidos (${stats.pendingCount} pendentes)`
                  : 'Pedidos de assinatura',
              icon: Check,
            },
            { id: 'settings', label: 'Preços e Pix', icon: Settings },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 border-b-2 pb-3 text-[14px] whitespace-nowrap transition-colors ${
                active
                  ? 'border-[#52a8ea] font-bold text-[#172a3a]'
                  : 'border-transparent font-medium text-[#55697b] hover:text-[#172a3a]'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {item.label}
            </button>
          );
        })}
      </div>

      {loading && (
        <div className="rounded-[12px] border border-[#d6e2ed] bg-white px-4 py-3 text-[13px] text-[#55697b]">
          Carregando dados do painel...
        </div>
      )}

      {/* TAB 1: Complimentary Gifts (Brindes) */}
      {tab === 'gifts' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[380px_minmax(0,1fr)] lg:items-start">
          {/* Grant gift form */}
          <section className="rounded-[18px] border border-[#e1eaf2] bg-white p-5 sm:p-6">
            <h3 className="text-[17px] font-bold tracking-[-0.02em] text-[#172a3a]">
              Aprovar pessoa como brinde
            </h3>
            <p className="mt-1 text-[13px] text-[#55697b]">
              Informe o e-mail Google da pessoa. Assim que ela entrar no Tudo em Dia (ou agora mesmo,
              se já tiver conta), o Plano Pro completo será liberado sem cobrança.
            </p>

            <form onSubmit={(e) => void handleGrantByEmail(e)} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="gift-email"
                  className="mb-1 block text-[12px] font-semibold text-[#425668]"
                >
                  E-mail Google do convidado
                </label>
                <input
                  id="gift-email"
                  type="email"
                  required
                  value={giftEmail}
                  onChange={(e) => setGiftEmail(e.target.value)}
                  placeholder="pessoa@gmail.com"
                  className="w-full rounded-[10px] border border-[#d6e2ed] px-3.5 py-2.5 text-[14px] text-[#172a3a] focus:border-[#52a8ea] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="gift-note"
                  className="mb-1 block text-[12px] font-semibold text-[#425668]"
                >
                  Observação do brinde
                </label>
                <input
                  id="gift-note"
                  type="text"
                  maxLength={160}
                  value={giftNote}
                  onChange={(e) => setGiftNote(e.target.value)}
                  placeholder="Ex.: Brinde amigo, Família, Cortesia VIP"
                  className="w-full rounded-[10px] border border-[#d6e2ed] px-3.5 py-2.5 text-[14px] text-[#172a3a] focus:border-[#52a8ea] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="gift-duration"
                  className="mb-1 block text-[12px] font-semibold text-[#425668]"
                >
                  Validade do brinde
                </label>
                <select
                  id="gift-duration"
                  value={giftDuration}
                  onChange={(e) =>
                    setGiftDuration(
                      e.target.value as 'lifetime' | '30d' | '90d' | '365d' | 'custom',
                    )
                  }
                  className="w-full rounded-[10px] border border-[#d6e2ed] bg-white px-3.5 py-2.5 text-[14px] text-[#172a3a] focus:border-[#52a8ea] focus:outline-none"
                >
                  <option value="lifetime">Vitalício (nunca expira)</option>
                  <option value="30d">30 dias de cortesia</option>
                  <option value="90d">90 dias de cortesia</option>
                  <option value="365d">1 ano de cortesia</option>
                  <option value="custom">Escolher data final</option>
                </select>
              </div>

              {giftDuration === 'custom' && (
                <div>
                  <label
                    htmlFor="gift-custom-date"
                    className="mb-1 block text-[12px] font-semibold text-[#425668]"
                  >
                    Válido até
                  </label>
                  <input
                    id="gift-custom-date"
                    type="date"
                    required
                    value={giftCustomDate}
                    onChange={(e) => setGiftCustomDate(e.target.value)}
                    className="w-full rounded-[10px] border border-[#d6e2ed] px-3.5 py-2.5 text-[14px] tabular-nums text-[#172a3a] focus:border-[#52a8ea] focus:outline-none"
                  />
                </div>
              )}

              {giftError && (
                <p
                  role="alert"
                  className="rounded-[10px] border border-[#efd2cf] bg-[#fdf0ef] px-3 py-2 text-[12px] font-medium text-[#a7433d]"
                >
                  {giftError}
                </p>
              )}

              <button
                type="submit"
                disabled={giftBusy}
                className="flex w-full items-center justify-center gap-2 rounded-[10px] bg-[#52a8ea] px-4 py-2.5 text-[14px] font-semibold text-white transition-colors hover:bg-[#3791d6] disabled:opacity-60"
              >
                <Gift className="h-4 w-4" aria-hidden="true" />
                {giftBusy ? 'Liberando acesso...' : 'Aprovar como brinde'}
              </button>
            </form>
          </section>

          {/* Active & past gift invites */}
          <section className="rounded-[18px] border border-[#e1eaf2] bg-white p-5 sm:p-6">
            <h3 className="text-[17px] font-bold tracking-[-0.02em] text-[#172a3a]">
              Pessoas aprovadas como brinde ({invites.length})
            </h3>
            <p className="mt-0.5 text-[13px] text-[#55697b]">
              Você pode pausar ou remover qualquer acesso de brinde a qualquer momento.
            </p>

            {invites.length === 0 ? (
              <div className="mt-5 rounded-[12px] bg-[#f8fbfe] px-5 py-10 text-center">
                <p className="text-[14px] font-semibold text-[#172a3a]">
                  Nenhum brinde liberado ainda
                </p>
                <p className="mt-1 text-[13px] text-[#55697b]">
                  Use o formulário ao lado para liberar acesso Pro gratuito para qualquer e-mail.
                </p>
              </div>
            ) : (
              <div className="mt-4 divide-y divide-[#edf3f8]">
                {invites.map((inv) => {
                  const expired = isDateExpired(inv.expiresAt);
                  const matchedUser = users.find(
                    (u) => u.email.toLowerCase() === inv.email.toLowerCase(),
                  );
                  return (
                    <div
                      key={inv.id}
                      className="flex flex-col gap-3 py-3.5 first:pt-1 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-bold text-[#172a3a]">
                          {inv.email}
                        </p>
                        <p className="mt-0.5 text-[12px] text-[#55697b]">
                          {inv.note || 'Brinde VIP'} ·{' '}
                          {inv.expiresAt
                            ? `Válido até ${formatDateShort(inv.expiresAt)}`
                            : 'Vitalício'}
                          {matchedUser ? ` · Conta ativa (${matchedUser.displayName})` : ' · Aguardando primeiro login'}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <span
                          className={`text-[12px] font-semibold ${
                            !inv.active
                              ? 'text-[#7a8e9f]'
                              : expired
                                ? 'text-[#a7433d]'
                                : 'text-[#1e73b8]'
                          }`}
                        >
                          {!inv.active ? 'Pausado' : expired ? 'Expirado' : 'Ativo'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            void toggleCompedInvite(inv, !inv.active).then(() =>
                              onNotify(
                                inv.active
                                  ? `Brinde pausado para ${inv.email}.`
                                  : `Brinde reativado para ${inv.email}.`,
                              ),
                            );
                          }}
                          className="rounded-[8px] border border-[#d6e2ed] px-2.5 py-1 text-[12px] font-semibold text-[#172a3a] hover:bg-[#f4f8fc]"
                        >
                          {inv.active ? 'Pausar' : 'Reativar'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void deleteCompedInvite(inv).then(() =>
                              onNotify(`Brinde removido para ${inv.email}.`),
                            );
                          }}
                          aria-label={`Remover brinde de ${inv.email}`}
                          className="flex h-7 w-7 items-center justify-center rounded-[8px] text-[#7a8e9f] hover:bg-[#fdf0ef] hover:text-[#a7433d]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: Users Directory */}
      {tab === 'users' && (
        <section className="rounded-[18px] border border-[#e1eaf2] bg-white p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7a8e9f]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Buscar por nome ou e-mail..."
                className="w-full rounded-[10px] border border-[#d6e2ed] py-2 pl-9 pr-3 text-[13px] text-[#172a3a] focus:border-[#52a8ea] focus:outline-none"
              />
            </div>

            <div className="inline-flex items-center gap-1 rounded-[10px] bg-[#e8f0f7] p-1">
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'free', label: 'Gratuito' },
                  { id: 'active', label: 'Pro Pago' },
                  { id: 'comped', label: 'Brinde' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setUserFilter(f.id)}
                  className={`rounded-[7px] px-3 py-1 text-[12px] font-semibold transition-colors ${
                    userFilter === f.id
                      ? 'bg-white text-[#172a3a] shadow-[0_1px_2px_rgba(23,42,58,0.08)]'
                      : 'text-[#55697b] hover:text-[#172a3a]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredUsers.length === 0 ? (
            <p className="mt-6 py-8 text-center text-[13px] text-[#55697b]">
              Nenhum usuário encontrado com esse filtro.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-[#edf3f8]">
              {filteredUsers.map((u) => {
                const isSelfAdmin = u.email.toLowerCase() === PRIMARY_ADMIN_EMAIL;
                const expired = isDateExpired(u.expiresAt);
                const statusText = isSelfAdmin
                  ? 'Administrador'
                  : u.accessStatus === 'comped' && !expired
                    ? 'Brinde VIP'
                    : u.accessStatus === 'active' && u.plan === 'pro' && !expired
                      ? `Pro ${u.billingCycle === 'annual' ? 'Anual' : 'Mensal'}`
                      : 'Gratuito';

                return (
                  <div
                    key={u.uid}
                    className="flex flex-col gap-3 py-4 first:pt-2 last:pb-0 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-[14px] font-bold text-[#172a3a]">
                          {u.displayName}
                        </p>
                        <span
                          className={`text-[12px] font-semibold ${
                            isSelfAdmin || statusText.startsWith('Pro') || statusText === 'Brinde VIP'
                              ? 'text-[#1e73b8]'
                              : 'text-[#55697b]'
                          }`}
                        >
                          · {statusText}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[12px] text-[#55697b]">
                        {u.email || u.uid}
                        {u.expiresAt ? ` · Até ${formatDateShort(u.expiresAt)}` : ''}
                        {u.compedNote ? ` · ${u.compedNote}` : ''}
                      </p>
                    </div>

                    {!isSelfAdmin && (
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {u.accessStatus !== 'comped' && (
                          <button
                            type="button"
                            disabled={busyUid === u.uid}
                            onClick={() => void handleQuickGiftUser(u)}
                            className="inline-flex items-center gap-1 rounded-[8px] border border-[#b8dcf6] bg-[#eff6fd] px-3 py-1.5 text-[12px] font-semibold text-[#165b94] hover:bg-[#e6f3fc] disabled:opacity-50"
                          >
                            <Gift className="h-3.5 w-3.5" aria-hidden="true" />
                            Aprovar Brinde
                          </button>
                        )}
                        {u.accessStatus !== 'active' && (
                          <button
                            type="button"
                            disabled={busyUid === u.uid}
                            onClick={() => void handleQuickActivatePaid(u, 'monthly')}
                            className="rounded-[8px] border border-[#d6e2ed] bg-white px-3 py-1.5 text-[12px] font-semibold text-[#172a3a] hover:bg-[#f4f8fc] disabled:opacity-50"
                          >
                            Ativar Pro (30d)
                          </button>
                        )}
                        {(u.plan === 'pro' || u.accessStatus === 'comped') && (
                          <button
                            type="button"
                            disabled={busyUid === u.uid}
                            onClick={() => void handleQuickRevoke(u)}
                            className="rounded-[8px] px-2.5 py-1.5 text-[12px] font-semibold text-[#a7433d] hover:bg-[#fdf0ef] disabled:opacity-50"
                          >
                            Voltar p/ Grátis
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: Subscription Payment Requests */}
      {tab === 'requests' && (
        <div className="space-y-6">
          <section className="rounded-[18px] border border-[#e1eaf2] bg-white p-5 sm:p-6">
            <h3 className="text-[17px] font-bold tracking-[-0.02em] text-[#172a3a]">
              Pedidos aguardando aprovação ({pendingRequests.length})
            </h3>
            {pendingRequests.length === 0 ? (
              <p className="mt-4 py-6 text-center text-[13px] text-[#55697b]">
                Nenhum pedido pendente no momento.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-[#edf3f8]">
                {pendingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-col gap-3 py-4 first:pt-1 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="text-[14px] font-bold text-[#172a3a]">
                        {req.userName}{' '}
                        <span className="font-normal text-[#55697b]">({req.userEmail})</span>
                      </p>
                      <p className="mt-0.5 text-[13px] text-[#172a3a]">
                        Pro {req.planCycle === 'annual' ? 'Anual' : 'Mensal'} ·{' '}
                        <span className="font-mono font-semibold tabular-nums">
                          {formatBRL(req.amount)}
                        </span>{' '}
                        via {req.paymentMethod === 'stripe' ? 'Stripe' : 'Pix'}
                      </p>
                      {req.payerNote && (
                        <p className="mt-1 text-[12px] text-[#55697b]">
                          Nota do cliente: “{req.payerNote}”
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          void approveSubscriptionRequest(req).then(() =>
                            onNotify(`Assinatura Pro aprovada para ${req.userName}!`),
                          );
                        }}
                        className="inline-flex items-center gap-1.5 rounded-[9px] bg-[#52a8ea] px-3.5 py-2 text-[12px] font-semibold text-white hover:bg-[#3791d6]"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Aprovar assinatura
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void rejectSubscriptionRequest(req).then(() =>
                            onNotify(`Solicitação de ${req.userName} recusada.`),
                          );
                        }}
                        className="inline-flex items-center gap-1 rounded-[9px] border border-[#efd2cf] bg-[#fdf0ef] px-3 py-2 text-[12px] font-semibold text-[#a7433d] hover:bg-[#f9e1df]"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        Recusar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {resolvedRequests.length > 0 && (
            <section className="rounded-[18px] border border-[#e1eaf2] bg-white p-5 sm:p-6">
              <h3 className="text-[16px] font-bold tracking-[-0.02em] text-[#172a3a]">
                Histórico de pedidos ({resolvedRequests.length})
              </h3>
              <div className="mt-3 divide-y divide-[#edf3f8]">
                {resolvedRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-3 text-[13px]"
                  >
                    <div>
                      <span className="font-semibold text-[#172a3a]">{req.userName}</span>{' '}
                      <span className="text-[#55697b]">
                        · Pro {req.planCycle === 'annual' ? 'Anual' : 'Mensal'} (
                        {formatBRL(req.amount)})
                      </span>
                    </div>
                    <span
                      className={`font-semibold ${
                        req.status === 'approved' ? 'text-[#1e73b8]' : 'text-[#a7433d]'
                      }`}
                    >
                      {req.status === 'approved' ? 'Aprovada' : 'Recusada'}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 4: Pricing, Pix & Quotas Settings */}
      {tab === 'settings' && (
        <section className="rounded-[18px] border border-[#e1eaf2] bg-white p-5 sm:p-6">
          <h3 className="text-[17px] font-bold tracking-[-0.02em] text-[#172a3a]">
            Configurações de planos, Pix e limites
          </h3>
          <p className="mt-1 text-[13px] text-[#55697b]">
            Esses valores aparecem automaticamente na página de Planos para todos os usuários.
          </p>

          <form onSubmit={(e) => void handleSaveSettings(e)} className="mt-5 max-w-2xl space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="cfg-monthly"
                  className="mb-1 block text-[12px] font-semibold text-[#425668]"
                >
                  Preço Mensal (R$)
                </label>
                <input
                  id="cfg-monthly"
                  type="text"
                  inputMode="decimal"
                  value={monthlyPrice}
                  onChange={(e) => setMonthlyPrice(e.target.value)}
                  className="w-full rounded-[10px] border border-[#d6e2ed] px-3.5 py-2.5 font-mono text-[14px] tabular-nums text-[#172a3a] focus:border-[#52a8ea] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="cfg-annual"
                  className="mb-1 block text-[12px] font-semibold text-[#425668]"
                >
                  Preço Anual (R$)
                </label>
                <input
                  id="cfg-annual"
                  type="text"
                  inputMode="decimal"
                  value={annualPrice}
                  onChange={(e) => setAnnualPrice(e.target.value)}
                  className="w-full rounded-[10px] border border-[#d6e2ed] px-3.5 py-2.5 font-mono text-[14px] tabular-nums text-[#172a3a] focus:border-[#52a8ea] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="cfg-pix-key"
                  className="mb-1 block text-[12px] font-semibold text-[#425668]"
                >
                  Sua chave Pix para recebimento
                </label>
                <input
                  id="cfg-pix-key"
                  type="text"
                  maxLength={120}
                  value={pixKey}
                  onChange={(e) => setPixKey(e.target.value)}
                  placeholder="CPF, e-mail, telefone ou chave aleatória"
                  className="w-full rounded-[10px] border border-[#d6e2ed] px-3.5 py-2.5 text-[14px] text-[#172a3a] focus:border-[#52a8ea] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="cfg-pix-name"
                  className="mb-1 block text-[12px] font-semibold text-[#425668]"
                >
                  Nome do beneficiário Pix
                </label>
                <input
                  id="cfg-pix-name"
                  type="text"
                  maxLength={100}
                  value={pixBeneficiary}
                  onChange={(e) => setPixBeneficiary(e.target.value)}
                  className="w-full rounded-[10px] border border-[#d6e2ed] px-3.5 py-2.5 text-[14px] text-[#172a3a] focus:border-[#52a8ea] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="cfg-support"
                  className="mb-1 block text-[12px] font-semibold text-[#425668]"
                >
                  Contato de suporte
                </label>
                <input
                  id="cfg-support"
                  type="text"
                  maxLength={120}
                  value={supportContact}
                  onChange={(e) => setSupportContact(e.target.value)}
                  placeholder="WhatsApp ou e-mail"
                  className="w-full rounded-[10px] border border-[#d6e2ed] px-3.5 py-2.5 text-[14px] text-[#172a3a] focus:border-[#52a8ea] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="cfg-tx-limit"
                  className="mb-1 block text-[12px] font-semibold text-[#425668]"
                >
                  Lançamentos grátis / mês
                </label>
                <input
                  id="cfg-tx-limit"
                  type="number"
                  min={1}
                  max={10000}
                  value={freeTxLimit}
                  onChange={(e) => setFreeTxLimit(e.target.value)}
                  className="w-full rounded-[10px] border border-[#d6e2ed] px-3.5 py-2.5 font-mono text-[14px] tabular-nums text-[#172a3a] focus:border-[#52a8ea] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="cfg-scan-limit"
                  className="mb-1 block text-[12px] font-semibold text-[#425668]"
                >
                  Fotos de conta grátis / mês
                </label>
                <input
                  id="cfg-scan-limit"
                  type="number"
                  min={0}
                  max={1000}
                  value={freeScanLimit}
                  onChange={(e) => setFreeScanLimit(e.target.value)}
                  className="w-full rounded-[10px] border border-[#d6e2ed] px-3.5 py-2.5 font-mono text-[14px] tabular-nums text-[#172a3a] focus:border-[#52a8ea] focus:outline-none"
                />
              </div>
            </div>

            <div className="rounded-[12px] bg-[#f4f8fc] px-4 py-3 text-[12px] text-[#425668]">
              <p className="font-semibold text-[#172a3a]">
                Cartão de crédito automático (Stripe):{' '}
                <span className={stripeConfigured ? 'text-[#1e73b8]' : 'text-[#55697b]'}>
                  {stripeConfigured ? 'Ativo no servidor' : 'Não configurado (opcional)'}
                </span>
              </p>
              <p className="mt-1">
                {stripeConfigured
                  ? 'A cobrança recorrente por cartão está pronta na página de Planos.'
                  : 'Se quiser cobrar também por cartão automático, adicione STRIPE_SECRET_KEY nas variáveis de ambiente do servidor (Hostinger ou AI Studio). Enquanto isso, o pagamento por Pix já funciona imediatamente.'}
              </p>
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="rounded-[10px] bg-[#52a8ea] px-5 py-2.5 text-[14px] font-semibold text-white transition-colors hover:bg-[#3791d6] disabled:opacity-60"
            >
              {savingSettings ? 'Salvando...' : 'Salvar configurações'}
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
