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
import { useCallback, useEffect, useMemo, useState } from 'react';
import { createDefaultBudgets, createEmptyState } from '../data/seedData';
import { OperationType, db, handleFirestoreError } from '../firebase';
import {
  ALL_CATEGORIES,
  CATEGORY_COLOR_SWATCHES,
  CategoryBudget,
  CategoryId,
  CategoryMeta,
  DEFAULT_CATEGORY_IDS,
  EXPENSE_CATEGORY_LIST,
  ExpenseCategoryId,
  FinanceState,
  INCOME_CATEGORY_LIST,
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
  SavingsGoal,
  Transaction,
  TransactionType,
} from '../types/finance';
import { getTodayISO } from '../utils/format';

const LEGACY_STORAGE_KEY = 'tudo-em-dia-financas-v1';
const STORAGE_KEY = 'tudo-em-dia-financas-v2';
const LEGACY_DEMO_GOAL_IDS = new Set(['goal-1', 'goal-2', 'goal-3']);

function generateSafeId(prefix: string): string {
  const raw =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

function generateCategoryId(label: string): string {
  const slug = label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 28);
  const suffix = Math.random().toString(36).slice(2, 6).replace(/[^a-z0-9]/g, 'x');
  const candidate = `cat_${slug || 'nova'}_${suffix}`;
  return candidate.slice(0, 48);
}

function isValidCategorySlug(val: string): boolean {
  return typeof val === 'string' && val.length >= 1 && val.length <= 48 && /^[a-z0-9_-]+$/.test(val);
}

function sanitizeHexColor(val: string): string {
  return /^#[0-9a-fA-F]{6}$/.test(val) ? val : CATEGORY_COLOR_SWATCHES[0];
}

