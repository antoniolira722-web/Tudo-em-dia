import { Component, ErrorInfo, ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  isQuotaError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    isQuotaError: false,
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const msg = error?.message ?? '';
    return {
      hasError: true,
      isQuotaError: msg.toLowerCase().includes('quota exceeded'),
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('Application ErrorBoundary caught error:', error, errorInfo);
  }

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#f4f8fc] p-6 text-[#172a3a]">
          <div className="w-full max-w-md rounded-[18px] border border-[#d6e2ed] bg-white p-6 text-center">
            <img
              src="/assets/aistudio/image_d09b9079.png"
              alt="Logo Tudo em Dia"
              referrerPolicy="no-referrer"
              className="mx-auto h-24 w-24 object-contain mix-blend-multiply"
            />
            <h1 className="mt-3 text-[18px] font-bold">
              {this.state.isQuotaError
                ? 'Limite diário de sincronização atingido'
                : 'Algo inesperado aconteceu'}
            </h1>
            <p className="mt-2 text-[14px] text-[#55697b]">
              {this.state.isQuotaError
                ? 'A cota gratuita diária do banco em nuvem foi alcançada e renova amanhã automaticamente.'
                : 'Recarregue a página para continuar usando o Tudo em Dia com segurança.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 rounded-[10px] bg-[#52a8ea] px-5 py-2.5 text-[14px] font-semibold text-white hover:bg-[#3791d6]"
            >
              Recarregar aplicativo
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
