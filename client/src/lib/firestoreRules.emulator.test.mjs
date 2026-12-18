import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

const PROJECT_ID = 'yatrio-a7084';
const BASE_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
const BASE_URL = `http://${BASE_HOST}/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
const COMMIT_URL = `http://${BASE_HOST}/v1/projects/${PROJECT_ID}/databases/(default):commit`;
const QUERY_URL = `http://${BASE_HOST}/v1/projects/${PROJECT_ID}/databases/(default)/documents:runQuery`;

function makeEmulatorJwt(uid) {
  const b64url = (obj) =>
    Buffer.from(JSON.stringify(obj))
      .toString('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
  const now = Math.floor(Date.now() / 1000);
  const header = b64url({ alg: 'none', typ: 'JWT' });
  const payload = b64url({
    iss: `https://securetoken.google.com/${PROJECT_ID}`,
    aud: PROJECT_ID,
    auth_time: now,
    user_id: uid,
    sub: uid,
    iat: now,
    exp: now + 3600,
    email: `${uid}@example.com`,
    email_verified: true,
    firebase: { identities: { email: [`${uid}@example.com`] }, sign_in_provider: 'password' },
  });
  return `${header}.${payload}.`;
}

function toFsValue(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toFsValue) } };
  if (typeof v === 'object') {
    const fields = {};
    for (const [k, val] of Object.entries(v)) {
      if (val !== undefined) fields[k] = toFsValue(val);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(v) };
}

function toFsFields(obj) {
  const fields = {};
  for (const [k, val] of Object.entries(obj)) {
    if (val !== undefined) fields[k] = toFsValue(val);
  }
  return fields;
}

async function fsReq(method, path, { uid = null, admin = false, body = null } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (admin) headers.Authorization = 'Bearer owner';
  else if (uid) headers.Authorization = `Bearer ${makeEmulatorJwt(uid)}`;

  const url = path.startsWith('http') ? path : `${BASE_URL}/${path.replace(/^\//, '')}`;
  const res = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, ok: res.ok, data };
}

const docName = (colPath) => `projects/${PROJECT_ID}/databases/(default)/documents/${colPath}`;

