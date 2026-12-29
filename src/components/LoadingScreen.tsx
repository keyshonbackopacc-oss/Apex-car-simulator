import { useEffect, useRef, useState } from 'react';

interface LoadingScreenProps {
  durationSec?: number;
  onFinish: () => void;
}

export function LoadingScreen({ durationSec = 15, onFinish }: LoadingScreenProps) {
  const [elapsedMs, setElapsedMs] = useState(0);
  const [fading, setFading] = useState(false);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    const start = performance.now();
    const totalMs = durationSec * 1000;

    const timer = window.setInterval(() => {
      const next = Math.min(totalMs, performance.now() - start);
      setElapsedMs(next);
      if (next >= totalMs) {
        window.clearInterval(timer);
        setFading(true);
        window.setTimeout(() => onFinishRef.current(), 450);
      }
    }, 60);

    return () => {
      window.clearInterval(timer);
    };
  }, [durationSec]);

  const progress = Math.min(1, elapsedMs / (durationSec * 1000));
  const secondsLeft = Math.max(0, Math.ceil(durationSec - elapsedMs / 1000));

  const handleSkip = () => {
    if (fading) return;
    setFading(true);
    window.setTimeout(() => onFinishRef.current(), 300);
  };

  return (
    <div
      className={`fixed inset-0 z-[90] flex flex-col items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 px-6 py-4 text-center text-white transition-opacity duration-500 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Subtle warm radial glow behind the tribute */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 42%, rgba(245, 158, 11, 0.14), rgba(2, 6, 23, 0) 64%)',
        }}
      />

      <div className="relative z-10 w-full max-w-2xl rounded-2xl border border-amber-400/30 bg-slate-950/90 px-6 py-5 sm:px-10 sm:py-7 shadow-2xl">
        <div className="font-display text-xl sm:text-3xl font-bold tracking-wide text-amber-400 mb-2 sm:mb-3">
          THANK YOU TRESTON🎉🥳
        </div>

        <p className="text-sm sm:text-lg leading-relaxed text-slate-100 font-medium">
          For inspiring me to create games in your honor there is a car inspired by your name thank you very much for your help
        </p>

        <div className="mt-3 sm:mt-4 text-right font-display text-xs sm:text-sm font-semibold tracking-wide text-amber-300 pr-1">
          -Developer Apex games
        </div>

        {/* Loading bar & countdown */}
        <div className="mt-5 sm:mt-6">
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800 border border-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-300 transition-[width] duration-75 ease-linear"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] sm:text-xs text-slate-400">
            <span className="font-mono-num">
              Loading Apex Drive Simulator… {secondsLeft}s
            </span>
            <button
              type="button"
              onClick={handleSkip}
              className="rounded-md px-2 py-0.5 text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            >
              Skip
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
