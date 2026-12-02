import fs from 'node:fs';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { tsLoader } from './support/load-ts.mjs';
const sql = new DatabaseSync(':memory:');
for (const f of fs
  .readdirSync('drizzle')
  .filter((f) => /^\d+.*\.sql$/.test(f))
  .sort())
  sql.exec(fs.readFileSync('drizzle/' + f, 'utf8'));
function stmt(q, args = []) {
  return {
    bind(...a) {
      return stmt(q, a);
    },
    async first() {
      return sql.prepare(q).get(...args) || null;
    },
    async all() {
      return { results: sql.prepare(q).all(...args) };
    },
    async run() {
      return { meta: { changes: Number(sql.prepare(q).run(...args).changes) } };
    },
  };
}
const db = {
  prepare: (q) => stmt(q),
  async batch(statements) {
    sql.exec('BEGIN');
    try {
      const out = [];
      for (const s of statements) out.push(await s.run());
      sql.exec('COMMIT');
      return out;
    } catch (e) {
      sql.exec('ROLLBACK');
      throw e;
    }
  },
};
const objects = new Map(),
  bucket = {
    async put(key, data) {
      objects.set(key, new Uint8Array(data));
    },
    async get(key) {
      return objects.has(key) ? { body: objects.get(key) } : null;
    },
    async delete(key) {
      objects.delete(key);
    },
  };
const load = tsLoader({
    fetch: async (url) => {
      const id = Number(new URL(url).pathname.split('/').at(-1));
      return Response.json({
        id,
        title: 'Film ' + id,
        release_date: '2020-01-01',
        poster_path: '/poster' + id + '.jpg',
        backdrop_path: '/cover' + id + '.jpg',
        images: {
          posters: [{ file_path: '/alternate' + id + '.jpg' }],
          backdrops: [{ file_path: '/scene' + id + '.jpg' }],
        },
      });
    },
  }),
  social = load('lib/social.ts'),
  profile = load('lib/profile-customization.ts'),
  rewards = load('lib/rewards.ts'),
  env = { TMDB_TOKEN: 'local-test-only', BUCKET: bucket };