function sanitizeCategoryLabel(val: string): string {
  return val.trim().slice(0, 40);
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

function sanitizeCategory(
  type: TransactionType,
  category: CategoryId,
  categoryMap: Record<string, CategoryMeta>,
): CategoryId {
  const found = categoryMap[category];
  if (found && found.type === type && isValidCategorySlug(found.id)) {
    return found.id;
  }
  return type === 'income' ? 'outros_ganhos' : 'outros';
}

function sanitizePaymentMethod(method: PaymentMethod): PaymentMethod {
  return method in PAYMENT_METHOD_LABELS ? method : 'pix';
}

function mergeCategoryLists(customList: CategoryMeta[]): {
  expenseCategories: CategoryMeta[];
  incomeCategories: CategoryMeta[];
  categoryMap: Record<string, CategoryMeta>;
  customizedDefaultIds: Set<string>;
} {
  const customById = new Map<string, CategoryMeta>();
  const customizedDefaultIds = new Set<string>();

  for (const item of customList) {
    if (!item || !isValidCategorySlug(item.id) || !item.label?.trim()) continue;
    const cleanItem: CategoryMeta = {
      id: item.id,
      label: sanitizeCategoryLabel(item.label),
      type: item.type === 'income' ? 'income' : 'expense',
      color: sanitizeHexColor(item.color),
      isDefault: DEFAULT_CATEGORY_IDS.has(item.id),
    };
    customById.set(item.id, cleanItem);
    if (DEFAULT_CATEGORY_IDS.has(item.id)) {
      customizedDefaultIds.add(item.id);
    }
  }

  const expenseCategories: CategoryMeta[] = EXPENSE_CATEGORY_LIST.map((def) => {
    const override = customById.get(def.id);
    return override && override.type === 'expense' ? { ...def, label: override.label, color: override.color } : def;
  });

  const incomeCategories: CategoryMeta[] = INCOME_CATEGORY_LIST.map((def) => {
    const override = customById.get(def.id);
    return override && override.type === 'income' ? { ...def, label: override.label, color: override.color } : def;
  });

  for (const item of customById.values()) {
    if (DEFAULT_CATEGORY_IDS.has(item.id)) continue;
    if (item.type === 'income') {
      incomeCategories.push(item);
    } else {
      expenseCategories.push(item);
    }
  }

  const categoryMap: Record<string, CategoryMeta> = { ...ALL_CATEGORIES };
  for (const c of expenseCategories) categoryMap[c.id] = c;
  for (const c of incomeCategories) categoryMap[c.id] = c;

  return { expenseCategories, incomeCategories, categoryMap, customizedDefaultIds };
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
          categories: Array.isArray(parsed.categories) ? parsed.categories : [],
        };
      }
    }

    // One-time cleanup of legacy storage: keep only real user entries, discard old seed examples
    const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacyRaw) {
      localStorage.removeItem(LEGACY_STORAGE_KEY);
      const parsed = JSON.parse(legacyRaw) as Partial<FinanceState>;
      const realTransactions = Array.isArray(parsed.transactions)
        ? parsed.transactions.filter(
            (tx) => typeof tx?.id === 'string' && !tx.id.startsWith('seed-') && !tx.id.startsWith('demo-'),
          )
        : [];
      const realGoals = Array.isArray(parsed.goals)
        ? parsed.goals.filter((g) => typeof g?.id === 'string' && !LEGACY_DEMO_GOAL_IDS.has(g.id))
        : [];
      return {
        transactions: realTransactions,
        budgets: createDefaultBudgets(),
        goals: realGoals,
        categories: [],
      };
    }
  } catch {
    // Fallback to empty state if localStorage is unavailable
  }
  return { ...createEmptyState(), categories: [] };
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
  const [cloudCategories, setCloudCategories] = useState<CategoryMeta[]>([]);
  const [cloudLoadedFlags, setCloudLoadedFlags] = useState({
    tx: false,
    budgets: false,
    goals: false,
    categories: false,
  });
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
      setCloudLoadedFlags({ tx: false, budgets: false, goals: false, categories: false });
      return;
    }

    const txPath = `users/${userId}/transactions`;
    const budgetPath = `users/${userId}/budgets`;
    const goalPath = `users/${userId}/goals`;
    const categoryPath = `users/${userId}/categories`;

    const txQuery = query(
      collection(db, txPath),
      where('userId', '==', userId),
      limit(500),
    );
    const budgetQuery = query(
      collection(db, budgetPath),
      where('userId', '==', userId),
      limit(80),
    );
    const goalQuery = query(
      collection(db, goalPath),
      where('userId', '==', userId),
      limit(50),
    );
    const categoryQuery = query(
      collection(db, categoryPath),
      where('userId', '==', userId),
      limit(100),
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

    const unsubCategories = onSnapshot(
      categoryQuery,
      (snap) => {
        const list: CategoryMeta[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            label: String(data.label ?? d.id),
            type: data.type === 'income' ? 'income' : 'expense',
            color: sanitizeHexColor(String(data.color ?? CATEGORY_COLOR_SWATCHES[0])),
            isDefault: DEFAULT_CATEGORY_IDS.has(d.id),
          };
        });
        setCloudCategories(list);
        setCloudLoadedFlags((prev) => ({ ...prev, categories: true }));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, categoryPath);
      },
    );

    return () => {
      unsubTx();
      unsubBudgets();
      unsubGoals();
      unsubCategories();
    };
  }, [userId, cloudReady]);

  const activeCustomCategories = isCloudMode ? cloudCategories : (localState.categories ?? []);

  const { expenseCategories, incomeCategories, categoryMap, customizedDefaultIds } = useMemo(
    () => mergeCategoryLists(activeCustomCategories),
    [activeCustomCategories],
  );

  // Merge budgets across all built-in + custom expense categories
  const mergedBudgets = useMemo<CategoryBudget[]>(() => {
    const rawBudgets = isCloudMode ? cloudBudgets : localState.budgets;
    return expenseCategories.map((cat) => {
      const found = rawBudgets.find((b) => b.category === cat.id);
      return found ?? { category: cat.id, limit: 0 };
    });
  }, [isCloudMode, cloudBudgets, localState.budgets, expenseCategories]);

  const state: FinanceState = isCloudMode
    ? {
        transactions: cloudTransactions,
        budgets: mergedBudgets,
        goals: cloudGoals,
        categories: cloudCategories,
      }
    : {
        ...localState,
        budgets: mergedBudgets,
      };

  const cloudLoading =
    Boolean(userId) &&
    (!cloudReady ||
      !cloudLoadedFlags.tx ||
      !cloudLoadedFlags.budgets ||
      !cloudLoadedFlags.goals ||
      !cloudLoadedFlags.categories);

  const addCategory = useCallback(
    (input: { label: string; type: TransactionType; color: string }): CategoryMeta => {
      const cleanLabel = sanitizeCategoryLabel(input.label) || 'Nova categoria';
      const cleanColor = sanitizeHexColor(input.color);
      const id = generateCategoryId(cleanLabel);
      const created: CategoryMeta = {
        id,
        label: cleanLabel,
        type: input.type,
        color: cleanColor,
        isDefault: false,
      };

      if (isCloudMode && userId) {
        const docPath = `users/${userId}/categories/${id}`;
        void setDoc(doc(db, 'users', userId, 'categories', id), {
          userId,
          id,
          label: cleanLabel,
          type: input.type,
          color: cleanColor,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch((error) => {
          setSyncError('Erro ao salvar categoria na nuvem.');
          handleFirestoreError(error, OperationType.CREATE, docPath);
        });
      } else {
        setLocalState((prev) => ({
          ...prev,
          categories: [...(prev.categories ?? []), created],
        }));
      }

      return created;
    },
    [isCloudMode, userId],
  );

  const updateCategory = useCallback(
    (id: string, patch: { label: string; color: string }) => {
      const existingMeta = categoryMap[id];
      if (!existingMeta || !isValidCategorySlug(id)) return;

      const cleanLabel = sanitizeCategoryLabel(patch.label) || existingMeta.label;
      const cleanColor = sanitizeHexColor(patch.color);

      if (isCloudMode && userId) {
        const existsInCloud = cloudCategories.some((c) => c.id === id);
        const docPath = `users/${userId}/categories/${id}`;
        const ref = doc(db, 'users', userId, 'categories', id);

        if (existsInCloud) {
          void updateDoc(ref, {
            label: cleanLabel,
            color: cleanColor,
            updatedAt: serverTimestamp(),
          }).catch((error) => {
            setSyncError('Erro ao atualizar categoria na nuvem.');
            handleFirestoreError(error, OperationType.UPDATE, docPath);
          });
        } else {
          void setDoc(ref, {
            userId,
            id,
            label: cleanLabel,
            type: existingMeta.type,
            color: cleanColor,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }).catch((error) => {
            setSyncError('Erro ao salvar alteração da categoria na nuvem.');
            handleFirestoreError(error, OperationType.CREATE, docPath);
          });
        }
      } else {
        setLocalState((prev) => {
          const list = prev.categories ?? [];
          const exists = list.some((c) => c.id === id);
          const nextCategories = exists
            ? list.map((c) => (c.id === id ? { ...c, label: cleanLabel, color: cleanColor } : c))
            : [
                ...list,
                {
                  id,
                  label: cleanLabel,
                  type: existingMeta.type,
                  color: cleanColor,
                  isDefault: DEFAULT_CATEGORY_IDS.has(id),
                },
              ];
          return { ...prev, categories: nextCategories };
        });
      }
    },
    [isCloudMode, userId, categoryMap, cloudCategories],
  );

  const deleteCategory = useCallback(
    (id: string) => {
      if (!isValidCategorySlug(id)) return;
      const isDefault = DEFAULT_CATEGORY_IDS.has(id);

      if (isCloudMode && userId) {
        const docPath = `users/${userId}/categories/${id}`;
        void deleteDoc(doc(db, 'users', userId, 'categories', id)).catch((error) => {
          setSyncError('Erro ao remover categoria na nuvem.');
          handleFirestoreError(error, OperationType.DELETE, docPath);
        });
        if (!isDefault && cloudBudgets.some((b) => b.category === id)) {
          void deleteDoc(doc(db, 'users', userId, 'budgets', id)).catch(() => {
            // ignore optional budget cleanup error
          });
        }
      } else {
        setLocalState((prev) => ({
          ...prev,
          categories: (prev.categories ?? []).filter((c) => c.id !== id),
          budgets: isDefault ? prev.budgets : prev.budgets.filter((b) => b.category !== id),
        }));
      }
    },
    [isCloudMode, userId, cloudBudgets],
  );

  const addTransaction = useCallback(
    (tx: Omit<Transaction, 'id'>): Transaction => {
      const id = generateSafeId('tx');
      const cleanTitle = tx.title.trim().slice(0, 80) || 'Lançamento';
      const cleanCategory = sanitizeCategory(tx.type, tx.category, categoryMap);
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
    [isCloudMode, userId, categoryMap],
  );

  const addTransactionsBatch = useCallback(
    (txList: Omit<Transaction, 'id'>[]): Transaction[] => {
      if (txList.length === 0) return [];
      const created: Transaction[] = txList.map((tx) => ({
        id: generateSafeId('tx'),
        title: tx.title.trim().slice(0, 80) || 'Lançamento',
        type: tx.type,
        amount: sanitizeAmount(tx.amount),
        category: sanitizeCategory(tx.type, tx.category, categoryMap),
        date: sanitizeDateString(tx.date),
        status: tx.status,
        paymentMethod: sanitizePaymentMethod(tx.paymentMethod),
        recurring: Boolean(tx.recurring),
      }));

      if (isCloudMode && userId) {
        const batch = writeBatch(db);
        for (const cleanTx of created) {
          batch.set(doc(db, 'users', userId, 'transactions', cleanTx.id), {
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
          });
        }
        void batch.commit().catch((error) => {
          setSyncError('Erro ao salvar parcelas na nuvem.');
          handleFirestoreError(error, OperationType.WRITE, `users/${userId}/transactions`);
        });
      } else {
        setLocalState((prev) => ({
          ...prev,
          transactions: [...created, ...prev.transactions],
        }));
      }

      return created;
    },
    [isCloudMode, userId, categoryMap],
  );

  const updateTransaction = useCallback(
    (id: string, patch: Partial<Omit<Transaction, 'id'>>) => {
      if (isCloudMode && userId) {
        const existingTx = cloudTransactions.find((t) => t.id === id);
        if (!existingTx) return;
        const nextType = patch.type ?? existingTx.type;
        const nextCategory = sanitizeCategory(
          nextType,
          patch.category ?? existingTx.category,
          categoryMap,
        );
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
    [isCloudMode, userId, cloudTransactions, categoryMap],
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
      if (!isValidCategorySlug(category)) return;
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
      setLocalState((prev) => ({
        transactions: [],
        budgets: createDefaultBudgets(),
        goals: [],
        categories: prev.categories ?? [],
      }));
    }
  }, [isCloudMode, userId, cloudTransactions, cloudBudgets, cloudGoals]);

  // Migrate local existing transactions and custom categories into cloud on explicit user click
  const syncLocalToCloud = useCallback(async () => {
    if (!isCloudMode || !userId) return 0;
    const toUpload = localState.transactions.slice(0, 120);
    const batch = writeBatch(db);
    for (const cat of (localState.categories ?? []).slice(0, 40)) {
      if (!isValidCategorySlug(cat.id)) continue;
      batch.set(doc(db, 'users', userId, 'categories', cat.id), {
        userId,
        id: cat.id,
        label: sanitizeCategoryLabel(cat.label) || cat.id,
        type: cat.type === 'income' ? 'income' : 'expense',
        color: sanitizeHexColor(cat.color),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const tx of toUpload) {
      const id = generateSafeId('imp');
      batch.set(doc(db, 'users', userId, 'transactions', id), {
        userId,
        title: tx.title.trim().slice(0, 80) || 'Lançamento',
        type: tx.type,
        amount: sanitizeAmount(tx.amount),
        category: isValidCategorySlug(tx.category)
          ? tx.category
          : sanitizeCategory(tx.type, tx.category, categoryMap),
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
  }, [isCloudMode, userId, localState, categoryMap]);

  const importState = useCallback(
    async (next: FinanceState) => {
      if (isCloudMode && userId) {
        const batch = writeBatch(db);
        const importedCats = Array.isArray(next.categories) ? next.categories.slice(0, 40) : [];
        for (const cat of importedCats) {
          if (!cat || !isValidCategorySlug(cat.id)) continue;
          batch.set(doc(db, 'users', userId, 'categories', cat.id), {
            userId,
            id: cat.id,
            label: sanitizeCategoryLabel(String(cat.label ?? cat.id)) || cat.id,
            type: cat.type === 'income' ? 'income' : 'expense',
            color: sanitizeHexColor(String(cat.color ?? CATEGORY_COLOR_SWATCHES[0])),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        const txs = Array.isArray(next.transactions) ? next.transactions.slice(0, 200) : [];
        for (const tx of txs) {
          const id = generateSafeId('imp');
          const txType: TransactionType = tx.type === 'income' ? 'income' : 'expense';
          batch.set(doc(db, 'users', userId, 'transactions', id), {
            userId,
            title: String(tx.title ?? 'Lançamento').trim().slice(0, 80) || 'Lançamento',
            type: txType,
            amount: sanitizeAmount(Number(tx.amount ?? 1)),
            category: isValidCategorySlug(String(tx.category ?? ''))
              ? String(tx.category)
              : sanitizeCategory(txType, tx.category as CategoryId, categoryMap),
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
          categories: Array.isArray(next.categories) ? next.categories : [],
        });
      }
    },
    [isCloudMode, userId, categoryMap],
  );

  return {
    state,
    expenseCategories,
    incomeCategories,
    categoryMap,
    customizedDefaultIds,
    isCloudMode,
    cloudLoading,
    syncError,
    hasLocalData: localState.transactions.length > 0,
    addCategory,
    updateCategory,
    deleteCategory,
    addTransaction,
    addTransactionsBatch,
    updateTransaction,
    toggleTransactionStatus,
    deleteTransaction,
    updateBudgetLimit,
    addGoal,
    contributeGoal,
    deleteGoal,
    clearAllData,
    syncLocalToCloud,
    importState,
  };
}
