import React from 'react';
import { Lock, X } from 'lucide-react';
import { CAR_PRICES, formatCash } from '../game/economy';
import { ALL_CAR_IDS, CAR_SPECS } from '../game/specs';
import type { CarId, TransmissionMode } from '../game/types';
import { AdBanner } from './AdBanner';

interface GarageModalProps {
  open: boolean;
  activeCarId: CarId;
  selectedPaints: Record<CarId, number>;
  transmission: TransmissionMode;
  ownedCars?: CarId[];
  isCreator?: boolean;
  onClose: () => void;
  onSelectCar: (id: CarId) => void;
  onSelectPaint: (id: CarId, index: number) => void;
  onSetTransmission: (m: TransmissionMode) => void;
  onTeleportToGarage: () => void;
  onOpenDealership?: () => void;
}

export const GarageModal: React.FC<GarageModalProps> = ({
  open,
  activeCarId,
  selectedPaints,
  transmission,
  ownedCars = ['rx8'],
  isCreator = false,
  onClose,
  onSelectCar,
  onSelectPaint,
  onSetTransmission,
  onTeleportToGarage,
  onOpenDealership,
}) => {
  if (!open) return null;

  const activeSpec = CAR_SPECS[activeCarId];

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
    >
      <div className="w-full max-w-3xl rounded-2xl border border-white/15 bg-slate-950 p-5 text-white shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-4">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight">Apex Garage</h2>
            <p className="text-xs text-slate-400">Select your car, paint finish, and transmission</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onTeleportToGarage();
                onClose();
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-medium whitespace-nowrap"
            >
              Drive to Showroom
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close garage"
              className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Car cards */}
        <div className="grid grid-cols-2 gap-3 mb-4">
          {ALL_CAR_IDS.map((id) => {
            const spec = CAR_SPECS[id];
            const selected = activeCarId === id;
            const owned = isCreator || ownedCars.includes(id);
            const price = CAR_PRICES[id];
            const paintHex = spec.paints[selectedPaints[id] ?? 0]?.hex || spec.defaultPaint;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  if (owned) {
                    onSelectCar(id);
                  } else {
                    onClose();
                    onOpenDealership?.();
                  }
                }}
                className={`text-left rounded-xl p-4 border transition-all ${
                  selected
                    ? 'border-amber-400 bg-slate-900'
                    : owned
                      ? 'border-white/10 bg-slate-900/50 hover:border-white/25'
                      : 'border-amber-500/30 bg-slate-900/35 hover:border-amber-400/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-xs font-medium text-slate-400">{spec.brand}</span>
                  <div className="flex items-center gap-1.5">
                    {!owned ? (
                      <span className="flex items-center gap-1 rounded bg-amber-500/20 border border-amber-400/40 px-1.5 py-0.5 text-[10px] font-bold text-amber-300 font-mono-num">
                        <Lock className="w-2.5 h-2.5" />
                        {formatCash(price, false)}
                      </span>
                    ) : isCreator ? (
                      <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                        ∞
                      </span>
                    ) : null}
                    <span
                      className="w-4 h-4 rounded-full border border-white/40"
                      style={{ backgroundColor: paintHex }}
                    />
                  </div>
                </div>
                <div className="font-display text-xl font-bold text-white mb-1">{spec.name}</div>
                <div className="text-xs text-slate-400 mb-3">
                  {owned ? spec.subtitle : 'Buy at Apex Motors Dealership'}
                </div>
                <div className="flex items-center gap-3 text-xs font-mono-num text-slate-200">
                  <span>{spec.horsepower} HP</span>
                  <span className="text-slate-600">·</span>
                  <span>{spec.topSpeedKmh} km/h</span>
                  <span className="text-slate-600">·</span>
                  <span>{spec.redlineRpm} RPM</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Paint finishes + Transmission */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-4">
          <div>
            <div className="text-xs font-medium text-slate-400 mb-2">
              {activeSpec.name} Paint Finish
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {activeSpec.paints.map((p, idx) => {
                const isSel = (selectedPaints[activeCarId] ?? 0) === idx;
                return (
                  <button
                    key={p.name}
                    type="button"
                    title={p.name}
                    onClick={() => onSelectPaint(activeCarId, idx)}
                    className={`w-8 h-8 rounded-full border-2 transition-transform ${
                      isSel ? 'border-amber-400 scale-110' : 'border-white/25 hover:scale-105'
                    }`}
                    style={{ backgroundColor: p.hex }}
                  />
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-400 mb-2">Transmission</div>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-900 border border-white/10">
              <button
                type="button"
                onClick={() => onSetTransmission('auto')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  transmission === 'auto'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Automatic (PRND)
              </button>
              <button
                type="button"
                onClick={() => onSetTransmission('manual')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  transmission === 'manual'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Manual ({activeSpec.manualGears}-Speed)
              </button>
            </div>
          </div>
        </div>

        <AdBanner slotKey="garage" className="mt-4" />
      </div>
    </div>
  );
};
