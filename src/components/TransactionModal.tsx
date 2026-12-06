import { Camera, X } from 'lucide-react';
import { useEffect } from 'react';
import { CategoryMeta, Transaction, TransactionStatus, TransactionType } from '../types/finance';
import { TransactionForm } from './TransactionForm';

interface TransactionModalProps {
  open: boolean;
  editingTransaction: Transaction | null;
  defaultType?: TransactionType;
  defaultStatus?: TransactionStatus;
  expenseCategories: CategoryMeta[];
  incomeCategories: CategoryMeta[];
  onManageCategories: (type: TransactionType) => void;
  onClose: () => void;
  onSave: (tx: Omit<Transaction, 'id'>, extraInstallments?: Omit<Transaction, 'id'>[]) => void;
  onSwitchToScanner?: () => void;
}

export function TransactionModal({
  open,
  editingTransaction,
  defaultType = 'expense',
  defaultStatus = 'paid',
  expenseCategories,
  incomeCategories,
  onManageCategories,
  onClose,
  onSave,
  onSwitchToScanner,
}: TransactionModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#20352d]/35 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[460px] rounded-[18px] border border-[#dce4dc] bg-white p-6 shadow-[0_24px_60px_rgba(32,53,45,0.18)]">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2
              id="tx-modal-title"
              className="text-[18px] font-bold tracking-[-0.02em] text-[#20352d]"
            >
              {editingTransaction
                ? 'Editar lançamento'
                : defaultStatus === 'pending'
                  ? 'Agendar conta a pagar'
                  : 'Novo lançamento'}
            </h2>
            <p className="mt-0.5 text-[13px] text-[#5a6b62]">
              {editingTransaction
                ? 'Atualize os dados abaixo para recalcular seus gráficos.'
                : 'Leva só alguns segundos para registrar.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-[#5a6b62] transition-colors hover:bg-[#eff3ef] hover:text-[#20352d]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!editingTransaction && onSwitchToScanner && (
          <button
            type="button"
            onClick={onSwitchToScanner}
            className="mb-4 flex w-full items-center justify-center gap-2 rounded-[10px] border border-[#cde0d3] bg-[#f2f8f4] px-3.5 py-2.5 text-[13px] font-semibold text-[#205840] transition-colors hover:bg-[#e8f2eb]"
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
            Tirar foto ou enviar conta para preencher sozinho
          </button>
        )}

        <TransactionForm
          initialData={editingTransaction}
          defaultType={defaultType}
          defaultStatus={defaultStatus}
          expenseCategories={expenseCategories}
          incomeCategories={incomeCategories}
          onManageCategories={onManageCategories}
          onSubmit={(data, extraInstallments) => {
            onSave(data, extraInstallments);
            onClose();
          }}
          onCancel={onClose}
        />
      </div>
    </div>
  );
}
