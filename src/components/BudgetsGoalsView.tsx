import { Plus, Trash2 } from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import {
  CategoryBudget,
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LIST,
  ExpenseCategoryId,
  SavingsGoal,
  Transaction,
} from '../types/finance';
import { formatBRL, formatDateShort, formatPercent, getTodayISO } from '../utils/format';

interface BudgetsGoalsViewProps {
  transactions: Transaction[];
  budgets: CategoryBudget[];
  goals: SavingsGoal[];
  selectedMonth: string;
  includePending: boolean;
  onUpdateBudget: (category: ExpenseCategoryId, limit: number) => void;
  onAddGoal: (goal: Omit<SavingsGoal, 'id'>) => void;
  onContributeGoal: (id: string, delta: number) => void;
  onDeleteGoal: (id: string) => void;
}

export function BudgetsGoalsView({
  transactions,
  budgets,
  goals,
  selectedMonth,
  includePending,
  onUpdateBudget,
  onAddGoal,
  onContributeGoal,
  onDeleteGoal,
}: BudgetsGoalsViewProps) {
  const [editingCat, setEditingCat] = useState<ExpenseCategoryId | null>(null);
  const [editValue, setEditValue] = useState('');

  const [showGoalForm, setShowGoalForm] = useState(false);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalCurrent, setGoalCurrent] = useState('');
  const [goalDate, setGoalDate] = useState(getTodayISO());

  const spentByCategory = useMemo(() => {
    const map = new Map<ExpenseCategoryId, number>();
    for (const tx of transactions) {
      if (
        tx.type === 'expense' &&
        tx.date.startsWith(selectedMonth) &&
        (includePending || tx.status === 'paid')
      ) {
        const cat = tx.category as ExpenseCategoryId;
        map.set(cat, (map.get(cat) ?? 0) + tx.amount);
      }
    }
    return map;
  }, [transactions, selectedMonth, includePending]);

  const budgetRows = useMemo(() => {
    return EXPENSE_CATEGORY_LIST.map((meta) => {
      const cat = meta.id as ExpenseCategoryId;
      const found = budgets.find((b) => b.category === cat);
      const limit = found?.limit ?? 0;
      const spent = spentByCategory.get(cat) ?? 0;
      const pct = limit > 0 ? (spent / limit) * 100 : 0;
      return { cat, label: meta.label, color: meta.color, limit, spent, pct };
    });
  }, [budgets, spentByCategory]);

  const totalBudget = budgetRows.reduce((acc, r) => acc + r.limit, 0);
  const totalSpent = budgetRows.reduce((acc, r) => acc + r.spent, 0);
  const totalPct = totalBudget > 0 ? (totalSpent / totalBudget) * 100 : 0;

  const startEditing = (cat: ExpenseCategoryId, currentLimit: number) => {
    setEditingCat(cat);
    setEditValue(String(currentLimit));
  };

  const commitEdit = (cat: ExpenseCategoryId) => {
    const parsed = Number.parseFloat(editValue.replace(/\./g, '').replace(',', '.'));
    if (Number.isFinite(parsed) && parsed >= 0) {
      onUpdateBudget(cat, Math.round(parsed * 100) / 100);
    }
    setEditingCat(null);
  };

  const handleCreateGoal = (e: FormEvent) => {
    e.preventDefault();
    const t = goalTitle.trim();
    const target = Number.parseFloat(goalTarget.replace(/\./g, '').replace(',', '.'));
    const current = Number.parseFloat((goalCurrent || '0').replace(/\./g, '').replace(',', '.'));
    if (!t || !Number.isFinite(target) || target <= 0) return;

    onAddGoal({
      title: t,
      targetAmount: Math.round(target * 100) / 100,
      currentAmount: Number.isFinite(current) && current > 0 ? Math.round(current * 100) / 100 : 0,
      targetDate: goalDate,
    });
    setGoalTitle('');
    setGoalTarget('');
    setGoalCurrent('');
    setShowGoalForm(false);
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.95fr)] lg:items-start">
      {/* Category monthly limits */}
      <section className="rounded-[18px] border border-[#e1eaf2] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-[18px] font-bold tracking-[-0.02em] text-[#172a3a]">
              Limites mensais por categoria
            </h2>
            <p className="mt-0.5 text-[13px] text-[#55697b]">
              Total planejado:{' '}
              <span className="font-mono font-semibold tabular-nums text-[#172a3a]">
                {formatBRL(totalBudget)}
              </span>{' '}
              · utilizado{' '}
              <span className="font-mono font-semibold tabular-nums text-[#172a3a]">
                {formatPercent(totalPct)}
              </span>
            </p>
          </div>
        </div>

        <div className="mt-5 divide-y divide-[#edf3f8]">
          {budgetRows.map((row) => {
            const isOver = row.limit > 0 && row.spent > row.limit;
            const isWarn = row.limit > 0 && row.pct >= 80 && !isOver;
            const barColor =
              row.limit === 0 ? '#7a8e9f' : isOver ? '#a7433d' : isWarn ? '#a65b25' : '#52a8ea';
            const statusLabel =
              row.limit === 0
                ? 'Sem limite definido'
                : isOver
                  ? 'Acima do limite'
                  : isWarn
                    ? 'Próximo do limite'
                    : 'No limite';

            return (
              <div key={row.cat} className="py-3.5 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-2.5 w-2.5 rounded-[3px]"
                      style={{ backgroundColor: EXPENSE_CATEGORIES[row.cat].color }}
                      aria-hidden="true"
                    />
                    <span className="text-[14px] font-semibold text-[#172a3a]">{row.label}</span>
                    <span
                      className="text-[12px] font-medium"
                      style={{ color: barColor }}
                    >
                      · {statusLabel}
                    </span>
                  </div>

                  {editingCat === row.cat ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        commitEdit(row.cat);
                      }}
                      className="flex items-center gap-1.5"
                    >
                      <input
                        type="text"
                        inputMode="decimal"
                        autoFocus
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        aria-label={`Novo limite para ${row.label}`}
                        className="w-24 rounded-[8px] border border-[#52a8ea] px-2 py-1 font-mono text-[13px] tabular-nums text-[#172a3a] focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="rounded-[8px] bg-[#52a8ea] px-2.5 py-1 text-[12px] font-semibold text-white hover:bg-[#3791d6]"
                      >
                        Salvar
                      </button>
                    </form>
                  ) : (
                    <div className="flex items-center gap-3 text-[13px]">
                      <span className="font-mono tabular-nums text-[#172a3a]">
                        <strong>{formatBRL(row.spent)}</strong>{' '}
                        <span className="text-[#55697b]">/ {formatBRL(row.limit)}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => startEditing(row.cat, row.limit)}
                        className="text-[12px] font-semibold text-[#1e73b8] hover:text-[#165b94] hover:underline"
                      >
                        Editar
                      </button>
                    </div>
                  )}
                </div>

                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#edf3f8]">
                  <div
                    className="h-full rounded-full transition-all duration-200"
                    style={{
                      width: `${Math.min(100, Math.max(row.spent > 0 ? 3 : 0, row.pct))}%`,
                      backgroundColor: barColor,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Savings goals */}
      <section className="rounded-[18px] border border-[#e1eaf2] bg-white p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[18px] font-bold tracking-[-0.02em] text-[#172a3a]">
              Metas de economia
            </h2>
            <p className="mt-0.5 text-[13px] text-[#55697b]">
              Acompanhe quanto falta para cada objetivo pessoal.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowGoalForm((v) => !v)}
            className="inline-flex items-center gap-1 rounded-[9px] bg-[#e6f3fc] px-3 py-1.5 text-[12px] font-semibold text-[#165b94] transition-colors hover:bg-[#52a8ea] hover:text-white whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Nova meta
          </button>
        </div>

        {showGoalForm && (
          <form
            onSubmit={handleCreateGoal}
            className="mt-4 space-y-3 border-b border-[#edf3f8] pb-5"
          >
            <div>
              <label htmlFor="goal-title" className="mb-1 block text-[12px] font-semibold text-[#425668]">
                Nome da meta
              </label>
              <input
                id="goal-title"
                required
                value={goalTitle}
                onChange={(e) => setGoalTitle(e.target.value)}
                placeholder="Ex.: Reserva de emergência"
                className="w-full rounded-[10px] border border-[#d6e2ed] px-3 py-2 text-[13px] text-[#172a3a] focus:border-[#52a8ea] focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="goal-target" className="mb-1 block text-[12px] font-semibold text-[#425668]">
                  Objetivo (R$)
                </label>
                <input
                  id="goal-target"
                  required
                  inputMode="decimal"
                  value={goalTarget}
                  onChange={(e) => setGoalTarget(e.target.value)}
                  placeholder="5000"
                  className="w-full rounded-[10px] border border-[#d6e2ed] px-3 py-2 font-mono text-[13px] tabular-nums text-[#172a3a] focus:border-[#52a8ea] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="goal-current" className="mb-1 block text-[12px] font-semibold text-[#425668]">
                  Já guardado (R$)
                </label>
                <input
                  id="goal-current"
                  inputMode="decimal"
                  value={goalCurrent}
                  onChange={(e) => setGoalCurrent(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-[10px] border border-[#d6e2ed] px-3 py-2 font-mono text-[13px] tabular-nums text-[#172a3a] focus:border-[#52a8ea] focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label htmlFor="goal-date" className="mb-1 block text-[12px] font-semibold text-[#425668]">
                Prazo desejado
              </label>
              <input
                id="goal-date"
                type="date"
                required
                value={goalDate}
                onChange={(e) => setGoalDate(e.target.value)}
                className="w-full rounded-[10px] border border-[#d6e2ed] px-3 py-2 text-[13px] tabular-nums text-[#172a3a] focus:border-[#52a8ea] focus:outline-none"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowGoalForm(false)}
                className="flex-1 rounded-[9px] border border-[#d6e2ed] py-2 text-[13px] font-semibold text-[#55697b]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="flex-1 rounded-[9px] bg-[#52a8ea] py-2 text-[13px] font-semibold text-white hover:bg-[#3791d6]"
              >
                Criar meta
              </button>
            </div>
          </form>
        )}

        {goals.length === 0 ? (
          <div className="mt-6 rounded-[12px] bg-[#f8fbfe] px-5 py-10 text-center">
            <p className="text-[14px] font-semibold text-[#172a3a]">Nenhuma meta criada ainda</p>
            <p className="mt-1 text-[13px] text-[#55697b]">
              Defina um objetivo financeiro para acompanhar sua evolução aos poucos.
            </p>
          </div>
        ) : (
          <div className="mt-5 divide-y divide-[#edf3f8]">
            {goals.map((goal) => {
              const pct = goal.targetAmount > 0 ? (goal.currentAmount / goal.targetAmount) * 100 : 0;
              const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);

              return (
                <div key={goal.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-[14px] font-bold text-[#172a3a]">{goal.title}</h3>
                      <p className="mt-0.5 text-[12px] text-[#55697b]">
                        Prazo: {formatDateShort(goal.targetDate)} ·{' '}
                        {remaining === 0
                          ? 'Meta concluída'
                          : `Faltam ${formatBRL(remaining)}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteGoal(goal.id)}
                      aria-label={`Excluir meta ${goal.title}`}
                      className="flex h-7 w-7 items-center justify-center rounded-[7px] text-[#7a8e9f] hover:bg-[#fdf0ef] hover:text-[#a7433d]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="mt-2.5 flex items-baseline justify-between text-[13px]">
                    <span className="font-mono font-bold tabular-nums text-[#165b94]">
                      {formatBRL(goal.currentAmount)}
                    </span>
                    <span className="font-mono text-[12px] tabular-nums text-[#55697b]">
                      de {formatBRL(goal.targetAmount)} ({formatPercent(Math.min(100, pct))})
                    </span>
                  </div>

                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#edf3f8]">
                    <div
                      className="h-full rounded-full bg-[#52a8ea] transition-all duration-200"
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onContributeGoal(goal.id, 100)}
                      className="rounded-[8px] border border-[#d6e2ed] bg-white px-2.5 py-1 text-[12px] font-semibold tabular-nums text-[#172a3a] transition-colors hover:bg-[#e6f3fc] hover:text-[#165b94]"
                    >
                      + R$ 100
                    </button>
                    <button
                      type="button"
                      onClick={() => onContributeGoal(goal.id, 500)}
                      className="rounded-[8px] border border-[#d6e2ed] bg-white px-2.5 py-1 text-[12px] font-semibold tabular-nums text-[#172a3a] transition-colors hover:bg-[#e6f3fc] hover:text-[#165b94]"
                    >
                      + R$ 500
                    </button>
                    {goal.currentAmount > 0 && (
                      <button
                        type="button"
                        onClick={() => onContributeGoal(goal.id, -100)}
                        className="rounded-[8px] px-2 py-1 text-[12px] font-medium tabular-nums text-[#55697b] hover:text-[#a7433d]"
                      >
                        - R$ 100
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
