import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db, isFirebaseConfigured, hasVerifiedFirebaseAuth } from './firebase.js';
import { Itinerary } from '../types/index.js';
import { TripBudgetLedger } from './budgetEngine.js';

export interface SharedTripMember {
  uid?: string;
  email?: string;
  name: string;
  role: 'viewer' | 'editor';
  status: 'active' | 'invited';
  addedAt: string;
}

export interface SharedTripDoc {
  shareId: string;
  tripId: string;
  ownerId: string;
  ownerName: string;
  title: string;
  destination: string;
  isLinkPublic: boolean;
  revoked: boolean;
  memberUids: string[];
  editorUids: string[];
  members: SharedTripMember[];
  itinerary: Itinerary;
  createdAt: string;
  updatedAt: string;
}

export interface UserTravelPreferences {
  uid: string;
  interests: string[];
  preferredPace: 'relaxed' | 'balanced' | 'packed';
  dietaryPreferences: string;
  accommodationPreferences: string;
  updatedAt: string;
}

const LOCAL_VOTE_COUNTS_KEY = 'yatrio_vote_counts_v1';
const LOCAL_GUEST_VOTES_KEY = 'yatrio_guest_votes_v1';
const LOCAL_SHARED_TRIPS_KEY = 'yatrio_shared_trips_v1';
const LOCAL_USER_PREFS_KEY = 'yatrio_user_preferences_v1';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export function getGuestVotedItemIds(): string[] {
  return readJson<string[]>(LOCAL_GUEST_VOTES_KEY, []);
}

export function getLocalVoteCounts(): Record<string, number> {
  return readJson<Record<string, number>>(LOCAL_VOTE_COUNTS_KEY, {});
}

function getAuthLocalVotedIds(uid: string): string[] {
  return readJson<string[]>(`yatrio_user_votes_${uid}`, []);
}

function setAuthLocalVotedIds(uid: string, ids: string[]): void {
  writeJson(`yatrio_user_votes_${uid}`, ids);
}

/**
 * Loads persisted vote counts (public read) and the signed-in user's individual vote markers.
 */
export async function loadSuggestionsVoteState(
  itemIds: string[],
  user?: { uid: string; isGuest?: boolean } | null
): Promise<{ counts: Record<string, number>; userVotedIds: Set<string> }> {
  const localCounts = getLocalVoteCounts();
  const counts: Record<string, number> = {};
  const userVotedIds = new Set<string>();
  const fbUid = hasVerifiedFirebaseAuth(user?.uid) ? auth!.currentUser!.uid : null;

  if (isFirebaseConfigured && db) {
    await Promise.all(
      itemIds.map(async (itemId) => {
        try {
          const aggPromise = getDoc(doc(db!, 'votes', itemId));
          const userPromise = fbUid
            ? getDoc(doc(db!, 'votes', itemId, 'userVotes', fbUid))
            : Promise.resolve(null);
          const [aggSnap, userSnap] = await Promise.all([aggPromise, userPromise]);
          counts[itemId] = aggSnap.exists() ? Number(aggSnap.data()?.count || 0) : (localCounts[itemId] ?? 0);
          if (userSnap && userSnap.exists()) {
            userVotedIds.add(itemId);
          }
        } catch {
          counts[itemId] = localCounts[itemId] ?? 0;
        }
      })
    );
    if (!fbUid) {
      const localIds = user && !user.isGuest ? getAuthLocalVotedIds(user.uid) : getGuestVotedItemIds();
      for (const id of localIds) userVotedIds.add(id);
    }
    return { counts, userVotedIds };
  }

  const localIds = !user || user.isGuest ? getGuestVotedItemIds() : getAuthLocalVotedIds(user.uid);
  for (const id of localIds) {
    userVotedIds.add(id);
  }
  for (const id of itemIds) {
    counts[id] = localCounts[id] ?? 0;
  }
  return { counts, userVotedIds };
}

/**
 * Atomic +1 / -1 vote toggle.
 * - Authenticated users with active Firebase Auth: runs an atomic Firestore transaction preventing duplicate votes.
 * - Guests or offline/demo sessions: records local-only vote and flags `isLocalOnly: true`.
 */
