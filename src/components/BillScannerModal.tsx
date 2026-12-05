import { Camera, Check, FileText, Loader2, Pencil, RotateCcw, Upload, X } from 'lucide-react';
import { ChangeEvent, DragEvent, useCallback, useEffect, useRef, useState } from 'react';
import {
  CategoryMeta,
  PAYMENT_METHOD_LABELS,
  Transaction,
  TransactionType,
  resolveCategoryMeta,
} from '../types/finance';
import { formatBRL, formatDateLong, getDaysInMonth, getTodayISO, shiftMonthKey } from '../utils/format';
import { TransactionForm } from './TransactionForm';

interface BillScannerModalProps {
  open: boolean;
  expenseCategories: CategoryMeta[];
  incomeCategories: CategoryMeta[];
  categoryMap: Record<string, CategoryMeta>;
  onManageCategories: (type: TransactionType) => void;
  onClose: () => void;
  onAutoRegister: (tx: Omit<Transaction, 'id'>, extraInstallments?: Omit<Transaction, 'id'>[]) => Transaction;
  onUpdateRegistered: (id: string, patch: Omit<Transaction, 'id'>) => void;
  onManualConfirm: (tx: Omit<Transaction, 'id'>) => void;
}

type ScannerStage = 'choose' | 'camera' | 'analyzing' | 'review' | 'registered';

interface ScanApiResponse {
  transaction: Omit<Transaction, 'id'>;
  installments?: number;
  confidence: 'high' | 'medium' | 'low';
  summary: string;
  error?: string;
}

function buildInstallments(
  base: Omit<Transaction, 'id'>,
  count: number,
): { first: Omit<Transaction, 'id'>; rest: Omit<Transaction, 'id'>[] } {
  const perInstallment = Math.round((base.amount / count) * 100) / 100;
  const remainder = Math.round((base.amount - perInstallment * count) * 100) / 100;
  const baseMonth = base.date.slice(0, 7);
  const baseDay = Number(base.date.slice(8, 10)) || 1;

  const list: Omit<Transaction, 'id'>[] = [];
  for (let i = 0; i < count; i++) {
    const mk = shiftMonthKey(baseMonth, i);
    const safeDay = Math.min(baseDay, getDaysInMonth(mk));
    const amount = i === 0 ? Math.round((perInstallment + remainder) * 100) / 100 : perInstallment;
    list.push({
      ...base,
      title: `${base.title} (${i + 1}/${count})`,
      amount,
      date: `${mk}-${String(safeDay).padStart(2, '0')}`,
      status: i === 0 ? base.status : 'pending',
    });
  }
  return { first: list[0], rest: list.slice(1) };
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Falha ao ler arquivo.'));
    reader.readAsDataURL(blob);
  });
}

async function compressImageFile(file: File): Promise<{
  base64: string;
  mimeType: string;
  previewUrl: string;
}> {
  if (file.type === 'application/pdf') {
    const dataUrl = await readBlobAsDataUrl(file);
    const base64 = dataUrl.split(',')[1] ?? '';
    return { base64, mimeType: 'application/pdf', previewUrl: '' };
  }

  const dataUrl = await readBlobAsDataUrl(file);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1600;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const scale = maxDim / Math.max(width, height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        const base64 = dataUrl.split(',')[1] ?? '';
        resolve({ base64, mimeType: file.type || 'image/jpeg', previewUrl: dataUrl });
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const jpegUrl = canvas.toDataURL('image/jpeg', 0.85);
      const base64 = jpegUrl.split(',')[1] ?? '';
      resolve({ base64, mimeType: 'image/jpeg', previewUrl: jpegUrl });
    };
    img.onerror = () => reject(new Error('Não foi possível abrir esta imagem.'));
    img.src = dataUrl;
  });
}

