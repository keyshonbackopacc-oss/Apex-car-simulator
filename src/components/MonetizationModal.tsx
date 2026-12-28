import React from 'react';
import { ExternalLink, Heart, Shield, Sparkles, X } from 'lucide-react';
import { AdBanner } from './AdBanner';

interface MonetizationModalProps {
  open: boolean;
  onClose: () => void;
  onOpenLegal: () => void;
}

function safeHttpsUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('https://')) return null;
  try {
    const u = new URL(trimmed);
    return u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
}

const AD_FREE_URL = safeHttpsUrl(import.meta.env.VITE_STRIPE_AD_FREE_URL);
const PAINT_PACK_URL = safeHttpsUrl(import.meta.env.VITE_STRIPE_PAINT_PACK_URL);
const SUPPORT_URL = safeHttpsUrl(import.meta.env.VITE_SUPPORT_URL);
const ADS_CONFIGURED =
  (import.meta.env.VITE_ADSENSE_CLIENT_ID || '').trim().startsWith('ca-pub-') &&
  Boolean((import.meta.env.VITE_ADSENSE_SLOT_RESULTS || '').trim() || (import.meta.env.VITE_ADSENSE_SLOT_GARAGE || '').trim());

export const MonetizationModal: React.FC<MonetizationModalProps> = ({
  open,
  onClose,
  onOpenLegal,
}) => {
  if (!open) return null;

  const offers = [
    {
      id: 'adfree',
      title: 'Ad-Free Pass',
      description: 'Support development and remove menu & race-results banners once live ads are active.',
      url: AD_FREE_URL,
      cta: 'Get Ad-Free',
      accent: 'border-amber-400/40 bg-amber-500/10',
    },
    {
      id: 'supporter',
      title: 'Founder Supporter Pack',
      description: 'Back future updates, new tracks, and additional fictional hypercars like the Farazo 910 & TrizenR.',
      url: PAINT_PACK_URL,
      cta: 'Support Update',
      accent: 'border-sky-400/40 bg-sky-500/10',
    },
    {
      id: 'tip',
      title: 'Leave a Tip',
      description: 'Optional one-time contribution to help keep online multiplayer servers running.',
      url: SUPPORT_URL,
      cta: 'Send Tip',
      accent: 'border-emerald-400/40 bg-emerald-500/10',
    },
  ];

  const anyCheckoutConfigured = offers.some((o) => Boolean(o.url));

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-3"
    >
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl border border-white/15 bg-slate-950 text-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 bg-slate-900/90">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400" />
            <h2 className="font-display text-lg font-bold">Store &amp; Support</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close store"
            className="w-8 h-8 rounded-lg border border-white/15 bg-slate-800 hover:bg-slate-700 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {offers.map((item) => (
              <div
                key={item.id}
                className={`rounded-xl border p-3 flex flex-col justify-between gap-3 ${item.accent}`}
              >
                <div>
                  <div className="font-display text-sm font-bold text-white flex items-center gap-1.5">
                    {item.id === 'tip' && <Heart className="w-3.5 h-3.5 text-emerald-400" />}
                    {item.title}
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                    {item.description}
                  </p>
                </div>
                {item.url ? (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 py-1.5 text-xs font-bold text-slate-950 transition-colors"
                  >
                    {item.cta}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                ) : (
                  <div className="rounded-lg border border-white/10 bg-slate-900/90 py-1.5 px-2 text-center text-[10px] font-medium text-slate-400">
                    Checkout link not connected yet
                  </div>
                )}
              </div>
            ))}
          </div>

          {(!ADS_CONFIGURED || !anyCheckoutConfigured) && (
            <div className="rounded-xl border border-white/10 bg-slate-900/80 p-3 text-[11px] text-slate-300 space-y-1">
              <div className="font-semibold text-white">Publisher Setup Status</div>
              <p>
                Ad slots ({ADS_CONFIGURED ? 'Active' : 'Waiting for VITE_ADSENSE_CLIENT_ID & slot IDs'}) and external checkout links ({anyCheckoutConfigured ? 'Active' : 'Waiting for Stripe / support HTTPS URLs'}) activate automatically once added to your production environment variables.
              </p>
            </div>
          )}

          <AdBanner slotKey="garage" />

          <div className="flex items-center justify-between border-t border-white/10 pt-2.5 text-[11px] text-slate-400">
            <span>All vehicles (Farazo 910 &amp; TrizenR) are fictional original names.</span>
            <button
              type="button"
              onClick={onOpenLegal}
              className="flex items-center gap-1 text-slate-200 hover:text-amber-300 font-medium whitespace-nowrap"
            >
              <Shield className="w-3.5 h-3.5 text-emerald-400" />
              Privacy &amp; Terms
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
