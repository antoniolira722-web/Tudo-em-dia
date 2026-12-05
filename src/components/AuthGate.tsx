import { Camera, Cloud, LogIn, PieChart } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthGateProps {
  signingIn: boolean;
  authError: string | null;
  onSignInWithGoogle: () => void;
  onContinueLocal: () => void;
}

export function AuthGate({
  signingIn,
  authError,
  onSignInWithGoogle,
  onContinueLocal,
}: AuthGateProps) {
  return (
    <div className="flex min-h-screen flex-col justify-between bg-[#f4f8fc] px-4 py-8 text-[#172a3a] sm:px-8">
      <header className="mx-auto flex w-full max-w-[960px] items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <span className="relative block h-10 w-10 shrink-0 overflow-hidden rounded-[10px]">
            <img
              src="/assets/aistudio/image_d09b9079.png"
              alt="Logo Tudo em Dia"
              referrerPolicy="no-referrer"
              className="pointer-events-none absolute -left-[93%] -top-[58%] h-[276%] w-[276%] max-w-none mix-blend-multiply"
            />
          </span>
          <span className="font-display text-[18px] font-extrabold tracking-[-0.03em]">
            Tudo em Dia
          </span>
        </div>
        <PWAInstallButton />
      </header>

      <main className="mx-auto my-10 grid w-full max-w-[960px] grid-cols-1 items-center gap-10 lg:grid-cols-[minmax(0,1.15fr)_400px]">
        <div className="space-y-6">
          <div>
            <p className="text-[13px] font-semibold text-[#1e73b8]">
              Controle financeiro pessoal
            </p>
            <h1 className="mt-2 text-[32px] font-extrabold leading-[1.12] tracking-[-0.03em] text-[#172a3a] sm:text-[42px]">
              Suas contas e gastos organizados com calma.
            </h1>
            <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-[#55697b]">
              Acompanhe receitas, despesas, vencimentos e metas mensais em gráficos claros — com
              leitura automática de boletos, cupons fiscais e comprovantes de cartão por foto.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 border-t border-[#e1eaf2] pt-6 sm:grid-cols-3">
            <div>
              <PieChart className="h-4 w-4 text-[#1e73b8]" aria-hidden="true" />
              <p className="mt-2 text-[14px] font-bold text-[#172a3a]">Gráficos claros</p>
              <p className="mt-0.5 text-[12px] text-[#55697b]">
                Fluxo de 6 meses, saldo diário e gastos por categoria.
              </p>
            </div>
            <div>
              <Camera className="h-4 w-4 text-[#1e73b8]" aria-hidden="true" />
              <p className="mt-2 text-[14px] font-bold text-[#172a3a]">Leitura por foto</p>
              <p className="mt-0.5 text-[12px] text-[#55697b]">
                Fotografe cupons, boletos e cartões para lançar na hora.
              </p>
            </div>
            <div>
              <Cloud className="h-4 w-4 text-[#1e73b8]" aria-hidden="true" />
              <p className="mt-2 text-[14px] font-bold text-[#172a3a]">Salvo na nuvem</p>
              <p className="mt-0.5 text-[12px] text-[#55697b]">
                Acesse sua conta sincronizada no celular e no computador.
              </p>
            </div>
          </div>
        </div>

        <section className="rounded-[18px] border border-[#e1eaf2] bg-white p-6 sm:p-7">
          <div className="mx-auto mb-4 flex h-28 w-44 items-center justify-center overflow-hidden">
            <img
              src="/assets/aistudio/image_d09b9079.png"
              alt="Tudo em Dia — Controle financeiro"
              referrerPolicy="no-referrer"
              className="h-48 w-48 max-w-none object-contain mix-blend-multiply"
            />
          </div>
          <h2 className="text-[20px] font-bold tracking-[-0.02em] text-[#172a3a]">
            Acesse sua conta
          </h2>
          <p className="mt-1 text-[13px] text-[#55697b]">
            Entre com seu e-mail Google para salvar seus lançamentos na nuvem com privacidade.
          </p>

          <button
            type="button"
            disabled={signingIn}
            onClick={onSignInWithGoogle}
            className="mt-6 flex w-full items-center justify-center gap-2.5 rounded-[11px] bg-[#52a8ea] px-4 py-3 text-[14px] font-semibold text-white transition-colors hover:bg-[#3791d6] disabled:opacity-60"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            {signingIn ? 'Abrindo login do Google...' : 'Entrar com e-mail Google'}
          </button>

          {authError && (
            <p
              role="alert"
              className="mt-3 rounded-[10px] border border-[#efd2cf] bg-[#fdf0ef] px-3.5 py-2.5 text-[12px] font-medium text-[#a7433d]"
            >
              {authError}
            </p>
          )}

          <div className="mt-5 border-t border-[#edf3f8] pt-4 text-center">
            <button
              type="button"
              onClick={onContinueLocal}
              className="text-[13px] font-medium text-[#55697b] hover:text-[#172a3a] hover:underline"
            >
              Testar sem conta (salvo apenas neste aparelho)
            </button>
          </div>
        </section>
      </main>

      <footer className="mx-auto w-full max-w-[960px] text-center text-[12px] text-[#687c8e]">
        <span>Tudo em Dia · Controle financeiro pessoal na nuvem.</span>
        <span className="mt-1 block text-[#55697b]">
          Desenvolvido por <strong className="font-semibold text-[#172a3a]">Antonio de Lira</strong>
        </span>
      </footer>
    </div>
  );
}
