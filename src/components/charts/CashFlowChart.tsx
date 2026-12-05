import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Transaction } from '../../types/finance';
import {
  formatBRL,
  formatBRLCompact,
  formatMonthLong,
  formatMonthShort,
  getDaysInMonth,
  getRecentMonthKeys,
} from '../../utils/format';

interface CashFlowChartProps {
  transactions: Transaction[];
  selectedMonth: string;
  onSelectMonth: (monthKey: string) => void;
  includePending: boolean;
}

type ChartMode = '6m' | 'daily';

interface MonthlyPoint {
  monthKey: string;
  label: string;
  fullLabel: string;
  receitas: number;
  despesas: number;
  saldo: number;
  isSelected: boolean;
}

interface DailyPoint {
  day: number;
  label: string;
  acumulado: number;
  entradasDia: number;
  saidasDia: number;
}

export function CashFlowChart({
  transactions,
  selectedMonth,
  onSelectMonth,
  includePending,
}: CashFlowChartProps) {
  const [mode, setMode] = useState<ChartMode>('6m');

  const monthlyData = useMemo<MonthlyPoint[]>(() => {
    const keys = getRecentMonthKeys(selectedMonth, 6);
    return keys.map((mk) => {
      const inMonth = transactions.filter(
        (t) => t.date.startsWith(mk) && (includePending || t.status === 'paid'),
      );
      const receitas = inMonth
        .filter((t) => t.type === 'income')
        .reduce((acc, t) => acc + t.amount, 0);
      const despesas = inMonth
        .filter((t) => t.type === 'expense')
        .reduce((acc, t) => acc + t.amount, 0);
      return {
        monthKey: mk,
        label: formatMonthShort(mk),
        fullLabel: formatMonthLong(mk),
        receitas: Math.round(receitas * 100) / 100,
        despesas: Math.round(despesas * 100) / 100,
        saldo: Math.round((receitas - despesas) * 100) / 100,
        isSelected: mk === selectedMonth,
      };
    });
  }, [transactions, selectedMonth, includePending]);

  const dailyData = useMemo<DailyPoint[]>(() => {
    const daysCount = getDaysInMonth(selectedMonth);
    const inMonth = transactions.filter(
      (t) => t.date.startsWith(selectedMonth) && (includePending || t.status === 'paid'),
    );

    const byDay = new Map<number, { in: number; out: number }>();
    for (const tx of inMonth) {
      const day = Number(tx.date.slice(8, 10));
      const curr = byDay.get(day) ?? { in: 0, out: 0 };
      if (tx.type === 'income') curr.in += tx.amount;
      else curr.out += tx.amount;
      byDay.set(day, curr);
    }

    let running = 0;
    const points: DailyPoint[] = [];
    for (let day = 1; day <= daysCount; day++) {
      const entry = byDay.get(day) ?? { in: 0, out: 0 };
      running += entry.in - entry.out;
      points.push({
        day,
        label: String(day).padStart(2, '0'),
        acumulado: Math.round(running * 100) / 100,
        entradasDia: Math.round(entry.in * 100) / 100,
        saidasDia: Math.round(entry.out * 100) / 100,
      });
    }
    return points;
  }, [transactions, selectedMonth, includePending]);

  const averageSavings = useMemo(() => {
    const activeMonths = monthlyData.filter((m) => m.receitas > 0 || m.despesas > 0);
    if (activeMonths.length === 0) return null;
    const totalSaldo = activeMonths.reduce((acc, m) => acc + m.saldo, 0);
    return totalSaldo / activeMonths.length;
  }, [monthlyData]);

  const hasAnyData = useMemo(() => {
    if (mode === '6m') {
      return monthlyData.some((m) => m.receitas > 0 || m.despesas > 0);
    }
    return dailyData.some((d) => d.entradasDia > 0 || d.saidasDia > 0);
  }, [mode, monthlyData, dailyData]);

  return (
    <section className="rounded-[18px] border border-[#e1eaf2] bg-white p-5 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-[17px] font-bold tracking-[-0.02em] text-[#172a3a]">
            {mode === '6m' ? 'Evolução mensal de receitas e despesas' : 'Saldo acumulado dia a dia'}
          </h2>
          <p className="mt-0.5 text-[13px] text-[#55697b]">
            {mode === '6m' ? (
              averageSavings !== null ? (
                <>
                  Resultado médio de{' '}
                  <span
                    className={`font-semibold tabular-nums ${
                      averageSavings >= 0 ? 'text-[#165b94]' : 'text-[#a7433d]'
                    }`}
                  >
                    {averageSavings >= 0 ? '+' : ''}
                    {formatBRL(averageSavings)}
                  </span>{' '}
                  por mês · clique em um mês para filtrar
                </>
              ) : (
                'Compare entradas, saídas e o saldo líquido nos últimos 6 meses'
              )
            ) : (
              `Ritmo do seu saldo ao longo de ${formatMonthLong(selectedMonth)}`
            )}
          </p>
        </div>

        <div
          className="inline-flex shrink-0 items-center gap-1 self-start rounded-[10px] bg-[#edf3f8] p-1"
          role="tablist"
          aria-label="Modo de visualização do fluxo de caixa"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === '6m'}
            onClick={() => setMode('6m')}
            className={`rounded-[7px] px-3 py-1.5 text-[12px] font-semibold whitespace-nowrap transition-colors ${
              mode === '6m'
                ? 'bg-white text-[#172a3a] shadow-[0_1px_2px_rgba(23,42,58,0.08)]'
                : 'text-[#55697b] hover:text-[#172a3a]'
            }`}
          >
            Últimos 6 meses
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'daily'}
            onClick={() => setMode('daily')}
            className={`rounded-[7px] px-3 py-1.5 text-[12px] font-semibold whitespace-nowrap transition-colors ${
              mode === 'daily'
                ? 'bg-white text-[#172a3a] shadow-[0_1px_2px_rgba(23,42,58,0.08)]'
                : 'text-[#55697b] hover:text-[#172a3a]'
            }`}
          >
            Saldo no mês
          </button>
        </div>
      </div>

      {/* Inline legend */}
      {hasAnyData && (
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-[12px] text-[#55697b]">
          {mode === '6m' ? (
            <>
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-[3px] bg-[#52a8ea]" aria-hidden="true" />
                Receitas
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-[3px] bg-[#c06c56]" aria-hidden="true" />
                Despesas
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-[2px] w-3.5 bg-[#172a3a]" aria-hidden="true" />
                Saldo líquido
              </span>
            </>
          ) : (
            <span className="inline-flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-[3px] bg-[#52a8ea]" aria-hidden="true" />
              Saldo acumulado no mês
            </span>
          )}
        </div>
      )}

      <div className="mt-4 h-[280px] w-full">
        {!hasAnyData ? (
          <div className="flex h-full flex-col items-center justify-center rounded-[12px] bg-[#f8fbfe] px-6 text-center">
            <p className="text-[14px] font-semibold text-[#172a3a]">
              Sem movimentações neste período
            </p>
            <p className="mt-1 max-w-sm text-[13px] text-[#55697b]">
              Adicione receitas ou despesas para visualizar a evolução do seu dinheiro mês a mês.
            </p>
          </div>
        ) : mode === '6m' ? (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={monthlyData}
              margin={{ top: 8, right: 8, left: -6, bottom: 0 }}
              onClick={(state) => {
                const payload = (state as { activePayload?: Array<{ payload: MonthlyPoint }> })
                  ?.activePayload?.[0]?.payload;
                if (payload?.monthKey) {
                  onSelectMonth(payload.monthKey);
                }
              }}
              style={{ cursor: 'pointer' }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#edf3f8" vertical={false} />
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#55697b', fontSize: 12 }}
                dy={8}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#55697b', fontSize: 11 }}
                tickFormatter={(v) => formatBRLCompact(Number(v))}
                width={68}
              />
              <ReferenceLine y={0} stroke="#c8d7e5" />
              <Tooltip
                cursor={{ fill: '#eff6fd' }}
                content={({ active, payload }) => {
                  if (!active || !payload || !payload.length) return null;
                  const p = payload[0].payload as MonthlyPoint;
                  return (
                    <div className="rounded-[12px] border border-[#d6e2ed] bg-white px-3.5 py-2.5 shadow-[0_10px_28px_rgba(23,42,58,0.12)]">
                      <p className="text-[12px] font-bold text-[#172a3a]">{p.fullLabel}</p>
                      <div className="mt-2 space-y-1 text-[12px]">
                        <div className="flex items-center justify-between gap-6">
                          <span className="text-[#55697b]">Receitas</span>
                          <span className="font-mono font-semibold tabular-nums text-[#165b94]">
                            {formatBRL(p.receitas)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-6">
                          <span className="text-[#55697b]">Despesas</span>
                          <span className="font-mono font-semibold tabular-nums text-[#a7433d]">
                            {formatBRL(p.despesas)}
                          </span>
                        </div>
                        <div className="mt-1.5 flex items-center justify-between gap-6 border-t border-[#edf3f8] pt-1.5">
                          <span className="font-semibold text-[#172a3a]">Saldo</span>
                          <span
                            className={`font-mono font-bold tabular-nums ${
                              p.saldo >= 0 ? 'text-[#165b94]' : 'text-[#a7433d]'
                            }`}
                          >
                            {p.saldo >= 0 ? '+' : ''}
                            {formatBRL(p.saldo)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                }}
              />
              <Bar
                dataKey="receitas"
                name="Receitas"
                fill="#52a8ea"
                radius={[5, 5, 0, 0]}
                maxBarSize={26}
              />
              <Bar
                dataKey="despesas"
                name="Despesas"
                fill="#c06c56"
                radius={[5, 5, 0, 0]}
                maxBarSize={26}
              />
              <Line
                type="monotone"
                dataKey="saldo"
                name="Saldo líquido"
                stroke="#172a3a"
                strokeWidth={2.2}
                dot={{ r: 3.5, fill: '#172a3a', strokeWidth: 2, stroke: '#ffffff' }}
                activeDot={{ r: 5.5, fill: '#52a8ea', stroke: '#ffffff', strokeWidth: 2 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={dailyData} margin={{ top: 8, right: 8, left: -6, bottom: 0 }}>
              <defs>
                <linearGradient id="saldoGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#52a8ea" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="#52a8ea" stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#edf3f8" vertical={false} />
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#55697b', fontSize: 11 }}
                interval={3}
                dy={8}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#55697b', fontSize: 11 }}
                tickFormatter={(v) => formatBRLCompact(Number(v))}
                width={68}
              />
              <ReferenceLine y={0} stroke="#c8d7e5" strokeDasharray="4 4" />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload || !payload.length) return null;
                  const d = payload[0].payload as DailyPoint;
                  return (
                    <div className="rounded-[12px] border border-[#d6e2ed] bg-white px-3.5 py-2.5 shadow-[0_10px_28px_rgba(23,42,58,0.12)]">
                      <p className="text-[12px] font-bold text-[#172a3a]">
                        Dia {d.label} · {formatMonthShort(selectedMonth)}
                      </p>
                      <div className="mt-2 space-y-1 text-[12px]">
                        <div className="flex items-center justify-between gap-6">
                          <span className="text-[#55697b]">Saldo acumulado</span>
                          <span
                            className={`font-mono font-bold tabular-nums ${
                              d.acumulado >= 0 ? 'text-[#165b94]' : 'text-[#a7433d]'
                            }`}
                          >
                            {formatBRL(d.acumulado)}
                          </span>
                        </div>
                        {d.entradasDia > 0 && (
                          <div className="flex items-center justify-between gap-6">
                            <span className="text-[#55697b]">Entradas no dia</span>
                            <span className="font-mono font-medium tabular-nums text-[#165b94]">
                              +{formatBRL(d.entradasDia)}
                            </span>
                          </div>
                        )}
                        {d.saidasDia > 0 && (
                          <div className="flex items-center justify-between gap-6">
                            <span className="text-[#55697b]">Saídas no dia</span>
                            <span className="font-mono font-medium tabular-nums text-[#a7433d]">
                              -{formatBRL(d.saidasDia)}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                }}
              />
              <Area
                type="monotone"
                dataKey="acumulado"
                stroke="#52a8ea"
                strokeWidth={2.2}
                fill="url(#saldoGradient)"
                activeDot={{ r: 5, fill: '#52a8ea', stroke: '#ffffff', strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
}
