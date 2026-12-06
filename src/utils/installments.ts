import { Transaction } from '../types/finance';
import { getDaysInMonth, shiftMonthKey } from './format';

export type InstallmentAmountMode = 'total' | 'per_installment';

export interface InstallmentBuildResult {
  first: Omit<Transaction, 'id'>;
  rest: Omit<Transaction, 'id'>[];
  all: Omit<Transaction, 'id'>[];
  perInstallment: number;
  totalAmount: number;
}

export interface ParsedInstallment {
  baseTitle: string;
  current: number;
  total: number;
}

const INSTALLMENT_SUFFIX_REGEX = /^(.*?)\s*\((\d{1,2})\/(\d{1,2})\)$/;

export function stripInstallmentSuffix(title: string): string {
  const trimmed = title.trim();
  const match = trimmed.match(INSTALLMENT_SUFFIX_REGEX);
  return match ? match[1].trim() : trimmed;
}

export function parseInstallmentTitle(title: string): ParsedInstallment | null {
  const trimmed = title.trim();
  const match = trimmed.match(INSTALLMENT_SUFFIX_REGEX);
  if (!match) return null;
  const current = Number(match[2]);
  const total = Number(match[3]);
  if (!Number.isInteger(current) || !Number.isInteger(total) || total < 2 || current < 1 || current > total) {
    return null;
  }
  return {
    baseTitle: match[1].trim() || trimmed,
    current,
    total,
  };
}

export function buildInstallmentTransactions(
  base: Omit<Transaction, 'id'>,
  count: number,
  amountMode: InstallmentAmountMode = 'total',
): InstallmentBuildResult {
  const safeCount = Math.max(1, Math.min(48, Math.floor(count)));
  const cleanBaseTitle = stripInstallmentSuffix(base.title) || 'Lançamento';

  if (safeCount === 1) {
    const rounded = Math.round(base.amount * 100) / 100;
    const single: Omit<Transaction, 'id'> = {
      ...base,
      title: cleanBaseTitle.slice(0, 80),
      amount: rounded,
    };
    return {
      first: single,
      rest: [],
      all: [single],
      perInstallment: rounded,
      totalAmount: rounded,
    };
  }

  const perInstallment =
    amountMode === 'per_installment'
      ? Math.round(base.amount * 100) / 100
      : Math.round((base.amount / safeCount) * 100) / 100;

  const totalAmount =
    amountMode === 'per_installment'
      ? Math.round(perInstallment * safeCount * 100) / 100
      : Math.round(base.amount * 100) / 100;

  const remainder =
    amountMode === 'total'
      ? Math.round((totalAmount - perInstallment * safeCount) * 100) / 100
      : 0;

  const baseMonth = base.date.slice(0, 7);
  const baseDay = Number(base.date.slice(8, 10)) || 1;

  // Keep every title safely under the 80-char Firestore rule limit
  const maxSuffixLen = ` (${safeCount}/${safeCount})`.length;
  const truncatedTitle = cleanBaseTitle.slice(0, Math.max(1, 80 - maxSuffixLen)).trim();

  const all: Omit<Transaction, 'id'>[] = [];
  for (let i = 0; i < safeCount; i++) {
    const mk = shiftMonthKey(baseMonth, i);
    const safeDay = Math.min(baseDay, getDaysInMonth(mk));
    const amount = i === 0 ? Math.round((perInstallment + remainder) * 100) / 100 : perInstallment;
    all.push({
      ...base,
      title: `${truncatedTitle} (${i + 1}/${safeCount})`,
      amount,
      date: `${mk}-${String(safeDay).padStart(2, '0')}`,
      status: i === 0 ? base.status : 'pending',
      recurring: false,
    });
  }

  return {
    first: all[0],
    rest: all.slice(1),
    all,
    perInstallment,
    totalAmount,
  };
}