for (const [id, xp, chapters] of [
  ['alice', 150, 3],
  ['bob', 150, 3],
  ['origin', 0, 0],
]) {
  sql
    .prepare('INSERT INTO profiles(id,name,character,onboarded,bio) VALUES(?,?,?,1,?)')
    .run(id, id, 'batman', 'A public bio');
  if (xp)
    sql
      .prepare(
        "INSERT INTO reward_events(id,user_id,kind,character,entity_key,dedupe_key,xp,status,created) VALUES(?,?,'fixture','batman','fixture','fixture',?,'earned',?)",
      )
      .run(crypto.randomUUID(), id, xp, new Date().toISOString());
  for (let i = 0; i < chapters; i++)
    sql
      .prepare(
        'INSERT INTO story_chapters(user_id,character,day,chapter,streak,choice,completed,closed,created) VALUES(?,?,?,?,?,0,1,1,?)',
      )
      .run(
        id,
        'batman',
        '2026-09-' + String(i + 1).padStart(2, '0'),
        i + 1,
        i + 1,
        '2026-09-01T00:00:00Z',
      );
}
function request(
  path,
  body,
  origin = 'https://jeba.test',
  method = body === undefined ? 'GET' : 'POST',
) {
  return new Request('https://jeba.test/api/' + path, {
    method,
    headers: body === undefined ? {} : { Origin: origin, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
const req = (path, uid = 'alice', body, origin) =>
  social.socialRequest(request(path, body, origin), db, env, uid, 'batman', () =>
    rewards.progressFor(db, uid),
  );
const pref = (path, uid = 'alice', body, origin) =>
  profile.profileCustomization(request(path, body, origin), db, env, uid);
const review = {
  movieId: 11,
  body: 'An original film opinion. '.repeat(6),
  rating: 9,
  spoiler: true,
  watched: '2026-01-01',
};
let d = await (await req('reviews', 'alice', review)).json(),
  aid = d.id;
const bid = (await (await req('reviews', 'bob', review)).json()).id,
  lowId = (await (await req('reviews', 'origin', review)).json()).id;
assert.equal(
  (await req('review-artwork', 'bob', { id: aid, kind: 'poster', path: '/alternate11.jpg' }))
    .status,
  403,
  'a high-ranked viewer still cannot customize someone else’s review',
);
assert.equal(
  (
    await req('review-artwork', 'origin', {
      id: lowId,
      kind: 'poster',
      path: '/alternate11.jpg',
      rank: 5,
      xp: 99999,
      userId: 'alice',
    })
  ).status,
  403,
);
assert.equal(
  (
    await req('review-artwork', 'alice', {
      id: aid,
      kind: 'poster',
      path: 'https://evil.test/a.jpg',
    })
  ).status,
  400,
);
assert.equal(
  (await req('review-artwork', 'alice', { id: aid, kind: 'backdrop', path: '/scene22.jpg' }))
    .status,
  400,
);
assert.equal(
  (await req('review-artwork', 'alice', { id: aid, kind: 'poster', path: '/alternate11.jpg' }))
    .status,
  200,
);
assert.equal(
  (await req('review-artwork', 'alice', { id: aid, kind: 'backdrop', path: '/scene11.jpg' }))
    .status,
  200,
);
d = await (await req('review/' + aid, 'bob')).json();
assert.equal(d.review.review_poster_path, '/alternate11.jpg');
assert.equal(d.review.review_backdrop_path, '/scene11.jpg');
assert.equal(d.canCustomize, false);
assert.equal(
  sql.prepare('SELECT COUNT(*) n FROM film_art_preferences').get().n,
  0,
  'review art never changes private film preferences',
);
assert.equal((await (await req('review/' + bid)).json()).review.review_poster_path, null);
await req('reviews', 'alice', { ...review, rating: 8, body: 'Edited review text. '.repeat(8) });
d = (await (await req('review/' + aid)).json()).review;
assert.equal(d.review_poster_path, '/alternate11.jpg', 'editing text preserves review art');
assert.equal(d.review_backdrop_path, '/scene11.jpg');
assert.equal(d.rating, 8);

const editionPayload = {
  ...review,
  movieId: 22,
  body: 'One save publishes the written review and its chosen artwork.',
  artwork: { poster: '/alternate22.jpg', backdrop: '/scene22.jpg' },
};
let editionResponse = await req('reviews', 'alice', editionPayload);
assert.equal(editionResponse.status, 200);
const editionId = (await editionResponse.json()).id;
let editionRow = sql.prepare('SELECT * FROM posts WHERE id=?').get(editionId);
assert.equal(editionRow.body, editionPayload.body);
assert.equal(editionRow.review_poster_path, '/alternate22.jpg');
assert.equal(editionRow.review_backdrop_path, '/scene22.jpg');
for (const artwork of [
  { poster: '/alternate11.jpg' },
  { poster: 'https://evil.test/image.jpg' },
  { backdrop: '/scene11.jpg' },
  { poster: null, backdrop: '/wrong.jpg' },
  [],
  null,
  { unknown: '/poster22.jpg' },
]) {
  const response = await req('reviews', 'alice', {
    ...editionPayload,
    body: 'Must never replace the existing review.',
    artwork,
  });
  assert.equal(response.status, 400);
  assert.equal(
    sql.prepare('SELECT body FROM posts WHERE id=?').get(editionId).body,
    editionPayload.body,
    'invalid artwork does not partially publish text',
  );
}
assert.equal(
  (await req('reviews', 'alice', { ...editionPayload, artwork: { poster: null } })).status,
  200,
);
editionRow = sql.prepare('SELECT * FROM posts WHERE id=?').get(editionId);
assert.equal(editionRow.review_poster_path, null);
assert.equal(
  editionRow.review_backdrop_path,
  '/scene22.jpg',
  'a partial artwork edit preserves the other image',
);
assert.equal(
  (
    await req('reviews', 'origin', {
      ...editionPayload,
      movieId: 33,
      artwork: { poster: '/alternate33.jpg' },
      rank: 5,
      userId: 'alice',
    })
  ).status,
  403,
);
assert.equal(
  sql.prepare('SELECT COUNT(*) n FROM posts WHERE user_id=? AND movie_id=33').get('origin').n,
  0,
  'locked artwork cannot publish a partial review',
);
assert.equal((await req('reviews', 'bob', { ...editionPayload, userId: 'alice' })).status, 200);
assert.equal(
  sql.prepare('SELECT COUNT(*) n FROM posts WHERE user_id=? AND movie_id=22').get('bob').n,
  1,
);
assert.equal(
  sql.prepare('SELECT review_poster_path FROM posts WHERE id=?').get(editionId).review_poster_path,
  null,
  'another account only edits its own review',
);
assert.equal(
  sql.prepare('SELECT COUNT(*) n FROM film_art_preferences').get().n,
  0,
  'inline review artwork never changes private film artwork',
);
console.log(
  'PASS: review text/poster/cover publish together; invalid and locked images make no partial changes; partial edits and account isolation are preserved.',
);
sql.prepare("UPDATE profiles SET character='joker' WHERE id='alice'").run();
assert.equal(
  (await req('review-artwork', 'alice', { id: aid, kind: 'poster', path: '/poster11.jpg' })).status,
  403,
);
assert.equal(
  (await req('review-artwork', 'alice', { id: aid, kind: 'poster', path: null })).status,
  200,
  'restoring own art stays available after switching characters',
);
assert.equal((await req('review/' + aid)).headers.get('cache-control'), 'private,no-store');
assert.equal((await req('review/not-found')).status, 404);
const appearance = {
  ...profile.cleanAppearance({}),
  tagline: 'Every frame, a different feeling.',
  accent: 'violet',
  layout: 'gallery',
  favorites: [11, 22],
};
let body = { name: 'Alice Cinema', bio: 'A short public bio.', appearance, userId: 'bob' };
assert.equal((await pref('profile-appearance', 'alice', body)).status, 200);
assert.equal(sql.prepare('SELECT name FROM profiles WHERE id=?').get('bob').name, 'bob');
d = await (await pref('profile-appearance')).json();
assert.equal(d.profile.appearance.accent, 'violet');
assert.equal(d.profile.appearance.favorites.length, 2);
assert.equal('email' in d.profile, false);
assert.equal('collection' in d.profile, false);
assert.equal((await pref('profile-appearance', 'alice', body, 'https://evil.test')).status, 403);
for (const a of [
  { ...appearance, accent: 'url(javascript:bad)' },
  { ...appearance, tagline: 'x'.repeat(81) },
  { ...appearance, favorites: [11, 11] },
  { ...appearance, favorites: [1, 2, 3, 4, 5] },
  { ...appearance, favorites: ['11'] },
  { ...appearance, avatarType: 'remote' },
  { ...appearance, layout: '<script>' },
])
  assert.equal((await pref('profile-appearance', 'alice', { ...body, appearance: a })).status, 400);
assert.equal(
  (await pref('profile-backdrop', 'alice', { movieId: 11, path: '/scene22.jpg' })).status,
  400,
);
assert.equal(
  (await pref('profile-backdrop', 'alice', { movieId: 11, path: '/scene11.jpg' })).status,
  200,
  'profile cover choices are available without earned review-art ranks',
);
d = await (await pref('profile-appearance')).json();
assert.equal(d.profile.appearance.backdropType, 'film');
assert.equal(d.profile.appearance.accent, 'violet');
assert.equal(d.profile.appearance.backdropPath, '/scene11.jpg');
function jpeg(w = 512, h = 512) {
  return Uint8Array.from([
    255,
    216,
    255,
    192,
    0,
    17,
    8,
    h >> 8,
    h & 255,
    w >> 8,
    w & 255,
    3,
    1,
    17,
    0,
    2,
    17,
    0,
    3,
    17,
    0,
    255,
    218,
    0,
    12,
    3,
    1,
    0,
    2,
    0,
    3,
    0,
    0,
    63,
    0,
    1,
    2,
    3,
    4,
    255,
    217,
  ]);
}
const upload = (
  uid,
  kind,
  data = jpeg(),
  origin = 'https://jeba.test',
  mime = 'image/jpeg',
  runtime = env,
) =>
  profile.profileCustomization(
    new Request('https://jeba.test/api/profile-media?kind=' + kind, {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': mime },
      body: data,
    }),
    db,
    runtime,
    uid,
  );
assert.equal(profile.jpegDimensions(jpeg()).width, 512);
for (const data of [new Uint8Array([1, 2, 3]), Uint8Array.from([255, 216, 255, 217])])
  assert.throws(() => profile.jpegDimensions(data));
assert.equal((await upload('alice', 'avatar', jpeg(), 'https://evil.test')).status, 403);
assert.equal(
  (await upload('alice', 'avatar', jpeg(), 'https://jeba.test', 'image/svg+xml')).status,
  415,
);
assert.equal((await upload('alice', 'bad')).status, 400);
assert.equal((await upload('alice', 'avatar', jpeg(512, 511))).status, 400);
assert.equal((await upload('alice', 'avatar', jpeg(3000, 3000))).status, 400);
assert.equal((await upload('alice', 'avatar', new Uint8Array(1500001))).status, 413);
d = await (await upload('bob', 'avatar')).json();
const bobPhoto = d.id;
assert.equal(
  (
    await pref('profile-appearance', 'alice', {
      ...body,
      appearance: { ...appearance, avatarType: 'upload', avatarMediaId: bobPhoto },
    })
  ).status,
  409,
  'foreign image IDs cannot be borrowed',
);
d = await (await upload('alice', 'avatar')).json();
const firstPhoto = d.id;
assert.equal(d.profile.appearance.avatarType, 'upload');
assert.equal(d.profile.appearance.accent, 'violet', 'upload preserves unrelated preferences');
assert.ok(!JSON.stringify(d).includes('object_key'));
assert.ok(!JSON.stringify(d).includes('profiles/'));
let r = await pref('profile-media/' + firstPhoto, 'bob');
assert.equal(r.status, 200, 'uploaded public-profile images are visible to signed-in members');
assert.equal(r.headers.get('content-type'), 'image/jpeg');
assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
assert.equal((await r.arrayBuffer()).byteLength, jpeg().length);
const before = objects.size;
d = await (await upload('alice', 'avatar')).json();
assert.notEqual(d.id, firstPhoto);
assert.equal(objects.size, before, 'replacement removes the old storage object');
assert.equal((await pref('profile-media/' + firstPhoto)).status, 404);
assert.equal(
  (await pref('profile-media/' + bobPhoto)).status,
  200,
  'replacement never removes another account’s photo',
);
const avatarId = d.id;
d = await (await upload('alice', 'backdrop', jpeg(1600, 600))).json();
assert.equal(d.profile.appearance.backdropType, 'upload');
assert.equal(d.profile.media.length, 2);
const aliceCover = d.id;
assert.equal(
  (await pref('profile-media-remove', 'bob', { kind: 'backdrop', userId: 'alice' })).status,
  200,
);
assert.equal((await pref('profile-media/' + aliceCover)).status, 200);
const failing = {
  ...env,
  BUCKET: {
    ...bucket,
    async put() {
      throw Error('Storage unavailable');
    },
  },
};
assert.equal(
  (await upload('alice', 'avatar', jpeg(), 'https://jeba.test', 'image/jpeg', failing)).status,
  503,
);
assert.equal(
  (await pref('profile-media/' + avatarId)).status,
  200,
  'failed replacement preserves the prior photo',
);
assert.equal((await pref('profile-media-remove', 'alice', { kind: 'avatar' })).status, 200);
assert.equal((await pref('profile-media/' + avatarId)).status, 404);
assert.equal(
  (await pref('profile-media/' + aliceCover)).status,
  200,
  'removing a photo preserves the profile cover',
);
const member = (await (await req('members/alice', 'bob')).json()).member;
assert.equal(member.avatar_media_id, null);
assert.equal(member.backdrop_media_id, aliceCover);
assert.ok(!('email' in member));
assert.ok(!('collection' in member));
assert.ok(!('object_key' in member));
assert.equal((await pref('profile-media', 'alice')).status, 405);
const look = load('lib/profile-look.ts');
assert.deepEqual(
  JSON.parse(JSON.stringify(profile.cleanAppearance({}))).typography,
  'grotesk',
  'old profiles receive presentation defaults',
);
const rich = {
  ...appearance,
  typography: 'serif',
  nameStyle: 'outline',
  titleScale: 'display',
  avatarShape: 'squircle',
  avatarFrame: 'orbit',
  avatarSize: 'large',
  coverHeight: 'cinematic',
  coverMotion: 'breathe',
  coverTexture: 'grain',
  coverFocusX: 23,
  coverFocusY: 72,
  coverDim: 64,
  reviewDensity: 'compact',
  favoriteLayout: 'stack',
  untrusted: 'discard me',
};
assert.equal(
  (await pref('profile-appearance', 'alice', { ...body, appearance: rich })).status,
  200,
);
const persisted = (await (await pref('profile-appearance')).json()).profile.appearance;
for (const key of Object.keys(look.PROFILE_LOOK_DEFAULTS))
  assert.equal(persisted[key], rich[key], key + ' persists');
assert.equal('untrusted' in persisted, false);
assert.deepEqual(persisted.favorites, [11, 22]);
assert.equal(
  (await (await pref('profile-appearance', 'bob')).json()).profile.appearance.typography,
  'grotesk',
  'presentation changes stay in the owning account',
);
for (const bad of [
  { typography: 'url(bad)' },
  { coverFocusX: -1 },
  { coverFocusY: 101 },
  { coverDim: 19 },
  { coverDim: 86 },
  { coverFocusX: 50.5 },
  { coverFocusX: '50' },
  { avatarFrame: '<script>' },
  { favoriteLayout: 'other' },
])
  assert.equal(
    (await pref('profile-appearance', 'alice', { ...body, appearance: { ...rich, ...bad } }))
      .status,
    400,
  );
assert.equal(
  (await (await pref('profile-appearance')).json()).profile.appearance.coverFocusX,
  23,
  'rejected settings never mutate the saved design',
);
const legacy = { ...appearance };
for (const key of Object.keys(look.PROFILE_LOOK_DEFAULTS)) delete legacy[key];
assert.equal(
  (await pref('profile-appearance', 'alice', { ...body, appearance: legacy })).status,
  200,
  'older clients can still save',
);
assert.equal(
  (await (await pref('profile-appearance')).json()).profile.appearance.typography,
  'grotesk',
);
console.log(
  'PASS: rich profile presentation persists, rejects invalid settings, isolates accounts and accepts legacy clients.',
);
console.log(
  'PASS: independent review editions, author/rank/image ownership checks, reset/edit continuity, profile preferences, cross-account isolation, safe public projections, account-owned R2 images, JPEG/size/dimension bounds, replacement cleanup, failure preservation and authenticated media headers.',
);
