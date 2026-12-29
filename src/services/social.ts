import {
  collection,
  deleteDoc,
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
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { CarId } from '../game/types';

export interface PlayerProfile {
  uid: string;
  displayName: string;
  username?: string;
  friendCode: string;
  preferredCar: CarId;
  wins: number;
}

export function validateUsernameFormat(raw: string): {
  ok: boolean;
  display: string;
  slug: string;
  error?: string;
} {
  const display = raw.trim();
  if (display.length < 3) {
    return { ok: false, display, slug: '', error: 'Username must be at least 3 characters.' };
  }
  if (display.length > 16) {
    return { ok: false, display, slug: '', error: 'Username must be 16 characters or fewer.' };
  }
  if (!/^[a-zA-Z0-9_]+$/.test(display)) {
    return { ok: false, display, slug: '', error: 'Use only letters, numbers, and underscores (_).' };
  }
  return { ok: true, display, slug: display.toLowerCase() };
}

export async function checkUsernameAvailable(
  raw: string,
): Promise<{ available: boolean; message: string }> {
  const v = validateUsernameFormat(raw);
  if (!v.ok) return { available: false, message: v.error || 'Invalid username.' };
  try {
    const snap = await getDoc(doc(db, 'usernames', v.slug));
    if (snap.exists()) {
      return { available: false, message: `"${v.display}" is already taken.` };
    }
    return { available: true, message: `"${v.display}" is available!` };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `usernames/${v.slug}`);
  }
}

