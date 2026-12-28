import React, { useRef } from 'react';
import type { AutoGear, ManualGear, TransmissionMode } from '../game/types';

interface GearShifterProps {
  transmission: TransmissionMode;
  autoGear: AutoGear;
  manualGear: ManualGear;
  maxManualGears: number;
  onAutoGear: (g: AutoGear) => void;
  onManualGear: (g: ManualGear) => void;
  onToggleTransmission: (m: TransmissionMode) => void;
}

const AUTO_ORDER: AutoGear[] = ['P', 'R', 'N', 'D'];

export const GearShifter: React.FC<GearShifterProps> = ({
  transmission,
  autoGear,
  manualGear,
  maxManualGears,
  onAutoGear,
  onManualGear,
  onToggleTransmission,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const pickAutoFromClientY = (clientY: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const frac = Math.max(0, Math.min(0.999, (clientY - rect.top) / rect.height));
    const idx = Math.floor(frac * AUTO_ORDER.length);
    onAutoGear(AUTO_ORDER[idx]);
  };

  const handleAutoPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = true;
    pickAutoFromClientY(e.clientY);
  };

  const handleAutoPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    e.stopPropagation();
    pickAutoFromClientY(e.clientY);
  };

  const handleAutoPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    draggingRef.current = false;
  };

  const autoIdx = AUTO_ORDER.indexOf(autoGear);

  const manualRows: ManualGear[][] =
    maxManualGears >= 7
      ? [
          ['1', '3', '5', '7'],
          ['2', '4', '6', 'R'],
        ]
      : [
          ['1', '3', '5'],
          ['2', '4', '6'],
        ];

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="flex flex-col items-center gap-1.5 rounded-xl border border-white/30 bg-slate-950/92 p-1.5 md:p-2 shadow-2xl"
    >
      {/* Mode switch: Auto (PRND lever) vs Manual (H-gate) */}
      <div className="flex items-center gap-0.5 rounded-lg bg-slate-900 p-0.5 border border-white/20">
        <button
          type="button"
          onClick={() => onToggleTransmission('auto')}
          className={`px-1.5 md:px-2 py-0.5 md:py-1 text-[10px] font-bold tracking-wide rounded-md transition-colors whitespace-nowrap ${
            transmission === 'auto'
              ? 'bg-amber-500 text-slate-950'
              : 'text-slate-200 hover:text-white'
          }`}
        >
          AUTO
        </button>
        <button
          type="button"
          onClick={() => onToggleTransmission('manual')}
          className={`px-1.5 md:px-2 py-0.5 md:py-1 text-[10px] font-bold tracking-wide rounded-md transition-colors whitespace-nowrap ${
            transmission === 'manual'
              ? 'bg-amber-500 text-slate-950'
              : 'text-slate-200 hover:text-white'
          }`}
        >
          MAN
        </button>
      </div>

      {transmission === 'auto' ? (
        /* PRND Vertical Gated Automatic Lever */
        <div
          ref={trackRef}
          onPointerDown={handleAutoPointerDown}
          onPointerMove={handleAutoPointerMove}
          onPointerUp={handleAutoPointerUp}
          onPointerCancel={handleAutoPointerUp}
          className="compact-hud-shifter-track relative w-13 h-[112px] md:w-15 md:h-[136px] rounded-lg bg-slate-900 border border-white/30 cursor-ns-resize touch-none flex flex-col justify-between py-2 px-2 select-none"
          aria-label="Automatic gear lever"
        >
          {/* Central metallic track groove */}
          <div className="pointer-events-none absolute left-1/2 top-3 bottom-3 w-1.5 -translate-x-1/2 rounded-full bg-slate-950 border border-white/15" />

          {/* Detent labels */}
          {AUTO_ORDER.map((g) => {
            const active = autoGear === g;
            const colorClass =
              g === 'P'
                ? 'text-rose-400'
                : g === 'R'
                  ? 'text-sky-400'
                  : g === 'N'
                    ? 'text-white'
                    : 'text-emerald-400';
            return (
              <div
                key={g}
                className="relative z-10 flex items-center justify-between text-[11px] font-display font-bold leading-none"
              >
                <span className={active ? colorClass : 'text-slate-400'}>{g}</span>
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    active ? 'bg-amber-400' : 'bg-slate-600'
                  }`}
                />
              </div>
            );
          })}

          {/* Sliding T-bar shifter handle — percentage positioned so it aligns at every screen height */}
          <div
            className="pointer-events-none absolute left-1 right-1 h-6 rounded-md border border-slate-200/80 bg-gradient-to-b from-slate-100 via-slate-300 to-slate-500 shadow-lg flex items-center justify-center transition-all duration-150 ease-out"
            style={{
              top: `calc(5px + ${autoIdx} * ((100% - 34px) / 3))`,
            }}
          >
            <div className="w-5 h-1 rounded-full bg-slate-900/80" />
          </div>
        </div>
      ) : (
        /* Interactive Manual H-Pattern Shifter */
        <div className="flex flex-col gap-1 w-[112px] md:w-[128px]">
          <div className="relative rounded-lg bg-slate-900 border border-white/30 p-1.5 flex flex-col gap-1.5">
            {/* Horizontal neutral gate bar */}
            <div className="pointer-events-none absolute left-3 right-3 top-1/2 -translate-y-1/2 h-1.5 rounded bg-slate-800" />
            {manualRows.map((row, rIdx) => (
              <div key={rIdx} className="relative z-10 flex items-center justify-between gap-1">
                {row.map((g) => {
                  const active = manualGear === g;
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => onManualGear(g)}
                      className={`flex-1 h-7 md:h-8 rounded-md text-[11px] font-display font-bold border transition-all ${
                        active
                          ? 'bg-amber-500 text-slate-950 border-amber-200 shadow-md scale-105'
                          : 'bg-slate-800 text-white border-white/20 hover:bg-slate-700'
                      }`}
                    >
                      {g}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onManualGear('N')}
              className={`flex-1 h-6 md:h-7 rounded-md text-[10px] font-display font-bold border transition-colors ${
                manualGear === 'N'
                  ? 'bg-slate-200 text-slate-950 border-white'
                  : 'bg-slate-900 text-slate-200 border-white/20 hover:bg-slate-800'
              }`}
            >
              N
            </button>
            {maxManualGears < 7 && (
              <button
                type="button"
                onClick={() => onManualGear('R')}
                className={`flex-1 h-6 md:h-7 rounded-md text-[10px] font-display font-bold border transition-colors ${
                  manualGear === 'R'
                    ? 'bg-sky-400 text-slate-950 border-sky-200'
                    : 'bg-slate-900 text-sky-300 border-white/20 hover:bg-slate-800'
                }`}
              >
                R
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
