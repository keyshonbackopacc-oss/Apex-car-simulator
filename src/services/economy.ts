import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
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

export interface MoneyGiftDoc {
  giftId: string;
  fromUid: string;
  fromName: string;
  toUid: string;
  toName: string;
  amount: number;
  isCreatorGift: boolean;
  note: string;
  status: 'pending' | 'claimed';
}

export const MAX_PLAYER_GIFT = 500_000;
export const MAX_CREATOR_GIFT = 1_000_000;

function generateGiftId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let rand = '';
  for (let i = 0; i < 6; i++) {
    rand += chars[Math.floor(Math.random() * chars.length)];
  }
  return `GFT_${Date.now().toString(36)}_${rand}`;
}

export async function resolveGiftRecipient(
  rawQuery: string,
): Promise<{ uid: string; displayName: string } | null> {
  const cleaned = rawQuery.trim();
  if (!cleaned) return null;

  const isAtMention = cleaned.startsWith('@');
  const bare = isAtMention ? cleaned.slice(1).trim() : cleaned;

  // Try exact Friend Code first unless user explicitly typed @username
  const codeCandidate = bare.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!isAtMention && codeCandidate.length >= 6 && codeCandidate.length <= 10) {
    try {
      const codeSnap = await getDoc(doc(db, 'friendCodes', codeCandidate));
      if (codeSnap.exists()) {
        const d = codeSnap.data();
        return {
          uid: String(d.uid),
          displayName: String(d.displayName || 'Racer').slice(0, 32),
        };
      }
    } catch {
      // fall through to username check
    }
  }

  // Try unique @username slug
  const slug = bare.toLowerCase().replace(/[^a-z0-9_]/g, '');
  if (slug.length >= 3 && slug.length <= 16) {
    try {
      const uSnap = await getDoc(doc(db, 'usernames', slug));
      if (uSnap.exists()) {
        const d = uSnap.data();
        return {
          uid: String(d.uid),
          displayName: String(d.displayName || slug).slice(0, 32),
        };
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `usernames/${slug}`);
    }
  }

  return null;
}

