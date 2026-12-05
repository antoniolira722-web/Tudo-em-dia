import { Check, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import {
  CATEGORY_COLOR_SWATCHES,
  CategoryMeta,
  DEFAULT_CATEGORY_IDS,
  TransactionType,
} from '../types/finance';

interface CategoryManagerModalProps {
  open: boolean;
  initialType?: TransactionType;
  expenseCategories: CategoryMeta[];
  incomeCategories: CategoryMeta[];
  customizedDefaultIds: Set<string>;
  onClose: () => void;
  onAddCategory: (input: { label: string; type: TransactionType; color: string }) => CategoryMeta;
  onUpdateCategory: (id: string, patch: { label: string; color: string }) => void;
  onDeleteCategory: (id: string) => void;
}

export function CategoryManagerModal({
  open,
  initialType = 'expense',
  expenseCategories,
  incomeCategories,
  customizedDefaultIds,
  onClose,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
}: CategoryManagerModalProps) {
  const [activeType, setActiveType] = useState<TransactionType>(initialType);
  const [newLabel, setNewLabel] = useState('');
  const [newColor, setNewColor] = useState(CATEGORY_COLOR_SWATCHES[0]);
  const [error, setError] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editColor, setEditColor] = useState(CATEGORY_COLOR_SWATCHES[0]);

  useEffect(() => {
    if (open) {
      setActiveType(initialType);
      setEditingId(null);
      setError('');
    }
  }, [open, initialType]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const list = activeType === 'income' ? incomeCategories : expenseCategories;

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newLabel.trim();
    if (!trimmed) {
      setError('Digite um nome para a nova categoria.');
      return;
    }
    const duplicate = list.some((c) => c.label.toLowerCase() === trimmed.toLowerCase());
    if (duplicate) {
      setError('Já existe uma categoria com esse nome.');
      return;
    }
    onAddCategory({ label: trimmed, type: activeType, color: newColor });
    setNewLabel('');
    setError('');
  };

  const startEdit = (cat: CategoryMeta) => {
    setEditingId(cat.id);
    setEditLabel(cat.label);
    setEditColor(cat.color);
    setError('');
  };

  const commitEdit = (id: string) => {
    const trimmed = editLabel.trim();
    if (!trimmed) {
      setError('O nome da categoria não pode ficar em branco.');
      return;
    }
    onUpdateCategory(id, { label: trimmed, color: editColor });
    setEditingId(null);
    setError('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#20352d]/35 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cat-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[88vh] w-full max-w-[520px] flex-col rounded-[18px] border border-[#dce4dc] bg-white shadow-[0_24px_60px_rgba(32,53,45,0.18)]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#eff3ef] px-6 py-5">
          <div>
            <h2
              id="cat-modal-title"
              className="text-[18px] font-bold tracking-[-0.02em] text-[#20352d]"
            >
              Categorias de despesas e receitas
            </h2>
            <p className="mt-0.5 text-[13px] text-[#5a6b62]">
              Edite nomes e cores ou acrescente novas categorias do seu jeito.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de categorias"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-[#5a6b62] transition-colors hover:bg-[#eff3ef] hover:text-[#20352d]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-5 space-y-5">
          {/* Segmented type switcher */}
          <div
            className="grid grid-cols-2 gap-1 rounded-[10px] bg-[#eff3ef] p-1"
            role="tablist"
            aria-label="Tipo de categorias"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeType === 'expense'}
              onClick={() => {
                setActiveType('expense');
                setEditingId(null);
                setError('');
              }}
              className={`rounded-[7px] py-2 text-[13px] font-semibold transition-colors ${
                activeType === 'expense'
                  ? 'bg-white text-[#a7433d] shadow-[0_1px_2px_rgba(32,53,45,0.08)]'
                  : 'text-[#5a6b62] hover:text-[#20352d]'
              }`}
            >
              Despesas ({expenseCategories.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeType === 'income'}
              onClick={() => {
                setActiveType('income');
                setEditingId(null);
                setError('');
              }}
              className={`rounded-[7px] py-2 text-[13px] font-semibold transition-colors ${
                activeType === 'income'
                  ? 'bg-white text-[#205840] shadow-[0_1px_2px_rgba(32,53,45,0.08)]'
                  : 'text-[#5a6b62] hover:text-[#20352d]'
              }`}
            >
              Receitas ({incomeCategories.length})
            </button>
          </div>

          {/* Add new category form */}
          <form onSubmit={handleAdd} className="space-y-3 border-b border-[#eff3ef] pb-5">
            <label htmlFor="new-category-name" className="block text-[12px] font-semibold text-[#4c5e54]">
              Acrescentar nova categoria de {activeType === 'income' ? 'receita' : 'despesa'}
            </label>
            <div className="flex gap-2">
              <input
                id="new-category-name"
                type="text"
                maxLength={40}
                value={newLabel}
                onChange={(e) => {
                  setNewLabel(e.target.value);
                  if (error) setError('');
                }}
                placeholder={
                  activeType === 'income'
                    ? 'Ex.: Comissões, Aluguel recebido, Vendas'
                    : 'Ex.: Pet, Academia, Farmácia, Viagem'
                }
                className="flex-1 rounded-[10px] border border-[#dce4dc] bg-white px-3 py-2 text-[13px] text-[#20352d] placeholder:text-[#8d9c94] focus:border-[#2d7255] focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-[10px] bg-[#2d7255] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#205840] whitespace-nowrap"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Adicionar
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[12px] text-[#5a6b62]">Cor:</span>
              {CATEGORY_COLOR_SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setNewColor(swatch)}
                  aria-label={`Selecionar cor ${swatch}`}
                  className={`flex h-6 w-6 items-center justify-center rounded-[7px] transition-transform ${
                    newColor === swatch ? 'scale-110 ring-2 ring-[#20352d] ring-offset-1' : 'hover:scale-105'
                  }`}
                  style={{ backgroundColor: swatch }}
                >
                  {newColor === swatch && <Check className="h-3.5 w-3.5 text-white stroke-[2.5]" />}
                </button>
              ))}
            </div>

            {error && (
              <p role="alert" className="text-[12px] font-medium text-[#a7433d]">
                {error}
              </p>
            )}
          </form>

          {/* Existing categories list */}
          <div className="divide-y divide-[#eff3ef]">
            {list.map((cat) => {
              const isDefault = DEFAULT_CATEGORY_IDS.has(cat.id);
              const isCustomizedDefault = isDefault && customizedDefaultIds.has(cat.id);
              const isEditing = editingId === cat.id;

              return (
                <div key={cat.id} className="py-3 first:pt-0 last:pb-0">
                  {isEditing ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        commitEdit(cat.id);
                      }}
                      className="space-y-2.5"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          maxLength={40}
                          autoFocus
                          value={editLabel}
                          onChange={(e) => setEditLabel(e.target.value)}
                          aria-label={`Editar nome de ${cat.label}`}
                          className="flex-1 rounded-[9px] border border-[#2d7255] bg-white px-3 py-1.5 text-[13px] font-medium text-[#20352d] focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="rounded-[9px] bg-[#2d7255] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#205840] whitespace-nowrap"
                        >
                          Salvar
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-[9px] border border-[#dce4dc] px-2.5 py-1.5 text-[12px] font-medium text-[#5a6b62] hover:text-[#20352d]"
                        >
                          Cancelar
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {CATEGORY_COLOR_SWATCHES.map((swatch) => (
                          <button
                            key={swatch}
                            type="button"
                            onClick={() => setEditColor(swatch)}
                            aria-label={`Alterar cor para ${swatch}`}
                            className={`flex h-5 w-5 items-center justify-center rounded-[6px] ${
                              editColor === swatch ? 'ring-2 ring-[#20352d] ring-offset-1' : ''
                            }`}
                            style={{ backgroundColor: swatch }}
                          >
                            {editColor === swatch && (
                              <Check className="h-3 w-3 text-white stroke-[2.5]" />
                            )}
                          </button>
                        ))}
                      </div>
                    </form>
                  ) : (
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="h-3 w-3 shrink-0 rounded-[4px]"
                          style={{ backgroundColor: cat.color }}
                          aria-hidden="true"
                        />
                        <span className="truncate text-[14px] font-semibold text-[#20352d]">
                          {cat.label}
                        </span>
                        <span className="text-[12px] text-[#7c8c83] whitespace-nowrap">
                          · {isDefault ? (isCustomizedDefault ? 'Editada' : 'Padrão') : 'Personalizada'}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEdit(cat)}
                          title="Editar nome e cor"
                          aria-label={`Editar categoria ${cat.label}`}
                          className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[#5a6b62] transition-colors hover:bg-[#e8f2eb] hover:text-[#205840]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>

                        {isCustomizedDefault && (
                          <button
                            type="button"
                            onClick={() => onDeleteCategory(cat.id)}
                            title="Restaurar nome e cor padrão"
                            aria-label={`Restaurar padrão de ${cat.label}`}
                            className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[#5a6b62] transition-colors hover:bg-[#eff3ef] hover:text-[#20352d]"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                        )}

                        {!isDefault && (
                          <button
                            type="button"
                            onClick={() => onDeleteCategory(cat.id)}
                            title="Excluir categoria"
                            aria-label={`Excluir categoria ${cat.label}`}
                            className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[#839289] transition-colors hover:bg-[#fdf0ef] hover:text-[#a7433d]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-end border-t border-[#eff3ef] px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-[10px] border border-[#dce4dc] bg-white px-4 py-2 text-[13px] font-semibold text-[#20352d] transition-colors hover:bg-[#f5f7f3]"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
