import { useEffect, useState } from 'react';
import { WifiSlash } from '@phosphor-icons/react';

export function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-[90] flex items-center gap-2 rounded-lg bg-warning text-light-surface px-3 py-2 text-xs font-semibold shadow-lg no-print"
    >
      <WifiSlash className="w-4 h-4 shrink-0" weight="bold" aria-hidden="true" />
      <span>Offline Mode — Cached data in use</span>
    </div>
  );
}
