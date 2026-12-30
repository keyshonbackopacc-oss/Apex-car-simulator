import React, { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Smartphone } from 'lucide-react';

export type SteeringMode = 'wheel' | 'arrows' | 'tilt';

interface SteeringArrowsProps {
  onSteerChange: (value: number, fromWheel: boolean) => void;
}

export const SteeringArrows: React.FC<SteeringArrowsProps> = ({ onSteerChange }) => {
  const leftPressedRef = useRef(false);
  const rightPressedRef = useRef(false);
  const [leftActive, setLeftActive] = useState(false);
  const [rightActive, setRightActive] = useState(false);

  const emitSteer = () => {
    const val = (leftPressedRef.current ? -1 : 0) + (rightPressedRef.current ? 1 : 0);
    onSteerChange(val, val !== 0);
  };

  const setLeft = (active: boolean) => {
    leftPressedRef.current = active;
    setLeftActive(active);
    emitSteer();
  };

  const setRight = (active: boolean) => {
    rightPressedRef.current = active;
    setRightActive(active);
    emitSteer();
  };

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="flex items-center gap-2 touch-none select-none"
    >
      <button
        type="button"
        aria-label="Steer left"
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          setLeft(true);
        }}
        onPointerUp={(e) => {
          e.stopPropagation();
          setLeft(false);
        }}
        onPointerCancel={() => setLeft(false)}
        className={`w-[62px] h-[62px] sm:w-[70px] sm:h-[70px] md:w-[78px] md:h-[78px] rounded-2xl border-2 flex items-center justify-center transition-transform shadow-2xl ${
          leftActive
            ? 'border-amber-200 bg-amber-500 text-slate-950 scale-95'
            : 'border-white/40 bg-slate-950/92 text-white hover:bg-slate-900'
        }`}
      >
        <ChevronLeft className="w-9 h-9 md:w-11 md:h-11" strokeWidth={2.8} />
      </button>

      <button
        type="button"
        aria-label="Steer right"
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          setRight(true);
        }}
        onPointerUp={(e) => {
          e.stopPropagation();
          setRight(false);
        }}
        onPointerCancel={() => setRight(false)}
        className={`w-[62px] h-[62px] sm:w-[70px] sm:h-[70px] md:w-[78px] md:h-[78px] rounded-2xl border-2 flex items-center justify-center transition-transform shadow-2xl ${
          rightActive
            ? 'border-amber-200 bg-amber-500 text-slate-950 scale-95'
            : 'border-white/40 bg-slate-950/92 text-white hover:bg-slate-900'
        }`}
      >
        <ChevronRight className="w-9 h-9 md:w-11 md:h-11" strokeWidth={2.8} />
      </button>
    </div>
  );
};

interface TiltSteeringBadgeProps {
  steerNorm: number; // -1..1
  status: 'idle' | 'active' | 'denied' | 'unsupported';
  onCalibrate: () => void;
  onEnableTilt: () => void;
}

export const TiltSteeringBadge: React.FC<TiltSteeringBadgeProps> = ({
  steerNorm,
  status,
  onCalibrate,
  onEnableTilt,
}) => {
  const clamped = Math.max(-1, Math.min(1, steerNorm));
  const dotPercent = 50 + clamped * 44;

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="flex flex-col items-start gap-1.5 rounded-xl border border-white/25 bg-slate-950/92 px-3 py-2 shadow-2xl min-w-[144px]"
    >
      <div className="flex items-center justify-between w-full gap-2 text-[10px] font-bold">
        <span className="flex items-center gap-1 text-sky-300">
          <Smartphone className="w-3.5 h-3.5" />
          Tilt Steer
        </span>
        {status === 'active' ? (
          <button
            type="button"
            onClick={onCalibrate}
            className="rounded bg-slate-800 hover:bg-slate-700 px-1.5 py-0.5 text-[9px] text-amber-300"
          >
            Center
          </button>
        ) : status === 'denied' || status === 'idle' ? (
          <button
            type="button"
            onClick={onEnableTilt}
            className="rounded bg-amber-500 hover:bg-amber-400 px-1.5 py-0.5 text-[9px] text-slate-950"
          >
            Enable
          </button>
        ) : (
          <span className="text-[9px] text-rose-300">No sensor</span>
        )}
      </div>

      <div className="relative h-2 w-full rounded-full bg-slate-800 overflow-hidden">
        <span className="absolute left-1/2 top-0 bottom-0 w-px bg-white/30" />
        <span
          className="absolute top-0 bottom-0 w-3 -ml-1.5 rounded-full bg-amber-400 transition-all duration-75"
          style={{ left: `${dotPercent}%` }}
        />
      </div>
    </div>
  );
};
