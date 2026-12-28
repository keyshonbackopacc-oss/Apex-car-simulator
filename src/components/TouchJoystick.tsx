import React, { useRef, useState } from 'react';

interface TouchJoystickProps {
  onMove: (x: number, y: number) => void;
}

export const TouchJoystick: React.FC<TouchJoystickProps> = ({ onMove }) => {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const MAX_R = 40;

  const updateFromClient = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    let dx = clientX - (rect.left + rect.width / 2);
    let dy = clientY - (rect.top + rect.height / 2);
    const dist = Math.hypot(dx, dy);
    if (dist > MAX_R) {
      dx = (dx / dist) * MAX_R;
      dy = (dy / dist) * MAX_R;
    }
    setKnob({ x: dx, y: dy });
    onMove(dx / MAX_R, -dy / MAX_R);
  };

  return (
    <div
      ref={baseRef}
      onPointerDown={(e) => {
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        draggingRef.current = true;
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current) return;
        e.stopPropagation();
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        draggingRef.current = false;
        setKnob({ x: 0, y: 0 });
        onMove(0, 0);
      }}
      onPointerCancel={(e) => {
        e.stopPropagation();
        draggingRef.current = false;
        setKnob({ x: 0, y: 0 });
        onMove(0, 0);
      }}
      className="relative w-32 h-32 rounded-full bg-slate-950/75 border-2 border-white/25 touch-none flex items-center justify-center shadow-2xl"
      aria-label="Movement joystick"
    >
      <div
        className="w-12 h-12 rounded-full bg-amber-400/90 border-2 border-white shadow-lg pointer-events-none"
        style={{
          transform: `translate(${knob.x}px, ${knob.y}px)`,
        }}
      />
    </div>
  );
};