export async function toggleSuggestionVote(params: {
  itemId: string;
  contextId?: string;
  title?: string;
  user?: { uid: string; isGuest?: boolean } | null;
}): Promise<{ count: number; voted: boolean; isLocalOnly: boolean }> {
  const { itemId, contextId = 'group-suggestions', title = '', user } = params;

  if (hasVerifiedFirebaseAuth(user?.uid)) {
    const firestore = db!;
    const uid = auth!.currentUser!.uid;
    const aggRef = doc(firestore, 'votes', itemId);
    const userVoteRef = doc(firestore, 'votes', itemId, 'userVotes', uid);

    const txResult = await runTransaction(firestore, async (tx) => {
      const [aggSnap, userSnap] = await Promise.all([tx.get(aggRef), tx.get(userVoteRef)]);
      const currentCount = aggSnap.exists() ? Number(aggSnap.data()?.count || 0) : 0;

      if (userSnap.exists()) {
        const nextCount = Math.max(0, currentCount - 1);
        tx.delete(userVoteRef);
        tx.set(
          aggRef,
          {
            itemId,
            contextId,
            title,
            count: nextCount,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
        return { count: nextCount, voted: false };
      } else {
        const nextCount = currentCount + 1;
        tx.set(userVoteRef, {
          itemId,
          userId: uid,
          contextId,
          createdAt: new Date().toISOString(),
        });
        tx.set(
          aggRef,
          {
            itemId,
            contextId,
            title,
            count: nextCount,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
        return { count: nextCount, voted: true };
      }
    });

    return { ...txResult, isLocalOnly: false };
  }

  // Local-only fallback for guests / local demo sessions / unconfigured environments
  const counts = getLocalVoteCounts();
  if (!user || user.isGuest) {
    const guestVotes = getGuestVotedItemIds();
    const already = guestVotes.includes(itemId);
    const nextVotes = already ? guestVotes.filter((id) => id !== itemId) : [...guestVotes, itemId];
    const nextCount = Math.max(0, (counts[itemId] ?? 0) + (already ? -1 : 1));
    counts[itemId] = nextCount;
    writeJson(LOCAL_GUEST_VOTES_KEY, nextVotes);
    writeJson(LOCAL_VOTE_COUNTS_KEY, counts);
    return { count: nextCount, voted: !already, isLocalOnly: true };
  }

  const votedIds = getAuthLocalVotedIds(user.uid);
  const already = votedIds.includes(itemId);
  const nextIds = already ? votedIds.filter((id) => id !== itemId) : [...votedIds, itemId];
  const nextCount = Math.max(0, (counts[itemId] ?? 0) + (already ? -1 : 1));
  counts[itemId] = nextCount;
  setAuthLocalVotedIds(user.uid, nextIds);
  writeJson(LOCAL_VOTE_COUNTS_KEY, counts);
  return { count: nextCount, voted: !already, isLocalOnly: true };
}

/**
 * Creates or updates a shared trip record in Firestore (`sharedTrips/{shareId}`) + local cache.
 */
export async function createOrUpdateSharedTrip(params: {
  itinerary: Itinerary;
  owner: { uid: string; displayName: string; email?: string | null };
  isLinkPublic?: boolean;
}): Promise<SharedTripDoc & { syncedToCloud: boolean }> {
  const { itinerary, owner, isLinkPublic = true } = params;
  const shareId = `share-${itinerary.id}`;
  const now = new Date().toISOString();

  const localAll = readJson<Record<string, SharedTripDoc>>(LOCAL_SHARED_TRIPS_KEY, {});
  const existing = localAll[shareId];
  const activeUid = hasVerifiedFirebaseAuth(owner.uid) ? auth!.currentUser!.uid : owner.uid;

  const docData: SharedTripDoc = {
    shareId,
    tripId: itinerary.id,
    ownerId: activeUid,
    ownerName: owner.displayName || 'Traveller',
    title: itinerary.title,
    destination: itinerary.destination,
    isLinkPublic,
    revoked: false,
    memberUids: Array.from(new Set([...(existing?.memberUids || []), activeUid])),
    editorUids: Array.from(new Set([...(existing?.editorUids || []), activeUid])),
    members: existing?.members || [
      {
        uid: activeUid,
        email: owner.email || undefined,
        name: owner.displayName || 'Owner',
        role: 'editor',
        status: 'active',
        addedAt: now,
      },
    ],
    itinerary: JSON.parse(JSON.stringify(itinerary)),
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };

  localAll[shareId] = docData;
  writeJson(LOCAL_SHARED_TRIPS_KEY, localAll);

  let syncedToCloud = false;
  if (hasVerifiedFirebaseAuth(owner.uid)) {
    await setDoc(doc(db!, 'sharedTrips', shareId), JSON.parse(JSON.stringify(docData)), { merge: true });
    syncedToCloud = true;
  }

  return { ...docData, syncedToCloud };
}

export async function getSharedTripById(shareId: string): Promise<SharedTripDoc | null> {
  if (isFirebaseConfigured && db) {
    try {
      const snap = await getDoc(doc(db, 'sharedTrips', shareId));
      if (snap.exists()) {
        return snap.data() as SharedTripDoc;
      }
      return null;
    } catch {
      // Denied (e.g. revoked or private unauthorized) — never fall back to leaked local cache
      return null;
    }
  }
  const localAll = readJson<Record<string, SharedTripDoc>>(LOCAL_SHARED_TRIPS_KEY, {});
  return localAll[shareId] || null;
}

export async function inviteMemberToSharedTrip(params: {
  shareId: string;
  memberName: string;
  memberEmail?: string;
  role: 'viewer' | 'editor';
  memberUid?: string;
}): Promise<SharedTripDoc | null> {
  const existing = await getSharedTripById(params.shareId);
  if (!existing) return null;

  const newMember: SharedTripMember = {
    uid: params.memberUid,
    email: params.memberEmail?.trim() || undefined,
    name: params.memberName.trim(),
    role: params.role,
    status: params.memberUid ? 'active' : 'invited',
    addedAt: new Date().toISOString(),
  };

  const nextMembers = [
    ...existing.members.filter(
      (m) => !(params.memberEmail && m.email && m.email.toLowerCase() === params.memberEmail.toLowerCase())
    ),
    newMember,
  ];
  const nextMemberUids = params.memberUid
    ? Array.from(new Set([...existing.memberUids, params.memberUid]))
    : existing.memberUids;
  const nextEditorUids =
    params.memberUid && params.role === 'editor'
      ? Array.from(new Set([...existing.editorUids, params.memberUid]))
      : existing.editorUids;

  const updated: SharedTripDoc = {
    ...existing,
    members: nextMembers,
    memberUids: nextMemberUids,
    editorUids: nextEditorUids,
    updatedAt: new Date().toISOString(),
  };

  const localAll = readJson<Record<string, SharedTripDoc>>(LOCAL_SHARED_TRIPS_KEY, {});
  localAll[params.shareId] = updated;
  writeJson(LOCAL_SHARED_TRIPS_KEY, localAll);

  if (hasVerifiedFirebaseAuth(existing.ownerId)) {
    await setDoc(doc(db!, 'sharedTrips', params.shareId), JSON.parse(JSON.stringify(updated)), { merge: true });
  }

  return updated;
}

export async function revokeSharedTrip(shareId: string): Promise<void> {
  const localAll = readJson<Record<string, SharedTripDoc>>(LOCAL_SHARED_TRIPS_KEY, {});
  const existingOwner = localAll[shareId]?.ownerId;
  if (localAll[shareId]) {
    localAll[shareId] = { ...localAll[shareId], revoked: true, isLinkPublic: false, updatedAt: new Date().toISOString() };
    writeJson(LOCAL_SHARED_TRIPS_KEY, localAll);
  }
  if (hasVerifiedFirebaseAuth(existingOwner)) {
    await setDoc(
      doc(db!, 'sharedTrips', shareId),
      { revoked: true, isLinkPublic: false, updatedAt: new Date().toISOString() },
      { merge: true }
    );
  }
}

export async function saveBudgetLedgerToFirestore(
  ledger: TripBudgetLedger,
  ownerId: string,
  memberUids: string[] = []
): Promise<boolean> {
  if (!hasVerifiedFirebaseAuth(ownerId)) return false;
  const uid = auth!.currentUser!.uid;
  const payload = {
    budgetId: ledger.tripId,
    tripId: ledger.tripId,
    ownerId: uid,
    memberUids: Array.from(new Set([uid, ...memberUids])),
    totalBudget: ledger.overallPlannedBudget,
    participants: ledger.participants,
    expenses: ledger.expenses,
    splitDetails: ledger.plannedByCategory,
    ledger: JSON.parse(JSON.stringify(ledger)),
    updatedAt: new Date().toISOString(),
  };
  await setDoc(doc(db!, 'budgets', ledger.tripId), payload, { merge: true });
  return true;
}

export async function loadBudgetLedgerFromFirestore(budgetId: string): Promise<TripBudgetLedger | null> {
  if (!hasVerifiedFirebaseAuth()) return null;
  try {
    const snap = await getDoc(doc(db!, 'budgets', budgetId));
    if (snap.exists() && snap.data()?.ledger) {
      return snap.data().ledger as TripBudgetLedger;
    }
  } catch {
    // ignore unauthorized / missing budget doc
  }
  return null;
}

export async function saveUserTravelPreferences(prefs: UserTravelPreferences): Promise<boolean> {
  writeJson(`${LOCAL_USER_PREFS_KEY}_${prefs.uid}`, prefs);
  if (!hasVerifiedFirebaseAuth(prefs.uid)) return false;
  await setDoc(doc(db!, 'userPreferences', auth!.currentUser!.uid), JSON.parse(JSON.stringify(prefs)), { merge: true });
  return true;
}

export async function loadUserTravelPreferences(uid: string): Promise<UserTravelPreferences | null> {
  if (hasVerifiedFirebaseAuth(uid)) {
    try {
      const snap = await getDoc(doc(db!, 'userPreferences', auth!.currentUser!.uid));
      if (snap.exists()) return snap.data() as UserTravelPreferences;
    } catch {
      // fall through
    }
  }
  return readJson<UserTravelPreferences | null>(`${LOCAL_USER_PREFS_KEY}_${uid}`, null);
}

export async function listUserSharedTrips(uid: string): Promise<SharedTripDoc[]> {
  if (hasVerifiedFirebaseAuth(uid)) {
    try {
      const q = query(collection(db!, 'sharedTrips'), where('memberUids', 'array-contains', auth!.currentUser!.uid));
      const snap = await getDocs(q);
      const list: SharedTripDoc[] = [];
      snap.forEach((d) => list.push(d.data() as SharedTripDoc));
      return list;
    } catch {
      // fall through
    }
  }
  const localAll = readJson<Record<string, SharedTripDoc>>(LOCAL_SHARED_TRIPS_KEY, {});
  return Object.values(localAll).filter((s) => s.ownerId === uid || s.memberUids.includes(uid));
}

export async function deleteSharedTrip(shareId: string): Promise<void> {
  const localAll = readJson<Record<string, SharedTripDoc>>(LOCAL_SHARED_TRIPS_KEY, {});
  const ownerId = localAll[shareId]?.ownerId;
  delete localAll[shareId];
  writeJson(LOCAL_SHARED_TRIPS_KEY, localAll);
  if (hasVerifiedFirebaseAuth(ownerId)) {
    await deleteDoc(doc(db!, 'sharedTrips', shareId));
  }
}

export interface PersistedGroupTripLocation {
  id: string;
  name: string;
  city: string;
  area?: string;
  description?: string;
  coordinates: { lat: number; lng: number };
  image?: string;
  source: string;
  verificationStatus: 'verified' | 'partially_verified';
}

export interface PersistedGroupTrip {
  id: string;
  title: string;
  destination: string;
  dates: string;
  inviteCode: string;
  ownerId?: string;
  memberUids?: string[];
  locations?: PersistedGroupTripLocation[];
  activitiesToVote: Array<{ id: string; name: string; votes: number }>;
  createdAt?: string;
  updatedAt?: string;
}

export async function saveGroupTripToFirestore(
  trip: PersistedGroupTrip,
  ownerUid: string
): Promise<boolean> {
  if (!hasVerifiedFirebaseAuth(ownerUid)) return false;
  const uid = auth!.currentUser!.uid;
  const payload: PersistedGroupTrip = {
    ...JSON.parse(JSON.stringify(trip)),
    ownerId: trip.ownerId || uid,
    memberUids: Array.from(new Set([...(trip.memberUids || []), uid])),
    updatedAt: new Date().toISOString(),
  };
  await setDoc(doc(db!, 'groupTrips', trip.id), payload, { merge: true });
  return true;
}

export async function loadGroupTripsFromFirestore(uid: string): Promise<PersistedGroupTrip[]> {
  if (!hasVerifiedFirebaseAuth(uid)) return [];
  try {
    const q = query(collection(db!, 'groupTrips'), where('memberUids', 'array-contains', auth!.currentUser!.uid));
    const snap = await getDocs(q);
    const results: PersistedGroupTrip[] = [];
    snap.forEach((d) => results.push(d.data() as PersistedGroupTrip));
    return results;
  } catch {
    return [];
  }
}
