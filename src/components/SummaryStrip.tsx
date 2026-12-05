import { formatBRL, formatPercent } from '../utils/format';

interface SummaryStripProps {
  income: number;
  expense: number;
  prevBalance: number | null;
  incomeCount: number;
  pendingBillsCount: number;
  pendingBillsAmount: number;
  overdueCount: number;
  onOpenBills: () => void;
}

export function SummaryStrip({
  income,
  expense,
  prevBalance,
  incomeCount,
  pendingBillsCount,
  pendingBillsAmount,
  overdueCount,
  onOpenBills,
}: SummaryStripProps) {
  const balance = income - expense;
  const committedPct = income > 0 ? (expense / income) * 100 : 0;
  const balanceDelta = prevBalance !== null ? balance - prevBalance : null;

  return (
    <section
      aria-label="Resumo financeiro do mês"
      className="grid grid-cols-2 rounded-[18px] border border-[#e1eaf2] bg-white lg:grid-cols-4"
    >
      {/* 1. Saldo do mês */}
      <div className="border-b border-r border-[#e1eaf2] px-5 py-5 lg:border-b-0">
        <p className="text-[12px] font-medium text-[#55697b]">Saldo do mês</p>
        <p
          className={`mt-1 font-mono text-[22px] font-bold tracking-[-0.03em] tabular-nums sm:text-[24px] ${
            balance >= 0 ? 'text-[#172a3a]' : 'text-[#a7433d]'
          }`}
        >
          {balance < 0 ? '-' : ''}
          {formatBRL(Math.abs(balance))}
        </p>
        <p className="mt-1 text-[12px] text-[#55697b]">
          {balanceDelta !== null ? (
            <span className={balanceDelta >= 0 ? 'text-[#165b94]' : 'text-[#a7433d]'}>
              {balanceDelta >= 0 ? '+' : '-'}
              {formatBRL(Math.abs(balanceDelta))} vs. mês anterior
            </span>
          ) : (
            'Receitas menos despesas'
          )}
        </p>
      </div>

      {/* 2. Receitas */}
      <div className="border-b border-[#e1eaf2] px-5 py-5 lg:border-b-0 lg:border-r">
        <p className="text-[12px] font-medium text-[#55697b]">Receitas</p>
        <p className="mt-1 font-mono text-[22px] font-bold tracking-[-0.03em] tabular-nums text-[#165b94] sm:text-[24px]">
          {formatBRL(income)}
        </p>
        <p className="mt-1 text-[12px] text-[#55697b]">
          {incomeCount} {incomeCount === 1 ? 'entrada registrada' : 'entradas registradas'}
        </p>
      </div>

      {/* 3. Despesas */}
      <div className="border-r border-[#e1eaf2] px-5 py-5">
        <p className="text-[12px] font-medium text-[#55697b]">Despesas</p>
        <p className="mt-1 font-mono text-[22px] font-bold tracking-[-0.03em] tabular-nums text-[#a7433d] sm:text-[24px]">
          {formatBRL(expense)}
        </p>
        <p className="mt-1 text-[12px] text-[#55697b] tabular-nums">
          {income > 0 ? `${formatPercent(committedPct)} da receita` : 'Sem receita no mês'}
        </p>
      </div>

      {/* 4. Contas pendentes (direct Tudo em Dia bridge) */}
      <button
        type="button"
        onClick={onOpenBills}
        className="px-5 py-5 text-left transition-colors hover:bg-[#f8fbfe] focus-visible:rounded-r-[18px]"
      >
        <p className="text-[12px] font-medium text-[#55697b]">Contas a vencer</p>
        <p className="mt-1 font-mono text-[22px] font-bold tracking-[-0.03em] tabular-nums text-[#172a3a] sm:text-[24px]">
          {formatBRL(pendingBillsAmount)}
        </p>
        <p className="mt-1 text-[12px]">
          {overdueCount > 0 ? (
            <span className="font-semibold text-[#a7433d]">
              {overdueCount} {overdueCount === 1 ? 'atrasada' : 'atrasadas'} · {pendingBillsCount} em aberto
            </span>
          ) : pendingBillsCount > 0 ? (
            <span className="text-[#a65b25]">
              {pendingBillsCount} {pendingBillsCount === 1 ? 'conta em aberto' : 'contas em aberto'}
            </span>
          ) : (
            <span className="text-[#165b94]">Tudo pago neste mês</span>
          )}
        </p>
      </button>
    </section>
  );
}
