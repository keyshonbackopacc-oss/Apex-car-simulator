import React from 'react';
import { Flag, Trophy } from 'lucide-react';
import type { PlayScope, RaceResultEntry } from '../game/types';
import { AdBanner } from './AdBanner';

interface RaceOverlayProps {
  countdown: number;
  running: boolean;
  finished: boolean;
  lap: number;
  totalLaps: number;
  position: number;
  totalRacers: number;
  elapsedSec: number;
  results: RaceResultEntry[];
  won: boolean;
  playScope: PlayScope;
  onRaceAgain: () => void;
  onExitToFree: () => void;
}

function ordinal(n: number): string {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.floor((sec % 1) * 100);
  return `${m}:${String(s).padStart(2, '0')}.${String(ms).padStart(2, '0')}`;
}

export const RaceHudBadge: React.FC<{
  lap: number;
  totalLaps: number;
  position: number;
  totalRacers: number;
  elapsedSec: number;
  playScope: PlayScope;
}> = ({ lap, totalLaps, position, totalRacers, elapsedSec, playScope }) => (
  <div className="rounded-xl border border-amber-400/35 bg-slate-950/88 px-3.5 py-1.5 shadow-xl flex items-center gap-3">
    <div className="flex items-center gap-1.5">
      <Flag className="w-3.5 h-3.5 text-amber-400" />
      <span className="font-display text-sm font-bold text-amber-400">{ordinal(position)}</span>
      <span className="text-[11px] text-slate-400">/ {totalRacers}</span>
    </div>
    <span className="h-4 w-px bg-white/15" />
    <div className="text-xs font-semibold text-white">
      Lap <span className="font-mono-num text-sky-300">{lap}</span>/{totalLaps}
    </div>
    <span className="h-4 w-px bg-white/15" />
    <div className="font-mono-num text-xs text-slate-200">{formatTime(elapsedSec)}</div>
    <span className="h-4 w-px bg-white/15" />
    <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
      {playScope === 'online' ? 'Online' : 'Bots'}
    </span>
  </div>
);

export const RaceOverlay: React.FC<RaceOverlayProps> = ({
  countdown,
  finished,
  results,
  won,
  playScope,
  elapsedSec,
  onRaceAgain,
  onExitToFree,
}) => {
  const countNum = Math.ceil(countdown);

  if (countdown > 0) {
    return (
      <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center">
        <div className="flex flex-col items-center">
          <div className="font-display text-7xl sm:text-8xl font-extrabold text-amber-400 drop-shadow-[0_6px_28px_rgba(0,0,0,0.9)]">
            {countNum > 0 ? countNum : 'GO!'}
          </div>
          <div className="mt-1 rounded-lg bg-slate-950/80 border border-white/15 px-3 py-1 text-xs font-semibold text-slate-200">
            {playScope === 'online' ? 'Online Circuit Race' : 'Circuit Race vs Bots'} · 2 Laps
          </div>
        </div>
      </div>
    );
  }

  if (!finished) return null;

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="w-full max-w-md rounded-2xl border border-amber-400/40 bg-slate-950/95 p-5 shadow-2xl">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2.5">
            <Trophy className={`w-6 h-6 ${won ? 'text-amber-400' : 'text-sky-400'}`} />
            <div>
              <h2 className="font-display text-xl font-bold text-white leading-tight">
                {won ? 'Victory!' : 'Race Finished'}
              </h2>
              <p className="text-[11px] text-slate-400">
                Finish Time: <span className="font-mono-num text-slate-200">{formatTime(elapsedSec)}</span>
              </p>
            </div>
          </div>
          <span className="rounded-lg bg-amber-500/20 border border-amber-400/40 px-2.5 py-1 font-display text-sm font-bold text-amber-300">
            {ordinal(results.find((r) => r.isPlayer)?.position || 1)}
          </span>
        </div>

        <div className="space-y-1.5 mb-4">
          {results.map((r) => (
            <div
              key={`${r.position}_${r.name}`}
              className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs ${
                r.isPlayer
                  ? 'border-amber-400/50 bg-amber-500/15 text-white font-semibold'
                  : 'border-white/10 bg-slate-900/80 text-slate-300'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="w-7 font-mono-num font-bold text-amber-400">{ordinal(r.position)}</span>
                <span>{r.name}</span>
                <span className="text-[10px] text-slate-400">{r.carLabel}</span>
              </div>
              <span className="font-mono-num text-[11px] text-slate-300">
                {r.finishSec !== null ? formatTime(r.finishSec) : 'Racing'}
              </span>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRaceAgain}
            className="flex-1 rounded-xl bg-amber-500 hover:bg-amber-400 py-2.5 font-display text-sm font-bold text-slate-950 transition-colors"
          >
            Race Again
          </button>
          <button
            type="button"
            onClick={onExitToFree}
            className="flex-1 rounded-xl border border-white/15 bg-slate-800 hover:bg-slate-700 py-2.5 font-display text-sm font-semibold text-white transition-colors"
          >
            Free World
          </button>
        </div>

        <AdBanner slotKey="results" className="mt-3" />
      </div>
    </div>
  );
};
