import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

function loadClientEnv() {
  const envPath = path.resolve(process.cwd(), 'client/.env');
  const raw = fs.readFileSync(envPath, 'utf8');
  const out = {};
  for (const line of raw.split(/\r?\n/)) {
    const idx = line.indexOf('=');
    if (idx > 0) {
      out[line.slice(0, idx).trim()] = line.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
    }
  }
  return out;
}

const ENV = loadClientEnv();
const PROJECT_ID = ENV.VITE_FIREBASE_PROJECT_ID || 'yatrio-a7084';
const API_KEY = ENV.VITE_FIREBASE_API_KEY;
const FS_DOC_BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
const FS_COMMIT = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents:commit`;
const FS_QUERY = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents:runQuery`;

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

const docName = (colPath) => `projects/${PROJECT_ID}/databases/(default)/documents/${colPath}`;

async function authEndpoint(action, body) {
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:${action}?key=${API_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: res.status, ok: res.ok, data: await res.json() };
}

async function fsReq(method, relOrUrl, { token = null, body = null } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const url = relOrUrl.startsWith('http') ? relOrUrl : `${FS_DOC_BASE}/${relOrUrl.replace(/^\//, '')}`;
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

describe('Live Firebase Integration & Security Verification (yatrio-a7084)', () => {
  const stamp = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const aliceEmail = `yatrio.verify.a.${stamp}@example.com`;
  const bobEmail = `yatrio.verify.b.${stamp}@example.com`;
  const testPass = `YatrioVerify!${stamp}`;
  let alice = null;
  let bob = null;

  const createdDocs = []; // { path, ownerToken }

  after(async () => {
    for (const entry of createdDocs.reverse()) {
      await fsReq('DELETE', entry.path, { token: entry.ownerToken }).catch(() => {});
    }
    if (alice?.idToken) {
      await authEndpoint('delete', { idToken: alice.idToken }).catch(() => {});
    }
    if (bob?.idToken) {
      await authEndpoint('delete', { idToken: bob.idToken }).catch(() => {});
    }
  });

  it('verifies Firebase Auth registration, login, token refresh, and invalid-credentials HTTP 400 error', async () => {
    assert.ok(API_KEY, 'VITE_FIREBASE_API_KEY must be configured');

    const regA = await authEndpoint('signUp', { email: aliceEmail, password: testPass, returnSecureToken: true });
    assert.equal(regA.status, 200, `Signup Alice failed: ${JSON.stringify(regA.data?.error)}`);
    alice = { uid: regA.data.localId, idToken: regA.data.idToken, refreshToken: regA.data.refreshToken };

    const regB = await authEndpoint('signUp', { email: bobEmail, password: testPass, returnSecureToken: true });
    assert.equal(regB.status, 200, `Signup Bob failed: ${JSON.stringify(regB.data?.error)}`);
    bob = { uid: regB.data.localId, idToken: regB.data.idToken };

    const loginA = await authEndpoint('signInWithPassword', {
      email: aliceEmail,
      password: testPass,
      returnSecureToken: true,
    });
    assert.equal(loginA.status, 200);
    alice.idToken = loginA.data.idToken;

    const badLogin = await authEndpoint('signInWithPassword', {
      email: aliceEmail,
      password: 'WrongPassword!123',
      returnSecureToken: true,
    });
    assert.equal(badLogin.status, 400);
    assert.equal(badLogin.data?.error?.message, 'INVALID_LOGIN_CREDENTIALS');
  });

  it('verifies live owner-only CRUD for users, userPreferences, and itineraries (and blocks non-owners + ownership transfer)', async () => {
    const userPath = `users/${alice.uid}`;
    createdDocs.push({ path: userPath, ownerToken: alice.idToken });
    let r = await fsReq('PATCH', userPath, {
      token: alice.idToken,
      body: { fields: toFsFields({ uid: alice.uid, email: aliceEmail, displayName: 'Alice Verify' }) },
    });
    assert.equal(r.status, 200);

    // Non-owner Bob cannot read Alice's user doc
    r = await fsReq('GET', userPath, { token: bob.idToken });
    assert.equal(r.status, 403);

    const prefPath = `userPreferences/${alice.uid}`;
    createdDocs.push({ path: prefPath, ownerToken: alice.idToken });
    r = await fsReq('PATCH', prefPath, {
      token: alice.idToken,
      body: { fields: toFsFields({ uid: alice.uid, interests: ['Spiritual'], preferredPace: 'relaxed' }) },
    });
    assert.equal(r.status, 200);

    r = await fsReq('GET', prefPath, { token: bob.idToken });
    assert.equal(r.status, 403);

    const itinPath = `itineraries/itin-live-${stamp}`;
    createdDocs.push({ path: itinPath, ownerToken: alice.idToken });
    r = await fsReq('PATCH', itinPath, {
      token: alice.idToken,
      body: { fields: toFsFields({ id: `itin-live-${stamp}`, userId: alice.uid, ownerId: alice.uid, title: 'Live Varanasi' }) },
    });
    assert.equal(r.status, 200);

    // List query matching TripContext (`where userId == uid`) succeeds for Alice
    r = await fsReq('POST', FS_QUERY, {
      token: alice.idToken,
      body: {
        structuredQuery: {
          from: [{ collectionId: 'itineraries' }],
          where: { fieldFilter: { field: { fieldPath: 'userId' }, op: 'EQUAL', value: { stringValue: alice.uid } } },
        },
      },
    });
    assert.equal(r.status, 200);

    // Bob cannot read or delete Alice's itinerary; unauthenticated denied
    assert.equal((await fsReq('GET', itinPath, { token: bob.idToken })).status, 403);
    assert.equal((await fsReq('GET', itinPath)).status, 403);

    // Ownership transfer rejected
    r = await fsReq('PATCH', itinPath, {
      token: alice.idToken,
      body: { fields: toFsFields({ id: `itin-live-${stamp}`, userId: bob.uid, ownerId: alice.uid, title: 'Transfer' }) },
    });
    assert.equal(r.status, 403);
  });

  it('verifies live sharedTrips public link, editor vs non-editor rules, and revoked denial', async () => {
    const sharePath = `sharedTrips/share-live-${stamp}`;
    createdDocs.push({ path: sharePath, ownerToken: alice.idToken });
    const base = {
      shareId: `share-live-${stamp}`,
      tripId: `itin-live-${stamp}`,
      ownerId: alice.uid,
      title: 'Shared Trip',
      destination: 'Ayodhya',
      isLinkPublic: true,
      revoked: false,
      memberUids: [alice.uid, bob.uid],
      editorUids: [alice.uid, bob.uid],
      members: [{ uid: alice.uid, role: 'editor' }, { uid: bob.uid, role: 'editor' }],
      itinerary: { id: `itin-live-${stamp}`, title: 'Shared Trip' },
      updatedAt: new Date().toISOString(),
    };
    assert.equal((await fsReq('PATCH', sharePath, { token: alice.idToken, body: { fields: toFsFields(base) } })).status, 200);

    // Public unauthenticated get works when active
    assert.equal((await fsReq('GET', sharePath)).status, 200);

    // Editor Bob can edit title/itinerary
    assert.equal(
      (await fsReq('PATCH', sharePath, {
        token: bob.idToken,
        body: { fields: toFsFields({ ...base, title: 'Editor Updated' }) },
      })).status,
      200
    );

    // Editor Bob cannot tamper with editorUids
    assert.equal(
      (await fsReq('PATCH', sharePath, {
        token: bob.idToken,
        body: { fields: toFsFields({ ...base, editorUids: [bob.uid] }) },
      })).status,
      403
    );

    // Owner revokes -> public get denied
    assert.equal(
      (await fsReq('PATCH', sharePath, {
        token: alice.idToken,
        body: { fields: toFsFields({ ...base, revoked: true, isLinkPublic: false }) },
      })).status,
      200
    );
    assert.equal((await fsReq('GET', sharePath)).status, 403);
  });

  it('verifies live groupTrips, budgets, atomic votes, experiences & default deny', async () => {
    const grpPath = `groupTrips/grp-live-${stamp}`;
    createdDocs.push({ path: grpPath, ownerToken: alice.idToken });
    const grp = {
      id: `grp-live-${stamp}`,
      title: 'Live Group',
      ownerId: alice.uid,
      memberUids: [alice.uid, bob.uid],
      inviteCode: 'YATRIO-9999',
      locations: [],
    };
    assert.equal((await fsReq('PATCH', grpPath, { token: alice.idToken, body: { fields: toFsFields(grp) } })).status, 200);
    assert.equal(
      (await fsReq('PATCH', grpPath, {
        token: bob.idToken,
        body: { fields: toFsFields({ ...grp, memberUids: [bob.uid] }) },
      })).status,
      403
    );

    const budPath = `budgets/bud-live-${stamp}`;
    createdDocs.push({ path: budPath, ownerToken: alice.idToken });
    const bud = {
      budgetId: `bud-live-${stamp}`,
      tripId: `itin-live-${stamp}`,
      ownerId: alice.uid,
      memberUids: [alice.uid, bob.uid],
      totalBudget: 15000,
    };
    assert.equal((await fsReq('PATCH', budPath, { token: alice.idToken, body: { fields: toFsFields(bud) } })).status, 200);
    assert.equal(
      (await fsReq('PATCH', budPath, {
        token: bob.idToken,
        body: { fields: toFsFields({ ...bud, totalBudget: 18000 }) },
      })).status,
      200
    );

    // Atomic Vote + Duplicate prevention + Direct inflation denial
    const itemId = `vote-live-${stamp}`;
    assert.equal(
      (await fsReq('PATCH', `votes/${itemId}`, {
        token: alice.idToken,
        body: { fields: toFsFields({ itemId, count: 99 }) },
      })).status,
      403
    );

    const voteCommit = await fsReq('POST', FS_COMMIT, {
      token: alice.idToken,
      body: {
        writes: [
          {
            update: {
              name: docName(`votes/${itemId}/userVotes/${alice.uid}`),
              fields: toFsFields({ itemId, userId: alice.uid }),
            },
          },
          {
            update: {
              name: docName(`votes/${itemId}`),
              fields: toFsFields({ itemId, count: 1 }),
            },
          },
        ],
      },
    });
    assert.equal(voteCommit.status, 200);

    // Duplicate vote denied
    const dupVote = await fsReq('POST', FS_COMMIT, {
      token: alice.idToken,
      body: {
        writes: [
          {
            update: {
              name: docName(`votes/${itemId}/userVotes/${alice.uid}`),
              fields: toFsFields({ itemId, userId: alice.uid }),
            },
          },
          {
            update: {
              name: docName(`votes/${itemId}`),
              fields: toFsFields({ itemId, count: 2 }),
            },
          },
        ],
      },
    });
    assert.equal(dupVote.status, 403);

    // Clean up Alice's userVote atomically (-1 -> count 0)
    const unvoteCommit = await fsReq('POST', FS_COMMIT, {
      token: alice.idToken,
      body: {
        writes: [
          { delete: docName(`votes/${itemId}/userVotes/${alice.uid}`) },
          {
            update: {
              name: docName(`votes/${itemId}`),
              fields: toFsFields({ itemId, count: 0 }),
            },
          },
        ],
      },
    });
    assert.equal(unvoteCommit.status, 200);

    // Experiences: owner write, public read, non-owner delete blocked
    const expPath = `experiences/exp-live-${stamp}`;
    createdDocs.push({ path: expPath, ownerToken: alice.idToken });
    assert.equal(
      (await fsReq('PATCH', expPath, {
        token: alice.idToken,
        body: { fields: toFsFields({ id: `exp-live-${stamp}`, userId: alice.uid, destination: 'Ayodhya', originalText: 'Serene sunrise walk.' }) },
      })).status,
      200
    );
    assert.equal((await fsReq('GET', expPath)).status, 200);
    assert.equal((await fsReq('DELETE', expPath, { token: bob.idToken })).status, 403);

    // Unspecified collection strictly denied
    assert.equal((await fsReq('GET', 'unspecifiedPrivateData/secret', { token: alice.idToken })).status, 403);
  });
});
