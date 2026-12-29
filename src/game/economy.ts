import type { CarId, RpItemId, RpPlaceDef, RpPlaceId, RpShopItem } from './types';

export const CREATOR_EMAIL = 'lucaskazex@gmail.com';
export const STARTER_CASH = 2500;
export const MAX_PLAYER_CASH = 10_000_000;
export const DEFAULT_OWNED_CARS: CarId[] = ['rx8'];

export const RACE_FINISH_REWARD = 5000;
export const RACE_WIN_REWARD = 15000;
export const PARKING_BAY_REWARD = 1500;
export const CRUISE_REWARD = 250;
export const FUEL_REFILL_COST = 25;

export const CAR_PRICES: Record<CarId, number> = {
  rx8: 0,           // Starter Sport Coupe
  faroza912: 45000, // Twin-Turbo Street Tuner
  trizenl: 120000,  // AWD Super Coupe
  jesko: 350000,    // Flagship Hypercar
};

export const RP_PLACES: RpPlaceDef[] = [
  {
    id: 'supermarket',
    name: 'Apex Fresh Market',
    shortLabel: 'Supermarket',
    radarLetter: 'M',
    accentHex: '#10b981',
    x: -26,
    z: 25,
    width: 22,
    depth: 11,
    entryX: -26,
    entryZ: 15.5,
    entryHeading: Math.PI,
    entryRadius: 7.5,
    shiftLabel: 'Cashier Shift',
    shiftPay: 600,
    shiftCooldownSec: 18,
  },
  {
    id: 'dealership',
    name: 'Apex Motors Dealership',
    shortLabel: 'Dealership',
    radarLetter: 'D',
    accentHex: '#f59e0b',
    x: 56,
    z: -24,
    width: 28,
    depth: 13,
    entryX: 56,
    entryZ: -13.5,
    entryHeading: 0,
    entryRadius: 8.8,
    shiftLabel: 'Car Detail Shift',
    shiftPay: 850,
    shiftCooldownSec: 22,
  },
  {
    id: 'cafe',
    name: 'Summit Café & Fuel',
    shortLabel: 'Café & Fuel',
    radarLetter: 'C',
    accentHex: '#38bdf8',
    x: 100,
    z: -23,
    width: 20,
    depth: 11,
    entryX: 100,
    entryZ: -13.5,
    entryHeading: 0,
    entryRadius: 7.5,
    shiftLabel: 'Barista Shift',
    shiftPay: 500,
    shiftCooldownSec: 15,
  },
];

export const RP_PLACE_MAP: Record<RpPlaceId, RpPlaceDef> = {
  supermarket: RP_PLACES[0],
  dealership: RP_PLACES[1],
  cafe: RP_PLACES[2],
};

export const RP_ITEMS: RpShopItem[] = [
  { id: 'groceries', name: 'Fresh Groceries', price: 45, place: 'supermarket', rpNote: 'Weekly grocery bag' },
  { id: 'water', name: 'Mountain Water', price: 8, place: 'supermarket', rpNote: 'Cold bottle' },
  { id: 'snacks', name: 'Road Trip Snacks', price: 18, place: 'supermarket', rpNote: 'Chips & trail mix' },
  { id: 'energy', name: 'Apex Energy Can', price: 12, place: 'supermarket', rpNote: 'Night-drive boost' },
  { id: 'flowers', name: 'Fresh Bouquet', price: 35, place: 'supermarket', rpNote: 'Gift RP prop' },
  { id: 'espresso', name: 'Double Espresso', price: 14, place: 'cafe', rpNote: 'Fresh roast cup' },
  { id: 'pastry', name: 'Warm Pastry Box', price: 22, place: 'cafe', rpNote: 'Bakery assortment' },
  { id: 'wash_kit', name: 'Detail Wash Kit', price: 65, place: 'cafe', rpNote: 'Gloss & microfiber' },
];

export const RP_ITEM_MAP: Record<RpItemId, RpShopItem> = RP_ITEMS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<RpItemId, RpShopItem>,
);

export const ALL_RP_ITEM_IDS: RpItemId[] = [
  'groceries',
  'water',
  'snacks',
  'energy',
  'espresso',
  'pastry',
  'wash_kit',
  'flowers',
];

export const DELIVERY_PAYOUTS: Record<RpPlaceId, number> = {
  dealership: 1800,
  cafe: 2200,
  supermarket: 1600,
};

export function isCreatorEmail(email: string | null | undefined, emailVerified?: boolean): boolean {
  if (!email) return false;
  if (emailVerified === false) return false;
  return email.trim().toLowerCase() === CREATOR_EMAIL;
}

export function formatCash(cash: number, isCreator: boolean): string {
  if (isCreator) return '∞';
  const clamped = Math.max(0, Math.floor(cash));
  return `$${clamped.toLocaleString('en-US')}`;
}
