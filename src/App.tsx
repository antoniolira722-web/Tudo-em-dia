import { Camera, Check, ChevronLeft, ChevronRight, Cloud, LogIn, Plus } from 'lucide-react';
import { ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import { AccountPanel } from './components/AccountPanel';
import { AdminPanelView } from './components/AdminPanelView';
import { BillScannerModal } from './components/BillScannerModal';
import { BillsView } from './components/BillsView';
import { BudgetsGoalsView } from './components/BudgetsGoalsView';
import { BudgetComparisonChart } from './components/charts/BudgetComparisonChart';
import { CashFlowChart } from './components/charts/CashFlowChart';
import { CategoryDonutChart } from './components/charts/CategoryDonutChart';
import { CategoryManagerModal } from './components/CategoryManagerModal';
import { LandingPage } from './components/LandingPage';
import { OfflineBanner } from './components/OfflineBanner';
import { PlansView } from './components/PlansView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SummaryStrip } from './components/SummaryStrip';
import { TransactionForm } from './components/TransactionForm';
import { TransactionModal } from './components/TransactionModal';
import { TransactionsView } from './components/TransactionsView';
import { useAuth } from './hooks/useAuth';
import { useFinanceStore } from './hooks/useFinanceStore';
import {
  AppView,
  CategoryId,
  DEFAULT_CATEGORY_IDS,
  ExpenseCategoryId,
  FinanceState,
  Transaction,
  TransactionStatus,
  TransactionType,
  resolveCategoryMeta,
} from './types/finance';
import {
  formatBRL,
  formatMonthLong,
  formatTodayHeader,
  getCurrentMonthKey,
  getDaysFromToday,
  getRelativeDueLabel,
  shiftMonthKey,
} from './utils/format';

export default function App() {
  const {
    user,
    access,
    billingSettings,
    authReady,
    profileReady,
    signingIn,
    authError,
    signInWithGoogle,
    signOutUser,
  } = useAuth();

  const {
    state,
    expenseCategories,
    incomeCategories,
    categoryMap,
    customizedDefaultIds,
    isCloudMode,
    cloudLoading,
    syncError,
    hasLocalData,
    addCategory,
    updateCategory,
    deleteCategory,
    addTransaction,
    addTransactionsBatch,
    updateTransaction,
    toggleTransactionStatus,
    deleteTransaction,
    updateBudgetLimit,
    addGoal,
    contributeGoal,
    deleteGoal,
    clearAllData,
    syncLocalToCloud,
    importState,
  } = useFinanceStore({
    userId: user?.uid ?? null,
    cloudReady: authReady && profileReady,
  });

  const currentMonth = getCurrentMonthKey();
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonth);
  const [view, setView] = useState<AppView>('overview');
  const [includePending, setIncludePending] = useState<boolean>(true);
  const [categoryJump, setCategoryJump] = useState<CategoryId | 'all'>('all');
  const [guestMode, setGuestMode] = useState<boolean>(false);
  const [showLandingPreview, setShowLandingPreview] = useState<boolean>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('pagina') === 'divulgacao';
    } catch {
      return false;
    }
  });

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [categoryModalType, setCategoryModalType] = useState<TransactionType>('expense');
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [modalDefaults, setModalDefaults] = useState<{
    type: TransactionType;
    status: TransactionStatus;
  }>({ type: 'expense', status: 'paid' });

  const openCategoryManager = (type: TransactionType = 'expense') => {
    setCategoryModalType(type);
    setCategoryModalOpen(true);
  };

  // Inline confirmation for clearing data (no window.confirm)
  const [confirmClear, setConfirmClear] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const showFeedback = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  // Monthly scan counter for Free tier quota
  const scanCountStorageKey = `tudo-em-dia-scans-${currentMonth}`;
  const [monthScanCount, setMonthScanCount] = useState<number>(() => {
    try {
      const raw = Number.parseInt(localStorage.getItem(`tudo-em-dia-scans-${currentMonth}`) ?? '0', 10);
      return Number.isFinite(raw) && raw > 0 ? raw : 0;
    } catch {
      return 0;
    }
  });

  const incrementScanCount = () => {
    setMonthScanCount((prev) => {
      const next = prev + 1;
      try {
        localStorage.setItem(scanCountStorageKey, String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  // Detect return from Stripe Checkout (?checkout=success&session_id=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const checkoutState = params.get('checkout');
    const sessionId = params.get('session_id');
    if (!checkoutState) return;

    window.history.replaceState({}, document.title, window.location.pathname);

    if (checkoutState === 'canceled') {
      setView('plans');
      showFeedback('Checkout cancelado. Você pode assinar quando quiser.');
      return;
    }

    if (checkoutState === 'success' && sessionId) {
      setView('plans');
      fetch('/api/billing/verify-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { paid?: boolean } | null) => {
          if (data?.paid) {
            showFeedback('Pagamento confirmado! Sua assinatura Pro está sendo ativada.');
          } else {
            showFeedback('Pagamento recebido. Aguardando confirmação da assinatura.');
          }
        })
        .catch(() => {
          showFeedback('Retorno do pagamento recebido.');
        });
    }
  }, []);

  const currentMonthTxCount = useMemo(
    () => state.transactions.filter((t) => t.date.startsWith(currentMonth)).length,
    [state.transactions, currentMonth],
  );

  const canCreateTransaction = (): boolean => {
    if (access.isPro) return true;
    if (currentMonthTxCount >= billingSettings.freeTxLimit) {
      showFeedback(
        `Limite de ${billingSettings.freeTxLimit} lançamentos/mês do plano gratuito atingido. Conheça o Plano Pro.`,
      );
      setView('plans');
      return false;
    }
    return true;
  };

  const openScannerSafely = () => {
    if (!access.isPro && monthScanCount >= billingSettings.freeScanLimit) {
      showFeedback(
        `Você atingiu o limite de ${billingSettings.freeScanLimit} fotos de contas/mês do plano gratuito. Conheça o Plano Pro.`,
      );
      setView('plans');
      return;
    }
    setScannerOpen(true);
  };

  const openNewModal = (
    type: TransactionType = 'expense',
    status: TransactionStatus = 'paid',
  ) => {
    if (!canCreateTransaction()) return;
    setEditingTx(null);
    setModalDefaults({ type, status });
    setModalOpen(true);
  };

  const openEditModal = (tx: Transaction) => {
    setEditingTx(tx);
    setModalOpen(true);
  };

  const handleSaveModal = (
    data: Omit<Transaction, 'id'>,
    extraInstallments?: Omit<Transaction, 'id'>[],
  ) => {
    if (editingTx) {
      updateTransaction(editingTx.id, data);
      showFeedback('Lançamento atualizado.');
    } else {
      if (!canCreateTransaction()) return;
      if (extraInstallments && extraInstallments.length > 0) {
        addTransactionsBatch([data, ...extraInstallments]);
        const totalCount = 1 + extraInstallments.length;
        showFeedback(
          `"${data.title.replace(/\s*\(1\/\d+\)$/, '')}" lançada em ${totalCount} parcelas.`,
        );
      } else {
        addTransaction(data);
        showFeedback('Lançamento adicionado.');
      }
    }
  };

  const handleCategoryDrilldown = (cat: ExpenseCategoryId) => {
    setCategoryJump(cat);
    setView('transactions');
  };

  const handleExportJSON = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tudo-em-dia-backup-${selectedMonth}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showFeedback('Backup JSON exportado.');
  };

  const handleImportJSON = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as FinanceState;
        if (parsed && Array.isArray(parsed.transactions)) {
          void importState(parsed).then(() => {
            showFeedback('Backup restaurado com sucesso.');
          });
        } else {
          showFeedback('Arquivo JSON inválido.');
        }
      } catch {
        showFeedback('Não foi possível ler o arquivo selecionado.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Monthly aggregates
  const summary = useMemo(() => {
    const prevMonth = shiftMonthKey(selectedMonth, -1);

    const monthTxs = state.transactions.filter(
      (t) => t.date.startsWith(selectedMonth) && (includePending || t.status === 'paid'),
    );
    const prevTxs = state.transactions.filter(
      (t) => t.date.startsWith(prevMonth) && (includePending || t.status === 'paid'),
    );

    const incomeTxs = monthTxs.filter((t) => t.type === 'income');
    const income = incomeTxs.reduce((acc, t) => acc + t.amount, 0);
    const expense = monthTxs
      .filter((t) => t.type === 'expense')
      .reduce((acc, t) => acc + t.amount, 0);

    const prevBalance =
      prevTxs.length > 0
        ? prevTxs.reduce((acc, t) => acc + (t.type === 'income' ? t.amount : -t.amount), 0)
        : null;

    const pendingBills = state.transactions
      .filter((t) => t.type === 'expense' && t.status === 'pending')
      .sort((a, b) => a.date.localeCompare(b.date));

    const overdueCount = pendingBills.filter((b) => getDaysFromToday(b.date) < 0).length;
    const pendingBillsAmount = pendingBills.reduce((acc, b) => acc + b.amount, 0);

    return {
      income,
      expense,
      prevBalance,
      incomeCount: incomeTxs.length,
      pendingBills,
      pendingBillsCount: pendingBills.length,
      pendingBillsAmount,
      overdueCount,
    };
  }, [state.transactions, selectedMonth, includePending]);

  const navItems: Array<{ id: AppView; label: string }> = [
    { id: 'overview', label: 'Visão geral' },
    { id: 'transactions', label: 'Lançamentos' },
    { id: 'bills', label: 'Contas a pagar' },
    { id: 'budgets', label: 'Metas e limites' },
    { id: 'plans', label: 'Planos' },
    ...(access.isAdmin ? [{ id: 'admin' as AppView, label: 'Admin' }] : []),
  ];

  const renderQuickAddCard = (extraClassName: string) => (
    <section
      className={`rounded-[18px] border border-[#e4ebe4] bg-white p-5 ${extraClassName}`}
    >
      <div className="mb-4">
        <h2 className="text-[16px] font-bold tracking-[-0.02em] text-[#20352d]">
          Lançamento rápido
        </h2>
        <p className="mt-0.5 text-[12px] text-[#5a6b62]">
          Fotografe uma conta ou preencha em segundos.
        </p>
      </div>

      <button
        type="button"
        onClick={openScannerSafely}
        className="mb-4 flex w-full items-center justify-center gap-2 rounded-[10px] border border-[#cde0d3] bg-[#f2f8f4] px-3.5 py-2.5 text-[13px] font-semibold text-[#205840] transition-colors hover:bg-[#e8f2eb]"
      >
        <Camera className="h-4 w-4" aria-hidden="true" />
        Tirar foto da conta
      </button>

      <TransactionForm
        compact
        expenseCategories={expenseCategories}
        incomeCategories={incomeCategories}
        onManageCategories={openCategoryManager}
        onSubmit={(data, extraInstallments) => {
          if (!canCreateTransaction()) return;
          if (extraInstallments && extraInstallments.length > 0) {
            addTransactionsBatch([data, ...extraInstallments]);
            const totalCount = 1 + extraInstallments.length;
            showFeedback(
              `"${data.title.replace(/\s*\(1\/\d+\)$/, '')}" lançada em ${totalCount} parcelas.`,
            );
          } else {
            addTransaction(data);
            showFeedback('Lançamento registrado e gráficos atualizados.');
          }
        }}
      />
    </section>
  );

  if (!authReady) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#f5f7f3] text-[14px] font-medium text-[#5a6b62]">
        <img
          src="/assets/aistudio/image_d09b9079.png"
          alt="Logo Tudo em Dia"
          referrerPolicy="no-referrer"
          className="h-28 w-28 object-contain mix-blend-multiply"
        />
        <span>Carregando Tudo em Dia...</span>
      </div>
    );
  }

  if ((!user && !guestMode) || showLandingPreview) {
    return (
      <>
        <OfflineBanner />
        <LandingPage
          isSignedIn={Boolean(user)}
          signingIn={signingIn}
          authError={authError}
          billingSettings={billingSettings}
          onSignInWithGoogle={() => {
            setShowLandingPreview(false);
            void signInWithGoogle();
          }}
          onContinueLocal={() => {
            setShowLandingPreview(false);
            setGuestMode(true);
          }}
          onEnterApp={() => {
            setShowLandingPreview(false);
            if (window.location.search.includes('pagina=divulgacao')) {
              window.history.replaceState({}, document.title, window.location.pathname);
            }
          }}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#f5f7f3] text-[#20352d]">
      <OfflineBanner />

      {/* Top Bar: strict 3-zone contract */}
      <header className="border-b border-[#e4ebe4] bg-[#f5f7f3]">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-8 px-4 py-4 sm:px-8">
          {/* Zone 1: Brand mark */}
          <button
            type="button"
            onClick={() => setView('overview')}
            className="flex shrink-0 items-center gap-2.5 text-left whitespace-nowrap"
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
          </button>

          {/* Zone 2: Concise single-line nav links */}
          <nav
            aria-label="Navegação principal"
            className="hidden items-center gap-6 md:flex"
          >
            {navItems.map((item) => {
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id !== 'transactions') setCategoryJump('all');
                    setView(item.id);
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`border-b-2 py-1 text-[14px] whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'border-[#2d7255] font-semibold text-[#20352d]'
                      : 'border-transparent font-medium text-[#5a6b62] hover:border-[#d5dfd6] hover:text-[#20352d]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary CTA */}
          <button
            type="button"
            onClick={() => openNewModal('expense', 'paid')}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-[10px] bg-[#2d7255] px-4 py-2 text-[13px] font-semibold text-white whitespace-nowrap transition-colors hover:bg-[#205840]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Novo lançamento
          </button>
        </div>

        {/* Mobile navigation row (non-sticky) */}
        <nav
          aria-label="Navegação móvel"
          className="flex items-center gap-5 overflow-x-auto border-t border-[#e9efe9] px-4 py-2.5 md:hidden"
        >
          {navItems.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id !== 'transactions') setCategoryJump('all');
                  setView(item.id);
                }}
                aria-current={active ? 'page' : undefined}
                className={`border-b-2 pb-1 text-[13px] whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'border-[#2d7255] font-semibold text-[#20352d]'
                    : 'border-transparent font-medium text-[#5a6b62]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-[1200px] px-4 pb-16 pt-5 sm:px-8 sm:pt-9">
        {/* Transient action confirmation or sync alert */}
        {(feedback || syncError) && (
          <div
            role="status"
            aria-live="polite"
            className={`mb-5 flex items-center justify-between rounded-[12px] border px-4 py-2.5 text-[13px] font-medium ${
              syncError
                ? 'border-[#efd2cf] bg-[#fdf0ef] text-[#a7433d]'
                : 'border-[#cde0d3] bg-[#e8f2eb] text-[#205840]'
            }`}
          >
            <span>{syncError ?? feedback}</span>
            {feedback && (
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="text-[12px] font-semibold hover:underline"
              >
                Fechar
              </button>
            )}
          </div>
        )}

        {/* Mobile-first Quick Add & Bill Photo card at the top of the app */}
        {view === 'overview' && renderQuickAddCard('mb-6 lg:hidden')}

        {/* Welcome + Period Controls (hidden on Plans and Admin views for clean focus) */}
        {view !== 'plans' && view !== 'admin' && (
          <div className="mb-7 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px]">
                <span className="font-semibold text-[#2d7255]">{formatTodayHeader()}</span>
                <span aria-hidden="true" className="text-[#8d9c94]">
                  ·
                </span>
                {user ? (
                  <span className="inline-flex items-center gap-1 font-medium text-[#4c5e54]">
                    <Cloud className="h-3.5 w-3.5 text-[#2d7255]" aria-hidden="true" />
                    {isCloudMode ? 'Sincronizado na nuvem' : 'Conectando...'}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void signInWithGoogle()}
                    className="inline-flex items-center gap-1 font-semibold text-[#2d7255] hover:underline"
                  >
                    <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                    Entrar para sincronizar na nuvem
                  </button>
                )}
              </div>
              <h1 className="mt-1 text-[28px] font-extrabold leading-[1.15] tracking-[-0.03em] text-[#20352d] sm:text-[34px]">
                Suas finanças, tudo em dia.
              </h1>
              <p className="mt-1.5 text-[15px] text-[#5a6b62]">
                Veja para onde vai seu dinheiro, acompanhe vencimentos e planeje o mês com calma.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {view !== 'overview' && <PWAInstallButton />}
              {/* Month selector */}
              <div className="inline-flex items-center rounded-[10px] border border-[#dce4dc] bg-white p-1">
                <button
                  type="button"
                  onClick={() => setSelectedMonth((m) => shiftMonthKey(m, -1))}
                  aria-label="Mês anterior"
                  className="flex h-8 w-8 items-center justify-center rounded-[7px] text-[#5a6b62] transition-colors hover:bg-[#eff3ef] hover:text-[#20352d]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="min-w-[138px] px-2 text-center text-[13px] font-bold text-[#20352d] whitespace-nowrap">
                  {formatMonthLong(selectedMonth)}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedMonth((m) => shiftMonthKey(m, 1))}
                  aria-label="Próximo mês"
                  className="flex h-8 w-8 items-center justify-center rounded-[7px] text-[#5a6b62] transition-colors hover:bg-[#eff3ef] hover:text-[#20352d]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              {selectedMonth !== currentMonth && (
                <button
                  type="button"
                  onClick={() => setSelectedMonth(currentMonth)}
                  className="text-[13px] font-semibold text-[#2d7255] hover:text-[#205840] hover:underline whitespace-nowrap"
                >
                  Mês atual
                </button>
              )}

              {/* Realized vs Projected toggle */}
              <div
                className="inline-flex items-center gap-1 rounded-[10px] bg-[#e9efe9] p-1"
                role="group"
                aria-label="Escopo dos cálculos"
              >
                <button
                  type="button"
                  onClick={() => setIncludePending(true)}
                  className={`rounded-[7px] px-3 py-1.5 text-[12px] font-semibold whitespace-nowrap transition-colors ${
                    includePending
                      ? 'bg-white text-[#20352d] shadow-[0_1px_2px_rgba(32,53,45,0.08)]'
                      : 'text-[#5a6b62] hover:text-[#20352d]'
                  }`}
                >
                  Com pendentes
                </button>
                <button
                  type="button"
                  onClick={() => setIncludePending(false)}
                  className={`rounded-[7px] px-3 py-1.5 text-[12px] font-semibold whitespace-nowrap transition-colors ${
                    !includePending
                      ? 'bg-white text-[#20352d] shadow-[0_1px_2px_rgba(32,53,45,0.08)]'
                      : 'text-[#5a6b62] hover:text-[#20352d]'
                  }`}
                >
                  Apenas pagos
                </button>
              </div>
            </div>
          </div>
        )}

        {cloudLoading && (
          <div className="mb-5 rounded-[12px] border border-[#dce4dc] bg-white px-4 py-3 text-[13px] text-[#5a6b62]">
            Carregando seus lançamentos da nuvem...
          </div>
        )}

        {/* Active View */}
        {view === 'overview' && (
          <div className="space-y-6">
            <SummaryStrip
              income={summary.income}
              expense={summary.expense}
              prevBalance={summary.prevBalance}
              incomeCount={summary.incomeCount}
              pendingBillsCount={summary.pendingBillsCount}
              pendingBillsAmount={summary.pendingBillsAmount}
              overdueCount={summary.overdueCount}
              onOpenBills={() => setView('bills')}
            />

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.65fr)_340px] lg:items-start">
              {/* Left primary analytics column */}
              <div className="space-y-6">
                <CashFlowChart
                  transactions={state.transactions}
                  selectedMonth={selectedMonth}
                  onSelectMonth={setSelectedMonth}
                  includePending={includePending}
                />

                <CategoryDonutChart
                  transactions={state.transactions}
                  categoryMap={categoryMap}
                  selectedMonth={selectedMonth}
                  includePending={includePending}
                  onSelectCategory={handleCategoryDrilldown}
                />

                <BudgetComparisonChart
                  transactions={state.transactions}
                  budgets={state.budgets}
                  categoryMap={categoryMap}
                  selectedMonth={selectedMonth}
                  includePending={includePending}
                  onOpenBudgets={() => setView('budgets')}
                />
              </div>

              {/* Right sidebar preserving Tudo em Dia quick action, cloud sync & upcoming bills */}
              <aside className="space-y-6">
                <AccountPanel
                  user={user}
                  access={access}
                  authReady={authReady}
                  signingIn={signingIn}
                  authError={authError}
                  isCloudMode={isCloudMode}
                  cloudEmpty={isCloudMode && !cloudLoading && state.transactions.length === 0}
                  hasLocalData={hasLocalData}
                  onSignIn={() => void signInWithGoogle()}
                  onSignOut={() => {
                    void signOutUser().then(() => showFeedback('Você saiu da conta em nuvem.'));
                  }}
                  onSyncLocalToCloud={async () => {
                    const count = await syncLocalToCloud();
                    showFeedback(
                      `${count} ${count === 1 ? 'lançamento enviado' : 'lançamentos enviados'} para sua conta na nuvem.`,
                    );
                  }}
                  onOpenPlans={() => setView('plans')}
                  onOpenAdmin={() => setView('admin')}
                />

                {/* Upcoming Bills compact panel */}
                <section className="rounded-[18px] border border-[#e4ebe4] bg-white p-5">
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="text-[16px] font-bold tracking-[-0.02em] text-[#20352d]">
                      Próximos vencimentos
                    </h2>
                    <button
                      type="button"
                      onClick={() => setView('bills')}
                      className="text-[12px] font-semibold text-[#2d7255] hover:text-[#205840] hover:underline whitespace-nowrap"
                    >
                      Ver agenda
                    </button>
                  </div>

                  {summary.pendingBills.length === 0 ? (
                    <p className="mt-4 py-4 text-center text-[13px] text-[#5a6b62]">
                      Nenhuma conta pendente. Tudo em dia!
                    </p>
                  ) : (
                    <div className="mt-3 divide-y divide-[#eff3ef]">
                      {summary.pendingBills.slice(0, 5).map((bill) => {
                        const due = getRelativeDueLabel(bill.date);
                        return (
                          <div
                            key={bill.id}
                            className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-[13px] font-semibold text-[#20352d]">
                                {bill.title}
                              </p>
                              <p className="mt-0.5 text-[12px] text-[#5a6b62]">
                                <span>{resolveCategoryMeta(bill.category, categoryMap, bill.type).label}</span>
                                <span aria-hidden="true"> · </span>
                                <span
                                  className={
                                    due.tone === 'late'
                                      ? 'font-semibold text-[#a7433d]'
                                      : due.tone === 'soon'
                                        ? 'font-semibold text-[#a65b25]'
                                        : 'text-[#5a6b62]'
                                  }
                                >
                                  {due.label}
                                </span>
                              </p>
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                              <span className="font-mono text-[13px] font-semibold tabular-nums text-[#20352d]">
                                {formatBRL(bill.amount)}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  toggleTransactionStatus(bill.id);
                                  showFeedback(`"${bill.title}" marcada como paga.`);
                                }}
                                title="Marcar como paga"
                                aria-label={`Marcar ${bill.title} como paga`}
                                className="flex h-7 w-7 items-center justify-center rounded-[8px] border border-[#dce4dc] bg-white text-[#2d7255] transition-colors hover:bg-[#e8f2eb]"
                              >
                                <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Quick-add card (desktop sidebar; shown at top on smartphones) */}
                {renderQuickAddCard('hidden lg:block')}

                {/* Privacy & data management tip */}
                <section className="rounded-[16px] bg-[#e8f2eb] px-5 py-4 text-[12px] text-[#4c5e54]">
                  <p className="text-[13px] font-bold text-[#205840]">
                    {isCloudMode ? 'Seus dados na nuvem' : 'Privacidade simples'}
                  </p>
                  <p className="mt-1 leading-relaxed">
                    {isCloudMode
                      ? 'Seus lançamentos ficam protegidos na sua conta e sincronizados em tempo real entre celular e computador.'
                      : 'Sem login, seus dados ficam salvos apenas neste navegador. Entre com Google acima para sincronizar na nuvem.'}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                    <button
                      type="button"
                      onClick={handleExportJSON}
                      className="font-semibold text-[#205840] hover:underline"
                    >
                      Exportar JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="font-semibold text-[#205840] hover:underline"
                    >
                      Importar JSON
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="application/json"
                      onChange={handleImportJSON}
                      className="hidden"
                    />
                    {state.transactions.length > 0 &&
                      (!confirmClear ? (
                        <button
                          type="button"
                          onClick={() => setConfirmClear(true)}
                          className="font-semibold text-[#a7433d] hover:underline"
                        >
                          Limpar tudo
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-2 font-semibold">
                          <button
                            type="button"
                            onClick={() => {
                              void clearAllData().then(() => {
                                setConfirmClear(false);
                                showFeedback('Todos os dados foram limpos.');
                              });
                            }}
                            className="text-[#a7433d] underline"
                          >
                            Confirmar limpeza
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmClear(false)}
                            className="text-[#4c5e54] hover:underline"
                          >
                            Cancelar
                          </button>
                        </span>
                      ))}
                  </div>
                </section>
              </aside>
            </div>
          </div>
        )}

        {view === 'transactions' && (
          <TransactionsView
            transactions={state.transactions}
            expenseCategories={expenseCategories}
            incomeCategories={incomeCategories}
            categoryMap={categoryMap}
            selectedMonth={selectedMonth}
            initialCategoryFilter={categoryJump}
            onClearCategoryFilter={() => setCategoryJump('all')}
            onToggleStatus={(id) => {
              toggleTransactionStatus(id);
              showFeedback('Situação do lançamento atualizada.');
            }}
            onEdit={openEditModal}
            onDelete={(id) => {
              deleteTransaction(id);
              showFeedback('Lançamento excluído.');
            }}
            onOpenNew={() => openNewModal('expense', 'paid')}
            onManageCategories={openCategoryManager}
          />
        )}

        {view === 'bills' && (
          <BillsView
            transactions={state.transactions}
            categoryMap={categoryMap}
            selectedMonth={selectedMonth}
            onTogglePaid={(id) => {
              toggleTransactionStatus(id);
              showFeedback('Status da conta atualizado.');
            }}
            onDelete={(id) => {
              deleteTransaction(id);
              showFeedback('Conta removida.');
            }}
            onAddBillClick={() => openNewModal('expense', 'pending')}
            onScanBillClick={openScannerSafely}
          />
        )}

        {view === 'budgets' && (
          <BudgetsGoalsView
            transactions={state.transactions}
            budgets={state.budgets}
            expenseCategories={expenseCategories}
            goals={state.goals}
            selectedMonth={selectedMonth}
            includePending={includePending}
            onUpdateBudget={(cat, limit) => {
              updateBudgetLimit(cat, limit);
              showFeedback('Limite mensal atualizado.');
            }}
            onManageCategories={openCategoryManager}
            onAddGoal={(goal) => {
              addGoal(goal);
              showFeedback('Nova meta criada.');
            }}
            onContributeGoal={(id, delta) => {
              contributeGoal(id, delta);
              showFeedback(delta > 0 ? 'Aporte registrado na meta.' : 'Valor ajustado na meta.');
            }}
            onDeleteGoal={(id) => {
              deleteGoal(id);
              showFeedback('Meta removida.');
            }}
          />
        )}

        {view === 'plans' && (
          <PlansView
            user={user}
            access={access}
            billingSettings={billingSettings}
            monthTxCount={currentMonthTxCount}
            monthScanCount={monthScanCount}
            onSignIn={() => void signInWithGoogle()}
            onOpenAdmin={() => setView('admin')}
            onNotify={showFeedback}
          />
        )}

        {view === 'admin' && access.isAdmin && (
          <AdminPanelView
            adminEmail={user?.email ?? ''}
            billingSettings={billingSettings}
            onNotify={showFeedback}
            onPreviewLanding={() => setShowLandingPreview(true)}
          />
        )}
      </main>

      <footer className="border-t border-[#e9efe9] py-6 text-center text-[12px] text-[#6d7c73]">
        <span>Tudo em Dia · Controle financeiro pessoal na nuvem e instalável no celular.</span>
        <div className="mt-1 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[#5a6b62]">
          <span>
            Desenvolvido por <strong className="font-semibold text-[#20352d]">Antonio de Lira</strong>
          </span>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => setShowLandingPreview(true)}
            className="font-semibold text-[#2d7255] hover:underline"
          >
            Página de divulgação
          </button>
        </div>
      </footer>

      <TransactionModal
        open={modalOpen}
        editingTransaction={editingTx}
        defaultType={modalDefaults.type}
        defaultStatus={modalDefaults.status}
        expenseCategories={expenseCategories}
        incomeCategories={incomeCategories}
        onManageCategories={openCategoryManager}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveModal}
        onSwitchToScanner={() => {
          setModalOpen(false);
          openScannerSafely();
        }}
      />

      <BillScannerModal
        open={scannerOpen}
        expenseCategories={expenseCategories}
        incomeCategories={incomeCategories}
        categoryMap={categoryMap}
        onManageCategories={openCategoryManager}
        onClose={() => setScannerOpen(false)}
        onAutoRegister={(data, extraInstallments) => {
          incrementScanCount();
          const created =
            extraInstallments && extraInstallments.length > 0
              ? addTransactionsBatch([data, ...extraInstallments])[0]
              : addTransaction(data);
          const txMonth = data.date.slice(0, 7);
          if (txMonth && /^\d{4}-\d{2}$/.test(txMonth)) {
            setSelectedMonth(txMonth);
          }
          const totalCount = 1 + (extraInstallments?.length ?? 0);
          showFeedback(
            totalCount > 1
              ? `"${data.title.replace(/\s*\(1\/\d+\)$/, '')}" registrada em ${totalCount} parcelas pela foto.`
              : `"${created.title}" (${formatBRL(created.amount)}) registrada pela foto.`,
          );
          return created;
        }}
        onUpdateRegistered={(id, patch) => {
          updateTransaction(id, patch);
          showFeedback('Dados da conta atualizados.');
        }}
        onManualConfirm={(data, extraInstallments) => {
          const created =
            extraInstallments && extraInstallments.length > 0
              ? addTransactionsBatch([data, ...extraInstallments])[0]
              : addTransaction(data);
          const txMonth = data.date.slice(0, 7);
          if (txMonth && /^\d{4}-\d{2}$/.test(txMonth)) {
            setSelectedMonth(txMonth);
          }
          const totalCount = 1 + (extraInstallments?.length ?? 0);
          showFeedback(
            totalCount > 1
              ? `"${data.title.replace(/\s*\(1\/\d+\)$/, '')}" registrada em ${totalCount} parcelas.`
              : `"${created.title}" registrada.`,
          );
        }}
      />

      <CategoryManagerModal
        open={categoryModalOpen}
        initialType={categoryModalType}
        expenseCategories={expenseCategories}
        incomeCategories={incomeCategories}
        customizedDefaultIds={customizedDefaultIds}
        onClose={() => setCategoryModalOpen(false)}
        onAddCategory={(input) => {
          const created = addCategory(input);
          showFeedback(`Categoria "${created.label}" adicionada.`);
          return created;
        }}
        onUpdateCategory={(id, patch) => {
          updateCategory(id, patch);
          showFeedback(`Categoria "${patch.label}" atualizada.`);
        }}
        onDeleteCategory={(id) => {
          const isDef = DEFAULT_CATEGORY_IDS.has(id);
          deleteCategory(id);
          showFeedback(isDef ? 'Categoria restaurada para o padrão.' : 'Categoria excluída.');
        }}
      />
    </div>
  );
}
