import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CategoryBudget,
  EXPENSE_CATEGORIES,
  ExpenseCategoryId,
  Transaction,
} from '../../types/finance';
import { formatBRL, formatBRLCompact, formatPercent } from '../../utils/format';

interface BudgetComparisonChartProps {
  transactions: Transaction[];
  budgets: CategoryBudget[];
  selectedMonth: string;
  includePending: boolean;
  onOpenBudgets?: () => void;
}

interface BudgetRow {
  category: ExpenseCategoryId;
  label: string;
  spent: number;
  limit: number;
  usagePct: number;
  statusText: 'No limite' | 'Atenção' | 'Acima do limite';
  barColor: string;
}

export function BudgetComparisonChart({
  transactions,
  budgets,
  selectedMonth,
  includePending,
  onOpenBudgets,
}: BudgetComparisonChartProps) {
  const rows = useMemo<BudgetRow[]>(() => {
    const expenses = transactions.filter(
      (t) =>
        t.type === 'expense' &&
        t.date.startsWith(selectedMonth) &&
        (includePending || t.status === 'paid'),
    );

    const spentMap = new Map<ExpenseCategoryId, number>();
    for (const tx of expenses) {
      const cat = tx.category as ExpenseCategoryId;
      spentMap.set(cat, (spentMap.get(cat) ?? 0) + tx.amount);
    }

    return budgets
      .filter((b) => b.limit > 0)
      .map((b) => {
        const spent = Math.round((spentMap.get(b.category) ?? 0) * 100) / 100;
        const usagePct = b.limit > 0 ? (spent / b.limit) * 100 : 0;
        const statusText: BudgetRow['statusText'] =
          usagePct > 100 ? 'Acima do limite' : usagePct >= 80 ? 'Atenção' : 'No limite';
        const barColor =
          usagePct > 100 ? '#a7433d' : usagePct >= 80 ? '#a65b25' : '#52a8ea';
        return {
          category: b.category,
          label: EXPENSE_CATEGORIES[b.category]?.label ?? b.category,
          spent,
          limit: b.limit,
          usagePct,
          statusText,
          barColor,
        };
      })
      .sort((a, b) => b.usagePct - a.usagePct);
  }, [transactions, budgets, selectedMonth, includePending]);

  const overCount = rows.filter((r) => r.usagePct > 100).length;
  const warningCount = rows.filter((r) => r.usagePct >= 80 && r.usagePct <= 100).length;

  return (
    <section className="rounded-[18px] border border-[#e1eaf2] bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-bold tracking-[-0.02em] text-[#172a3a]">
            Orçamento vs. gasto por categoria
          </h2>
          <p className="mt-0.5 text-[13px] text-[#55697b]">
            {rows.length === 0
              ? 'Defina seus próprios limites mensais quando quiser acompanhar seu orçamento'
              : overCount > 0
                ? `${overCount} ${overCount === 1 ? 'categoria acima' : 'categorias acima'} do planejado neste mês`
                : warningCount > 0
                  ? `${warningCount} ${warningCount === 1 ? 'categoria próxima' : 'categorias próximas'} do limite mensal`
                  : 'Todas as categorias estão dentro do limite planejado'}
          </p>
        </div>

        {onOpenBudgets && (
          <button
            type="button"
            onClick={onOpenBudgets}
            className="text-[13px] font-semibold text-[#1e73b8] underline-offset-4 hover:text-[#165b94] hover:underline whitespace-nowrap shrink-0"
          >
            {rows.length === 0 ? 'Definir limites' : 'Ajustar limites'}
          </button>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="mt-5 rounded-[12px] bg-[#f8fbfe] px-5 py-10 text-center">
          <p className="text-[14px] font-semibold text-[#172a3a]">
            Nenhum limite mensal definido ainda
          </p>
          <p className="mt-1 text-[13px] text-[#55697b]">
            Quando você configurar limites na aba Metas e limites, o comparativo aparecerá aqui.
          </p>
        </div>
      ) : (
        <>
          {/* Inline legend */}
          <div className="mt-3.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-[12px] text-[#55697b]">
            <span className="inline-flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-[3px] bg-[#d6e2ed]" aria-hidden="true" />
              Limite planejado
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-[3px] bg-[#52a8ea]" aria-hidden="true" />
              No limite
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-[3px] bg-[#a65b25]" aria-hidden="true" />
              Atenção (80%+)
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-[3px] bg-[#a7433d]" aria-hidden="true" />
              Acima do limite
            </span>
          </div>

          <div className="mt-4 h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={rows}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 6, bottom: 4 }}
                barGap={3}
              >
            <CartesianGrid strokeDasharray="3 3" stroke="#edf3f8" horizontal={false} />
            <XAxis
              type="number"
              axisLine={false}
              tickLine={false}
              tick={{ fill: '#55697b', fontSize: 11 }}
              tickFormatter={(v) => formatBRLCompact(Number(v))}
            />
            <YAxis
              type="category"
              dataKey="label"
              axisLine={false}
              tickLine={false}
              tick={{ fill: '#172a3a', fontSize: 12, fontWeight: 500 }}
              width={92}
            />
            <Tooltip
              cursor={{ fill: '#eff6fd' }}
              content={({ active, payload }) => {
                if (!active || !payload || !payload.length) return null;
                const r = payload[0].payload as BudgetRow;
                const diff = r.limit - r.spent;
                return (
                  <div className="rounded-[12px] border border-[#d6e2ed] bg-white px-3.5 py-2.5 text-[12px] shadow-[0_10px_28px_rgba(23,42,58,0.12)]">
                    <div className="flex items-center justify-between gap-5">
                      <span className="font-bold text-[#172a3a]">{r.label}</span>
                      <span
                        className="font-semibold"
                        style={{ color: r.barColor === '#52a8ea' ? '#1e73b8' : r.barColor }}
                      >
                        {r.statusText} · {formatPercent(r.usagePct)}
                      </span>
                    </div>
                    <div className="mt-2 space-y-1">
                      <div className="flex justify-between gap-6">
                        <span className="text-[#55697b]">Gasto no mês</span>
                        <span className="font-mono font-semibold tabular-nums text-[#172a3a]">
                          {formatBRL(r.spent)}
                        </span>
                      </div>
                      <div className="flex justify-between gap-6">
                        <span className="text-[#55697b]">Limite planejado</span>
                        <span className="font-mono font-medium tabular-nums text-[#55697b]">
                          {formatBRL(r.limit)}
                        </span>
                      </div>
                      <div className="border-t border-[#edf3f8] pt-1 flex justify-between gap-6">
                        <span className="text-[#55697b]">
                          {diff >= 0 ? 'Disponível' : 'Excedente'}
                        </span>
                        <span
                          className={`font-mono font-semibold tabular-nums ${
                            diff >= 0 ? 'text-[#165b94]' : 'text-[#a7433d]'
                          }`}
                        >
                          {formatBRL(Math.abs(diff))}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              }}
            />
            <Bar
              dataKey="limit"
              name="Limite"
              fill="#d6e2ed"
              radius={[0, 4, 4, 0]}
              barSize={9}
            />
            <Bar
              dataKey="spent"
              name="Gasto"
              radius={[0, 4, 4, 0]}
              barSize={9}
            >
              {rows.map((row) => (
                <Cell key={row.category} fill={row.barColor} />
              ))}
            </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </section>
  );
}
