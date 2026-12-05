import {
  ALL_CATEGORIES,
  CategoryMeta,
  PAYMENT_METHOD_LABELS,
  Transaction,
} from '../types/finance';

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const brlCompactFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function formatBRL(value: number): string {
  return brlFormatter.format(value);
}

export function formatBRLCompact(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1000) {
    const k = abs / 1000;
    const formatted = k % 1 === 0 ? k.toFixed(0) : k.toFixed(1).replace('.', ',');
    return `${sign}R$ ${formatted} mil`;
  }
  return brlCompactFormatter.format(value);
}

export function formatPercent(value: number): string {
  return `${value.toFixed(1).replace('.', ',')}%`;
}

export function getTodayISO(): string {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

export function getCurrentMonthKey(): string {
  return getTodayISO().slice(0, 7);
}

export function parseLocalDate(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function getRecentMonthKeys(anchorMonth: string, count: number): string[] {
  const keys: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    keys.push(shiftMonthKey(anchorMonth, -i));
  }
  return keys;
}

export function formatMonthLong(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const date = new Date(y, m - 1, 1);
  const str = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(date);
  return str.charAt(0).toUpperCase() + str.slice(1);
}

export function formatMonthShort(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const date = new Date(y, m - 1, 1);
  const label = new Intl.DateTimeFormat('pt-BR', { month: 'short' })
    .format(date)
    .replace('.', '');
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function formatDateShort(isoDate: string): string {
  const d = parseLocalDate(isoDate);
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' })
    .format(d)
    .replace('.', '');
}

export function formatDateLong(isoDate: string): string {
  const d = parseLocalDate(isoDate);
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(d);
}

export function formatTodayHeader(): string {
  const today = new Date();
  const text = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(today);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function getDaysFromToday(isoDate: string): number {
  const today = parseLocalDate(getTodayISO());
  const target = parseLocalDate(isoDate);
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

export function getRelativeDueLabel(isoDate: string): {
  label: string;
  tone: 'late' | 'soon' | 'normal';
} {
  const diff = getDaysFromToday(isoDate);
  if (diff < 0) {
    const abs = Math.abs(diff);
    return {
      label: `Atrasada há ${abs} ${abs === 1 ? 'dia' : 'dias'}`,
      tone: 'late',
    };
  }
  if (diff === 0) {
    return { label: 'Vence hoje', tone: 'soon' };
  }
  if (diff === 1) {
    return { label: 'Vence amanhã', tone: 'soon' };
  }
  if (diff <= 7) {
    return { label: `Em ${diff} dias`, tone: 'soon' };
  }
  return { label: formatDateShort(isoDate), tone: 'normal' };
}

export function getDaysInMonth(monthKey: string): number {
  const [y, m] = monthKey.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

export function exportTransactionsCSV(
  transactions: Transaction[],
  filename: string,
  categoryMap?: Record<string, CategoryMeta>,
): void {
  const headers = ['Data', 'Descrição', 'Tipo', 'Categoria', 'Pagamento', 'Situação', 'Valor (R$)'];
  const rows = transactions
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((t) => [
      t.date,
      `"${t.title.replace(/"/g, '""')}"`,
      t.type === 'income' ? 'Receita' : 'Despesa',
      categoryMap?.[t.category]?.label ?? ALL_CATEGORIES[t.category]?.label ?? t.category,
      PAYMENT_METHOD_LABELS[t.paymentMethod],
      t.status === 'paid' ? (t.type === 'income' ? 'Recebido' : 'Pago') : 'Pendente',
      (t.type === 'income' ? t.amount : -t.amount).toFixed(2).replace('.', ','),
    ]);

  const csvContent =
    '\uFEFF' + [headers.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
