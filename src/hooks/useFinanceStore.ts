import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { useCallback, useEffect, useState } from 'react';
import { createDefaultBudgets, createSeedData } from '../data/seedData';
import { OperationType, db, handleFirestoreError } from '../firebase';
import {
  CategoryBudget,
  CategoryId,
  EXPENSE_CATEGORIES,
  ExpenseCategoryId,
  FinanceState,
  INCOME_CATEGORIES,
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
  SavingsGoal,
  Transaction,
} from '../types/finance';
import { getCurrentMonthKey, getTodayISO, shiftMonthKey } from '../utils/format';

const STORAGE_KEY = 'tudo-em-dia-financas-v1';

function generateSafeId(prefix: string): string {
  const raw =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

function sanitizeDateString(val: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
  return getTodayISO();
}

function sanitizeAmount(val: number, allowZero = false): number {
  const rounded = Math.round(val * 100) / 100;
  const min = allowZero ? 0 : 0.01;
  if (!Number.isFinite(rounded)) return min;
  return Math.min(100_000_000, Math.max(min, rounded));
}

function sanitizeCategory(type: 'income' | 'expense', category: CategoryId): CategoryId {
  if (type === 'income') {
    return category in INCOME_CATEGORIES ? category : 'outros_ganhos';
  }
  return category in EXPENSE_CATEGORIES ? category : 'outros';
}

function sanitizePaymentMethod(method: PaymentMethod): PaymentMethod {
  return method in PAYMENT_METHOD_LABELS ? method : 'pix';
}

function loadLocalState(): FinanceState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FinanceState>;
      if (Array.isArray(parsed.transactions)) {
        return {
          transactions: parsed.transactions,
          budgets:
            Array.isArray(parsed.budgets) && parsed.budgets.length > 0
              ? parsed.budgets
              : createDefaultBudgets(),
          goals: Array.isArray(parsed.goals) ? parsed.goals : [],
        };
      }
    }
  } catch {
    // Fallback to seed data if localStorage is unavailable
  }
  return createSeedData();
}

interface UseFinanceStoreOptions {
  userId: string | null;
  cloudReady: boolean;
}

