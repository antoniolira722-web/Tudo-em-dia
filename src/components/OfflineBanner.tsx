import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineBanner() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="border-b border-[#edd9c2] bg-[#fdf4eb] px-4 py-2 text-center text-[12px] font-medium text-[#8c4b1c]"
    >
      <span className="inline-flex items-center gap-2">
        <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Modo offline — você pode consultar seus dados em cache; a sincronização em nuvem e leitura
        por foto retomam ao reconectar.
      </span>
    </div>
  );
}
