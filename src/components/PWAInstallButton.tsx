import { Download, Smartphone, X } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#b8dcf6] bg-[#eff6fd] px-3 py-2 text-[12px] font-semibold text-[#165b94] transition-colors hover:bg-[#e6f3fc] whitespace-nowrap"
      >
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        Instalar no aparelho
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#d6e2ed] bg-white px-3 py-2 text-[12px] font-semibold text-[#172a3a] transition-colors hover:bg-[#f4f8fc] whitespace-nowrap"
      >
        <Smartphone className="h-3.5 w-3.5 text-[#1e73b8]" aria-hidden="true" />
        {isIOS ? 'Instalar no iPhone' : 'Instalar no celular'}
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#172a3a]/40 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowGuide(false);
          }}
        >
          <div className="w-full max-w-sm rounded-[18px] border border-[#d6e2ed] bg-white p-6 shadow-[0_24px_60px_rgba(23,42,58,0.2)]">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/assets/aistudio/image_d09b9079.png"
                  alt="Ícone do app Tudo em Dia"
                  referrerPolicy="no-referrer"
                  className="h-12 w-12 shrink-0 rounded-[12px] border border-[#e1eaf2] object-cover"
                />
                <h3 id="pwa-guide-title" className="text-[17px] font-bold leading-snug text-[#172a3a]">
                  Instalar o Tudo em Dia no celular
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Fechar instruções"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-[#55697b] hover:bg-[#edf3f8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-2.5 text-[13px] text-[#172a3a]">
                <li>
                  <strong>1.</strong> Toque no botão <strong>Compartilhar</strong> na barra do
                  Safari.
                </li>
                <li>
                  <strong>2.</strong> Role para baixo e toque em{' '}
                  <strong>Adicionar à Tela de Início</strong>.
                </li>
                <li>
                  <strong>3.</strong> Confirme em <strong>Adicionar</strong> para abrir em tela
                  cheia como aplicativo.
                </li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-2.5 text-[13px] text-[#172a3a]">
                <li>
                  <strong>No Android (Chrome):</strong> toque no menu <strong>⋮</strong> no canto
                  superior e escolha <strong>Instalar aplicativo</strong> ou{' '}
                  <strong>Adicionar à tela inicial</strong>.
                </li>
                <li>
                  <strong>No iPhone (Safari):</strong> toque em <strong>Compartilhar</strong> e
                  selecione <strong>Adicionar à Tela de Início</strong>.
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full rounded-[10px] bg-[#52a8ea] py-2.5 text-[13px] font-semibold text-white hover:bg-[#3791d6]"
            >
              Entendi
            </button>
          </div>
        </div>
      )}
    </>
  );
}