export function useFinanceStore({ userId, cloudReady }: UseFinanceStoreOptions) {
  const [localState, setLocalState] = useState<FinanceState>(() => loadLocalState());
  const [cloudTransactions, setCloudTransactions] = useState<Transaction[]>([]);
  const [cloudBudgets, setCloudBudgets] = useState<CategoryBudget[]>([]);
  const [cloudGoals, setCloudGoals] = useState<SavingsGoal[]>([]);
  const [cloudLoadedFlags, setCloudLoadedFlags] = useState({ tx: false, budgets: false, goals: false });
  const [syncError, setSyncError] = useState<string | null>(null);

  const isCloudMode = Boolean(userId && cloudReady);

  // Persist local state only for guest / offline backup
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(localState));
    } catch {
      // Ignore storage quota errors
    }
  }, [localState]);

  // Live Firestore subscriptions when signed in and profile is ready
  useEffect(() => {
    if (!userId || !cloudReady) {
      setCloudLoadedFlags({ tx: false, budgets: false, goals: false });
      return;
    }

    const txPath = `users/${userId}/transactions`;
    const budgetPath = `users/${userId}/budgets`;
    const goalPath = `users/${userId}/goals`;

    const txQuery = query(
      collection(db, txPath),
      where('userId', '==', userId),
      limit(500),
    );
    const budgetQuery = query(
      collection(db, budgetPath),
      where('userId', '==', userId),
      limit(20),
    );
    const goalQuery = query(
      collection(db, goalPath),
      where('userId', '==', userId),
      limit(50),
    );

    const unsubTx = onSnapshot(
      txQuery,
      (snap) => {
        const list: Transaction[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title ?? ''),
            type: data.type === 'income' ? 'income' : 'expense',
            amount: Number(data.amount ?? 0),
            category: data.category as CategoryId,
            date: String(data.date ?? getTodayISO()),
            status: data.status === 'paid' ? 'paid' : 'pending',
            paymentMethod: (data.paymentMethod ?? 'pix') as PaymentMethod,
            recurring: Boolean(data.recurring),
          };
        });
        setCloudTransactions(list);
        setCloudLoadedFlags((prev) => ({ ...prev, tx: true }));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, txPath);
      },
    );

    const unsubBudgets = onSnapshot(
      budgetQuery,
      (snap) => {
        const list: CategoryBudget[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            category: d.id as ExpenseCategoryId,
            limit: Number(data.limit ?? 0),
          };
        });
        setCloudBudgets(list);
        setCloudLoadedFlags((prev) => ({ ...prev, budgets: true }));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, budgetPath);
      },
    );

    const unsubGoals = onSnapshot(
      goalQuery,
      (snap) => {
        const list: SavingsGoal[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title ?? ''),
            targetAmount: Number(data.targetAmount ?? 0),
            currentAmount: Number(data.currentAmount ?? 0),
            targetDate: String(data.targetDate ?? getTodayISO()),
          };
        });
        setCloudGoals(list);
        setCloudLoadedFlags((prev) => ({ ...prev, goals: true }));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, goalPath);
      },
    );

    return () => {
      unsubTx();
      unsubBudgets();
      unsubGoals();
    };
  }, [userId, cloudReady]);

  // Merge default budgets when cloud account hasn't customized a category yet
  const mergedCloudBudgets: CategoryBudget[] = createDefaultBudgets().map((def) => {
    const custom = cloudBudgets.find((b) => b.category === def.category);
    return custom ?? def;
  });

  const state: FinanceState = isCloudMode
    ? {
        transactions: cloudTransactions,
        budgets: mergedCloudBudgets,
        goals: cloudGoals,
      }
    : localState;

  const cloudLoading =
    Boolean(userId) &&
    (!cloudReady || !cloudLoadedFlags.tx || !cloudLoadedFlags.budgets || !cloudLoadedFlags.goals);

  const addTransaction = useCallback(
    (tx: Omit<Transaction, 'id'>): Transaction => {
      const id = generateSafeId('tx');
      const cleanTitle = tx.title.trim().slice(0, 80) || 'Lançamento';
      const cleanCategory = sanitizeCategory(tx.type, tx.category);
      const cleanTx: Transaction = {
        id,
        title: cleanTitle,
        type: tx.type,
        amount: sanitizeAmount(tx.amount),
        category: cleanCategory,
        date: sanitizeDateString(tx.date),
        status: tx.status,
        paymentMethod: sanitizePaymentMethod(tx.paymentMethod),
        recurring: Boolean(tx.recurring),
      };

      if (isCloudMode && userId) {
        const docPath = `users/${userId}/transactions/${id}`;
        void setDoc(doc(db, 'users', userId, 'transactions', id), {
          userId,
          title: cleanTx.title,
          type: cleanTx.type,
          amount: cleanTx.amount,
          category: cleanTx.category,
          date: cleanTx.date,
          status: cleanTx.status,
          paymentMethod: cleanTx.paymentMethod,
          recurring: Boolean(cleanTx.recurring),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch((error) => {
          setSyncError('Erro ao salvar lançamento na nuvem.');
          handleFirestoreError(error, OperationType.CREATE, docPath);
        });
      } else {
        setLocalState((prev) => ({
          ...prev,
          transactions: [cleanTx, ...prev.transactions],
        }));
      }

      return cleanTx;
    },
    [isCloudMode, userId],
  );

  const updateTransaction = useCallback(
    (id: string, patch: Partial<Omit<Transaction, 'id'>>) => {
      if (isCloudMode && userId) {
        const existingTx = cloudTransactions.find((t) => t.id === id);
        if (!existingTx) return;
        const nextType = patch.type ?? existingTx.type;
        const nextCategory = sanitizeCategory(nextType, patch.category ?? existingTx.category);
        const docPath = `users/${userId}/transactions/${id}`;

        void updateDoc(doc(db, 'users', userId, 'transactions', id), {
          title: (patch.title ?? existingTx.title).trim().slice(0, 80) || 'Lançamento',
          type: nextType,
          amount: sanitizeAmount(patch.amount ?? existingTx.amount),
          category: nextCategory,
          date: sanitizeDateString(patch.date ?? existingTx.date),
          status: patch.status ?? existingTx.status,
          paymentMethod: sanitizePaymentMethod(patch.paymentMethod ?? existingTx.paymentMethod),
          recurring: Boolean(patch.recurring ?? existingTx.recurring),
          updatedAt: serverTimestamp(),
        }).catch((error) => {
          setSyncError('Erro ao atualizar lançamento na nuvem.');
          handleFirestoreError(error, OperationType.UPDATE, docPath);
        });
      } else {
        setLocalState((prev) => ({
          ...prev,
          transactions: prev.transactions.map((t) => (t.id === id ? { ...t, ...patch } : t)),
        }));
      }
    },
    [isCloudMode, userId, cloudTransactions],
  );

  const toggleTransactionStatus = useCallback(
    (id: string) => {
      if (isCloudMode && userId) {
        const existingTx = cloudTransactions.find((t) => t.id === id);
        if (!existingTx) return;
        const nextStatus = existingTx.status === 'paid' ? 'pending' : 'paid';
        const docPath = `users/${userId}/transactions/${id}`;

        void updateDoc(doc(db, 'users', userId, 'transactions', id), {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        }).catch((error) => {
          setSyncError('Erro ao atualizar status na nuvem.');
          handleFirestoreError(error, OperationType.UPDATE, docPath);
        });
      } else {
        setLocalState((prev) => ({
          ...prev,
          transactions: prev.transactions.map((t) =>
            t.id === id ? { ...t, status: t.status === 'paid' ? 'pending' : 'paid' } : t,
          ),
        }));
      }
    },
    [isCloudMode, userId, cloudTransactions],
  );

  const deleteTransaction = useCallback(
    (id: string) => {
      if (isCloudMode && userId) {
        const docPath = `users/${userId}/transactions/${id}`;
        void deleteDoc(doc(db, 'users', userId, 'transactions', id)).catch((error) => {
          setSyncError('Erro ao excluir lançamento na nuvem.');
          handleFirestoreError(error, OperationType.DELETE, docPath);
        });
      } else {
        setLocalState((prev) => ({
          ...prev,
          transactions: prev.transactions.filter((t) => t.id !== id),
        }));
      }
    },
    [isCloudMode, userId],
  );

  const updateBudgetLimit = useCallback(
    (category: ExpenseCategoryId, nextLimit: number) => {
      const cleanLimit = sanitizeAmount(nextLimit, true);
      if (isCloudMode && userId) {
        const existsInCloud = cloudBudgets.some((b) => b.category === category);
        const docPath = `users/${userId}/budgets/${category}`;
        const ref = doc(db, 'users', userId, 'budgets', category);

        if (existsInCloud) {
          void updateDoc(ref, {
            limit: cleanLimit,
            updatedAt: serverTimestamp(),
          }).catch((error) => {
            setSyncError('Erro ao atualizar orçamento na nuvem.');
            handleFirestoreError(error, OperationType.UPDATE, docPath);
          });
        } else {
          void setDoc(ref, {
            userId,
            category,
            limit: cleanLimit,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }).catch((error) => {
            setSyncError('Erro ao salvar orçamento na nuvem.');
            handleFirestoreError(error, OperationType.CREATE, docPath);
          });
        }
      } else {
        setLocalState((prev) => {
          const exists = prev.budgets.some((b) => b.category === category);
          const budgets = exists
            ? prev.budgets.map((b) => (b.category === category ? { ...b, limit: cleanLimit } : b))
            : [...prev.budgets, { category, limit: cleanLimit }];
          return { ...prev, budgets };
        });
      }
    },
    [isCloudMode, userId, cloudBudgets],
  );

  const addGoal = useCallback(
    (goal: Omit<SavingsGoal, 'id'>) => {
      const id = generateSafeId('goal');
      const cleanGoal: SavingsGoal = {
        id,
        title: goal.title.trim().slice(0, 80) || 'Meta',
        targetAmount: sanitizeAmount(goal.targetAmount),
        currentAmount: sanitizeAmount(goal.currentAmount, true),
        targetDate: sanitizeDateString(goal.targetDate),
      };

      if (isCloudMode && userId) {
        const docPath = `users/${userId}/goals/${id}`;
        void setDoc(doc(db, 'users', userId, 'goals', id), {
          userId,
          title: cleanGoal.title,
          targetAmount: cleanGoal.targetAmount,
          currentAmount: cleanGoal.currentAmount,
          targetDate: cleanGoal.targetDate,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch((error) => {
          setSyncError('Erro ao criar meta na nuvem.');
          handleFirestoreError(error, OperationType.CREATE, docPath);
        });
      } else {
        setLocalState((prev) => ({
          ...prev,
          goals: [...prev.goals, cleanGoal],
        }));
      }
    },
    [isCloudMode, userId],
  );

  const contributeGoal = useCallback(
    (id: string, delta: number) => {
      if (isCloudMode && userId) {
        const existingGoal = cloudGoals.find((g) => g.id === id);
        if (!existingGoal) return;
        const nextCurrent = sanitizeAmount(existingGoal.currentAmount + delta, true);
        const docPath = `users/${userId}/goals/${id}`;

        void updateDoc(doc(db, 'users', userId, 'goals', id), {
          currentAmount: nextCurrent,
          updatedAt: serverTimestamp(),
        }).catch((error) => {
          setSyncError('Erro ao atualizar meta na nuvem.');
          handleFirestoreError(error, OperationType.UPDATE, docPath);
        });
      } else {
        setLocalState((prev) => ({
          ...prev,
          goals: prev.goals.map((g) =>
            g.id === id
              ? { ...g, currentAmount: sanitizeAmount(g.currentAmount + delta, true) }
              : g,
          ),
        }));
      }
    },
    [isCloudMode, userId, cloudGoals],
  );

  const deleteGoal = useCallback(
    (id: string) => {
      if (isCloudMode && userId) {
        const docPath = `users/${userId}/goals/${id}`;
        void deleteDoc(doc(db, 'users', userId, 'goals', id)).catch((error) => {
          setSyncError('Erro ao excluir meta na nuvem.');
          handleFirestoreError(error, OperationType.DELETE, docPath);
        });
      } else {
        setLocalState((prev) => ({
          ...prev,
          goals: prev.goals.filter((g) => g.id !== id),
        }));
      }
    },
    [isCloudMode, userId],
  );

  const clearAllData = useCallback(async () => {
    if (isCloudMode && userId) {
      const batch = writeBatch(db);
      for (const tx of cloudTransactions) {
        batch.delete(doc(db, 'users', userId, 'transactions', tx.id));
      }
      for (const b of cloudBudgets) {
        batch.delete(doc(db, 'users', userId, 'budgets', b.category));
      }
      for (const g of cloudGoals) {
        batch.delete(doc(db, 'users', userId, 'goals', g.id));
      }
      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `users/${userId}`);
      }
    } else {
      setLocalState({
        transactions: [],
        budgets: createDefaultBudgets(),
        goals: [],
      });
    }
  }, [isCloudMode, userId, cloudTransactions, cloudBudgets, cloudGoals]);

  // Explicit user-triggered sample seed (kept <= 8 docs in cloud for quota efficiency)
  const restoreSampleData = useCallback(async () => {
    if (isCloudMode && userId) {
      const mk = getCurrentMonthKey();
      const prevMk = shiftMonthKey(mk, -1);
      const today = getTodayISO();
      const batch = writeBatch(db);

      const sampleTxs: Omit<Transaction, 'id'>[] = [
        {
          title: 'Salário mensal',
          type: 'income',
          amount: 6450,
          category: 'salario',
          date: `${mk}-05`,
          status: 'paid',
          paymentMethod: 'transfer',
          recurring: true,
        },
        {
          title: 'Aluguel e condomínio',
          type: 'expense',
          amount: 1650,
          category: 'moradia',
          date: `${mk}-06`,
          status: 'paid',
          paymentMethod: 'boleto',
          recurring: true,
        },
        {
          title: 'Supermercado do mês',
          type: 'expense',
          amount: 685.4,
          category: 'alimentacao',
          date: today,
          status: 'paid',
          paymentMethod: 'debit',
          recurring: false,
        },
        {
          title: 'Conta de energia elétrica',
          type: 'expense',
          amount: 218.4,
          category: 'moradia',
          date: today,
          status: 'pending',
          paymentMethod: 'boleto',
          recurring: true,
        },
        {
          title: 'Combustível e transporte',
          type: 'expense',
          amount: 290,
          category: 'transporte',
          date: today,
          status: 'paid',
          paymentMethod: 'credit',
          recurring: false,
        },
        {
          title: 'Salário mês anterior',
          type: 'income',
          amount: 6450,
          category: 'salario',
          date: `${prevMk}-05`,
          status: 'paid',
          paymentMethod: 'transfer',
          recurring: true,
        },
        {
          title: 'Despesas gerais mês anterior',
          type: 'expense',
          amount: 4120,
          category: 'moradia',
          date: `${prevMk}-15`,
          status: 'paid',
          paymentMethod: 'boleto',
          recurring: false,
        },
      ];

      for (const tx of sampleTxs) {
        const id = generateSafeId('demo');
        batch.set(doc(db, 'users', userId, 'transactions', id), {
          userId,
          ...tx,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const goalId = generateSafeId('goal');
      batch.set(doc(db, 'users', userId, 'goals', goalId), {
        userId,
        title: 'Reserva de emergência',
        targetAmount: 18000,
        currentAmount: 6500,
        targetDate: `${shiftMonthKey(mk, 6)}-15`,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `users/${userId}/transactions`);
      }
    } else {
      setLocalState(createSeedData());
    }
  }, [isCloudMode, userId]);

  // Migrate local non-seed or existing local transactions into cloud on explicit user click
  const syncLocalToCloud = useCallback(async () => {
    if (!isCloudMode || !userId) return 0;
    const toUpload = localState.transactions.slice(0, 120);
    const batch = writeBatch(db);
    for (const tx of toUpload) {
      const id = generateSafeId('imp');
      batch.set(doc(db, 'users', userId, 'transactions', id), {
        userId,
        title: tx.title.trim().slice(0, 80) || 'Lançamento',
        type: tx.type,
        amount: sanitizeAmount(tx.amount),
        category: sanitizeCategory(tx.type, tx.category),
        date: sanitizeDateString(tx.date),
        status: tx.status,
        paymentMethod: sanitizePaymentMethod(tx.paymentMethod),
        recurring: Boolean(tx.recurring),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const g of localState.goals.slice(0, 15)) {
      const id = generateSafeId('goal');
      batch.set(doc(db, 'users', userId, 'goals', id), {
        userId,
        title: g.title.trim().slice(0, 80) || 'Meta',
        targetAmount: sanitizeAmount(g.targetAmount),
        currentAmount: sanitizeAmount(g.currentAmount, true),
        targetDate: sanitizeDateString(g.targetDate),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
      return toUpload.length;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${userId}`);
    }
  }, [isCloudMode, userId, localState]);

  const importState = useCallback(
    async (next: FinanceState) => {
      if (isCloudMode && userId) {
        const batch = writeBatch(db);
        const txs = Array.isArray(next.transactions) ? next.transactions.slice(0, 200) : [];
        for (const tx of txs) {
          const id = generateSafeId('imp');
          batch.set(doc(db, 'users', userId, 'transactions', id), {
            userId,
            title: String(tx.title ?? 'Lançamento').trim().slice(0, 80) || 'Lançamento',
            type: tx.type === 'income' ? 'income' : 'expense',
            amount: sanitizeAmount(Number(tx.amount ?? 1)),
            category: sanitizeCategory(
              tx.type === 'income' ? 'income' : 'expense',
              tx.category as CategoryId,
            ),
            date: sanitizeDateString(String(tx.date ?? getTodayISO())),
            status: tx.status === 'paid' ? 'paid' : 'pending',
            paymentMethod: sanitizePaymentMethod((tx.paymentMethod ?? 'pix') as PaymentMethod),
            recurring: Boolean(tx.recurring),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        try {
          await batch.commit();
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, `users/${userId}/transactions`);
        }
      } else {
        setLocalState({
          transactions: Array.isArray(next.transactions) ? next.transactions : [],
          budgets:
            Array.isArray(next.budgets) && next.budgets.length > 0
              ? next.budgets
              : createDefaultBudgets(),
          goals: Array.isArray(next.goals) ? next.goals : [],
        });
      }
    },
    [isCloudMode, userId],
  );

  return {
    state,
    isCloudMode,
    cloudLoading,
    syncError,
    hasLocalData: localState.transactions.length > 0,
    addTransaction,
    updateTransaction,
    toggleTransactionStatus,
    deleteTransaction,
    updateBudgetLimit,
    addGoal,
    contributeGoal,
    deleteGoal,
    clearAllData,
    restoreSampleData,
    syncLocalToCloud,
    importState,
  };
}
