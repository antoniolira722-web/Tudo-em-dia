import {
  Cloud,
  CloudOff,
  Gift,
  LogIn,
  LogOut,
  ShieldCheck,
  Sparkles,
  UploadCloud,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { useState } from 'react';
import { EffectiveAccess } from '../types/subscription';
import { PWAInstallButton } from './PWAInstallButton';

interface AccountPanelProps {
  user: User | null;
  access: EffectiveAccess;
  authReady: boolean;
  signingIn: boolean;
  authError: string | null;
  isCloudMode: boolean;
  cloudEmpty: boolean;
  hasLocalData: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onSyncLocalToCloud: () => Promise<void>;
  onOpenPlans: () => void;
  onOpenAdmin: () => void;
}

export function AccountPanel({
  user,
  access,
  authReady,
  signingIn,
  authError,
  isCloudMode,
  cloudEmpty,
  hasLocalData,
  onSignIn,
  onSignOut,
  onSyncLocalToCloud,
  onOpenPlans,
  onOpenAdmin,
}: AccountPanelProps) {
  const [migrating, setMigrating] = useState(false);

  const handleMigrate = async () => {
    setMigrating(true);
    try {
      await onSyncLocalToCloud();
    } finally {
      setMigrating(false);
    }
  };

  return (
    <section className="rounded-[18px] border border-[#e1eaf2] bg-white p-5">
      {!authReady ? (
        <p className="text-[13px] text-[#55697b]">Verificando conexão com a nuvem...</p>
      ) : user ? (
        <div className="space-y-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-[14px] font-bold text-[#172a3a]">
                {user.displayName || 'Minha conta'}
              </p>
              <p className="mt-0.5 flex items-center gap-1.5 text-[12px] font-medium text-[#165b94]">
                <Cloud className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {isCloudMode ? 'Sincronizado na nuvem' : 'Conectando à nuvem...'}
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-[12px] font-semibold text-[#55697b]">
                {access.isAdmin ? (
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#1e73b8]" aria-hidden="true" />
                ) : access.isComped ? (
                  <Gift className="h-3.5 w-3.5 shrink-0 text-[#1e73b8]" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#1e73b8]" aria-hidden="true" />
                )}
                <span className={access.isPro ? 'text-[#165b94]' : 'text-[#55697b]'}>
                  {access.tierLabel}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex shrink-0 items-center gap-1 rounded-[8px] border border-[#d6e2ed] px-2.5 py-1.5 text-[12px] font-semibold text-[#55697b] transition-colors hover:bg-[#f4f8fc] hover:text-[#172a3a]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Sair
            </button>
          </div>

          {isCloudMode && cloudEmpty && hasLocalData && (
            <div className="rounded-[12px] bg-[#eff6fd] p-3 text-[12px] text-[#172a3a]">
              <p className="font-semibold">Sua conta na nuvem está vazia</p>
              <p className="mt-0.5 text-[#55697b]">
                Deseja trazer os lançamentos salvos neste aparelho para sua conta?
              </p>
              <button
                type="button"
                disabled={migrating}
                onClick={() => void handleMigrate()}
                className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-[9px] bg-[#52a8ea] px-3 py-2 text-[12px] font-semibold text-white hover:bg-[#3791d6] disabled:opacity-60"
              >
                <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />
                {migrating ? 'Enviando...' : 'Importar dados deste aparelho'}
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {access.isAdmin ? (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#172a3a] px-3 py-2 text-[12px] font-semibold text-white transition-colors hover:bg-[#52a8ea] whitespace-nowrap"
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Painel Admin
              </button>
            ) : !access.isPro ? (
              <button
                type="button"
                onClick={onOpenPlans}
                className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#52a8ea] px-3 py-2 text-[12px] font-semibold text-white transition-colors hover:bg-[#3791d6] whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Conhecer Plano Pro
              </button>
            ) : null}
            <PWAInstallButton />
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-start gap-2.5">
            <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-[#55697b]" aria-hidden="true" />
            <div>
              <h2 className="text-[15px] font-bold tracking-[-0.01em] text-[#172a3a]">
                Sincronize na nuvem
              </h2>
              <p className="mt-0.5 text-[12px] leading-relaxed text-[#55697b]">
                Entre com sua conta Google para manter suas finanças salvas entre celular e
                computador.
              </p>
            </div>
          </div>

          {authError && (
            <p role="alert" className="text-[12px] font-medium text-[#a7433d]">
              {authError}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={signingIn}
              onClick={onSignIn}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-[10px] bg-[#52a8ea] px-3.5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#3791d6] disabled:opacity-60 whitespace-nowrap"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              {signingIn ? 'Entrando...' : 'Entrar com Google'}
            </button>
            <PWAInstallButton />
          </div>
        </div>
      )}
    </section>
  );
}
