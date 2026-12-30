import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Home,
  RotateCcw,
  Settings,
  Smartphone,
  X,
} from 'lucide-react';
import type { SteeringMode } from './SteeringControls';

interface ControlSettingsModalProps {
  open: boolean;
  buttonScale: number;
  steerMode: SteeringMode;
  tiltSensitivity: number;
  tiltStatus: 'idle' | 'active' | 'denied' | 'unsupported';
  onClose: () => void;
  onChangeButtonScale: (scale: number) => void;
  onChangeSteerMode: (mode: SteeringMode) => void;
  onChangeTiltSensitivity: (val: number) => void;
  onRequestTiltPermission: () => void;
  onCalibrateTilt: () => void;
  onResetDefaults: () => void;
  inGame?: boolean;
  onReturnToMenu?: () => void;
}

const SCALE_PRESETS: { label: string; value: number }[] = [
  { label: 'Small', value: 0.8 },
  { label: 'Normal', value: 1.0 },
  { label: 'Large', value: 1.2 },
  { label: 'XL', value: 1.35 },
];

export const ControlSettingsModal: React.FC<ControlSettingsModalProps> = ({
  open,
  buttonScale,
  steerMode,
  tiltSensitivity,
  tiltStatus,
  onClose,
  onChangeButtonScale,
  onChangeSteerMode,
  onChangeTiltSensitivity,
  onRequestTiltPermission,
  onCalibrateTilt,
  onResetDefaults,
  inGame = false,
  onReturnToMenu,
}) => {
  if (!open) return null;

  const pct = Math.round(buttonScale * 100);

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-4"
    >
      <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-slate-950 p-4 sm:p-5 text-white shadow-2xl max-h-[92vh] overflow-y-auto space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="font-display text-xl font-bold leading-tight">Game Settings</h2>
              <p className="text-[11px] text-slate-400">
                Customize button size and steering controls
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Button Size Section */}
        <div className="rounded-xl border border-white/10 bg-slate-900 p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-bold text-white">Button Size</div>
              <div className="text-[11px] text-slate-400">
                Resizes steering, pedals, handbrake, shifter &amp; joystick
              </div>
            </div>
            <span className="rounded-lg bg-slate-950 border border-white/15 px-2.5 py-1 font-mono-num text-xs font-bold text-amber-300">
              {pct}%
            </span>
          </div>

          <input
            type="range"
            min={0.75}
            max={1.4}
            step={0.05}
            value={buttonScale}
            onChange={(e) => onChangeButtonScale(Number(e.target.value))}
            className="sim-slider"
          />

          <div className="grid grid-cols-4 gap-1.5">
            {SCALE_PRESETS.map((p) => {
              const active = Math.abs(buttonScale - p.value) < 0.03;
              return (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => onChangeButtonScale(p.value)}
                  className={`rounded-lg border py-1.5 text-[11px] font-bold transition-colors ${
                    active
                      ? 'border-amber-300 bg-amber-500 text-slate-950'
                      : 'border-white/15 bg-slate-950 text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Steering Control Mode Section */}
        <div className="rounded-xl border border-white/10 bg-slate-900 p-3.5 space-y-3">
          <div>
            <div className="text-xs font-bold text-white">Steering Control</div>
            <div className="text-[11px] text-slate-400">
              Choose how you steer your car on touch &amp; mobile
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => onChangeSteerMode('wheel')}
              className={`rounded-xl border p-2.5 flex flex-col items-center gap-1.5 text-center transition-colors ${
                steerMode === 'wheel'
                  ? 'border-amber-300 bg-amber-500 text-slate-950'
                  : 'border-white/15 bg-slate-950 text-slate-200 hover:bg-slate-800'
              }`}
            >
              <CircleDot className="w-5 h-5" />
              <span className="text-[11px] font-bold leading-tight">Steering Wheel</span>
            </button>

            <button
              type="button"
              onClick={() => onChangeSteerMode('arrows')}
              className={`rounded-xl border p-2.5 flex flex-col items-center gap-1.5 text-center transition-colors ${
                steerMode === 'arrows'
                  ? 'border-amber-300 bg-amber-500 text-slate-950'
                  : 'border-white/15 bg-slate-950 text-slate-200 hover:bg-slate-800'
              }`}
            >
              <span className="flex items-center">
                <ChevronLeft className="w-5 h-5 -mr-1.5" />
                <ChevronRight className="w-5 h-5" />
              </span>
              <span className="text-[11px] font-bold leading-tight">Arrow Buttons</span>
            </button>

            <button
              type="button"
              onClick={() => onChangeSteerMode('tilt')}
              className={`rounded-xl border p-2.5 flex flex-col items-center gap-1.5 text-center transition-colors ${
                steerMode === 'tilt'
                  ? 'border-amber-300 bg-amber-500 text-slate-950'
                  : 'border-white/15 bg-slate-950 text-slate-200 hover:bg-slate-800'
              }`}
            >
              <Smartphone className="w-5 h-5" />
              <span className="text-[11px] font-bold leading-tight">Phone Tilt</span>
            </button>
          </div>

          {steerMode === 'tilt' && (
            <div className="rounded-lg border border-sky-400/30 bg-slate-950 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="text-slate-300">
                  Tilt sensor:{' '}
                  <strong
                    className={
                      tiltStatus === 'active'
                        ? 'text-emerald-400'
                        : tiltStatus === 'denied' || tiltStatus === 'unsupported'
                          ? 'text-rose-400'
                          : 'text-amber-300'
                    }
                  >
                    {tiltStatus === 'active'
                      ? 'Active'
                      : tiltStatus === 'denied'
                        ? 'Permission blocked'
                        : tiltStatus === 'unsupported'
                          ? 'Not supported on this device'
                          : 'Ready to enable'}
                  </strong>
                </span>

                <div className="flex items-center gap-1.5">
                  {tiltStatus !== 'active' && tiltStatus !== 'unsupported' && (
                    <button
                      type="button"
                      onClick={onRequestTiltPermission}
                      className="rounded-md bg-sky-500 hover:bg-sky-400 px-2.5 py-1 text-[10px] font-bold text-slate-950"
                    >
                      Allow Tilt
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onCalibrateTilt}
                    className="rounded-md border border-white/20 bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-[10px] font-semibold text-white"
                  >
                    Calibrate Center
                  </button>
                </div>
              </div>

              <label className="block text-[11px] text-slate-300">
                <div className="flex justify-between mb-1">
                  <span>Tilt Sensitivity</span>
                  <span className="font-mono-num text-amber-300">
                    {tiltSensitivity.toFixed(1)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0.7}
                  max={2.2}
                  step={0.1}
                  value={tiltSensitivity}
                  onChange={(e) => onChangeTiltSensitivity(Number(e.target.value))}
                  className="sim-slider"
                />
              </label>

              <p className="text-[10px] text-slate-400">
                Hold your phone sideways in landscape and tilt left or right like a steering wheel.
              </p>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onResetDefaults}
              className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-slate-800 hover:bg-slate-700 px-3 py-2 text-xs font-semibold text-slate-200"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Defaults
            </button>
            {inGame && onReturnToMenu && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onReturnToMenu();
                }}
                className="flex items-center gap-1.5 rounded-lg border border-rose-400/45 bg-rose-500/15 hover:bg-rose-500/25 px-3 py-2 text-xs font-bold text-rose-200"
              >
                <Home className="w-3.5 h-3.5" />
                Main Menu
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-amber-500 hover:bg-amber-400 px-5 py-2 text-xs font-bold text-slate-950"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
