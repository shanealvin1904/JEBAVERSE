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
let calls = 0;
const load = tsLoader({
  fetch: async (url) => {
    calls++;
    const id = Number(new URL(url).pathname.split('/').at(-1));
    return Response.json({
      id,
      title: 'The Same Title',
      release_date: id === 11 ? '2020-01-01' : '1990-01-01',
      poster_path: '/p' + id + '.jpg',
      backdrop_path: '/b' + id + '.jpg',
      images: {
        posters: [
          { file_path: '/alternate' + id + '.jpg', vote_average: 8 },
          { file_path: 'https://bad.test/image.jpg' },
          { file_path: '/alternate' + id + '.jpg' },
        ],
        backdrops: [{ file_path: '/scene' + id + '.jpg', vote_average: 8 }],
      },
    });
  },
});
const social = load('lib/social.ts'),
  rewards = load('lib/rewards.ts');
const env = { TMDB_TOKEN: 'local-test-only' };
function user(id, xp, chapters, char = 'batman') {
  sql
    .prepare('INSERT INTO profiles(id,name,character,onboarded,bio) VALUES(?,?,?,1,?)')
    .run(id, id, char, 'A public bio');
  if (xp)
    sql
      .prepare(
        "INSERT INTO reward_events(id,user_id,kind,character,entity_key,dedupe_key,xp,status,created) VALUES(?,?,'fixture',?,'fixture','fixture',?,'earned',?)",
      )
      .run(crypto.randomUUID(), id, char, xp, new Date().toISOString());
  for (let i = 0; i < chapters; i++)
    sql
      .prepare(
        'INSERT INTO story_chapters(user_id,character,day,chapter,streak,choice,completed,closed,created) VALUES(?,?,?,?,?,0,1,1,?)',
      )
      .run(
        id,
        char,
        '2026-09-' + String(i + 1).padStart(2, '0'),
        i + 1,
        i + 1,
        '2026-09-01T00:00:00Z',
      );
}
user('alice', 150, 3);
user('bob', 0, 0);
user('carol', 40, 1);
user('onboarding', 0, 0);
sql.prepare('UPDATE profiles SET onboarded=0 WHERE id=?').run('onboarding');
async function req(
  path,
  uid = 'alice',
  body,
  origin = 'https://jeba.test',
  method = body === undefined ? 'GET' : 'POST',
) {
  return social.socialRequest(
    new Request('https://jeba.test/api/' + path, {
      method,
      headers: body === undefined ? {} : { Origin: origin, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    db,
    env,
    uid,
    'batman',
    () => rewards.progressFor(db, uid),
  );
}
const review = {
  movieId: 11,
  film: 'forged title',
  userId: 'bob',
  body: 'A thoughtful review '.repeat(10),
  rating: 9,
  spoiler: true,
  watched: '2026-01-01',
};
let r = await req('reviews', 'alice', review);
assert.equal(r.status, 200);
const first = await r.json();
assert.equal(sql.prepare('SELECT COUNT(*) n FROM posts').get().n, 1);
let row = sql.prepare('SELECT * FROM posts').get();
assert.equal(row.user_id, 'alice');
assert.equal(row.film, 'The Same Title');
assert.equal(row.movie_id, 11);
assert.equal(row.poster_path, '/p11.jpg');
assert.equal(row.rating, 9);
assert.equal(row.spoiler, 1);
sql.prepare('INSERT INTO likes(post_id,user_id) VALUES(?,?)').run(first.id, 'bob');
sql
  .prepare('INSERT INTO comments(id,post_id,user_id,body,created) VALUES(?,?,?,?,?)')
  .run('comment', first.id, 'bob', 'A reply', '2026-01-01');
r = await req('reviews', 'alice', {
  ...review,
  body: 'Edited opinion '.repeat(12),
  rating: 8,
  spoiler: false,
});
assert.equal(r.status, 200);
assert.equal((await r.json()).id, first.id);
assert.equal(sql.prepare('SELECT COUNT(*) n FROM posts').get().n, 1);
assert.equal(sql.prepare('SELECT COUNT(*) n FROM likes').get().n, 1);
assert.equal(
  sql.prepare("SELECT COUNT(*) n FROM reward_events WHERE kind='review' AND user_id='alice'").get()
    .n,
  1,
  'editing cannot duplicate review XP',
);
await req('reviews', 'bob', { ...review, rating: 10 });
await req('reviews', 'alice', { ...review, movieId: 22, rating: 1 });
sql
  .prepare('INSERT INTO posts(id,user_id,film,body,rating,created) VALUES(?,?,?,?,?,?)')
  .run('legacy', 'bob', 'The Same Title', 'A legacy review', 6, '2026-01-01');
r = await req('film-social/11', 'alice');
let data = await r.json();
assert.equal(data.count, 2);
assert.equal(data.average, 4.5);
assert.equal(data.ownReview.id, first.id);
assert.equal(data.posts.length, 2);
assert.ok(data.posts.every((p) => p.movie_id === 11));
assert.ok(
  !data.posts.some((p) => p.id === 'legacy'),
  'title-only legacy posts never attach to a potentially wrong remake',
);
assert.equal((await (await req('film-social/22')).json()).count, 1, 'remakes stay separate');
r = await req('reviews?scope=following');
assert.equal((await r.json()).posts.length, 0);
assert.equal((await req('follow', 'alice', { userId: 'alice', following: true })).status, 400);
assert.equal((await req('follow', 'alice', { userId: 'missing', following: true })).status, 404);
assert.equal((await req('follow', 'alice', { userId: 'onboarding', following: true })).status, 404);
await req('follow', 'alice', { userId: 'bob', following: true });
await req('follow', 'alice', { userId: 'bob', following: true });
assert.equal(sql.prepare('SELECT COUNT(*) n FROM follows').get().n, 1);
data = await (await req('reviews?scope=following')).json();
assert.ok(data.posts.length);
assert.ok(data.posts.every((p) => p.user_id === 'bob'));
assert.ok(data.posts.every((p) => p.following));
data = await (await req('members/bob')).json();
assert.equal(data.counts.followers, 1);
assert.equal(data.counts.isFollowing, 1);
assert.equal(
  Object.keys(data.member).sort().join(','),
  'appearance,avatar_media_id,backdrop_media_id,bio,character,created_at,id,name',
);
assert.ok(!('email' in data.member));
assert.ok(!('collection' in data.member));
await req('follow', 'alice', { userId: 'bob', following: false });
assert.equal((await (await req('reviews?scope=following')).json()).posts.length, 0);
assert.equal((await req('reviews?scope=mine')).status, 200);
assert.equal((await req('reviews?sort=bad')).status, 400);
assert.equal((await req('reviews?page=-1')).status, 400);
assert.equal((await req('reviews?movie=11 OR 1=1')).status, 400);
assert.equal((await req('film-social/0')).status, 400);
for (const body of [
  { ...review, movieId: '11x' },
  { ...review, rating: 11 },
  { ...review, rating: 1.5 },
  { ...review, watched: '2026-02-30' },
  { ...review, watched: '2099-01-01' },
  { ...review, spoiler: 'false' },
  { ...review, body: '' },
])
  assert.equal((await req('reviews', 'alice', body)).status, 400);
assert.equal((await req('reviews', 'alice', review, 'https://foreign.test')).status, 403);
assert.equal(
  (
    await req(
      'artwork',
      'alice',
      { movieId: 11, kind: 'poster', path: '/alternate11.jpg' },
      'https://foreign.test',
    )
  ).status,
  403,
);
assert.equal((await req('reviews', 'alice', { ...review, body: 'x'.repeat(17000) })).status, 413);
assert.equal((await req('my-artwork', 'alice', {})).status, 405);
assert.equal((await req('follow', 'alice', undefined)).status, 405);
let before = calls;
r = await req('artwork', 'bob', {
  movieId: 11,
  kind: 'poster',
  path: '/alternate11.jpg',
  rank: 5,
  xp: 999999,
  userId: 'alice',
});
assert.equal(r.status, 403);
assert.equal(calls, before, 'locked writes do not fetch movie imagery');
assert.equal(
  (await req('artwork', 'carol', { movieId: 11, kind: 'poster', path: '/alternate11.jpg' })).status,
  200,
);
assert.equal(
  (await req('artwork', 'carol', { movieId: 11, kind: 'backdrop', path: '/scene11.jpg' })).status,
  403,
);
assert.equal(
  (await req('artwork', 'alice', { movieId: 11, kind: 'poster', path: '/alternate22.jpg' })).status,
  400,
  'cross-film artwork rejected',
);
assert.equal(
  (await req('artwork', 'alice', { movieId: 11, kind: 'poster', path: 'https://bad.test/a.jpg' }))
    .status,
  400,
);
assert.equal(
  (await req('artwork', 'alice', { movieId: 11, kind: 'poster', path: '/../../a.jpg' })).status,
  400,
);
assert.equal(
  (await req('artwork', 'alice', { movieId: 11, kind: 'poster', path: '/alternate11.jpg' })).status,
  200,
);
assert.equal(
  (await req('artwork', 'alice', { movieId: 11, kind: 'backdrop', path: '/scene11.jpg' })).status,
  200,
);
data = await (await req('my-artwork', 'alice')).json();
assert.equal(data.artwork[0].poster_path, '/alternate11.jpg');
assert.equal(data.artwork[0].backdrop_path, '/scene11.jpg');
assert.equal(
  (await (await req('my-artwork', 'bob')).json()).artwork.length,
  0,
  'private artwork never leaks across accounts',
);
data = await (await req('artwork-options/11')).json();
assert.equal(data.posters.length, 2);
assert.equal(data.backdrops.length, 2);
assert.equal(data.unlocks.backdrop.unlocked, true);
assert.equal(data.current.poster_path, '/alternate11.jpg');
sql.prepare("UPDATE profiles SET character='joker' WHERE id='alice'").run();
assert.equal(
  (await req('artwork', 'alice', { movieId: 11, kind: 'poster', path: '/p11.jpg' })).status,
  403,
  'another character cannot borrow rank',
);
assert.equal(
  (await req('artwork', 'alice', { movieId: 11, kind: 'poster', path: null })).status,
  200,
  'restoring own original remains available after a character switch',
);
data = await (await req('my-artwork')).json();
assert.equal(data.artwork[0].poster_path, null);
assert.equal(data.artwork[0].backdrop_path, '/scene11.jpg', 'poster reset preserves backdrop');
assert.equal(await req('unrelated-route'), null);
assert.equal((await req('reviews')).headers.get('cache-control'), 'private,no-store');
console.log(
  'PASS: canonical review upserts, likes/comment preservation, no duplicate review XP, remake isolation, legacy preservation, half-star aggregates, spoilers, date/body validation, private profiles/artwork, follow filters, stable pagination, CSRF/method bounds and character-derived poster/backdrop gates.',
);
// A saved review belongs to its reader and survives the author's edits.
const xpBefore = sql.prepare('SELECT COUNT(*) n FROM reward_events').get().n;
assert.equal((await req('review-save', 'alice', { id: first.id, saved: true })).status, 200);
await req('review-save', 'alice', { id: first.id, saved: true });
assert.equal(sql.prepare('SELECT COUNT(*) n FROM review_saves').get().n, 1, 'save is idempotent');
data = await (await req('reviews?scope=saved')).json();
assert.equal(data.savedCount, 1);
assert.deepEqual(
  data.posts.map((p) => p.id),
  [first.id],
);
assert.equal(data.posts[0].saved, 1);
assert.equal(
  (await (await req('reviews?scope=saved', 'bob')).json()).posts.length,
  0,
  'private shelf cannot leak',
);
assert.equal(
  (await (await req('review/' + first.id, 'bob')).json()).review.saved,
  0,
  'author projection uses the current reader',
);
assert.equal(
  (await req('review-save', 'bob', { id: first.id, saved: true, userId: 'alice' })).status,
  200,
);
await req('review-save', 'alice', { id: first.id, saved: false });
await req('review-save', 'alice', { id: first.id, saved: false });
assert.equal((await (await req('reviews?scope=saved')).json()).savedCount, 0);
assert.equal((await (await req('reviews?scope=saved', 'bob')).json()).savedCount, 1);
for (const body of [{ id: first.id, saved: 'true' }, { id: 'bad/id', saved: true }, {}])
  assert.equal((await req('review-save', 'alice', body)).status, 400);
assert.equal((await req('review-save', 'alice', { id: 'missing', saved: true })).status, 404);
assert.equal(
  (await req('review-save', 'alice', { id: first.id, saved: true }, 'https://foreign.test')).status,
  403,
);
assert.equal((await req('review-save')).status, 405);
assert.equal(
  sql.prepare('SELECT COUNT(*) n FROM reward_events').get().n,
  xpBefore,
  'reading saves never generate XP',
);
console.log(
  'PASS: private saved-review shelves, per-reader projections, idempotent save/unsave, no forged owner, CSRF/validation/method bounds and no reward farming.',
);