export async function claimUniqueUsername(
  profile: PlayerProfile,
  raw: string,
): Promise<{ ok: boolean; message: string; profile?: PlayerProfile }> {
  if (profile.username) {
    return {
      ok: false,
      message: `Your username @${profile.displayName} is already locked to your account.`,
    };
  }
  const v = validateUsernameFormat(raw);
  if (!v.ok) return { ok: false, message: v.error || 'Invalid username.' };

  const usernameRef = doc(db, 'usernames', v.slug);
  const playerRef = doc(db, 'players', profile.uid);
  try {
    await runTransaction(db, async (tx) => {
      const [uSnap, pSnap] = await Promise.all([tx.get(usernameRef), tx.get(playerRef)]);
      if (uSnap.exists()) {
        throw new Error('USERNAME_TAKEN');
      }
      if (!pSnap.exists()) {
        throw new Error('PROFILE_MISSING');
      }
      if (pSnap.data().username) {
        throw new Error('ALREADY_CLAIMED');
      }
      tx.set(usernameRef, {
        slug: v.slug,
        displayName: v.display,
        uid: profile.uid,
        createdAt: serverTimestamp(),
      });
      tx.update(playerRef, {
        username: v.slug,
        displayName: v.display,
        updatedAt: serverTimestamp(),
      });
    });
    return {
      ok: true,
      message: `Username @${v.display} claimed!`,
      profile: {
        ...profile,
        username: v.slug,
        displayName: v.display,
      },
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : '';
    if (msg === 'USERNAME_TAKEN') {
      return { ok: false, message: `"${v.display}" is already taken by another player.` };
    }
    if (msg === 'ALREADY_CLAIMED') {
      return { ok: false, message: 'You have already claimed a username.' };
    }
    handleFirestoreError(error, OperationType.WRITE, `usernames/${v.slug}`);
  }
}

export interface FriendRequestDoc {
  id: string;
  fromUid: string;
  fromName: string;
  fromCode: string;
  toUid: string;
  toName: string;
  toCode: string;
  status: 'pending' | 'accepted' | 'declined';
}

export interface OnlineRoomDoc {
  roomId: string;
  name: string;
  hostUid: string;
  hostName: string;
  mode: 'freeroam' | 'race';
  isPublic: boolean;
}

function generateFriendCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'APX';
  for (let i = 0; i < 4; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export async function ensurePlayerProfile(
  uid: string,
  email: string,
  rawName: string,
): Promise<PlayerProfile> {
  const playerPath = `players/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'players', uid));
    if (snap.exists()) {
      const d = snap.data();
      return {
        uid,
        displayName: String(d.displayName || 'Racer'),
        username: d.username ? String(d.username) : undefined,
        friendCode: String(d.friendCode || 'APX0000'),
        preferredCar:
          d.preferredCar === 'rx8' || d.preferredCar === 'faroza912' || d.preferredCar === 'trizenl'
            ? d.preferredCar
            : 'jesko',
        wins: Number(d.wins || 0),
      };
    }

    const displayName = (rawName || 'Racer').trim().slice(0, 32) || 'Racer';
    const friendCode = generateFriendCode();

    const batch = writeBatch(db);
    batch.set(doc(db, 'players', uid), {
      uid,
      displayName,
      friendCode,
      preferredCar: 'jesko',
      wins: 0,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'friendCodes', friendCode), {
      code: friendCode,
      uid,
      displayName,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', uid, 'private', 'info'), {
      uid,
      email: (email || '').slice(0, 128),
      createdAt: serverTimestamp(),
    });
    await batch.commit();

    return { uid, displayName, friendCode, preferredCar: 'jesko', wins: 0 };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, playerPath);
  }
}

export async function incrementPlayerWins(profile: PlayerProfile): Promise<void> {
  const path = `players/${profile.uid}`;
  try {
    await updateDoc(doc(db, 'players', profile.uid), {
      wins: Math.min(100000, profile.wins + 1),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addFriendByCode(
  me: PlayerProfile,
  rawCode: string,
): Promise<{ ok: boolean; message: string }> {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length < 6 || code.length > 10) {
    return { ok: false, message: 'Enter a valid 6–10 character friend code (e.g. APX7K2Q).' };
  }
  if (code === me.friendCode) {
    return { ok: false, message: 'That is your own friend code.' };
  }

  try {
    const codeSnap = await getDoc(doc(db, 'friendCodes', code));
    if (!codeSnap.exists()) {
      return { ok: false, message: 'No racer found with that friend code.' };
    }
    const target = codeSnap.data();
    const toUid = String(target.uid);
    const toName = String(target.displayName || 'Racer').slice(0, 32);
    const reqId = `${me.uid}_${toUid}`;

    const existingReq = await getDoc(doc(db, 'friendRequests', reqId));
    if (existingReq.exists()) {
      const st = existingReq.data().status;
      if (st === 'accepted') return { ok: false, message: `${toName} is already your friend.` };
      if (st === 'pending') return { ok: false, message: `Friend request already sent to ${toName}.` };
    }

    await setDoc(doc(db, 'friendRequests', reqId), {
      fromUid: me.uid,
      fromName: me.displayName.slice(0, 32),
      fromCode: me.friendCode,
      toUid,
      toName,
      toCode: code,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { ok: true, message: `Friend request sent to ${toName}!` };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'friendRequests');
  }
}

export async function respondFriendRequest(
  requestId: string,
  status: 'accepted' | 'declined',
): Promise<void> {
  const path = `friendRequests/${requestId}`;
  try {
    await updateDoc(doc(db, 'friendRequests', requestId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeFriendRequest(requestId: string): Promise<void> {
  const path = `friendRequests/${requestId}`;
  try {
    await deleteDoc(doc(db, 'friendRequests', requestId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeFriendRelations(
  uid: string,
  onChange: (docs: FriendRequestDoc[]) => void,
): Unsubscribe {
  const incomingMap = new Map<string, FriendRequestDoc>();
  const outgoingMap = new Map<string, FriendRequestDoc>();
  const emit = () => {
    const merged = new Map<string, FriendRequestDoc>();
    incomingMap.forEach((v, k) => merged.set(k, v));
    outgoingMap.forEach((v, k) => merged.set(k, v));
    onChange(Array.from(merged.values()));
  };

  const qIn = query(collection(db, 'friendRequests'), where('toUid', '==', uid), limit(50));
  const qOut = query(collection(db, 'friendRequests'), where('fromUid', '==', uid), limit(50));

  const unsubIn = onSnapshot(
    qIn,
    (snap) => {
      incomingMap.clear();
      snap.forEach((d) => incomingMap.set(d.id, { id: d.id, ...(d.data() as Omit<FriendRequestDoc, 'id'>) }));
      emit();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'friendRequests'),
  );
  const unsubOut = onSnapshot(
    qOut,
    (snap) => {
      outgoingMap.clear();
      snap.forEach((d) => outgoingMap.set(d.id, { id: d.id, ...(d.data() as Omit<FriendRequestDoc, 'id'>) }));
      emit();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'friendRequests'),
  );

  return () => {
    unsubIn();
    unsubOut();
  };
}

export async function createOnlineRoom(
  host: PlayerProfile,
  name: string,
  mode: 'freeroam' | 'race',
  isPublic: boolean,
): Promise<OnlineRoomDoc> {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let roomId = 'RM';
  for (let i = 0; i < 6; i++) roomId += chars[Math.floor(Math.random() * chars.length)];
  const safeName = (name || `${host.displayName}'s Room`).trim().slice(0, 36);
  const path = `rooms/${roomId}`;
  try {
    await setDoc(doc(db, 'rooms', roomId), {
      roomId,
      name: safeName,
      hostUid: host.uid,
      hostName: host.displayName.slice(0, 32),
      mode,
      isPublic,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { roomId, name: safeName, hostUid: host.uid, hostName: host.displayName, mode, isPublic };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteOnlineRoom(roomId: string): Promise<void> {
  const path = `rooms/${roomId}`;
  try {
    await deleteDoc(doc(db, 'rooms', roomId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribePublicRooms(
  onChange: (rooms: OnlineRoomDoc[]) => void,
): Unsubscribe {
  const q = query(collection(db, 'rooms'), where('isPublic', '==', true), limit(25));
  return onSnapshot(
    q,
    (snap) => {
      const list: OnlineRoomDoc[] = [];
      snap.forEach((d) => list.push(d.data() as OnlineRoomDoc));
      onChange(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'rooms'),
  );
}