export function BillScannerModal({
  open,
  expenseCategories,
  incomeCategories,
  categoryMap,
  onManageCategories,
  onClose,
  onAutoRegister,
  onUpdateRegistered,
  onManualConfirm,
}: BillScannerModalProps) {
  const [stage, setStage] = useState<ScannerStage>('choose');
  const [autoRegister, setAutoRegister] = useState(true);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [fileLabel, setFileLabel] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [dragging, setDragging] = useState(false);

  const [extracted, setExtracted] = useState<Omit<Transaction, 'id'> | null>(null);
  const [savedTx, setSavedTx] = useState<Transaction | null>(null);
  const [installmentCount, setInstallmentCount] = useState<number>(1);
  const [summaryText, setSummaryText] = useState<string>('');
  const [confidence, setConfidence] = useState<'high' | 'medium' | 'low'>('high');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mobileCameraRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const resetScanner = useCallback(() => {
    stopCamera();
    setStage('choose');
    setPreviewUrl('');
    setFileLabel('');
    setError('');
    setExtracted(null);
    setSavedTx(null);
    setInstallmentCount(1);
    setSummaryText('');
    setConfidence('high');
  }, [stopCamera]);

  useEffect(() => {
    if (!open) {
      resetScanner();
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopCamera();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      stopCamera();
    };
  }, [open, onClose, resetScanner, stopCamera]);

  const sendToScanner = async (base64: string, mimeType: string, preview: string, name: string) => {
    stopCamera();
    setError('');
    setPreviewUrl(preview);
    setFileLabel(name);
    setStage('analyzing');

    try {
      const response = await fetch('/api/scan-bill', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: base64,
          mimeType,
          today: getTodayISO(),
        }),
      });

      const payload = (await response.json()) as ScanApiResponse;
      if (!response.ok || !payload.transaction) {
        throw new Error(payload.error || 'Não foi possível ler a conta nesta foto.');
      }

      const installments = payload.installments && payload.installments > 1 ? payload.installments : 1;
      setExtracted(payload.transaction);
      setInstallmentCount(installments);
      setSummaryText(payload.summary);
      setConfidence(payload.confidence);

      const canAutoSave =
        autoRegister && payload.confidence !== 'low' && payload.transaction.amount > 0;

      if (canAutoSave) {
        if (installments > 1) {
          const { first, rest } = buildInstallments(payload.transaction, installments);
          const created = onAutoRegister(first, rest);
          setSavedTx(created);
        } else {
          const created = onAutoRegister(payload.transaction);
          setSavedTx(created);
        }
        setStage('registered');
      } else {
        setSavedTx(null);
        setStage('review');
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Erro ao processar a foto. Tente novamente.';
      setError(msg);
      setStage('choose');
    }
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    try {
      const { base64, mimeType, previewUrl: nextPreview } = await compressImageFile(file);
      await sendToScanner(base64, mimeType, nextPreview, file.name);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Não foi possível preparar a imagem.');
      setStage('choose');
    }
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    void handleFile(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    void handleFile(file);
  };

  const startLiveCamera = async () => {
    setError('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      mobileCameraRef.current?.click();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setStage('camera');
      // Attach stream once video element mounts
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch {
      setError(
        'Não foi possível abrir a câmera diretamente. Você pode tirar a foto ou escolher um arquivo abaixo.',
      );
      mobileCameraRef.current?.click();
    }
  };

  const captureFromCamera = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;

    const maxDim = 1600;
    let width = video.videoWidth;
    let height = video.videoHeight;
    if (width > maxDim || height > maxDim) {
      const scale = maxDim / Math.max(width, height);
      width = Math.round(width * scale);
      height = Math.round(height * scale);
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, width, height);
    const jpegUrl = canvas.toDataURL('image/jpeg', 0.86);
    const base64 = jpegUrl.split(',')[1] ?? '';
    void sendToScanner(base64, 'image/jpeg', jpegUrl, 'Foto da câmera');
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#20352d]/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scanner-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          stopCamera();
          onClose();
        }
      }}
    >
      <div className="max-h-[92vh] w-full max-w-[520px] overflow-y-auto rounded-[18px] border border-[#dce4dc] bg-white p-6 shadow-[0_24px_60px_rgba(32,53,45,0.2)]">
        {/* Header */}
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2
              id="scanner-modal-title"
              className="text-[18px] font-bold tracking-[-0.02em] text-[#20352d]"
            >
              {stage === 'registered'
                ? 'Conta registrada'
                : stage === 'review'
                  ? 'Revisar leitura da conta'
                  : 'Ler conta por foto'}
            </h2>
            <p className="mt-0.5 text-[13px] text-[#5a6b62]">
              {stage === 'registered'
                ? 'Os valores e gráficos já foram atualizados.'
                : stage === 'review'
                  ? 'Confira os dados lidos e confirme ou ajuste o que precisar.'
                  : 'Fotografe boletos, cupons fiscais e comprovantes de cartão (crédito/débito) ou Pix.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Fechar leitor de contas"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-[#5a6b62] transition-colors hover:bg-[#eff3ef] hover:text-[#20352d]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Hidden file inputs */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,application/pdf"
          onChange={handleInputChange}
          className="hidden"
        />
        <input
          ref={mobileCameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleInputChange}
          className="hidden"
        />

        {/* STAGE 1: CHOOSE SOURCE */}
        {stage === 'choose' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={startLiveCamera}
                className="flex flex-col items-center justify-center gap-2 rounded-[14px] bg-[#2d7255] px-4 py-5 text-white transition-colors hover:bg-[#205840]"
              >
                <Camera className="h-6 w-6" aria-hidden="true" />
                <span className="text-[14px] font-bold">Tirar foto agora</span>
                <span className="text-[12px] text-white/80">Usar câmera do aparelho</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex flex-col items-center justify-center gap-2 rounded-[14px] border border-[#dce4dc] bg-[#f8faf7] px-4 py-5 text-[#20352d] transition-colors hover:bg-[#e8f2eb]"
              >
                <Upload className="h-6 w-6 text-[#2d7255]" aria-hidden="true" />
                <span className="text-[14px] font-bold">Enviar foto ou PDF</span>
                <span className="text-[12px] text-[#5a6b62]">Galeria, print ou boleto PDF</span>
              </button>
            </div>

            {/* Drag and drop zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`cursor-pointer rounded-[12px] border border-dashed px-4 py-5 text-center transition-colors ${
                dragging
                  ? 'border-[#2d7255] bg-[#e8f2eb]'
                  : 'border-[#d5dfd6] bg-white hover:bg-[#f8faf7]'
              }`}
            >
              <p className="text-[13px] font-medium text-[#20352d]">
                Ou arraste e solte a imagem da conta aqui
              </p>
              <p className="mt-0.5 text-[12px] text-[#5a6b62]">
                Aceita comprovantes de cartão de crédito/débito, cupons fiscais, boletos e Pix
              </p>
            </div>

            {/* Auto-register preference */}
            <label className="flex cursor-pointer items-start gap-3 rounded-[12px] bg-[#f2f8f4] px-4 py-3 text-[13px] text-[#20352d]">
              <input
                type="checkbox"
                checked={autoRegister}
                onChange={(e) => setAutoRegister(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#2d7255]"
              />
              <span>
                <strong className="block font-semibold">Registrar automaticamente após a leitura</strong>
                <span className="text-[12px] text-[#5a6b62]">
                  Quando a foto estiver nítida, o lançamento entra direto e você pode editar se quiser.
                </span>
              </span>
            </label>

            {error && (
              <p
                role="alert"
                className="rounded-[10px] border border-[#efd2cf] bg-[#fdf0ef] px-3.5 py-2.5 text-[13px] font-medium text-[#a7433d]"
              >
                {error}
              </p>
            )}
          </div>
        )}

        {/* STAGE 2: LIVE CAMERA */}
        {stage === 'camera' && (
          <div className="space-y-4">
            <div className="relative overflow-hidden rounded-[14px] bg-[#162620]">
              <video
                ref={videoRef}
                playsInline
                muted
                className="aspect-[4/3] w-full object-cover"
              />
              {/* Subtle framing guide */}
              <div className="pointer-events-none absolute inset-5 rounded-[10px] border border-white/55" />
              <p className="pointer-events-none absolute bottom-3 left-0 right-0 text-center text-[12px] font-medium text-white drop-shadow">
                Enquadre o valor e a data de vencimento com boa luz
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={resetScanner}
                className="flex-1 rounded-[10px] border border-[#dce4dc] bg-white px-4 py-2.5 text-[14px] font-semibold text-[#20352d] hover:bg-[#f5f7f3]"
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={captureFromCamera}
                className="inline-flex flex-[1.4] items-center justify-center gap-2 rounded-[10px] bg-[#2d7255] px-4 py-2.5 text-[14px] font-semibold text-white hover:bg-[#205840]"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                Capturar e ler conta
              </button>
            </div>
          </div>
        )}

        {/* STAGE 3: ANALYZING */}
        {stage === 'analyzing' && (
          <div className="space-y-4 py-2 text-center">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="Prévia da conta enviada"
                className="mx-auto max-h-[220px] rounded-[12px] border border-[#e4ebe4] object-contain"
              />
            ) : (
              <div className="mx-auto flex h-28 w-28 flex-col items-center justify-center rounded-[14px] bg-[#eff3ef] text-[#2d7255]">
                <FileText className="h-8 w-8" />
                <span className="mt-1 max-w-[90px] truncate text-[11px] font-semibold">
                  {fileLabel || 'PDF'}
                </span>
              </div>
            )}

            <div className="flex items-center justify-center gap-2.5 pt-2 text-[#20352d]">
              <Loader2 className="h-5 w-5 animate-spin text-[#2d7255]" aria-hidden="true" />
              <span className="text-[14px] font-semibold">
                Lendo valor, vencimento e categoria...
              </span>
            </div>
            <p className="text-[12px] text-[#5a6b62]">
              Isso costuma levar apenas alguns segundos.
            </p>
          </div>
        )}

        {/* STAGE 4: AUTO-REGISTERED CONFIRMATION */}
        {stage === 'registered' && savedTx && (
          <div className="space-y-4">
            <div className="rounded-[14px] border border-[#cde0d3] bg-[#f2f8f4] p-4">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-[10px] bg-[#2d7255] text-white">
                  <Check className="h-4 w-4 stroke-[2.5]" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-bold text-[#20352d]">{savedTx.title}</p>
                  <p className="mt-0.5 text-[12px] text-[#4c5e54]">{summaryText}</p>
                </div>
                <p className="shrink-0 font-mono text-[16px] font-bold tabular-nums text-[#20352d]">
                  {savedTx.type === 'income' ? '+' : '-'}
                  {formatBRL(savedTx.amount)}
                </p>
              </div>

              <div className="mt-3.5 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-[#cde0d3] pt-3 text-[12px]">
                <div>
                  <span className="text-[#5a6b62]">Categoria</span>
                  <p className="font-semibold text-[#20352d]">
                    {resolveCategoryMeta(savedTx.category, categoryMap, savedTx.type).label}
                  </p>
                </div>
                <div>
                  <span className="text-[#5a6b62]">
                    {savedTx.status === 'pending' ? 'Vencimento' : 'Data'}
                  </span>
                  <p className="font-semibold text-[#20352d]">{formatDateLong(savedTx.date)}</p>
                </div>
                <div>
                  <span className="text-[#5a6b62]">Forma</span>
                  <p className="font-semibold text-[#20352d]">
                    {PAYMENT_METHOD_LABELS[savedTx.paymentMethod]}
                    {installmentCount > 1 ? ` · ${installmentCount}x lançadas` : ''}
                  </p>
                </div>
                <div>
                  <span className="text-[#5a6b62]">Situação</span>
                  <p
                    className={`font-semibold ${
                      savedTx.status === 'pending' ? 'text-[#a65b25]' : 'text-[#205840]'
                    }`}
                  >
                    {savedTx.status === 'pending'
                      ? 'Pendente (em Contas a pagar)'
                      : savedTx.type === 'income'
                        ? 'Recebido'
                        : 'Pago'}
                  </p>
                </div>
              </div>
            </div>

            {previewUrl && (
              <div className="flex items-center gap-3 rounded-[12px] border border-[#e9efe9] p-2.5">
                <img
                  src={previewUrl}
                  alt="Miniatura da conta registrada"
                  className="h-14 w-14 shrink-0 rounded-[8px] object-cover"
                />
                <div className="min-w-0 flex-1 text-[12px] text-[#5a6b62]">
                  <p className="truncate font-semibold text-[#20352d]">{fileLabel}</p>
                  <p>Deseja corrigir algum campo lido na foto?</p>
                </div>
                <button
                  type="button"
                  onClick={() => setStage('review')}
                  className="inline-flex shrink-0 items-center gap-1 rounded-[8px] border border-[#dce4dc] px-2.5 py-1.5 text-[12px] font-semibold text-[#20352d] hover:bg-[#f5f7f3]"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Editar
                </button>
              </div>
            )}

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={resetScanner}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[10px] border border-[#dce4dc] bg-white px-4 py-2.5 text-[13px] font-semibold text-[#20352d] hover:bg-[#f5f7f3]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Ler outra conta
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex-1 rounded-[10px] bg-[#2d7255] px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-[#205840]"
              >
                Concluir
              </button>
            </div>
          </div>
        )}

        {/* STAGE 5: REVIEW / EDIT EXTRACTED FIELDS */}
        {stage === 'review' && extracted && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-[12px] bg-[#f2f8f4] p-3">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Conta capturada"
                  className="h-14 w-14 shrink-0 rounded-[8px] border border-[#dce4dc] object-cover"
                />
              ) : (
                <div className="grid h-12 w-12 shrink-0 place-items-center rounded-[8px] bg-white text-[#2d7255]">
                  <FileText className="h-5 w-5" />
                </div>
              )}
              <div className="min-w-0 text-[12px]">
                <p className="font-semibold text-[#20352d]">
                  {confidence === 'low'
                    ? 'A foto ficou um pouco difícil de ler — confira os campos abaixo.'
                    : summaryText || 'Dados lidos da imagem.'}
                </p>
                <button
                  type="button"
                  onClick={resetScanner}
                  className="mt-1 font-semibold text-[#2d7255] hover:underline"
                >
                  Tirar outra foto
                </button>
              </div>
            </div>

            <TransactionForm
              initialData={{
                id: savedTx?.id ?? 'preview',
                ...(savedTx ?? extracted),
              }}
              expenseCategories={expenseCategories}
              incomeCategories={incomeCategories}
              onManageCategories={onManageCategories}
              onSubmit={(data) => {
                if (savedTx) {
                  onUpdateRegistered(savedTx.id, data);
                } else {
                  onManualConfirm(data);
                }
                onClose();
              }}
              onCancel={onClose}
            />
          </div>
        )}
      </div>
    </div>
  );
}
