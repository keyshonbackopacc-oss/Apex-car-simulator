import React, { useEffect, useRef } from 'react';
import { RP_PLACES } from '../game/economy';
import { ALL_CAR_IDS, GARAGE_CENTER, PARKING_BAYS, PARKING_LOT_CENTER, ROAD_SEGMENTS } from '../game/specs';
import type { CarId, GameMode, MinimapEntity, RpPlaceId } from '../game/types';

interface MinimapProps {
  playerX: number;
  playerZ: number;
  playerHeading: number;
  inCar: boolean;
  gameMode: GameMode;
  parkingIndex: number;
  garageDistanceM: number;
  carsMap: Record<CarId, MinimapEntity>;
  opponentsMap: MinimapEntity[];
  activeDeliveryTarget?: RpPlaceId | null;
  onTapGarage: () => void;
}

export const Minimap: React.FC<MinimapProps> = ({
  playerX,
  playerZ,
  playerHeading,
  inCar,
  gameMode,
  parkingIndex,
  garageDistanceM,
  carsMap,
  opponentsMap,
  activeDeliveryTarget = null,
  onTapGarage,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 148;
    const scale = 0.48; // px per world meter
    ctx.clearRect(0, 0, size, size);

    // Base land background
    ctx.fillStyle = '#1c2b22';
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    ctx.translate(size / 2, size / 2);

    const toX = (wx: number) => (wx - playerX) * scale;
    const toY = (wz: number) => (wz - playerZ) * scale;

    // Ocean East coast
    ctx.fillStyle = '#0e587d';
    ctx.fillRect(toX(170), -200, 300, 400);

    // Road segments & plazas
    for (const seg of ROAD_SEGMENTS) {
      if (seg.kind === 'road') {
        ctx.fillStyle = '#475569';
      } else if (seg.kind === 'plaza') {
        ctx.fillStyle = '#64748b';
      } else if (seg.kind === 'parking') {
        ctx.fillStyle = '#334155';
      } else {
        ctx.fillStyle = '#f59e0b';
      }
      ctx.fillRect(
        toX(seg.x - seg.width / 2),
        toY(seg.z - seg.length / 2),
        seg.width * scale,
        seg.length * scale,
      );
    }

    // Highlight outer circuit loop during race mode
    if (gameMode === 'race') {
      ctx.strokeStyle = 'rgba(251,191,36,0.55)';
      ctx.lineWidth = 2;
      ctx.strokeRect(toX(-135), toY(-135), 270 * scale, 270 * scale);
    }

    // Active parking bay beacon in parking mode
    if (gameMode === 'parking') {
      const bay = PARKING_BAYS[parkingIndex] || PARKING_BAYS[0];
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(toX(bay.x), toY(bay.z), 4.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Quiet parking lot marker
      ctx.fillStyle = 'rgba(56,189,248,0.85)';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('P', toX(PARKING_LOT_CENTER.x), toY(PARKING_LOT_CENTER.z));
    }

    // Garage Marker (always clamped to radar edge if out of view so player can always find it!)
    let gx = toX(GARAGE_CENTER.x);
    let gy = toY(GARAGE_CENTER.z);
    const maxR = size / 2 - 12;
    const gd = Math.hypot(gx, gy);
    if (gd > maxR) {
      gx = (gx / gd) * maxR;
      gy = (gy / gd) * maxR;
    }
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(gx, gy, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('G', gx, gy + 0.5);

    // RP Place Markers (M = Supermarket, D = Dealership, C = Café & Fuel)
    for (const pl of RP_PLACES) {
      let rx = toX(pl.entryX);
      let ry = toY(pl.entryZ);
      const rd = Math.hypot(rx, ry);
      if (rd > maxR) {
        rx = (rx / rd) * maxR;
        ry = (ry / rd) * maxR;
      }
      if (activeDeliveryTarget === pl.id) {
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(rx, ry, 11, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = pl.accentHex;
      ctx.beginPath();
      ctx.arc(rx, ry, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pl.radarLetter, rx, ry + 0.5);
    }

    // Draw parked / inactive cars
    const carDotColor: Record<CarId, string> = {
      jesko: '#dc2626',
      faroza912: '#3b82f6',
      trizenl: '#cbd5e1',
      rx8: '#ef4444',
    };
    ALL_CAR_IDS.forEach((id) => {
      const c = carsMap[id];
      if (!c) return;
      if (inCar && c.active) return;
      ctx.fillStyle = carDotColor[id];
      ctx.beginPath();
      ctx.arc(toX(c.x), toY(c.z), 3.6, 0, Math.PI * 2);
      ctx.fill();
    });

    // Draw AI bots & online multiplayer players
    opponentsMap.forEach((op) => {
      let ox = toX(op.x);
      let oy = toY(op.z);
      const od = Math.hypot(ox, oy);
      if (od > maxR) {
        ox = (ox / od) * maxR;
        oy = (oy / od) * maxR;
      }
      ctx.fillStyle = op.kind === 'remote' ? '#38bdf8' : op.color || '#f97316';
      ctx.beginPath();
      ctx.arc(ox, oy, op.kind === 'remote' ? 4.8 : 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    });

    // Player chevron arrow (+Z forward in world -> +Y down on screen)
    ctx.save();
    ctx.rotate(-playerHeading + Math.PI);
    ctx.fillStyle = inCar ? '#fbbf24' : '#22d3ee';
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(4.8, 5.2);
    ctx.lineTo(0, 2.4);
    ctx.lineTo(-4.8, 5.2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }, [playerX, playerZ, playerHeading, inCar, gameMode, parkingIndex, carsMap, opponentsMap, activeDeliveryTarget]);

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="flex flex-col items-start gap-1"
    >
      <button
        type="button"
        onClick={onTapGarage}
        title="Tap to drive to Garage"
        className="compact-hud-minimap relative w-[84px] h-[84px] sm:w-[98px] sm:h-[98px] md:w-[118px] md:h-[118px] lg:w-[132px] lg:h-[132px] rounded-full overflow-hidden border-2 border-white/45 bg-slate-950 shadow-2xl hover:border-amber-400 transition-colors"
      >
        <canvas ref={canvasRef} width={148} height={148} className="w-full h-full block" />
      </button>
      <div className="px-2 py-0.5 rounded bg-slate-950/92 border border-white/25 text-[10px] font-semibold text-white flex items-center gap-1 whitespace-nowrap shadow-lg">
        <span className="inline-block w-1.5 h-1.5 rounded-full bg-amber-400" />
        <span>Garage {garageDistanceM}m</span>
      </div>
    </div>
  );
};
