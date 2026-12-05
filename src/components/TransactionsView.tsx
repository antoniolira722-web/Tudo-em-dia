import { Check, Download, Pencil, Search, Tags, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  CategoryId,
  CategoryMeta,
  PAYMENT_METHOD_LABELS,
  Transaction,
  TransactionType,
  resolveCategoryMeta,
} from '../types/finance';
import {
  exportTransactionsCSV,
  formatBRL,
  formatDateShort,
  formatMonthLong,
} from '../utils/format';

interface TransactionsViewProps {
  transactions: Transaction[];
  expenseCategories: CategoryMeta[];
  incomeCategories: CategoryMeta[];
  categoryMap: Record<string, CategoryMeta>;
  selectedMonth: string;
  initialCategoryFilter: CategoryId | 'all';
  onClearCategoryFilter: () => void;
  onToggleStatus: (id: string) => void;
  onEdit: (tx: Transaction) => void;
  onDelete: (id: string) => void;
  onOpenNew: () => void;
  onManageCategories: (type: TransactionType) => void;
}

type TypeFilter = 'all' | 'expense' | 'income' | 'pending';

export function TransactionsView({
  transactions,
  expenseCategories,
  incomeCategories,
  categoryMap,
  selectedMonth,
  initialCategoryFilter,
  onClearCategoryFilter,
  onToggleStatus,
  onEdit,
  onDelete,
  onOpenNew,
  onManageCategories,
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
        const catLabel = resolveCategoryMeta(t.category, categoryMap, t.type).label.toLowerCase();
        const methodLabel = PAYMENT_METHOD_LABELS[t.paymentMethod].toLowerCase();
        return (
          t.title.toLowerCase().includes(q) ||
          catLabel.includes(q) ||
          methodLabel.includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [transactions, selectedMonth, scopeAllMonths, typeFilter, effectiveCategory, search, categoryMap]);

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
    <section className="rounded-[18px] border border-[#e4ebe4] bg-white">
      <div className="flex flex-col gap-4 border-b border-[#eff3ef] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <h2 className="text-[18px] font-bold tracking-[-0.02em] text-[#20352d]">
            Lançamentos financeiros
          </h2>
          <p className="mt-0.5 text-[13px] text-[#5a6b62]">
            {scopeAllMonths
              ? `Histórico completo · ${filtered.length} ${filtered.length === 1 ? 'registro' : 'registros'}`
              : `${formatMonthLong(selectedMonth)} · ${filtered.length} ${filtered.length === 1 ? 'registro' : 'registros'}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onManageCategories(typeFilter === 'income' ? 'income' : 'expense')}
            className="inline-flex items-center gap-1.5 rounded-[9px] border border-[#dce4dc] bg-white px-3 py-2 text-[12px] font-semibold text-[#20352d] transition-colors hover:bg-[#f5f7f3] whitespace-nowrap"
          >
            <Tags className="h-3.5 w-3.5 text-[#2d7255]" aria-hidden="true" />
            Categorias
          </button>
          <button
            type="button"
            onClick={() => setScopeAllMonths((v) => !v)}
            className="rounded-[9px] border border-[#dce4dc] bg-white px-3 py-2 text-[12px] font-semibold text-[#20352d] transition-colors hover:bg-[#f5f7f3] whitespace-nowrap"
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
                categoryMap,
              )
            }
            className="inline-flex items-center gap-1.5 rounded-[9px] border border-[#dce4dc] bg-white px-3 py-2 text-[12px] font-semibold text-[#20352d] transition-colors hover:bg-[#f5f7f3] disabled:opacity-45 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Exportar CSV
          </button>
        </div>
      </div>

      {/* Filters toolbar */}
      <div className="flex flex-col gap-3 border-b border-[#eff3ef] px-5 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div
          className="inline-flex items-center gap-1 overflow-x-auto rounded-[10px] bg-[#eff3ef] p-1"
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
                  ? 'bg-white text-[#20352d] shadow-[0_1px_2px_rgba(32,53,45,0.08)]'
                  : 'text-[#5a6b62] hover:text-[#20352d]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:w-56">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#839289]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar descrição ou forma..."
              aria-label="Buscar lançamentos"
              className="w-full rounded-[10px] border border-[#dce4dc] bg-white py-2 pl-9 pr-3 text-[13px] text-[#20352d] placeholder:text-[#8d9c94] focus:border-[#2d7255] focus:outline-none"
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
              className="rounded-[10px] border border-[#dce4dc] bg-white px-3 py-2 text-[13px] text-[#20352d] focus:border-[#2d7255] focus:outline-none"
            >
              <option value="all">Todas as categorias</option>
              <optgroup label="Despesas">
                {expenseCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Receitas">
                {incomeCategories.map((c) => (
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
                className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-[#dce4dc] text-[#5a6b62] hover:bg-[#f5f7f3] hover:text-[#20352d]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Filtered subtotal strip */}
      {filtered.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-b border-[#eff3ef] bg-[#f8faf7] px-5 py-2.5 text-[12px] text-[#5a6b62] sm:px-6">
          <span>
            Entradas:{' '}
            <strong className="font-mono font-semibold tabular-nums text-[#205840]">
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
                totals.net >= 0 ? 'text-[#20352d]' : 'text-[#a7433d]'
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
          <p className="text-[15px] font-semibold text-[#20352d]">
            Nenhum lançamento encontrado
          </p>
          <p className="mx-auto mt-1 max-w-sm text-[13px] text-[#5a6b62]">
            Ajuste os filtros acima ou registre uma nova entrada ou despesa para acompanhar seu mês.
          </p>
          <button
            type="button"
            onClick={onOpenNew}
            className="mt-4 rounded-[10px] bg-[#2d7255] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#205840]"
          >
            Novo lançamento
          </button>
        </div>
      ) : (
        <div className="divide-y divide-[#eff3ef]">
          {filtered.map((tx) => {
            const cat = resolveCategoryMeta(tx.category, categoryMap, tx.type);
            const isIncome = tx.type === 'income';
            const isPending = tx.status === 'pending';

            return (
              <div
                key={tx.id}
                className="flex flex-col gap-2 px-5 py-3.5 transition-colors hover:bg-[#f8faf7] sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6"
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
                        ? 'border-[#2d7255] bg-[#e8f2eb] text-[#205840]'
                        : 'border-[#d5dfd6] bg-white text-transparent hover:border-[#2d7255] hover:text-[#2d7255]'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                  </button>

                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-semibold text-[#20352d]">
                      {tx.title}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[12px] text-[#5a6b62]">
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
                      isIncome ? 'text-[#205840]' : 'text-[#20352d]'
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
                      className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[#6d7c73] transition-colors hover:bg-[#e8f2eb] hover:text-[#20352d]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(tx.id)}
                      aria-label={`Excluir ${tx.title}`}
                      className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[#6d7c73] transition-colors hover:bg-[#fdf0ef] hover:text-[#a7433d]"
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
