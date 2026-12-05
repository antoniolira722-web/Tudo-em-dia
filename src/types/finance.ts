export type TransactionType = 'income' | 'expense';

export type TransactionStatus = 'paid' | 'pending';

export type PaymentMethod = 'pix' | 'credit' | 'debit' | 'boleto' | 'cash' | 'transfer';

export type DefaultExpenseCategoryId =
  | 'moradia'
  | 'alimentacao'
  | 'transporte'
  | 'saude'
  | 'lazer'
  | 'educacao'
  | 'assinaturas'
  | 'outros';

export type DefaultIncomeCategoryId =
  | 'salario'
  | 'freelance'
  | 'investimentos'
  | 'outros_ganhos';

export type ExpenseCategoryId = DefaultExpenseCategoryId | (string & {});
export type IncomeCategoryId = DefaultIncomeCategoryId | (string & {});
export type CategoryId = ExpenseCategoryId | IncomeCategoryId;

export type AppView = 'overview' | 'transactions' | 'bills' | 'budgets' | 'plans' | 'admin';

export interface Transaction {
  id: string;
  title: string;
  type: TransactionType;
  amount: number; // Always positive, in BRL
  category: CategoryId;
  date: string; // YYYY-MM-DD (due date or transaction date)
  status: TransactionStatus;
  paymentMethod: PaymentMethod;
  notes?: string;
  recurring?: boolean;
}

export interface CategoryBudget {
  category: ExpenseCategoryId;
  limit: number;
}

export interface SavingsGoal {
  id: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
  targetDate: string; // YYYY-MM-DD
}

export interface CategoryMeta {
  id: CategoryId;
  label: string;
  type: TransactionType;
  color: string;
  isDefault?: boolean;
}

export interface FinanceState {
  transactions: Transaction[];
  budgets: CategoryBudget[];
  goals: SavingsGoal[];
  categories?: CategoryMeta[];
}

export const CATEGORY_COLOR_SWATCHES: string[] = [
  '#2d7255',
  '#4d8b6f',
  '#3b7a8c',
  '#5d6b8a',
  '#8a6b43',
  '#b8763e',
  '#a75951',
  '#915f78',
  '#6c7a56',
  '#7e8c84',
];

export const EXPENSE_CATEGORIES: Record<DefaultExpenseCategoryId, CategoryMeta> = {
  moradia: { id: 'moradia', label: 'Moradia', type: 'expense', color: '#2d7255', isDefault: true },
  alimentacao: {
    id: 'alimentacao',
    label: 'Alimentação',
    type: 'expense',
    color: '#4d8b6f',
    isDefault: true,
  },
  transporte: {
    id: 'transporte',
    label: 'Transporte',
    type: 'expense',
    color: '#8a6b43',
    isDefault: true,
  },
  saude: { id: 'saude', label: 'Saúde', type: 'expense', color: '#3b7a8c', isDefault: true },
  lazer: { id: 'lazer', label: 'Lazer', type: 'expense', color: '#b8763e', isDefault: true },
  educacao: {
    id: 'educacao',
    label: 'Educação',
    type: 'expense',
    color: '#5d6b8a',
    isDefault: true,
  },
  assinaturas: {
    id: 'assinaturas',
    label: 'Assinaturas',
    type: 'expense',
    color: '#a75951',
    isDefault: true,
  },
  outros: { id: 'outros', label: 'Outros', type: 'expense', color: '#7e8c84', isDefault: true },
};

export const INCOME_CATEGORIES: Record<DefaultIncomeCategoryId, CategoryMeta> = {
  salario: { id: 'salario', label: 'Salário', type: 'income', color: '#2d7255', isDefault: true },
  freelance: {
    id: 'freelance',
    label: 'Freelance',
    type: 'income',
    color: '#498b6c',
    isDefault: true,
  },
  investimentos: {
    id: 'investimentos',
    label: 'Rendimentos',
    type: 'income',
    color: '#3b7a8c',
    isDefault: true,
  },
  outros_ganhos: {
    id: 'outros_ganhos',
    label: 'Outras receitas',
    type: 'income',
    color: '#718d7d',
    isDefault: true,
  },
};

export const ALL_CATEGORIES: Record<string, CategoryMeta> = {
  ...EXPENSE_CATEGORIES,
  ...INCOME_CATEGORIES,
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  pix: 'Pix',
  credit: 'Cartão de crédito',
  debit: 'Débito',
  boleto: 'Boleto',
  transfer: 'Transferência',
  cash: 'Dinheiro',
};

export const EXPENSE_CATEGORY_LIST: CategoryMeta[] = Object.values(EXPENSE_CATEGORIES);
export const INCOME_CATEGORY_LIST: CategoryMeta[] = Object.values(INCOME_CATEGORIES);

export const DEFAULT_CATEGORY_IDS = new Set<string>(Object.keys(ALL_CATEGORIES));

export function resolveCategoryMeta(
  categoryId: string,
  categoryMap?: Record<string, CategoryMeta>,
  typeHint?: TransactionType,
): CategoryMeta {
  if (categoryMap && categoryMap[categoryId]) {
    return categoryMap[categoryId];
  }
  if (ALL_CATEGORIES[categoryId]) {
    return ALL_CATEGORIES[categoryId];
  }
  return typeHint === 'income' ? INCOME_CATEGORIES.outros_ganhos : EXPENSE_CATEGORIES.outros;
}
