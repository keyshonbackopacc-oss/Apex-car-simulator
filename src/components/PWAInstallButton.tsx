import React, { useState } from 'react';
import { Check, Copy, Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        title="Add Apex Drive to Home Screen"
        aria-label="Add Apex Drive to Home Screen"
        className={
          compact
            ? 'h-8 px-2.5 rounded-lg border border-white/15 bg-slate-950/82 hover:bg-slate-800 flex items-center gap-1.5 text-[11px] font-semibold text-amber-300 whitespace-nowrap transition-colors'
            : 'pointer-events-auto flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-slate-950/85 hover:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-amber-300 shadow-lg whitespace-nowrap transition-colors'
        }
      >
        <Download className="w-3.5 h-3.5" />
        <span>{compact ? 'Install' : 'Add to Home Screen'}</span>
      </button>

      {showGuide && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-slate-950 p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center">
                  <Smartphone className="w-5 h-5 text-amber-400" />
                </div>
                <div>
                  <h3 className="font-display text-lg font-bold text-white leading-tight">
                    Add to Home Screen
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Launch Apex Drive Simulator full-screen like an app
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="w-8 h-8 rounded-lg border border-white/15 bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs text-slate-200">
              {isIOS ? (
                <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 space-y-1.5">
                  <div className="font-semibold text-amber-300 flex items-center gap-1.5">
                    <Share className="w-3.5 h-3.5" />
                    iPhone / iPad (Safari)
                  </div>
                  <ol className="list-decimal list-inside space-y-1 text-slate-200">
                    <li>Open this app link directly in <strong>Safari</strong>.</li>
                    <li>Tap the <strong>Share</strong> button in the browser toolbar.</li>
                    <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                    <li>Tap <strong>Add</strong> in the top-right corner.</li>
                  </ol>
                </div>
              ) : (
                <>
                  <div className="rounded-xl border border-white/10 bg-slate-900/90 p-3 space-y-1">
                    <div className="font-semibold text-amber-300">Android (Chrome)</div>
                    <p className="text-slate-300">
                      Tap the <strong>⋮ menu</strong> in the top right, then choose <strong>Add to Home screen</strong> or <strong>Install app</strong>.
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-slate-900/90 p-3 space-y-1">
                    <div className="font-semibold text-sky-300">iPhone / iPad (Safari)</div>
                    <p className="text-slate-300">
                      Tap the <strong>Share</strong> icon, then select <strong>Add to Home Screen</strong>.
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-slate-900/90 p-3 space-y-1">
                    <div className="font-semibold text-emerald-300">Desktop (Chrome / Edge)</div>
                    <p className="text-slate-300">
                      Click the <strong>Install</strong> icon in the address bar (or open in its own tab first if viewing inside a frame).
                    </p>
                  </div>
                </>
              )}
            </div>

            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyUrl()}
                className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-slate-800 hover:bg-slate-700 py-2 text-xs font-semibold text-white transition-colors"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Link Copied' : 'Copy App Link'}
              </button>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="flex-1 rounded-xl bg-amber-500 hover:bg-amber-400 py-2 font-display text-xs font-bold text-slate-950 transition-colors"
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
