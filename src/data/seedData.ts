import { CategoryBudget, FinanceState } from '../types/finance';

export function createDefaultBudgets(): CategoryBudget[] {
  return [
    { category: 'moradia', limit: 0 },
    { category: 'alimentacao', limit: 0 },
    { category: 'transporte', limit: 0 },
    { category: 'saude', limit: 0 },
    { category: 'lazer', limit: 0 },
    { category: 'educacao', limit: 0 },
    { category: 'assinaturas', limit: 0 },
    { category: 'outros', limit: 0 },
  ];
}

export function createEmptyState(): FinanceState {
  return {
    transactions: [],
    budgets: createDefaultBudgets(),
    goals: [],
  };
}
