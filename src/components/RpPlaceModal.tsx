import React from 'react';
import {
  Briefcase,
  CarFront,
  Coffee,
  Fuel,
  MapPin,
  Package,
  ShoppingBag,
  Truck,
  X,
} from 'lucide-react';
import {
  CAR_PRICES,
  DELIVERY_PAYOUTS,
  FUEL_REFILL_COST,
  RP_ITEM_MAP,
  RP_ITEMS,
  RP_PLACE_MAP,
  formatCash,
} from '../game/economy';
import { ALL_CAR_IDS, CAR_SPECS } from '../game/specs';
import type { CarId, RpItemId, RpPlaceId } from '../game/types';
import type { WalletState } from '../services/economy';

interface RpPlaceModalProps {
  placeId: RpPlaceId | null;
  wallet: WalletState;
  activeCarId: CarId;
  activeDeliveryTarget: RpPlaceId | null;
  shiftCooldownRemaining: number;
  userSignedIn: boolean;
  onClose: () => void;
  onTeleport: (id: RpPlaceId) => void;
  onBuyCar: (id: CarId) => void;
  onDriveCar: (id: CarId) => void;
  onBuyItem: (id: RpItemId) => void;
  onRefillFuel: () => void;
  onWorkShift: (id: RpPlaceId) => void;
  onStartDelivery: (target: RpPlaceId) => void;
  onSignInPrompt: () => void;
}