export async function sendMoneyGift(params: {
  fromUid: string;
  fromName: string;
  isCreator: boolean;
  recipientUid?: string;
  recipientName?: string;
  recipientQuery?: string;
  amount: number;
  note?: string;
}): Promise<{ ok: boolean; message: string; newCash?: number }> {
  const amount = Math.floor(Number(params.amount));
  const maxAllowed = params.isCreator ? MAX_CREATOR_GIFT : MAX_PLAYER_GIFT;
  if (!Number.isFinite(amount) || amount < 1) {
    return { ok: false, message: 'Enter a gift amount of at least $1.' };
  }
  if (amount > maxAllowed) {
    return {
      ok: false,
      message: `Maximum single gift is $${maxAllowed.toLocaleString('en-US')}.`,
    };
  }

  let toUid = params.recipientUid || '';
  let toName = (params.recipientName || '').trim().slice(0, 32);

  if (!toUid) {
    const resolved = await resolveGiftRecipient(params.recipientQuery || '');
    if (!resolved) {
      return {
        ok: false,
        message: 'Player not found. Check their @username or Friend Code (e.g. APX7K2Q).',
      };
    }
    toUid = resolved.uid;
    toName = resolved.displayName;
  }

  if (toUid === params.fromUid) {
    return { ok: false, message: 'You cannot send a gift to yourself.' };
  }

  const safeFromName = (params.fromName || 'Racer').trim().slice(0, 32) || 'Racer';
  const safeToName = toName || 'Racer';
  const safeNote = (params.note || '').trim().slice(0, 60);
  const giftId = generateGiftId();
  const giftRef = doc(db, 'moneyGifts', giftId);
  const walletRef = doc(db, 'users', params.fromUid, 'economy', 'wallet');

  try {
    let updatedCash: number | undefined;
    await runTransaction(db, async (tx) => {
      if (!params.isCreator) {
        const wSnap = await tx.get(walletRef);
        if (!wSnap.exists()) {
          throw new Error('WALLET_MISSING');
        }
        const currentCash = Math.floor(Number(wSnap.data().cash ?? 0));
        if (currentCash < amount) {
          throw new Error('INSUFFICIENT_FUNDS');
        }
        updatedCash = currentCash - amount;
        tx.update(walletRef, {
          cash: updatedCash,
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(giftRef, {
        giftId,
        fromUid: params.fromUid,
        fromName: safeFromName,
        toUid,
        toName: safeToName,
        amount,
        isCreatorGift: params.isCreator,
        note: safeNote,
        status: 'pending',
        createdAt: serverTimestamp(),
      });
    });

    return {
      ok: true,
      newCash: updatedCash,
      message: params.isCreator
        ? `Sent $${amount.toLocaleString('en-US')} gift to ${safeToName}! (∞ Creator)`
        : `Sent $${amount.toLocaleString('en-US')} gift to ${safeToName}!`,
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : '';
    if (msg === 'INSUFFICIENT_FUNDS') {
      return { ok: false, message: 'You do not have enough cash for this gift.' };
    }
    if (msg === 'WALLET_MISSING') {
      return { ok: false, message: 'Your cloud wallet is still loading. Try again.' };
    }
    handleFirestoreError(error, OperationType.WRITE, `moneyGifts/${giftId}`);
  }
}

export async function claimMoneyGift(
  uid: string,
  giftId: string,
  isCreator: boolean,
): Promise<{ ok: boolean; message: string; newCash?: number; amount?: number }> {
  const giftRef = doc(db, 'moneyGifts', giftId);
  const walletRef = doc(db, 'users', uid, 'economy', 'wallet');
  try {
    let resultCash = MAX_PLAYER_CASH;
    let giftAmount = 0;
    let fromName = 'a racer';

    await runTransaction(db, async (tx) => {
      const [gSnap, wSnap] = await Promise.all([tx.get(giftRef), tx.get(walletRef)]);
      if (!gSnap.exists()) throw new Error('GIFT_MISSING');
      const gd = gSnap.data();
      if (gd.status !== 'pending') throw new Error('ALREADY_CLAIMED');
      if (gd.toUid !== uid) throw new Error('NOT_RECIPIENT');

      giftAmount = Math.floor(Number(gd.amount ?? 0));
      fromName = String(gd.fromName || 'a racer');

      tx.update(giftRef, {
        status: 'claimed',
        claimedAt: serverTimestamp(),
      });

      if (!isCreator) {
        if (!wSnap.exists()) throw new Error('WALLET_MISSING');
        const currentCash = Math.floor(Number(wSnap.data().cash ?? 0));
        resultCash = Math.min(MAX_PLAYER_CASH, currentCash + giftAmount);
        tx.update(walletRef, {
          cash: resultCash,
          lastGiftId: giftId,
          updatedAt: serverTimestamp(),
        });
      }
    });

    return {
      ok: true,
      newCash: resultCash,
      amount: giftAmount,
      message: isCreator
        ? `Claimed $${giftAmount.toLocaleString('en-US')} gift from ${fromName} (∞ Creator)`
        : `Claimed +$${giftAmount.toLocaleString('en-US')} from ${fromName}!`,
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : '';
    if (msg === 'ALREADY_CLAIMED') return { ok: false, message: 'Gift was already claimed.' };
    if (msg === 'GIFT_MISSING') return { ok: false, message: 'Gift not found.' };
    handleFirestoreError(error, OperationType.UPDATE, `moneyGifts/${giftId}`);
  }
}

export function subscribeIncomingGifts(
  uid: string,
  onChange: (gifts: MoneyGiftDoc[]) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'moneyGifts'),
    where('toUid', '==', uid),
    where('status', '==', 'pending'),
    limit(25),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: MoneyGiftDoc[] = [];
      snap.forEach((d) => {
        const data = d.data();
        list.push({
          giftId: String(data.giftId || d.id),
          fromUid: String(data.fromUid || ''),
          fromName: String(data.fromName || 'Racer'),
          toUid: String(data.toUid || ''),
          toName: String(data.toName || ''),
          amount: Math.floor(Number(data.amount || 0)),
          isCreatorGift: Boolean(data.isCreatorGift),
          note: String(data.note || ''),
          status: data.status === 'claimed' ? 'claimed' : 'pending',
        });
      });
      onChange(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'moneyGifts'),
  );
}
