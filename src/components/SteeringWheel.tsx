import React, { useEffect, useRef, useState } from 'react';

interface SteeringWheelProps {
  externalAngleNorm: number; // -1..1 when keyboard drives
  onSteerChange: (value: number, fromWheel: boolean) => void;
}

export const SteeringWheel: React.FC<SteeringWheelProps> = ({
  externalAngleNorm,
  onSteerChange,
}) => {
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const lastAngleRef = useRef(0);
  const wheelDegRef = useRef(0);
  const [deg, setDeg] = useState(0);

  const MAX_DEG = 135;

  const getPointerAngle = (clientX: number, clientY: number): number => {
    const el = wheelRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return Math.atan2(clientY - cy, clientX - cx) * (180 / Math.PI);
  };

  useEffect(() => {
    let raf = 0;
    const spring = () => {
      if (!draggingRef.current && Math.abs(wheelDegRef.current) > 0.3) {
        wheelDegRef.current *= 0.82;
        if (Math.abs(wheelDegRef.current) <= 0.3) wheelDegRef.current = 0;
        setDeg(wheelDegRef.current);
        onSteerChange(wheelDegRef.current / MAX_DEG, false);
      }
      raf = requestAnimationFrame(spring);
    };
    raf = requestAnimationFrame(spring);
    return () => cancelAnimationFrame(raf);
  }, [onSteerChange]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = true;
    lastAngleRef.current = getPointerAngle(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    e.stopPropagation();
    const ang = getPointerAngle(e.clientX, e.clientY);
    let delta = ang - lastAngleRef.current;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    lastAngleRef.current = ang;
    wheelDegRef.current = Math.max(-MAX_DEG, Math.min(MAX_DEG, wheelDegRef.current + delta));
    setDeg(wheelDegRef.current);
    onSteerChange(wheelDegRef.current / MAX_DEG, true);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    draggingRef.current = false;
  };

  const displayDeg = draggingRef.current ? deg : externalAngleNorm * MAX_DEG * 0.92 + deg * 0.1;

  return (
    <div
      ref={wheelRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      aria-label="Steering wheel"
      className="compact-hud-wheel relative w-[104px] h-[104px] sm:w-[116px] sm:h-[116px] md:w-[136px] md:h-[136px] lg:w-[148px] lg:h-[148px] rounded-full cursor-grab active:cursor-grabbing touch-none flex items-center justify-center"
      style={{
        transform: `rotate(${displayDeg}deg)`,
        willChange: 'transform',
      }}
    >
      <svg viewBox="0 0 180 180" className="w-full h-full drop-shadow-[0_10px_22px_rgba(0,0,0,0.8)]">
        <defs>
          <radialGradient id="swHubGrad" cx="50%" cy="38%" r="60%">
            <stop offset="0%" stopColor="#475569" />
            <stop offset="100%" stopColor="#0f172a" />
          </radialGradient>
        </defs>
        {/* Outer grip rim */}
        <circle
          cx="90"
          cy="90"
          r="76"
          fill="none"
          stroke="#020617"
          strokeWidth="22"
        />
        <circle
          cx="90"
          cy="90"
          r="76"
          fill="none"
          stroke="#334155"
          strokeWidth="13"
        />
        {/* Leather highlight arc */}
        <circle
          cx="90"
          cy="90"
          r="76"
          fill="none"
          stroke="rgba(255,255,255,0.28)"
          strokeWidth="2.5"
        />
        {/* 12 o'clock center racing stripe */}
        <rect x="84" y="3.5" width="12" height="20" rx="2.5" fill="#fbbf24" />
        {/* 3-spoke sculpted sports arms */}
        <path d="M 18 82 L 72 82 L 72 99 L 18 104 Z" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.8" />
        <path d="M 162 82 L 108 82 L 108 99 L 162 104 Z" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.8" />
        <path d="M 80 112 L 100 112 L 103 162 L 77 162 Z" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.8" />
        {/* Center airbag hub */}
        <circle cx="90" cy="90" r="28" fill="url(#swHubGrad)" stroke="#cbd5e1" strokeWidth="2.2" />
        <circle cx="90" cy="90" r="10" fill="none" stroke="#fbbf24" strokeWidth="2.5" />
      </svg>
    </div>
  );
};
