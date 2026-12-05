import { Check, Download, Pencil, Search, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  ALL_CATEGORIES,
  CategoryId,
  EXPENSE_CATEGORY_LIST,
  INCOME_CATEGORY_LIST,
  PAYMENT_METHOD_LABELS,
  Transaction,
} from '../types/finance';
import {
  exportTransactionsCSV,
  formatBRL,
  formatDateShort,
  formatMonthLong,
} from '../utils/format';

interface TransactionsViewProps {
  transactions: Transaction[];
  selectedMonth: string;
  initialCategoryFilter: CategoryId | 'all';
  onClearCategoryFilter: () => void;
  onToggleStatus: (id: string) => void;
  onEdit: (tx: Transaction) => void;
  onDelete: (id: string) => void;
  onOpenNew: () => void;
}

type TypeFilter = 'all' | 'expense' | 'income' | 'pending';

export function TransactionsView({
  transactions,
  selectedMonth,
  initialCategoryFilter,
  onClearCategoryFilter,
  onToggleStatus,
  onEdit,
  onDelete,
  onOpenNew,
}: TransactionsViewProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<CategoryId | 'all'>(initialCategoryFilter);
  const [scopeAllMonths, setScopeAllMonths] = useState(false);

  // Sync if user clicked a category from the donut chart
  const effectiveCategory = initialCategoryFilter !== 'all' ? initialCategoryFilter : categoryFilter;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions
      .filter((t) => (scopeAllMonths ? true : t.date.startsWith(selectedMonth)))
      .filter((t) => {
        if (typeFilter === 'expense') return t.type === 'expense';
        if (typeFilter === 'income') return t.type === 'income';
        if (typeFilter === 'pending') return t.status === 'pending';
        return true;
      })
      .filter((t) => (effectiveCategory === 'all' ? true : t.category === effectiveCategory))
      .filter((t) => {
        if (!q) return true;
        const catLabel = ALL_CATEGORIES[t.category]?.label.toLowerCase() ?? '';
        const methodLabel = PAYMENT_METHOD_LABELS[t.paymentMethod].toLowerCase();
        return (
          t.title.toLowerCase().includes(q) ||
          catLabel.includes(q) ||
          methodLabel.includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [transactions, selectedMonth, scopeAllMonths, typeFilter, effectiveCategory, search]);

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const t of filtered) {
      if (t.type === 'income') income += t.amount;
      else expense += t.amount;
    }
    return { income, expense, net: income - expense };
  }, [filtered]);

  return (
    <section className="rounded-[18px] border border-[#e1eaf2] bg-white">
      <div className="flex flex-col gap-4 border-b border-[#edf3f8] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <h2 className="text-[18px] font-bold tracking-[-0.02em] text-[#172a3a]">
            Lançamentos financeiros
          </h2>
          <p className="mt-0.5 text-[13px] text-[#55697b]">
            {scopeAllMonths
              ? `Histórico completo · ${filtered.length} ${filtered.length === 1 ? 'registro' : 'registros'}`
              : `${formatMonthLong(selectedMonth)} · ${filtered.length} ${filtered.length === 1 ? 'registro' : 'registros'}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setScopeAllMonths((v) => !v)}
            className="rounded-[9px] border border-[#d6e2ed] bg-white px-3 py-2 text-[12px] font-semibold text-[#172a3a] transition-colors hover:bg-[#f4f8fc] whitespace-nowrap"
          >
            {scopeAllMonths ? 'Ver apenas o mês' : 'Ver todos os meses'}
          </button>
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() =>
              exportTransactionsCSV(
                filtered,
                `tudo-em-dia-${scopeAllMonths ? 'completo' : selectedMonth}.csv`,
              )
            }
            className="inline-flex items-center gap-1.5 rounded-[9px] border border-[#d6e2ed] bg-white px-3 py-2 text-[12px] font-semibold text-[#172a3a] transition-colors hover:bg-[#f4f8fc] disabled:opacity-45 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Exportar CSV
          </button>
        </div>
      </div>

      {/* Filters toolbar */}
      <div className="flex flex-col gap-3 border-b border-[#edf3f8] px-5 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div
          className="inline-flex items-center gap-1 overflow-x-auto rounded-[10px] bg-[#edf3f8] p-1"
          role="tablist"
          aria-label="Filtrar lançamentos por tipo"
        >
          {(
            [
              ['all', 'Tudo'],
              ['expense', 'Despesas'],
              ['income', 'Receitas'],
              ['pending', 'Pendentes'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={typeFilter === id}
              onClick={() => setTypeFilter(id)}
              className={`rounded-[7px] px-3 py-1.5 text-[12px] font-semibold whitespace-nowrap transition-colors ${
                typeFilter === id
                  ? 'bg-white text-[#172a3a] shadow-[0_1px_2px_rgba(23,42,58,0.08)]'
                  : 'text-[#55697b] hover:text-[#172a3a]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:w-56">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7a8e9f]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar descrição ou forma..."
              aria-label="Buscar lançamentos"
              className="w-full rounded-[10px] border border-[#d6e2ed] bg-white py-2 pl-9 pr-3 text-[13px] text-[#172a3a] placeholder:text-[#8fa2b2] focus:border-[#52a8ea] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label="Filtrar por categoria"
              value={effectiveCategory}
              onChange={(e) => {
                const val = e.target.value as CategoryId | 'all';
                setCategoryFilter(val);
                if (initialCategoryFilter !== 'all') onClearCategoryFilter();
              }}
              className="rounded-[10px] border border-[#d6e2ed] bg-white px-3 py-2 text-[13px] text-[#172a3a] focus:border-[#52a8ea] focus:outline-none"
            >
              <option value="all">Todas as categorias</option>
              <optgroup label="Despesas">
                {EXPENSE_CATEGORY_LIST.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Receitas">
                {INCOME_CATEGORY_LIST.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </optgroup>
            </select>

            {effectiveCategory !== 'all' && (
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('all');
                  onClearCategoryFilter();
                }}
                aria-label="Limpar filtro de categoria"
                className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-[#d6e2ed] text-[#55697b] hover:bg-[#f4f8fc] hover:text-[#172a3a]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Filtered subtotal strip */}
      {filtered.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-b border-[#edf3f8] bg-[#f8fbfe] px-5 py-2.5 text-[12px] text-[#55697b] sm:px-6">
          <span>
            Entradas:{' '}
            <strong className="font-mono font-semibold tabular-nums text-[#165b94]">
              {formatBRL(totals.income)}
            </strong>
          </span>
          <span>
            Saídas:{' '}
            <strong className="font-mono font-semibold tabular-nums text-[#a7433d]">
              {formatBRL(totals.expense)}
            </strong>
          </span>
          <span>
            Resultado filtrado:{' '}
            <strong
              className={`font-mono font-semibold tabular-nums ${
                totals.net >= 0 ? 'text-[#172a3a]' : 'text-[#a7433d]'
              }`}
            >
              {totals.net >= 0 ? '+' : '-'}
              {formatBRL(Math.abs(totals.net))}
            </strong>
          </span>
        </div>
      )}

      {/* Rows */}
      {filtered.length === 0 ? (
        <div className="px-6 py-14 text-center">
          <p className="text-[15px] font-semibold text-[#172a3a]">
            Nenhum lançamento encontrado
          </p>
          <p className="mx-auto mt-1 max-w-sm text-[13px] text-[#55697b]">
            Ajuste os filtros acima ou registre uma nova entrada ou despesa para acompanhar seu mês.
          </p>
          <button
            type="button"
            onClick={onOpenNew}
            className="mt-4 rounded-[10px] bg-[#52a8ea] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#3791d6]"
          >
            Novo lançamento
          </button>
        </div>
      ) : (
        <div className="divide-y divide-[#edf3f8]">
          {filtered.map((tx) => {
            const cat = ALL_CATEGORIES[tx.category];
            const isIncome = tx.type === 'income';
            const isPending = tx.status === 'pending';

            return (
              <div
                key={tx.id}
                className="flex flex-col gap-2 px-5 py-3.5 transition-colors hover:bg-[#f8fbfe] sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <button
                    type="button"
                    onClick={() => onToggleStatus(tx.id)}
                    title={isPending ? 'Marcar como concluído' : 'Marcar como pendente'}
                    aria-label={
                      isPending
                        ? `Marcar ${tx.title} como concluído`
                        : `Marcar ${tx.title} como pendente`
                    }
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border transition-colors ${
                      !isPending
                        ? 'border-[#52a8ea] bg-[#e6f3fc] text-[#165b94]'
                        : 'border-[#c8d7e5] bg-white text-transparent hover:border-[#52a8ea] hover:text-[#1e73b8]'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                  </button>

                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-semibold text-[#172a3a]">
                      {tx.title}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[12px] text-[#55697b]">
                      <span>{cat?.label ?? tx.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatDateShort(tx.date)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{PAYMENT_METHOD_LABELS[tx.paymentMethod]}</span>
                      {tx.recurring && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Fixo</span>
                        </>
                      )}
                      {isPending && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-[#a65b25]">Pendente</span>
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 pl-10 sm:justify-end sm:pl-0">
                  <span
                    className={`font-mono text-[14px] font-semibold tabular-nums whitespace-nowrap ${
                      isIncome ? 'text-[#165b94]' : 'text-[#172a3a]'
                    }`}
                  >
                    {isIncome ? '+' : '-'}
                    {formatBRL(tx.amount)}
                  </span>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onEdit(tx)}
                      aria-label={`Editar ${tx.title}`}
                      className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[#687c8e] transition-colors hover:bg-[#e6f3fc] hover:text-[#172a3a]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(tx.id)}
                      aria-label={`Excluir ${tx.title}`}
                      className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[#687c8e] transition-colors hover:bg-[#fdf0ef] hover:text-[#a7433d]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
