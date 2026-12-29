import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  ALL_RP_ITEM_IDS,
  CAR_PRICES,
  DEFAULT_OWNED_CARS,
  MAX_PLAYER_CASH,
  STARTER_CASH,
  isCreatorEmail,
} from '../game/economy';
import { ALL_CAR_IDS } from '../game/specs';
import type { CarId, RpItemId } from '../game/types';

export interface WalletState {
  cash: number;
  isCreator: boolean;
  ownedCars: CarId[];
  inventory: Partial<Record<RpItemId, number>>;
}

const LOCAL_WALLET_KEY = 'apex_drive_wallet_v1';

export function makeDefaultWallet(isCreator = false): WalletState {
  return {
    cash: isCreator ? MAX_PLAYER_CASH : STARTER_CASH,
    isCreator,
    ownedCars: isCreator ? [...ALL_CAR_IDS] : [...DEFAULT_OWNED_CARS],
    inventory: {},
  };
}

function sanitizeOwnedCars(raw: unknown, isCreator: boolean): CarId[] {
  if (isCreator) return [...ALL_CAR_IDS];
  const valid = new Set<CarId>(['rx8']);
  if (Array.isArray(raw)) {
    raw.forEach((v) => {
      if (v === 'jesko' || v === 'rx8' || v === 'faroza912' || v === 'trizenl') {
        valid.add(v);
      }
    });
  }
  return Array.from(valid).slice(0, 4);
}

function sanitizeInventory(raw: unknown): Partial<Record<RpItemId, number>> {
  const out: Partial<Record<RpItemId, number>> = {};
  if (!raw || typeof raw !== 'object') return out;
  const obj = raw as Record<string, unknown>;
  for (const id of ALL_RP_ITEM_IDS) {
    const val = Number(obj[id] ?? 0);
    if (Number.isFinite(val) && val > 0) {
      out[id] = Math.min(999, Math.floor(val));
    }
  }
  return out;
}

export function loadLocalWallet(): WalletState {
  try {
    const raw = localStorage.getItem(LOCAL_WALLET_KEY);
    if (!raw) return makeDefaultWallet(false);
    const parsed = JSON.parse(raw) as Partial<WalletState>;
    return {
      cash: Math.max(0, Math.min(MAX_PLAYER_CASH, Math.floor(Number(parsed.cash ?? STARTER_CASH)))),
      isCreator: false, // Never trust localStorage for creator infinite privileges!
      ownedCars: sanitizeOwnedCars(parsed.ownedCars, false),
      inventory: sanitizeInventory(parsed.inventory),
    };
  } catch {
    return makeDefaultWallet(false);
  }
}

export function saveLocalWallet(wallet: WalletState): void {
  if (wallet.isCreator) return; // Creator wallet comes strictly from verified Google sign-in
  try {
    localStorage.setItem(
      LOCAL_WALLET_KEY,
      JSON.stringify({
        cash: Math.max(0, Math.min(MAX_PLAYER_CASH, Math.floor(wallet.cash))),
        isCreator: false,
        ownedCars: sanitizeOwnedCars(wallet.ownedCars, false),
        inventory: sanitizeInventory(wallet.inventory),
      }),
    );
  } catch {
    // ignore storage errors
  }
}

export async function loadOrCreateCloudWallet(
  uid: string,
  email: string | null | undefined,
  emailVerified: boolean,
): Promise<WalletState> {
  const creator = isCreatorEmail(email, emailVerified);
  const path = `users/${uid}/economy/wallet`;
  try {
    const ref = doc(db, 'users', uid, 'economy', 'wallet');
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const d = snap.data();
      const wallet: WalletState = {
        cash: creator
          ? MAX_PLAYER_CASH
          : Math.max(0, Math.min(MAX_PLAYER_CASH, Math.floor(Number(d.cash ?? STARTER_CASH)))),
        isCreator: creator,
        ownedCars: sanitizeOwnedCars(d.ownedCars, creator),
        inventory: sanitizeInventory(d.inventory),
      };
      // If creator account previously stored non-creator flag, upgrade cleanly
      if (creator && !d.isCreator) {
        await updateDoc(ref, {
          cash: MAX_PLAYER_CASH,
          isCreator: true,
          ownedCars: [...ALL_CAR_IDS],
          updatedAt: serverTimestamp(),
        });
      }
      return wallet;
    }

    const fresh = makeDefaultWallet(creator);
    await setDoc(ref, {
      uid,
      cash: fresh.cash,
      isCreator: creator,
      ownedCars: fresh.ownedCars,
      inventory: {},
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return fresh;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function persistCloudWallet(uid: string, wallet: WalletState): Promise<void> {
  const path = `users/${uid}/economy/wallet`;
  try {
    await updateDoc(doc(db, 'users', uid, 'economy', 'wallet'), {
      cash: wallet.isCreator
        ? MAX_PLAYER_CASH
        : Math.max(0, Math.min(MAX_PLAYER_CASH, Math.floor(wallet.cash))),
      isCreator: wallet.isCreator,
      ownedCars: sanitizeOwnedCars(wallet.ownedCars, wallet.isCreator),
      inventory: sanitizeInventory(wallet.inventory),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function canAffordCar(wallet: WalletState, carId: CarId): boolean {
  if (wallet.isCreator) return true;
  if (wallet.ownedCars.includes(carId)) return true;
  return wallet.cash >= CAR_PRICES[carId];
}
