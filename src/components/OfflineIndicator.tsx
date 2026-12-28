import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export const OfflineIndicator: React.FC = () => {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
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
    <div className="pointer-events-none fixed bottom-3 left-1/2 -translate-x-1/2 z-[60] flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-slate-950/95 px-3 py-1.5 text-[11px] font-semibold text-amber-300 shadow-xl">
      <WifiOff className="w-3.5 h-3.5" />
      <span>Offline Mode — Cached game &amp; bot races available</span>
    </div>
  );
};
