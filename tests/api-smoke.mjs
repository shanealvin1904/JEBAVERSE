import assert from 'node:assert/strict';
const base = process.env.TEST_ORIGIN || 'http://127.0.0.1:5173';
assert.ok(
  ['127.0.0.1', 'localhost'].includes(new URL(base).hostname),
  'Run only against a disposable local development database',
);
async function signIn() {
  const login = await fetch(base + '/signin-with-chatgpt?return_to=/', { redirect: 'manual' });
  const cookie = login.headers
    .getSetCookie()
    .map((s) => s.split(';')[0])
    .join('; ');
  assert.ok(cookie, 'local development sign-in cookie');
  return cookie;
}
let cookie = await signIn();
const request = async (path, body, signed = true, origin = base) => {
  const r = await fetch(base + '/api/' + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      Origin: origin,
      ...(signed ? { Cookie: cookie } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const raw = await r.text();
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    data = { error: raw };
  }
  return { status: r.status, data };
};
assert.equal((await request('me', undefined, false)).data.user, null);
for (const path of ['progress', 'feed'])
  assert.equal((await request(path, undefined, false)).status, 401);
assert.equal(
  (await request('posts', { film: 'Test', body: 'Test', rating: 8 }, false)).status,
  401,
);
assert.equal((await request('characters', undefined, false)).data.characters.length, 6);
const before = (await request('me')).data.user;
assert.ok(before.id);
if (!before.onboarded) {
  const blocked = await request('progress');
  assert.equal(blocked.status, 403);
  assert.equal(blocked.data.needsCharacter, true);
  assert.equal((await request('character', { character: 'batman', name: '' })).status, 400);
}
assert.equal(
  (await request('character', { character: 'invented-character', name: 'Local QA' })).status,
  400,
);
assert.equal(
  (
    await request(
      'character',
      { character: 'batman', name: 'Local QA' },
      true,
      'https://untrusted.example',
    )
  ).status,
  403,
);
assert.equal(
  (
    await request('character', {
      character: before.character || 'batman',
      name: before.onboarded ? before.name : 'Local QA',
    })
  ).status,
  200,
);
const daily = await request('check-in', {});
assert.equal(daily.status, 200);
let progress = daily.data.progress;
const xp = progress.xp;
assert.ok(progress.story);
assert.equal(
  (await request('check-in', {})).data.progress.xp,
  xp,
  'repeated check-ins do not pay twice',
);
assert.equal((await request('story-choice', { choice: 99 })).status, 400);
if (progress.story.choice < 0) {
  assert.equal((await request('story-choice', { choice: 0 })).status, 200);
  assert.equal((await request('story-choice', { choice: 1 })).status, 409);
}
assert.equal((await request('claim-reward', { id: 'invented-reward', xp: 999999 })).status, 403);
const unclaimed = progress.vault.find((r) => !r.claimed);
if (unclaimed) assert.equal((await request('collectible/' + unclaimed.id)).status, 403);
const artwork = await fetch(base + '/api/collectible-preview/' + progress.vault[0].id, {
  headers: { Cookie: cookie },
});
assert.equal(artwork.status, 200);
assert.ok((await artwork.text()).startsWith('<svg'));
const identity = (await request('me')).data;
const members = await request('owner/members');
assert.equal(members.status, identity.isOwner ? 200 : 403);
if (identity.isOwner) assert.ok(members.data.members.every((m) => !('collection' in m)));
assert.equal((await request('owner/members', undefined, false)).status, 401);

assert.equal((await request('reward-theme', { theme: 'invented-theme' })).status, 400);
const locked = progress.cosmetics.find((t) => !t.unlocked);
if (locked)
  assert.equal(
    (await request('reward-theme', { theme: locked.id, xp: 999999 })).status,
    403,
    'server rejects forged theme unlocks',
  );
const me = (await request('me')).data.user;
let collection;
try {
  collection = JSON.parse(me.collection);
} catch {
  collection = { watch: [], diary: [], lists: [] };
}
collection = {
  ...collection,
  watch: collection.watch || [],
  diary: collection.diary || [],
  lists: collection.lists || [],
};
assert.equal((await request('collection', { watch: [], diary: 'invalid', lists: [] })).status, 400);
assert.equal(
  (await request('collection', { ...collection, xp: 999999, user_id: 'another-account' })).data
    .progress.xp,
  xp,
  'client scores and account IDs are ignored',
);
await request('collection', collection);
assert.equal((await request('posts', { film: 'Test', body: 'Test', rating: 99 })).status, 400);
const title = 'Local integration test ' + crypto.randomUUID();
try {
  assert.equal(
    (
      await request('posts', {
        film: title,
        body: 'Temporary local-only short review',
        rating: 8,
        spoiler: true,
      })
    ).status,
    200,
  );
  const p = (await request('feed')).data.posts.find((p) => p.film === title);
  assert.ok(p);
  await request('like', { id: p.id, liked: true });
  await request('like', { id: p.id, liked: true });
  assert.equal((await request('feed')).data.posts.find((x) => x.id === p.id).likes, 1);
  await request('comment', { id: p.id, body: 'Temporary local-only comment' });
  assert.equal((await request('comments/' + p.id)).data.comments.length, 1);
  await request('delete-post', { id: p.id });
  assert.equal(
    (await request('feed')).data.posts.some((x) => x.id === p.id),
    false,
  );
  assert.equal((await request('comments/' + p.id)).data.comments.length, 0);
} finally {
  const posts = (await request('feed')).data.posts || [];
  for (const p of posts.filter((p) => p.film === title)) await request('delete-post', { id: p.id });
}
assert.equal(
  (await request('progress')).data.xp,
  xp,
  'short reviews and duplicate saves do not create XP',
);
cookie = await signIn();
assert.equal((await request('me')).data.user.id, before.id);
assert.equal((await request('progress')).data.xp, xp, 'progress persists on another sign-in');
const malformed = await fetch(base + '/api/character', {
  method: 'POST',
  headers: { Origin: base, Cookie: cookie, 'Content-Type': 'application/json' },
  body: '{',
});
assert.equal(malformed.status, 400);
console.log(
  'PASS: local sign-in, account gates, character validation, origin checks, malformed requests, server-owned XP/theme eligibility, daily story/check-in idempotency, character reward validation, owner access, repeat-session progress, reviews, idempotent likes and comment cleanup.',
);
