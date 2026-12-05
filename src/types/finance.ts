export type TransactionType = 'income' | 'expense';

export type TransactionStatus = 'paid' | 'pending';

export type PaymentMethod = 'pix' | 'credit' | 'debit' | 'boleto' | 'cash' | 'transfer';

export type ExpenseCategoryId =
  | 'moradia'
  | 'alimentacao'
  | 'transporte'
  | 'saude'
  | 'lazer'
  | 'educacao'
  | 'assinaturas'
  | 'outros';

export type IncomeCategoryId =
  | 'salario'
  | 'freelance'
  | 'investimentos'
  | 'outros_ganhos';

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

export interface FinanceState {
  transactions: Transaction[];
  budgets: CategoryBudget[];
  goals: SavingsGoal[];
}

export interface CategoryMeta {
  id: CategoryId;
  label: string;
  type: TransactionType;
  color: string;
}

export const EXPENSE_CATEGORIES: Record<ExpenseCategoryId, CategoryMeta> = {
  moradia: { id: 'moradia', label: 'Moradia', type: 'expense', color: '#2d7255' },
  alimentacao: { id: 'alimentacao', label: 'Alimentação', type: 'expense', color: '#4d8b6f' },
  transporte: { id: 'transporte', label: 'Transporte', type: 'expense', color: '#8a6b43' },
  saude: { id: 'saude', label: 'Saúde', type: 'expense', color: '#3b7a8c' },
  lazer: { id: 'lazer', label: 'Lazer', type: 'expense', color: '#b8763e' },
  educacao: { id: 'educacao', label: 'Educação', type: 'expense', color: '#5d6b8a' },
  assinaturas: { id: 'assinaturas', label: 'Assinaturas', type: 'expense', color: '#a75951' },
  outros: { id: 'outros', label: 'Outros', type: 'expense', color: '#7e8c84' },
};

export const INCOME_CATEGORIES: Record<IncomeCategoryId, CategoryMeta> = {
  salario: { id: 'salario', label: 'Salário', type: 'income', color: '#2d7255' },
  freelance: { id: 'freelance', label: 'Freelance', type: 'income', color: '#498b6c' },
  investimentos: { id: 'investimentos', label: 'Rendimentos', type: 'income', color: '#3b7a8c' },
  outros_ganhos: { id: 'outros_ganhos', label: 'Outras receitas', type: 'income', color: '#718d7d' },
};

export const ALL_CATEGORIES: Record<CategoryId, CategoryMeta> = {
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