describe('Yatrio Production Firestore Security Rules (Emulator Suite)', () => {
  const ALICE = 'uid-alice-rules';
  const BOB = 'uid-bob-rules';
  const CHARLIE = 'uid-charlie-rules';

  it('enforces owner-only access on users and userPreferences', async () => {
    // Alice writes her own profile & preferences
    let r = await fsReq('PATCH', `users/${ALICE}`, {
      uid: ALICE,
      body: { fields: toFsFields({ uid: ALICE, displayName: 'Alice' }) },
    });
    assert.equal(r.status, 200);

    r = await fsReq('PATCH', `userPreferences/${ALICE}`, {
      uid: ALICE,
      body: { fields: toFsFields({ uid: ALICE, preferredPace: 'relaxed', interests: ['Heritage'] }) },
    });
    assert.equal(r.status, 200);

    // Bob cannot read or write Alice's private user docs
    r = await fsReq('GET', `users/${ALICE}`, { uid: BOB });
    assert.equal(r.status, 403);
    r = await fsReq('GET', `userPreferences/${ALICE}`, { uid: BOB });
    assert.equal(r.status, 403);
    r = await fsReq('PATCH', `users/${ALICE}`, {
      uid: BOB,
      body: { fields: toFsFields({ uid: BOB, displayName: 'Hijack' }) },
    });
    assert.equal(r.status, 403);

    // Unauthenticated denied
    r = await fsReq('GET', `users/${ALICE}`);
    assert.equal(r.status, 403);
  });

  it('protects itineraries: owner CRUD, list query by userId, blocks ownership transfer & non-owners', async () => {
    // Unauthenticated create rejected
    let r = await fsReq('PATCH', 'itineraries/itin-unauth', {
      body: { fields: toFsFields({ id: 'itin-unauth', userId: ALICE, ownerId: ALICE, title: 'Hack' }) },
    });
    assert.equal(r.status, 403);

    // Alice creates her itinerary
    r = await fsReq('PATCH', 'itineraries/itin-alice-1', {
      uid: ALICE,
      body: { fields: toFsFields({ id: 'itin-alice-1', userId: ALICE, ownerId: ALICE, title: 'Varanasi Trip' }) },
    });
    assert.equal(r.status, 200);

    // Alice lists her itineraries with query matching rule
    r = await fsReq('POST', QUERY_URL, {
      uid: ALICE,
      body: {
        structuredQuery: {
          from: [{ collectionId: 'itineraries' }],
          where: {
            fieldFilter: { field: { fieldPath: 'userId' }, op: 'EQUAL', value: { stringValue: ALICE } },
          },
        },
      },
    });
    assert.equal(r.status, 200);

    // Alice updates title keeping owner/userId intact
    r = await fsReq('PATCH', 'itineraries/itin-alice-1', {
      uid: ALICE,
      body: { fields: toFsFields({ id: 'itin-alice-1', userId: ALICE, ownerId: ALICE, title: 'Varanasi Updated' }) },
    });
    assert.equal(r.status, 200);

    // Alice cannot transfer ownership via update
    r = await fsReq('PATCH', 'itineraries/itin-alice-1', {
      uid: ALICE,
      body: { fields: toFsFields({ id: 'itin-alice-1', userId: BOB, ownerId: ALICE, title: 'Transfer' }) },
    });
    assert.equal(r.status, 403);

    // Bob cannot read, update, or delete Alice's itinerary
    r = await fsReq('GET', 'itineraries/itin-alice-1', { uid: BOB });
    assert.equal(r.status, 403);
    r = await fsReq('DELETE', 'itineraries/itin-alice-1', { uid: BOB });
    assert.equal(r.status, 403);

    // Legacy doc with only userId (no ownerId) can still be updated by owner without rule crash
    await fsReq('PATCH', 'itineraries/itin-legacy-1', {
      admin: true,
      body: { fields: toFsFields({ id: 'itin-legacy-1', userId: ALICE, title: 'Legacy' }) },
    });
    r = await fsReq('PATCH', 'itineraries/itin-legacy-1', {
      uid: ALICE,
      body: { fields: toFsFields({ id: 'itin-legacy-1', userId: ALICE, title: 'Legacy Edited' }) },
    });
    assert.equal(r.status, 200);

    // Owner delete succeeds
    r = await fsReq('DELETE', 'itineraries/itin-alice-1', { uid: ALICE });
    assert.equal(r.status, 200);
  });

  it('enforces sharedTrips public link, revoked denial, and editor vs viewer isolation', async () => {
    const shareDoc = {
      shareId: 'share-1',
      tripId: 'trip-1',
      ownerId: ALICE,
      title: 'Shared Varanasi',
      destination: 'Varanasi',
      isLinkPublic: true,
      revoked: false,
      memberUids: [ALICE, BOB, CHARLIE],
      editorUids: [ALICE, BOB],
      members: [{ uid: ALICE, role: 'editor' }, { uid: BOB, role: 'editor' }, { uid: CHARLIE, role: 'viewer' }],
      itinerary: { id: 'trip-1', title: 'Shared Varanasi' },
      updatedAt: '2026-12-18T00:00:00Z',
    };

    let r = await fsReq('PATCH', 'sharedTrips/share-1', {
      uid: ALICE,
      body: { fields: toFsFields(shareDoc) },
    });
    assert.equal(r.status, 200);

    // Unauthenticated public get allowed when isLinkPublic == true && revoked == false
    r = await fsReq('GET', 'sharedTrips/share-1');
    assert.equal(r.status, 200);

    // Editor Bob can update trip content ONLY (must not touch permissions)
    r = await fsReq('PATCH', 'sharedTrips/share-1', {
      uid: BOB,
      body: {
        fields: toFsFields({
          ...shareDoc,
          title: 'Shared Varanasi + Ayodhya',
          updatedAt: '2026-12-18T01:00:00Z',
        }),
      },
    });
    assert.equal(r.status, 200);

    // Editor Bob CANNOT alter editorUids / grant permissions / hijack ownerId
    r = await fsReq('PATCH', 'sharedTrips/share-1', {
      uid: BOB,
      body: {
        fields: toFsFields({
          ...shareDoc,
          editorUids: [ALICE, BOB, CHARLIE],
        }),
      },
    });
    assert.equal(r.status, 403);

    // Viewer Charlie CANNOT update shared content
    r = await fsReq('PATCH', 'sharedTrips/share-1', {
      uid: CHARLIE,
      body: {
        fields: toFsFields({
          ...shareDoc,
          title: 'Charlie Tamper',
        }),
      },
    });
    assert.equal(r.status, 403);

    // Owner revokes shared link -> immediate denial on public get AND editor update
    r = await fsReq('PATCH', 'sharedTrips/share-1', {
      uid: ALICE,
      body: { fields: toFsFields({ ...shareDoc, revoked: true, isLinkPublic: false }) },
    });
    assert.equal(r.status, 200);

    r = await fsReq('GET', 'sharedTrips/share-1');
    assert.equal(r.status, 403);

    r = await fsReq('PATCH', 'sharedTrips/share-1', {
      uid: BOB,
      body: { fields: toFsFields({ ...shareDoc, title: 'After Revoke' }) },
    });
    assert.equal(r.status, 403);
  });

  it('enforces groupTrips & budgets member collaboration while blocking ownership/membership tampering', async () => {
    const grp = {
      id: 'grp-1',
      title: 'Friends Heritage',
      ownerId: ALICE,
      memberUids: [ALICE, BOB],
      inviteCode: 'YATRIO-1234',
      locations: [{ id: 'l1', name: 'Ram Mandir' }],
    };
    let r = await fsReq('PATCH', 'groupTrips/grp-1', { uid: ALICE, body: { fields: toFsFields(grp) } });
    assert.equal(r.status, 200);

    // Member Bob can read & add a location, preserving ownerId/memberUids/inviteCode
    r = await fsReq('PATCH', 'groupTrips/grp-1', {
      uid: BOB,
      body: { fields: toFsFields({ ...grp, locations: [{ id: 'l1', name: 'Ram Mandir' }, { id: 'l2', name: 'Kashi' }] }) },
    });
    assert.equal(r.status, 200);

    // Member Bob cannot alter memberUids or delete group trip
    r = await fsReq('PATCH', 'groupTrips/grp-1', {
      uid: BOB,
      body: { fields: toFsFields({ ...grp, memberUids: [BOB] }) },
    });
    assert.equal(r.status, 403);
    r = await fsReq('DELETE', 'groupTrips/grp-1', { uid: BOB });
    assert.equal(r.status, 403);

    // Non-member Charlie denied
    r = await fsReq('GET', 'groupTrips/grp-1', { uid: CHARLIE });
    assert.equal(r.status, 403);

    // Budgets
    const budget = {
      budgetId: 'b-1',
      tripId: 't-1',
      ownerId: ALICE,
      memberUids: [ALICE, BOB],
      totalBudget: 25000,
      expenses: [{ id: 'e1', amount: 1200 }],
    };
    r = await fsReq('PATCH', 'budgets/b-1', { uid: ALICE, body: { fields: toFsFields(budget) } });
    assert.equal(r.status, 200);
    r = await fsReq('PATCH', 'budgets/b-1', {
      uid: BOB,
      body: { fields: toFsFields({ ...budget, expenses: [{ id: 'e1', amount: 1200 }, { id: 'e2', amount: 800 }] }) },
    });
    assert.equal(r.status, 200);
    r = await fsReq('PATCH', 'budgets/b-1', {
      uid: BOB,
      body: { fields: toFsFields({ ...budget, memberUids: [ALICE, BOB, CHARLIE] }) },
    });
    assert.equal(r.status, 403);
  });

  it('enforces atomic one-vote-per-user semantics and prevents vote count manipulation', async () => {
    // 1. Direct count inflation without matching userVotes/{uid} is DENIED
    let r = await fsReq('PATCH', 'votes/item-vote-1', {
      uid: ALICE,
      body: { fields: toFsFields({ itemId: 'item-vote-1', count: 50 }) },
    });
    assert.equal(r.status, 403);

    // 2. Unauthenticated commit is DENIED
    r = await fsReq('POST', COMMIT_URL, {
      body: {
        writes: [
          {
            update: {
              name: docName('votes/item-vote-1/userVotes/' + ALICE),
              fields: toFsFields({ itemId: 'item-vote-1', userId: ALICE }),
            },
          },
          {
            update: {
              name: docName('votes/item-vote-1'),
              fields: toFsFields({ itemId: 'item-vote-1', count: 1 }),
            },
          },
        ],
      },
    });
    assert.equal(r.status, 403);

    // 3. Valid atomic +1 vote by Alice SUCCEEDS
    r = await fsReq('POST', COMMIT_URL, {
      uid: ALICE,
      body: {
        writes: [
          {
            update: {
              name: docName('votes/item-vote-1/userVotes/' + ALICE),
              fields: toFsFields({ itemId: 'item-vote-1', userId: ALICE }),
            },
          },
          {
            update: {
              name: docName('votes/item-vote-1'),
              fields: toFsFields({ itemId: 'item-vote-1', count: 1 }),
            },
          },
        ],
      },
    });
    assert.equal(r.status, 200);

    // 4. Duplicate +1 vote by Alice DENIED
    r = await fsReq('POST', COMMIT_URL, {
      uid: ALICE,
      body: {
        writes: [
          {
            update: {
              name: docName('votes/item-vote-1/userVotes/' + ALICE),
              fields: toFsFields({ itemId: 'item-vote-1', userId: ALICE }),
            },
          },
          {
            update: {
              name: docName('votes/item-vote-1'),
              fields: toFsFields({ itemId: 'item-vote-1', count: 2 }),
            },
          },
        ],
      },
    });
    assert.equal(r.status, 403);

    // 5. Bob cannot read Alice's individual userVotes doc, though aggregate votes/{itemId} is readable publicly
    r = await fsReq('GET', 'votes/item-vote-1');
    assert.equal(r.status, 200);
    r = await fsReq('GET', `votes/item-vote-1/userVotes/${ALICE}`, { uid: BOB });
    assert.equal(r.status, 403);

    // 6. Alice atomic -1 unvote SUCCEEDS (count -> 0)
    r = await fsReq('POST', COMMIT_URL, {
      uid: ALICE,
      body: {
        writes: [
          { delete: docName('votes/item-vote-1/userVotes/' + ALICE) },
          {
            update: {
              name: docName('votes/item-vote-1'),
              fields: toFsFields({ itemId: 'item-vote-1', count: 0 }),
            },
          },
        ],
      },
    });
    assert.equal(r.status, 200);

    // 7. Negative vote count is DENIED
    r = await fsReq('POST', COMMIT_URL, {
      uid: BOB,
      body: {
        writes: [
          {
            update: {
              name: docName('votes/item-vote-1/userVotes/' + BOB),
              fields: toFsFields({ itemId: 'item-vote-1', userId: BOB }),
            },
          },
          {
            update: {
              name: docName('votes/item-vote-1'),
              fields: toFsFields({ itemId: 'item-vote-1', count: -1 }),
            },
          },
        ],
      },
    });
    assert.equal(r.status, 403);
  });

  it('allows public reads and owner writes on experiences, and denies unspecified collections', async () => {
    let r = await fsReq('PATCH', 'experiences/exp-1', {
      uid: ALICE,
      body: { fields: toFsFields({ id: 'exp-1', userId: ALICE, destination: 'Varanasi', originalText: 'Peaceful ghats at sunrise.' }) },
    });
    assert.equal(r.status, 200);

    // Public read allowed
    r = await fsReq('GET', 'experiences/exp-1');
    assert.equal(r.status, 200);

    // Bob cannot edit/delete Alice's experience
    r = await fsReq('DELETE', 'experiences/exp-1', { uid: BOB });
    assert.equal(r.status, 403);

    // Unspecified collection strictly denied
    r = await fsReq('PATCH', 'adminSecrets/config', {
      uid: ALICE,
      body: { fields: toFsFields({ key: 'val' }) },
    });
    assert.equal(r.status, 403);
    r = await fsReq('GET', 'adminSecrets/config', { uid: ALICE });
    assert.equal(r.status, 403);
  });
});
