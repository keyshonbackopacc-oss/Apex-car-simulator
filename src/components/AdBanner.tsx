import React, { useEffect, useRef } from 'react';

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

interface AdBannerProps {
  slotKey: 'results' | 'garage';
  className?: string;
}

const ADSENSE_CLIENT = (import.meta.env.VITE_ADSENSE_CLIENT_ID || '').trim();
const SLOT_MAP: Record<AdBannerProps['slotKey'], string> = {
  results: (import.meta.env.VITE_ADSENSE_SLOT_RESULTS || '').trim(),
  garage: (import.meta.env.VITE_ADSENSE_SLOT_GARAGE || '').trim(),
};

let scriptInjected = false;

function ensureAdSenseScript(clientId: string): void {
  if (scriptInjected || typeof document === 'undefined') return;
  scriptInjected = true;
  const s = document.createElement('script');
  s.async = true;
  s.crossOrigin = 'anonymous';
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(clientId)}`;
  document.head.appendChild(s);
}

/**
 * Renders a real Google AdSense display unit ONLY when VITE_ADSENSE_CLIENT_ID
 * and the corresponding slot env var are configured. Collapses cleanly when unset.
 */
export const AdBanner: React.FC<AdBannerProps> = ({ slotKey, className = '' }) => {
  const pushedRef = useRef(false);
  const slotId = SLOT_MAP[slotKey];
  const enabled = ADSENSE_CLIENT.startsWith('ca-pub-') && ADSENSE_CLIENT.length > 12 && slotId.length > 0;

  useEffect(() => {
    if (!enabled || pushedRef.current) return;
    pushedRef.current = true;
    ensureAdSenseScript(ADSENSE_CLIENT);
    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
    } catch {
      // Ignore AdSense load errors (e.g., ad blockers or offline mode)
    }
  }, [enabled]);

  if (!enabled) return null;

  return (
    <div className={`w-full overflow-hidden rounded-lg border border-white/10 bg-slate-900/60 p-1.5 text-center ${className}`}>
      <div className="mb-1 text-[9px] uppercase tracking-wider text-slate-500">Advertisement</div>
      <ins
        className="adsbygoogle"
        style={{ display: 'block', minHeight: 50 }}
        data-ad-client={ADSENSE_CLIENT}
        data-ad-slot={slotId}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </div>
  );
};