export const RpPlaceModal: React.FC<RpPlaceModalProps> = ({
  placeId,
  wallet,
  activeCarId,
  activeDeliveryTarget,
  shiftCooldownRemaining,
  userSignedIn,
  onClose,
  onTeleport,
  onBuyCar,
  onDriveCar,
  onBuyItem,
  onRefillFuel,
  onWorkShift,
  onStartDelivery,
  onSignInPrompt,
}) => {
  if (!placeId) return null;

  const place = RP_PLACE_MAP[placeId];
  const placeItems = RP_ITEMS.filter((it) => it.place === placeId);
  const ownedBagEntries = Object.entries(wallet.inventory).filter(
    ([, count]) => typeof count === 'number' && count > 0,
  ) as [RpItemId, number][];

  const PlaceIcon =
    placeId === 'supermarket' ? ShoppingBag : placeId === 'dealership' ? CarFront : Coffee;

  const canWork = shiftCooldownRemaining <= 0;

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-4"
    >
      <div className="w-full max-w-3xl rounded-2xl border border-white/15 bg-slate-950 p-4 sm:p-5 text-white shadow-2xl max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3 mb-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-slate-950"
              style={{ backgroundColor: place.accentHex }}
            >
              <PlaceIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight truncate">
                {place.name}
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-400">
                {placeId === 'dealership'
                  ? 'Buy new cars, earn cash detailing, or swap your ride'
                  : placeId === 'supermarket'
                    ? 'Shop RP groceries, work the register, or run deliveries'
                    : 'Grab fresh coffee, refuel your car, or work a barista shift'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Wallet readout */}
            <div
              className={`rounded-xl border px-3 py-1.5 text-xs font-mono-num font-bold whitespace-nowrap ${
                wallet.isCreator
                  ? 'border-amber-300 bg-amber-500/20 text-amber-300'
                  : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
              }`}
            >
              {wallet.isCreator ? '∞ CREATOR' : formatCash(wallet.cash, false)}
            </div>

            <button
              type="button"
              onClick={() => {
                onTeleport(placeId);
                onClose();
              }}
              className="flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap"
            >
              <MapPin className="w-3.5 h-3.5 text-amber-400" />
              Drive Here
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close place"
              className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Earning shift banner */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-900 p-3">
          <div className="flex items-center gap-2.5">
            <Briefcase className="w-4 h-4 text-emerald-400 shrink-0" />
            <div>
              <div className="text-xs sm:text-sm font-bold text-white">
                {place.shiftLabel} ·{' '}
                <span className="text-emerald-400 font-mono-num">
                  +{formatCash(place.shiftPay, false)}
                </span>
              </div>
              <div className="text-[11px] text-slate-400">
                Earn money here, in parking bays, races, or high-speed cruising.
              </div>
            </div>
          </div>
          <button
            type="button"
            disabled={!canWork}
            onClick={() => onWorkShift(placeId)}
            className={`rounded-lg px-3.5 py-2 text-xs font-bold whitespace-nowrap transition-colors ${
              canWork
                ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                : 'bg-slate-800 text-slate-400 cursor-not-allowed'
            }`}
          >
            {canWork ? `Work Shift (+$${place.shiftPay})` : `Next shift in ${shiftCooldownRemaining}s`}
          </button>
        </div>

        {/* Dealership Inventory */}
        {placeId === 'dealership' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {ALL_CAR_IDS.map((id) => {
              const spec = CAR_SPECS[id];
              const price = CAR_PRICES[id];
              const owned = wallet.isCreator || wallet.ownedCars.includes(id);
              const affordable = wallet.isCreator || wallet.cash >= price;
              const active = activeCarId === id;

              return (
                <div
                  key={id}
                  className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                    active
                      ? 'border-amber-400 bg-slate-900'
                      : owned
                        ? 'border-emerald-500/30 bg-slate-900/75'
                        : 'border-white/10 bg-slate-900/50'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[11px] font-medium text-slate-400">{spec.brand}</span>
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-white/40"
                        style={{ backgroundColor: spec.defaultPaint }}
                      />
                    </div>
                    <div className="font-display text-xl font-bold text-white">{spec.name}</div>
                    <div className="text-xs text-slate-400 mb-2">{spec.subtitle}</div>
                    <div className="flex items-center gap-2.5 text-[11px] font-mono-num text-slate-200">
                      <span>{spec.horsepower} HP</span>
                      <span className="text-slate-600">·</span>
                      <span>{spec.topSpeedKmh} km/h</span>
                      <span className="text-slate-600">·</span>
                      <span>{spec.manualGears}-Speed</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                    <div className="text-xs font-mono-num font-bold">
                      {wallet.isCreator ? (
                        <span className="text-amber-300">FREE (∞)</span>
                      ) : owned ? (
                        <span className="text-emerald-400">OWNED</span>
                      ) : (
                        <span className={affordable ? 'text-white' : 'text-rose-400'}>
                          {formatCash(price, false)}
                        </span>
                      )}
                    </div>

                    {owned ? (
                      <button
                        type="button"
                        onClick={() => {
                          onDriveCar(id);
                          onClose();
                        }}
                        className={`rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap ${
                          active
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-slate-800 hover:bg-slate-700 text-white'
                        }`}
                      >
                        {active ? 'Driving' : 'Drive'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!affordable}
                        onClick={() => onBuyCar(id)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap ${
                          affordable
                            ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                            : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {affordable ? `Buy ${formatCash(price, false)}` : 'Need More Cash'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Supermarket Items + Delivery Run */}
        {placeId === 'supermarket' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-500/30 bg-slate-900 p-3">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-white mb-2">
                <Truck className="w-4 h-4 text-emerald-400" />
                Grocery Delivery Run
                {activeDeliveryTarget && (
                  <span className="ml-auto rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] text-emerald-300">
                    Active: {RP_PLACE_MAP[activeDeliveryTarget].shortLabel}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(['dealership', 'cafe'] as RpPlaceId[]).map((target) => {
                  const tPlace = RP_PLACE_MAP[target];
                  const isActive = activeDeliveryTarget === target;
                  return (
                    <button
                      key={target}
                      type="button"
                      onClick={() => {
                        onStartDelivery(target);
                        onClose();
                      }}
                      className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                        isActive
                          ? 'border-emerald-400 bg-emerald-500/20 text-white'
                          : 'border-white/10 bg-slate-950 hover:border-emerald-400/50 text-slate-200'
                      }`}
                    >
                      <span>Deliver to {tPlace.shortLabel}</span>
                      <span className="font-mono-num font-bold text-emerald-400">
                        +${DELIVERY_PAYOUTS[target].toLocaleString('en-US')}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {placeItems.map((item) => {
                const count = wallet.inventory[item.id] ?? 0;
                const affordable = wallet.isCreator || wallet.cash >= item.price;
                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-white/10 bg-slate-900/75 p-3 flex flex-col justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-white">{item.name}</span>
                        {count > 0 && (
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-mono-num text-emerald-300">
                            x{count}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{item.rpNote}</div>
                    </div>
                    <button
                      type="button"
                      disabled={!affordable}
                      onClick={() => onBuyItem(item.id)}
                      className={`w-full rounded-lg py-1.5 text-xs font-bold font-mono-num ${
                        affordable
                          ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                          : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      {wallet.isCreator ? 'Take (∞)' : `Buy $${item.price}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Café & Fuel Items + Refuel */}
        {placeId === 'cafe' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-500/30 bg-slate-900 p-3">
              <div className="flex items-center gap-2.5">
                <Fuel className="w-4 h-4 text-sky-400 shrink-0" />
                <div>
                  <div className="text-xs sm:text-sm font-bold text-white">
                    Fill Tank &amp; Tire Check
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Top up your {CAR_SPECS[activeCarId].name} at the Summit fuel island.
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={!wallet.isCreator && wallet.cash < FUEL_REFILL_COST}
                onClick={onRefillFuel}
                className={`rounded-lg px-3.5 py-2 text-xs font-bold font-mono-num whitespace-nowrap ${
                  wallet.isCreator || wallet.cash >= FUEL_REFILL_COST
                    ? 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                }`}
              >
                {wallet.isCreator ? 'Fill Tank (∞)' : `Fill Tank ($${FUEL_REFILL_COST})`}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {placeItems.map((item) => {
                const count = wallet.inventory[item.id] ?? 0;
                const affordable = wallet.isCreator || wallet.cash >= item.price;
                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-white/10 bg-slate-900/75 p-3 flex flex-col justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-white">{item.name}</span>
                        {count > 0 && (
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-mono-num text-sky-300">
                            x{count}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{item.rpNote}</div>
                    </div>
                    <button
                      type="button"
                      disabled={!affordable}
                      onClick={() => onBuyItem(item.id)}
                      className={`w-full rounded-lg py-1.5 text-xs font-bold font-mono-num ${
                        affordable
                          ? 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                          : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      {wallet.isCreator ? 'Order (∞)' : `Buy $${item.price}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Your RP Bag summary */}
        {(placeId === 'supermarket' || placeId === 'cafe') && (
          <div className="mt-4 pt-3 border-t border-white/10">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 mb-2">
              <Package className="w-3.5 h-3.5 text-amber-400" />
              Your RP Bag
            </div>
            {ownedBagEntries.length === 0 ? (
              <p className="text-[11px] text-slate-500">
                No RP items yet — buy groceries, coffee, or a detail wash kit above.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {ownedBagEntries.map(([id, qty]) => (
                  <span
                    key={id}
                    className="rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-200"
                  >
                    {RP_ITEM_MAP[id]?.name ?? id}{' '}
                    <span className="font-mono-num font-bold text-amber-300">x{qty}</span>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Subtle sign-in hint for guests */}
        {!userSignedIn && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-900/60 px-3 py-2 text-[11px] text-slate-300">
            <span>Sign in with Google to save your money and owned cars across devices.</span>
            <button
              type="button"
              onClick={() => {
                onClose();
                onSignInPrompt();
              }}
              className="rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1 font-semibold text-white whitespace-nowrap"
            >
              Sign In
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
