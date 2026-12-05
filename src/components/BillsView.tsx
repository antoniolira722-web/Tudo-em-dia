import { Camera, Check, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ALL_CATEGORIES, PAYMENT_METHOD_LABELS, Transaction } from '../types/finance';
import {
  formatBRL,
  formatDateLong,
  getDaysFromToday,
  getRelativeDueLabel,
} from '../utils/format';

interface BillsViewProps {
  transactions: Transaction[];
  selectedMonth: string;
  onTogglePaid: (id: string) => void;
  onDelete: (id: string) => void;
  onAddBillClick: () => void;
  onScanBillClick: () => void;
}

type BillTab = 'open' | 'late' | 'week' | 'paid';

export function BillsView({
  transactions,
  selectedMonth,
  onTogglePaid,
  onDelete,
  onAddBillClick,
  onScanBillClick,
}: BillsViewProps) {
  const [tab, setTab] = useState<BillTab>('open');

  const { openBills, lateBills, weekBills, paidMonthBills, openTotal } = useMemo(() => {
    const expenses = transactions.filter((t) => t.type === 'expense');
    const open = expenses
      .filter((t) => t.status === 'pending')
      .sort((a, b) => a.date.localeCompare(b.date));

    const late = open.filter((t) => getDaysFromToday(t.date) < 0);
    const week = open.filter((t) => {
      const diff = getDaysFromToday(t.date);
      return diff >= 0 && diff <= 7;
    });

    const paidMonth = expenses
      .filter((t) => t.status === 'paid' && t.date.startsWith(selectedMonth))
      .sort((a, b) => b.date.localeCompare(a.date));

    const sumOpen = open.reduce((acc, t) => acc + t.amount, 0);

    return {
      openBills: open,
      lateBills: late,
      weekBills: week,
      paidMonthBills: paidMonth,
      openTotal: sumOpen,
    };
  }, [transactions, selectedMonth]);

  const displayed =
    tab === 'open'
      ? openBills
      : tab === 'late'
        ? lateBills
        : tab === 'week'
          ? weekBills
          : paidMonthBills;

  return (
    <div className="space-y-5">
      {/* Compact bills summary echoing original Tudo em Dia */}
      <section className="grid grid-cols-2 rounded-[18px] border border-[#e1eaf2] bg-white sm:grid-cols-4">
        <div className="border-b border-r border-[#e1eaf2] px-5 py-4 sm:border-b-0">
          <p className="text-[12px] text-[#55697b]">Em aberto</p>
          <p className="mt-1 font-mono text-[22px] font-bold tabular-nums text-[#172a3a]">
            {openBills.length}
          </p>
          <p className="text-[12px] text-[#55697b] tabular-nums">{formatBRL(openTotal)}</p>
        </div>
        <div className="border-b border-[#e1eaf2] px-5 py-4 sm:border-b-0 sm:border-r">
          <p className="text-[12px] text-[#55697b]">Atrasadas</p>
          <p
            className={`mt-1 font-mono text-[22px] font-bold tabular-nums ${
              lateBills.length > 0 ? 'text-[#a7433d]' : 'text-[#172a3a]'
            }`}
          >
            {lateBills.length}
          </p>
          <p className="text-[12px] text-[#55697b]">
            {lateBills.length > 0 ? 'precisam de atenção' : 'nenhuma em atraso'}
          </p>
        </div>
        <div className="border-r border-[#e1eaf2] px-5 py-4">
          <p className="text-[12px] text-[#55697b]">Próximos 7 dias</p>
          <p className="mt-1 font-mono text-[22px] font-bold tabular-nums text-[#a65b25]">
            {weekBills.length}
          </p>
          <p className="text-[12px] text-[#55697b]">com prazo chegando</p>
        </div>
        <div className="px-5 py-4">
          <p className="text-[12px] text-[#55697b]">Pagas no mês</p>
          <p className="mt-1 font-mono text-[22px] font-bold tabular-nums text-[#165b94]">
            {paidMonthBills.length}
          </p>
          <p className="text-[12px] text-[#55697b]">contas quitadas</p>
        </div>
      </section>

      <section className="rounded-[18px] border border-[#e1eaf2] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#edf3f8] p-5 sm:p-6">
          <div>
            <h2 className="text-[18px] font-bold tracking-[-0.02em] text-[#172a3a]">
              Agenda de contas a pagar
            </h2>
            <p className="mt-0.5 text-[13px] text-[#55697b]">
              Ao marcar uma conta como paga, o saldo e os gráficos são atualizados na hora.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onScanBillClick}
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#52a8ea] px-3.5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#3791d6] whitespace-nowrap"
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              Ler foto da conta
            </button>
            <button
              type="button"
              onClick={onAddBillClick}
              className="rounded-[10px] border border-[#d6e2ed] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#172a3a] transition-colors hover:bg-[#f4f8fc] whitespace-nowrap"
            >
              Agendar manual
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1 overflow-x-auto border-b border-[#edf3f8] px-5 py-3 sm:px-6">
          {(
            [
              ['open', `Em aberto (${openBills.length})`],
              ['late', `Atrasadas (${lateBills.length})`],
              ['week', `Próximos 7 dias (${weekBills.length})`],
              ['paid', `Pagas no mês (${paidMonthBills.length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`rounded-[9px] px-3 py-1.5 text-[12px] font-semibold whitespace-nowrap transition-colors ${
                tab === id
                  ? 'bg-[#e6f3fc] text-[#165b94]'
                  : 'text-[#55697b] hover:bg-[#f4f8fc] hover:text-[#172a3a]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {displayed.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-[15px] font-semibold text-[#172a3a]">
              {tab === 'late'
                ? 'Nenhuma conta atrasada'
                : tab === 'open'
                  ? 'Tudo em dia por aqui'
                  : 'Nenhuma conta nesta aba'}
            </p>
            <p className="mt-1 text-[13px] text-[#55697b]">
              {tab === 'open'
                ? 'Você não possui vencimentos pendentes no momento.'
                : 'Agende seus boletos e contas recorrentes para não perder nenhum prazo.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#edf3f8]">
            {displayed.map((bill) => {
              const due = getRelativeDueLabel(bill.date);
              const cat = ALL_CATEGORIES[bill.category];
              const isPaid = bill.status === 'paid';

              return (
                <div
                  key={bill.id}
                  className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-[#f8fbfe] sm:flex-row sm:items-center sm:justify-between sm:px-6"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-semibold text-[#172a3a]">
                      {bill.title}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[12px] text-[#55697b]">
                      <span>{cat?.label ?? bill.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDateLong(bill.date)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{PAYMENT_METHOD_LABELS[bill.paymentMethod]}</span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 sm:justify-end">
                    <div className="text-left sm:text-right">
                      <p className="font-mono text-[15px] font-bold tabular-nums text-[#172a3a]">
                        {formatBRL(bill.amount)}
                      </p>
                      <p
                        className={`text-[12px] font-semibold ${
                          isPaid
                            ? 'text-[#165b94]'
                            : due.tone === 'late'
                              ? 'text-[#a7433d]'
                              : due.tone === 'soon'
                                ? 'text-[#a65b25]'
                                : 'text-[#55697b]'
                        }`}
                      >
                        {isPaid ? 'Paga' : due.label}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onTogglePaid(bill.id)}
                        className={`inline-flex items-center gap-1.5 rounded-[9px] px-3 py-2 text-[12px] font-semibold transition-colors whitespace-nowrap ${
                          isPaid
                            ? 'border border-[#d6e2ed] bg-white text-[#55697b] hover:text-[#172a3a]'
                            : 'bg-[#e6f3fc] text-[#165b94] hover:bg-[#52a8ea] hover:text-white'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        {isPaid ? 'Reabrir' : 'Marcar paga'}
                      </button>

                      <button
                        type="button"
                        onClick={() => onDelete(bill.id)}
                        aria-label={`Excluir ${bill.title}`}
                        className="flex h-9 w-9 items-center justify-center rounded-[9px] text-[#7a8e9f] transition-colors hover:bg-[#fdf0ef] hover:text-[#a7433d]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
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
