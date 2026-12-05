import { useMemo, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import {
  CategoryMeta,
  ExpenseCategoryId,
  Transaction,
  resolveCategoryMeta,
} from '../../types/finance';
import { formatBRL, formatPercent } from '../../utils/format';

interface CategoryDonutChartProps {
  transactions: Transaction[];
  categoryMap: Record<string, CategoryMeta>;
  selectedMonth: string;
  includePending: boolean;
  onSelectCategory?: (category: ExpenseCategoryId) => void;
}

interface SliceItem {
  id: ExpenseCategoryId;
  label: string;
  color: string;
  value: number;
  percent: number;
  count: number;
}

export function CategoryDonutChart({
  transactions,
  categoryMap,
  selectedMonth,
  includePending,
  onSelectCategory,
}: CategoryDonutChartProps) {
  const [hoveredId, setHoveredId] = useState<ExpenseCategoryId | null>(null);

  const { slices, totalExpense } = useMemo(() => {
    const expenses = transactions.filter(
      (t) =>
        t.type === 'expense' &&
        t.date.startsWith(selectedMonth) &&
        (includePending || t.status === 'paid'),
    );

    const map = new Map<ExpenseCategoryId, { sum: number; count: number }>();
    for (const tx of expenses) {
      const cat = tx.category as ExpenseCategoryId;
      const cur = map.get(cat) ?? { sum: 0, count: 0 };
      cur.sum += tx.amount;
      cur.count += 1;
      map.set(cat, cur);
    }

    const total = Array.from(map.values()).reduce((acc, v) => acc + v.sum, 0);

    const items: SliceItem[] = Array.from(map.entries())
      .map(([catId, info]) => {
        const meta = resolveCategoryMeta(catId, categoryMap, 'expense');
        return {
          id: catId,
          label: meta.label,
          color: meta.color,
          value: Math.round(info.sum * 100) / 100,
          percent: total > 0 ? (info.sum / total) * 100 : 0,
          count: info.count,
        };
      })
      .sort((a, b) => b.value - a.value);

    return { slices: items, totalExpense: total };
  }, [transactions, categoryMap, selectedMonth, includePending]);

  const activeSlice = slices.find((s) => s.id === hoveredId) ?? null;

  return (
    <section className="rounded-[18px] border border-[#e4ebe4] bg-white p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-[17px] font-bold tracking-[-0.02em] text-[#20352d]">
            Para onde vai seu dinheiro
          </h2>
          <p className="mt-0.5 text-[13px] text-[#5a6b62]">
            {slices.length > 0
              ? `Maior peso em ${slices[0].label} (${formatPercent(slices[0].percent)} do total)`
              : 'Distribuição das suas despesas por categoria'}
          </p>
        </div>
      </div>

      {slices.length === 0 ? (
        <div className="mt-5 flex h-[240px] flex-col items-center justify-center rounded-[12px] bg-[#f8faf7] px-6 text-center">
          <p className="text-[14px] font-semibold text-[#20352d]">
            Nenhuma despesa registrada neste mês
          </p>
          <p className="mt-1 max-w-xs text-[13px] text-[#5a6b62]">
            Quando você lançar gastos, o gráfico mostrará automaticamente o peso de cada categoria.
          </p>
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 items-center gap-6 md:grid-cols-[210px_minmax(0,1fr)]">
          {/* Donut with centered dynamic readout */}
          <div className="relative mx-auto h-[210px] w-[210px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={slices}
                  dataKey="value"
                  nameKey="label"
                  cx="50%"
                  cy="50%"
                  innerRadius={64}
                  outerRadius={94}
                  paddingAngle={2}
                  stroke="#ffffff"
                  strokeWidth={2}
                  onMouseEnter={(_, idx) => setHoveredId(slices[idx]?.id ?? null)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={(_, idx) => {
                    const item = slices[idx];
                    if (item?.id && onSelectCategory) {
                      onSelectCategory(item.id);
                    }
                  }}
                  style={{ cursor: onSelectCategory ? 'pointer' : 'default' }}
                >
                  {slices.map((s) => (
                    <Cell
                      key={s.id}
                      fill={s.color}
                      opacity={hoveredId && hoveredId !== s.id ? 0.35 : 1}
                    />
                  ))}
                </Pie>
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || !payload.length) return null;
                    const s = payload[0].payload as SliceItem;
                    return (
                      <div className="rounded-[10px] border border-[#dce4dc] bg-white px-3 py-2 text-[12px] shadow-[0_8px_22px_rgba(32,53,45,0.12)]">
                        <p className="font-bold text-[#20352d]">{s.label}</p>
                        <p className="mt-0.5 font-mono font-semibold tabular-nums text-[#20352d]">
                          {formatBRL(s.value)}{' '}
                          <span className="font-sans font-normal text-[#5a6b62]">
                            · {formatPercent(s.percent)}
                          </span>
                        </p>
                      </div>
                    );
                  }}
                />
              </PieChart>
            </ResponsiveContainer>

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
              <span className="text-[11px] font-medium text-[#5a6b62]">
                {activeSlice ? activeSlice.label : 'Total gasto'}
              </span>
              <span className="mt-0.5 font-mono text-[15px] font-bold tracking-tight tabular-nums text-[#20352d]">
                {formatBRL(activeSlice ? activeSlice.value : totalExpense)}
              </span>
              {activeSlice && (
                <span className="mt-0.5 text-[11px] font-semibold tabular-nums text-[#2d7255]">
                  {formatPercent(activeSlice.percent)}
                </span>
              )}
            </div>
          </div>

          {/* Interactive category breakdown list */}
          <div className="space-y-2.5">
            {slices.map((slice) => {
              const isDimmed = hoveredId !== null && hoveredId !== slice.id;
              return (
                <button
                  key={slice.id}
                  type="button"
                  onMouseEnter={() => setHoveredId(slice.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={() => onSelectCategory?.(slice.id)}
                  className={`group block w-full rounded-[10px] px-2.5 py-1.5 text-left transition-colors ${
                    hoveredId === slice.id ? 'bg-[#f2f8f4]' : 'hover:bg-[#f8faf7]'
                  } ${isDimmed ? 'opacity-55' : 'opacity-100'}`}
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                        style={{ backgroundColor: slice.color }}
                        aria-hidden="true"
                      />
                      <span className="truncate text-[13px] font-semibold text-[#20352d]">
                        {slice.label}
                      </span>
                      <span className="text-[12px] text-[#5a6b62] tabular-nums">
                        · {formatPercent(slice.percent)}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono text-[13px] font-semibold tabular-nums text-[#20352d]">
                      {formatBRL(slice.value)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#eff3ef]">
                    <div
                      className="h-full rounded-full transition-all duration-200"
                      style={{
                        width: `${Math.max(2, Math.min(100, slice.percent))}%`,
                        backgroundColor: slice.color,
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
