import { Camera, Check, ChevronDown, ChevronUp, CreditCard, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  CategoryMeta,
  PAYMENT_METHOD_LABELS,
  Transaction,
  resolveCategoryMeta,
} from '../types/finance';
import {
  formatBRL,
  formatDateLong,
  getDaysFromToday,
  getRelativeDueLabel,
} from '../utils/format';
import { parseInstallmentTitle } from '../utils/installments';

interface BillsViewProps {
  transactions: Transaction[];
  categoryMap: Record<string, CategoryMeta>;
  selectedMonth: string;
  onTogglePaid: (id: string) => void;
  onDelete: (id: string) => void;
  onAddBillClick: () => void;
  onScanBillClick: () => void;
}

type BillTab = 'open' | 'installments' | 'late' | 'week' | 'paid';

interface InstallmentGroup {
  key: string;
  baseTitle: string;
  totalCount: number;
  category: string;
  paymentMethod: Transaction['paymentMethod'];
  items: Array<{ tx: Transaction; current: number }>;
  paidCount: number;
  remainingAmount: number;
  totalAmount: number;
  nextPending: Transaction | null;
}

export function BillsView({
  transactions,
  categoryMap,
  selectedMonth,
  onTogglePaid,
  onDelete,
  onAddBillClick,
  onScanBillClick,
}: BillsViewProps) {
  const [tab, setTab] = useState<BillTab>('open');
  const [expandedGroupKey, setExpandedGroupKey] = useState<string | null>(null);

  const { openBills, lateBills, weekBills, paidMonthBills, openTotal, installmentGroups } =
    useMemo(() => {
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

      // Group multi-installment purchases like "TV Sala (1/12)" .. "TV Sala (12/12)"
      const groupMap = new Map<string, InstallmentGroup>();
      for (const tx of expenses) {
        const parsed = parseInstallmentTitle(tx.title);
        if (!parsed) continue;
        const key = `${parsed.baseTitle.toLowerCase()}::${parsed.total}::${tx.paymentMethod}`;
        const existing = groupMap.get(key);
        if (existing) {
          existing.items.push({ tx, current: parsed.current });
        } else {
          groupMap.set(key, {
            key,
            baseTitle: parsed.baseTitle,
            totalCount: parsed.total,
            category: tx.category,
            paymentMethod: tx.paymentMethod,
            items: [{ tx, current: parsed.current }],
            paidCount: 0,
            remainingAmount: 0,
            totalAmount: 0,
            nextPending: null,
          });
        }
      }

      const groups: InstallmentGroup[] = Array.from(groupMap.values())
        .map((group) => {
          group.items.sort((a, b) => a.current - b.current || a.tx.date.localeCompare(b.tx.date));
          let paidCount = 0;
          let remainingAmount = 0;
          let totalAmount = 0;
          let nextPending: Transaction | null = null;

          for (const { tx } of group.items) {
            totalAmount += tx.amount;
            if (tx.status === 'paid') {
              paidCount += 1;
            } else {
              remainingAmount += tx.amount;
              if (!nextPending || tx.date.localeCompare(nextPending.date) < 0) {
                nextPending = tx;
              }
            }
          }

          return {
            ...group,
            paidCount,
            remainingAmount,
            totalAmount,
            nextPending,
          };
        })
        .sort((a, b) => {
          if (a.nextPending && !b.nextPending) return -1;
          if (!a.nextPending && b.nextPending) return 1;
          if (a.nextPending && b.nextPending) {
            return a.nextPending.date.localeCompare(b.nextPending.date);
          }
          return a.baseTitle.localeCompare(b.baseTitle, 'pt-BR');
        });

      return {
        openBills: open,
        lateBills: late,
        weekBills: week,
        paidMonthBills: paidMonth,
        openTotal: sumOpen,
        installmentGroups: groups,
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
      <section className="grid grid-cols-2 rounded-[18px] border border-[#e4ebe4] bg-white sm:grid-cols-4">
        <div className="border-b border-r border-[#e4ebe4] px-5 py-4 sm:border-b-0">
          <p className="text-[12px] text-[#5a6b62]">Em aberto</p>
          <p className="mt-1 font-mono text-[22px] font-bold tabular-nums text-[#20352d]">
            {openBills.length}
          </p>
          <p className="text-[12px] text-[#5a6b62] tabular-nums">{formatBRL(openTotal)}</p>
        </div>
        <div className="border-b border-[#e4ebe4] px-5 py-4 sm:border-b-0 sm:border-r">
          <p className="text-[12px] text-[#5a6b62]">Atrasadas</p>
          <p
            className={`mt-1 font-mono text-[22px] font-bold tabular-nums ${
              lateBills.length > 0 ? 'text-[#a7433d]' : 'text-[#20352d]'
            }`}
          >
            {lateBills.length}
          </p>
          <p className="text-[12px] text-[#5a6b62]">
            {lateBills.length > 0 ? 'precisam de atenção' : 'nenhuma em atraso'}
          </p>
        </div>
        <div className="border-r border-[#e4ebe4] px-5 py-4">
          <p className="text-[12px] text-[#5a6b62]">Próximos 7 dias</p>
          <p className="mt-1 font-mono text-[22px] font-bold tabular-nums text-[#a65b25]">
            {weekBills.length}
          </p>
          <p className="text-[12px] text-[#5a6b62]">com prazo chegando</p>
        </div>
        <div className="px-5 py-4">
          <p className="text-[12px] text-[#5a6b62]">Pagas no mês</p>
          <p className="mt-1 font-mono text-[22px] font-bold tabular-nums text-[#205840]">
            {paidMonthBills.length}
          </p>
          <p className="text-[12px] text-[#5a6b62]">contas quitadas</p>
        </div>
      </section>

      <section className="rounded-[18px] border border-[#e4ebe4] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eff3ef] p-5 sm:p-6">
          <div>
            <h2 className="text-[18px] font-bold tracking-[-0.02em] text-[#20352d]">
              Agenda de contas a pagar
            </h2>
            <p className="mt-0.5 text-[13px] text-[#5a6b62]">
              Ao marcar uma conta como paga, o saldo e os gráficos são atualizados na hora.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onScanBillClick}
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#2d7255] px-3.5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#205840] whitespace-nowrap"
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              Ler foto da conta
            </button>
            <button
              type="button"
              onClick={onAddBillClick}
              className="rounded-[10px] border border-[#dce4dc] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#20352d] transition-colors hover:bg-[#f5f7f3] whitespace-nowrap"
            >
              Agendar manual
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1 overflow-x-auto border-b border-[#eff3ef] px-5 py-3 sm:px-6">
          {(
            [
              ['open', `Em aberto (${openBills.length})`],
              ['installments', `Parceladas (${installmentGroups.length})`],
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
                  ? 'bg-[#e8f2eb] text-[#205840]'
                  : 'text-[#5a6b62] hover:bg-[#f5f7f3] hover:text-[#20352d]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'installments' ? (
          installmentGroups.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-[12px] bg-[#f2f8f4] text-[#2d7255]">
                <CreditCard className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="text-[15px] font-semibold text-[#20352d]">
                Nenhuma compra parcelada cadastrada
              </p>
              <p className="mx-auto mt-1 max-w-md text-[13px] text-[#5a6b62]">
                Ao adicionar uma despesa e escolher 2x até 24x (ou fotografar uma compra parcelada
                no cartão), todas as parcelas aparecem agrupadas aqui mês a mês.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#eff3ef]">
              {installmentGroups.map((group) => {
                const cat = resolveCategoryMeta(group.category, categoryMap, 'expense');
                const expanded = expandedGroupKey === group.key;
                const progressPct = Math.min(
                  100,
                  Math.round((group.paidCount / Math.max(1, group.items.length)) * 100),
                );
                const isFinished = group.remainingAmount <= 0;

                return (
                  <div key={group.key} className="px-5 py-4 sm:px-6">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-[15px] font-bold text-[#20352d]">
                            {group.baseTitle}
                          </p>
                          <span className="font-mono text-[12px] font-semibold text-[#205840]">
                            {group.paidCount}/{group.items.length} pagas
                          </span>
                        </div>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[12px] text-[#5a6b62]">
                          <span>{cat.label}</span>
                          <span aria-hidden="true">·</span>
                          <span>{PAYMENT_METHOD_LABELS[group.paymentMethod]}</span>
                          {group.nextPending ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Próxima em {formatDateLong(group.nextPending.date)}</span>
                            </>
                          ) : (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-[#205840]">Quitada</span>
                            </>
                          )}
                        </p>

                        <div className="mt-2.5 h-1.5 w-full max-w-sm overflow-hidden rounded-full bg-[#e9efe9]">
                          <div
                            className="h-full rounded-full bg-[#2d7255] transition-all"
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-4 sm:justify-end">
                        <div className="text-left sm:text-right">
                          <p className="font-mono text-[15px] font-bold tabular-nums text-[#20352d]">
                            {isFinished ? formatBRL(group.totalAmount) : formatBRL(group.remainingAmount)}
                          </p>
                          <p className="text-[12px] text-[#5a6b62] tabular-nums">
                            {isFinished
                              ? 'Total pago'
                              : `restantes de ${formatBRL(group.totalAmount)}`}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedGroupKey((curr) => (curr === group.key ? null : group.key))
                          }
                          className="inline-flex items-center gap-1.5 rounded-[9px] border border-[#dce4dc] bg-white px-3 py-2 text-[12px] font-semibold text-[#20352d] transition-colors hover:bg-[#f5f7f3] whitespace-nowrap"
                        >
                          {expanded ? (
                            <>
                              Ocultar parcelas
                              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                            </>
                          ) : (
                            <>
                              Ver parcelas ({group.items.length})
                              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {expanded && (
                      <div className="mt-3.5 divide-y divide-[#eef3ee] overflow-hidden rounded-[12px] border border-[#e4ebe4] bg-[#f9fbf9]">
                        {group.items.map(({ tx, current }) => {
                          const due = getRelativeDueLabel(tx.date);
                          const isPaid = tx.status === 'paid';
                          return (
                            <div
                              key={tx.id}
                              className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-[13px]"
                            >
                              <div className="min-w-0">
                                <p className="font-semibold text-[#20352d]">
                                  Parcela {current}/{group.totalCount}
                                  <span className="ml-2 font-normal text-[#5a6b62]">
                                    {formatDateLong(tx.date)}
                                  </span>
                                </p>
                              </div>

                              <div className="flex items-center gap-3">
                                <span
                                  className={`text-[12px] font-semibold ${
                                    isPaid
                                      ? 'text-[#205840]'
                                      : due.tone === 'late'
                                        ? 'text-[#a7433d]'
                                        : due.tone === 'soon'
                                          ? 'text-[#a65b25]'
                                          : 'text-[#5a6b62]'
                                  }`}
                                >
                                  {isPaid ? 'Paga' : due.label}
                                </span>
                                <span className="font-mono text-[13px] font-bold tabular-nums text-[#20352d]">
                                  {formatBRL(tx.amount)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onTogglePaid(tx.id)}
                                  className={`inline-flex items-center gap-1 rounded-[8px] px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                                    isPaid
                                      ? 'border border-[#dce4dc] bg-white text-[#5a6b62] hover:text-[#20352d]'
                                      : 'bg-[#e8f2eb] text-[#205840] hover:bg-[#2d7255] hover:text-white'
                                  }`}
                                >
                                  <Check className="h-3 w-3" aria-hidden="true" />
                                  {isPaid ? 'Reabrir' : 'Pagar'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDelete(tx.id)}
                                  aria-label={`Excluir ${tx.title}`}
                                  className="flex h-7 w-7 items-center justify-center rounded-[8px] text-[#839289] transition-colors hover:bg-[#fdf0ef] hover:text-[#a7433d]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )
        ) : displayed.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-[15px] font-semibold text-[#20352d]">
              {tab === 'late'
                ? 'Nenhuma conta atrasada'
                : tab === 'open'
                  ? 'Tudo em dia por aqui'
                  : 'Nenhuma conta nesta aba'}
            </p>
            <p className="mt-1 text-[13px] text-[#5a6b62]">
              {tab === 'open'
                ? 'Você não possui vencimentos pendentes no momento.'
                : 'Agende seus boletos e contas recorrentes para não perder nenhum prazo.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#eff3ef]">
            {displayed.map((bill) => {
              const due = getRelativeDueLabel(bill.date);
              const cat = resolveCategoryMeta(bill.category, categoryMap, bill.type);
              const isPaid = bill.status === 'paid';

              return (
                <div
                  key={bill.id}
                  className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-[#f8faf7] sm:flex-row sm:items-center sm:justify-between sm:px-6"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-semibold text-[#20352d]">
                      {bill.title}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[12px] text-[#5a6b62]">
                      <span>{cat?.label ?? bill.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDateLong(bill.date)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{PAYMENT_METHOD_LABELS[bill.paymentMethod]}</span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 sm:justify-end">
                    <div className="text-left sm:text-right">
                      <p className="font-mono text-[15px] font-bold tabular-nums text-[#20352d]">
                        {formatBRL(bill.amount)}
                      </p>
                      <p
                        className={`text-[12px] font-semibold ${
                          isPaid
                            ? 'text-[#205840]'
                            : due.tone === 'late'
                              ? 'text-[#a7433d]'
                              : due.tone === 'soon'
                                ? 'text-[#a65b25]'
                                : 'text-[#5a6b62]'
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
                            ? 'border border-[#dce4dc] bg-white text-[#5a6b62] hover:text-[#20352d]'
                            : 'bg-[#e8f2eb] text-[#205840] hover:bg-[#2d7255] hover:text-white'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        {isPaid ? 'Reabrir' : 'Marcar paga'}
                      </button>

                      <button
                        type="button"
                        onClick={() => onDelete(bill.id)}
                        aria-label={`Excluir ${bill.title}`}
                        className="flex h-9 w-9 items-center justify-center rounded-[9px] text-[#839289] transition-colors hover:bg-[#fdf0ef] hover:text-[#a7433d]"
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

