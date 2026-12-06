import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  CategoryId,
  CategoryMeta,
  EXPENSE_CATEGORY_LIST,
  INCOME_CATEGORY_LIST,
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
  Transaction,
  TransactionStatus,
  TransactionType,
} from '../types/finance';
import { formatBRL, formatMonthShort, getTodayISO, shiftMonthKey } from '../utils/format';
import {
  InstallmentAmountMode,
  buildInstallmentTransactions,
} from '../utils/installments';

const INSTALLMENT_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 15, 18, 24];

interface TransactionFormProps {
  initialData?: Transaction | null;
  defaultType?: TransactionType;
  defaultStatus?: TransactionStatus;
  allowInstallments?: boolean;
  initialInstallments?: number;
  expenseCategories?: CategoryMeta[];
  incomeCategories?: CategoryMeta[];
  onManageCategories?: (type: TransactionType) => void;
  onSubmit: (tx: Omit<Transaction, 'id'>, extraInstallments?: Omit<Transaction, 'id'>[]) => void;
  onCancel?: () => void;
  compact?: boolean;
}

export function TransactionForm({
  initialData,
  defaultType = 'expense',
  defaultStatus = 'paid',
  allowInstallments,
  initialInstallments = 1,
  expenseCategories = EXPENSE_CATEGORY_LIST,
  incomeCategories = INCOME_CATEGORY_LIST,
  onManageCategories,
  onSubmit,
  onCancel,
  compact = false,
}: TransactionFormProps) {
  const canSplitInstallments = allowInstallments ?? !initialData;

  const [type, setType] = useState<TransactionType>(initialData?.type ?? defaultType);
  const [title, setTitle] = useState(initialData?.title ?? '');
  const [amountRaw, setAmountRaw] = useState(
    initialData ? initialData.amount.toFixed(2).replace('.', ',') : '',
  );
  const [category, setCategory] = useState<CategoryId>(
    initialData?.category ??
      (defaultType === 'income'
        ? (incomeCategories[0]?.id ?? 'salario')
        : (expenseCategories[1]?.id ?? expenseCategories[0]?.id ?? 'alimentacao')),
  );
  const [date, setDate] = useState(initialData?.date ?? getTodayISO());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    initialData?.paymentMethod ?? 'pix',
  );
  const [status, setStatus] = useState<TransactionStatus>(initialData?.status ?? defaultStatus);
  const [recurring, setRecurring] = useState(Boolean(initialData?.recurring));
  const [installments, setInstallments] = useState<number>(
    canSplitInstallments ? Math.max(1, Math.min(24, initialInstallments)) : 1,
  );
  const [amountMode, setAmountMode] = useState<InstallmentAmountMode>('total');
  const [error, setError] = useState('');

  useEffect(() => {
    if (initialData) {
      setType(initialData.type);
      setTitle(initialData.title);
      setAmountRaw(initialData.amount.toFixed(2).replace('.', ','));
      setCategory(initialData.category);
      setDate(initialData.date);
      setPaymentMethod(initialData.paymentMethod);
      setStatus(initialData.status);
      setRecurring(Boolean(initialData.recurring));
      setInstallments(canSplitInstallments ? Math.max(1, Math.min(24, initialInstallments)) : 1);
      setAmountMode('total');
      setError('');
    }
  }, [initialData, canSplitInstallments, initialInstallments]);

  const categories = type === 'income' ? incomeCategories : expenseCategories;

  // Ensure selected category stays valid if a custom category was deleted
  useEffect(() => {
    const validIds = categories.map((c) => c.id);
    if (validIds.length > 0 && !validIds.includes(category)) {
      setCategory(validIds[0]);
    }
  }, [categories, category]);

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    if (nextType === 'income') {
      setInstallments(1);
    }
    const nextList = nextType === 'income' ? incomeCategories : expenseCategories;
    const validIds = nextList.map((c) => c.id);
    if (!validIds.includes(category)) {
      setCategory(nextList[0]?.id ?? (nextType === 'income' ? 'salario' : 'alimentacao'));
    }
  };

  const parsedAmountPreview = useMemo(() => {
    const normalized = amountRaw.replace(/\./g, '').replace(',', '.').replace(/[^\d.]/g, '');
    const parsed = Number.parseFloat(normalized);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }, [amountRaw]);

  const installmentPreview = useMemo(() => {
    if (!canSplitInstallments || type !== 'expense' || installments <= 1) return null;
    const startMonth = date.slice(0, 7);
    const endMonth = /^\d{4}-\d{2}$/.test(startMonth)
      ? shiftMonthKey(startMonth, installments - 1)
      : startMonth;
    const perParcel =
      parsedAmountPreview > 0
        ? amountMode === 'per_installment'
          ? Math.round(parsedAmountPreview * 100) / 100
          : Math.round((parsedAmountPreview / installments) * 100) / 100
        : 0;
    const total =
      parsedAmountPreview > 0
        ? amountMode === 'per_installment'
          ? Math.round(perParcel * installments * 100) / 100
          : Math.round(parsedAmountPreview * 100) / 100
        : 0;
    return {
      startLabel: /^\d{4}-\d{2}$/.test(startMonth) ? formatMonthShort(startMonth) : '',
      endLabel: /^\d{4}-\d{2}$/.test(endMonth) ? formatMonthShort(endMonth) : '',
      perParcel,
      total,
    };
  }, [canSplitInstallments, type, installments, date, parsedAmountPreview, amountMode]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanedTitle = title.trim();
    if (!cleanedTitle) {
      setError('Informe uma descrição para o lançamento.');
      return;
    }

    const normalized = amountRaw.replace(/\./g, '').replace(',', '.').replace(/[^\d.]/g, '');
    const parsedAmount = Number.parseFloat(normalized);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Informe um valor válido maior que zero.');
      return;
    }

    const baseTx: Omit<Transaction, 'id'> = {
      title: cleanedTitle,
      type,
      amount: Math.round(parsedAmount * 100) / 100,
      category,
      date,
      paymentMethod,
      status,
      recurring: installments > 1 ? false : recurring,
    };

    if (canSplitInstallments && type === 'expense' && installments > 1) {
      const { first, rest } = buildInstallmentTransactions(baseTx, installments, amountMode);
      onSubmit(first, rest);
    } else {
      onSubmit(baseTx);
    }

    if (!initialData) {
      setTitle('');
      setAmountRaw('');
      setInstallments(1);
      setAmountMode('total');
      setError('');
    }
  };

  const showInstallmentRow = canSplitInstallments && type === 'expense';
  const isSplit = showInstallmentRow && installments > 1;
  const installmentOptions = INSTALLMENT_OPTIONS.includes(installments)
    ? INSTALLMENT_OPTIONS
    : [...INSTALLMENT_OPTIONS, installments].sort((a, b) => a - b);

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
      {/* Type segmented control */}
      <div
        className="grid grid-cols-2 gap-1 rounded-[10px] bg-[#eff3ef] p-1"
        role="tablist"
        aria-label="Tipo de lançamento"
      >
        <button
          type="button"
          role="tab"
          aria-selected={type === 'expense'}
          onClick={() => handleTypeChange('expense')}
          className={`rounded-[7px] py-2 text-[13px] font-semibold transition-colors ${
            type === 'expense'
              ? 'bg-white text-[#a7433d] shadow-[0_1px_2px_rgba(32,53,45,0.08)]'
              : 'text-[#5a6b62] hover:text-[#20352d]'
          }`}
        >
          Despesa
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={type === 'income'}
          onClick={() => handleTypeChange('income')}
          className={`rounded-[7px] py-2 text-[13px] font-semibold transition-colors ${
            type === 'income'
              ? 'bg-white text-[#205840] shadow-[0_1px_2px_rgba(32,53,45,0.08)]'
              : 'text-[#5a6b62] hover:text-[#20352d]'
          }`}
        >
          Receita
        </button>
      </div>

      <div>
        <label
          htmlFor={compact ? 'quick-title' : 'modal-title'}
          className="mb-1.5 block text-[12px] font-semibold text-[#4c5e54]"
        >
          Descrição
        </label>
        <input
          id={compact ? 'quick-title' : 'modal-title'}
          type="text"
          maxLength={80}
          required
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            if (error) setError('');
          }}
          placeholder={type === 'income' ? 'Ex.: salário, projeto freelance' : 'Ex.: conta de luz, mercado, TV'}
          className="w-full rounded-[10px] border border-[#dce4dc] bg-white px-3 py-2.5 text-[14px] text-[#20352d] placeholder:text-[#8d9c94] focus:border-[#2d7255] focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label
            htmlFor={compact ? 'quick-amount' : 'modal-amount'}
            className="mb-1.5 block text-[12px] font-semibold text-[#4c5e54]"
          >
            {isSplit
              ? amountMode === 'per_installment'
                ? 'Valor da parcela (R$)'
                : 'Valor total (R$)'
              : 'Valor (R$)'}
          </label>
          <input
            id={compact ? 'quick-amount' : 'modal-amount'}
            type="text"
            inputMode="decimal"
            required
            value={amountRaw}
            onChange={(e) => {
              setAmountRaw(e.target.value);
              if (error) setError('');
            }}
            placeholder="0,00"
            className="w-full rounded-[10px] border border-[#dce4dc] bg-white px-3 py-2.5 font-mono text-[14px] tabular-nums text-[#20352d] placeholder:text-[#8d9c94] focus:border-[#2d7255] focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor={compact ? 'quick-date' : 'modal-date'}
            className="mb-1.5 block text-[12px] font-semibold text-[#4c5e54]"
          >
            {isSplit ? '1ª parcela em' : status === 'pending' ? 'Vencimento' : 'Data'}
          </label>
          <input
            id={compact ? 'quick-date' : 'modal-date'}
            type="date"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full rounded-[10px] border border-[#dce4dc] bg-white px-3 py-2.5 text-[14px] tabular-nums text-[#20352d] focus:border-[#2d7255] focus:outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label
              htmlFor={compact ? 'quick-category' : 'modal-category'}
              className="block text-[12px] font-semibold text-[#4c5e54]"
            >
              Categoria
            </label>
            {onManageCategories && (
              <button
                type="button"
                onClick={() => onManageCategories(type)}
                className="text-[11px] font-semibold text-[#2d7255] hover:text-[#205840] hover:underline whitespace-nowrap"
              >
                + Editar
              </button>
            )}
          </div>
          <select
            id={compact ? 'quick-category' : 'modal-category'}
            value={category}
            onChange={(e) => setCategory(e.target.value as CategoryId)}
            className="w-full rounded-[10px] border border-[#dce4dc] bg-white px-3 py-2.5 text-[14px] text-[#20352d] focus:border-[#2d7255] focus:outline-none"
          >
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor={compact ? 'quick-method' : 'modal-method'}
            className="mb-1.5 block text-[12px] font-semibold text-[#4c5e54]"
          >
            Forma
          </label>
          <select
            id={compact ? 'quick-method' : 'modal-method'}
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
            className="w-full rounded-[10px] border border-[#dce4dc] bg-white px-3 py-2.5 text-[14px] text-[#20352d] focus:border-[#2d7255] focus:outline-none"
          >
            {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((method) => (
              <option key={method} value={method}>
                {PAYMENT_METHOD_LABELS[method]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Parcelamento selector for new expenses */}
      {showInstallmentRow && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <label
              htmlFor={compact ? 'quick-installments' : 'modal-installments'}
              className="text-[12px] font-semibold text-[#4c5e54]"
            >
              Parcelamento
            </label>
            <select
              id={compact ? 'quick-installments' : 'modal-installments'}
              value={installments}
              onChange={(e) => {
                const next = Number(e.target.value);
                setInstallments(next);
                if (next > 1) {
                  setRecurring(false);
                }
              }}
              className="rounded-[9px] border border-[#dce4dc] bg-white px-2.5 py-1.5 text-[13px] font-semibold text-[#20352d] focus:border-[#2d7255] focus:outline-none"
            >
              {installmentOptions.map((n) => (
                <option key={n} value={n}>
                  {n === 1 ? 'À vista (1x)' : `${n}x parcelas`}
                </option>
              ))}
            </select>
          </div>

          {isSplit && installmentPreview && (
            <div className="rounded-[12px] border border-[#d6e4da] bg-[#f3f8f4] p-3 text-[12px]">
              <div className="mb-2 grid grid-cols-2 gap-1 rounded-[8px] bg-white/80 p-0.5 border border-[#e0ebe3]">
                <button
                  type="button"
                  onClick={() => setAmountMode('total')}
                  className={`rounded-[6px] py-1 text-[11px] font-semibold transition-colors ${
                    amountMode === 'total'
                      ? 'bg-[#2d7255] text-white'
                      : 'text-[#5a6b62] hover:text-[#20352d]'
                  }`}
                >
                  Dividir valor total
                </button>
                <button
                  type="button"
                  onClick={() => setAmountMode('per_installment')}
                  className={`rounded-[6px] py-1 text-[11px] font-semibold transition-colors ${
                    amountMode === 'per_installment'
                      ? 'bg-[#2d7255] text-white'
                      : 'text-[#5a6b62] hover:text-[#20352d]'
                  }`}
                >
                  Valor de cada parcela
                </button>
              </div>

              <p className="font-semibold text-[#20352d] tabular-nums">
                {installmentPreview.perParcel > 0 ? (
                  <>
                    {installments}x de{' '}
                    <span className="font-mono text-[#205840]">
                      {formatBRL(installmentPreview.perParcel)}
                    </span>{' '}
                    <span className="font-normal text-[#5a6b62]">
                      (total {formatBRL(installmentPreview.total)})
                    </span>
                  </>
                ) : (
                  <>Serão criadas {installments} parcelas mensais automaticamente.</>
                )}
              </p>
              {installmentPreview.startLabel && installmentPreview.endLabel && (
                <p className="mt-0.5 text-[11px] text-[#5a6b62]">
                  De {installmentPreview.startLabel} até {installmentPreview.endLabel} · Próximas
                  parcelas entram como Pendente.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
        <div className="flex items-center gap-4 text-[13px] text-[#20352d]">
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="radio"
              name={compact ? 'quick-status' : 'modal-status'}
              checked={status === 'paid'}
              onChange={() => setStatus('paid')}
              className="h-4 w-4 accent-[#2d7255]"
            />
            <span>{type === 'income' ? 'Recebido' : isSplit ? '1ª paga' : 'Pago'}</span>
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="radio"
              name={compact ? 'quick-status' : 'modal-status'}
              checked={status === 'pending'}
              onChange={() => setStatus('pending')}
              className="h-4 w-4 accent-[#2d7255]"
            />
            <span>{isSplit ? 'Todas pendentes' : 'Pendente'}</span>
          </label>
        </div>

        {!isSplit && (
          <label className="inline-flex cursor-pointer items-center gap-2 text-[12px] text-[#5a6b62]">
            <input
              type="checkbox"
              checked={recurring}
              onChange={(e) => setRecurring(e.target.checked)}
              className="h-4 w-4 rounded accent-[#2d7255]"
            />
            <span>Fixo mensal</span>
          </label>
        )}
      </div>

      {error && (
        <p role="alert" className="text-[12px] font-medium text-[#a7433d]">
          {error}
        </p>
      )}

      <div className="flex items-center gap-2.5 pt-1">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 rounded-[10px] border border-[#dce4dc] bg-white px-4 py-2.5 text-[14px] font-semibold text-[#20352d] transition-colors hover:bg-[#f5f7f3]"
          >
            Cancelar
          </button>
        )}
        <button
          type="submit"
          className="flex-1 rounded-[10px] bg-[#2d7255] px-4 py-2.5 text-[14px] font-semibold text-white transition-colors hover:bg-[#205840]"
        >
          {initialData && !canSplitInstallments
            ? 'Salvar alterações'
            : isSplit
              ? `Lançar em ${installments}x`
              : 'Adicionar lançamento'}
        </button>
      </div>
    </form>
  );
}

