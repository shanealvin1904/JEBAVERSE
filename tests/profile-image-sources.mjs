import fs from 'node:fs';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { tsLoader } from './support/load-ts.mjs';
const sql = new DatabaseSync(':memory:');
for (const file of fs
  .readdirSync('drizzle')
  .filter((f) => /^\d+.*\.sql$/.test(f))
  .sort())
  sql.exec(fs.readFileSync('drizzle/' + file, 'utf8'));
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
  async batch(rows) {
    sql.exec('BEGIN');
    try {
      const out = [];
      for (const row of rows) out.push(await row.run());
      sql.exec('COMMIT');
      return out;
    } catch (error) {
      sql.exec('ROLLBACK');
      throw error;
    }
  },
};
const objects = new Map(),
  env = {
    TMDB_TOKEN: 'test-only',
    BUCKET: {
      async put(key, bytes) {
        objects.set(key, new Uint8Array(bytes));
      },
      async get(key) {
        return objects.has(key) ? { body: objects.get(key) } : null;
      },
      async delete(key) {
        objects.delete(key);
      },
    },
  };
const load = tsLoader({
    fetch: async (raw) => {
      const url = new URL(raw),
        path = url.pathname;
      if (path.endsWith('/search/multi') || path.endsWith('/search/movie'))
        return Response.json({
          results: [
            {
              id: 11,
              title: 'Film eleven',
              poster_path: '/poster11.jpg',
              backdrop_path: '/cover11.jpg',
              media_type: 'movie',
            },
            { id: 99, name: 'A performer', profile_path: '/portrait99.jpg', media_type: 'person' },
            { id: 8, name: 'TV result', poster_path: '/tv.jpg', media_type: 'tv' },
            {
              id: 9,
              name: 'Hidden',
              profile_path: '/hidden.jpg',
              media_type: 'person',
              adult: true,
            },
            {
              id: 10,
              name: 'Invalid image',
              profile_path: 'https://bad.test/img.jpg',
              media_type: 'person',
            },
          ],
        });
      if (path.includes('/person/'))
        return Response.json({
          id: 99,
          name: 'A performer',
          profile_path: '/portrait99.jpg',
          images: {
            profiles: [
              { file_path: '/portrait99-alt.jpg' },
              { file_path: '/portrait99.jpg' },
              { file_path: 'https://bad.test/p.jpg' },
            ],
          },
        });
      const id = Number(path.split('/').at(-1));
      return Response.json({
        id,
        title: 'Film ' + id,
        release_date: '2020-01-01',
        poster_path: '/poster' + id + '.jpg',
        backdrop_path: '/cover' + id + '.jpg',
        images: {
          posters: [{ file_path: '/poster' + id + '-alt.jpg' }],
          backdrops: [{ file_path: '/cover' + id + '-alt.jpg' }],
        },
      });
    },
  }),
  profile = load('lib/profile-customization.ts');
for (const id of ['alice', 'bob'])
  sql
    .prepare('INSERT INTO profiles(id,name,bio,character,onboarded,appearance) VALUES(?,?,?,?,1,?)')
    .run(
      id,
      id,
      'Keep this bio',
      'batman',
      JSON.stringify({ ...profile.cleanAppearance({}), accent: 'gold', favorites: [11] }),
    );
function request(path, body, origin = 'https://jeba.test') {
  return new Request('https://jeba.test/api/' + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? {} : { Origin: origin, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
const call = (path, body, uid = 'alice', origin) =>
  profile.profileCustomization(request(path, body, origin), db, env, uid);
const read = async (uid = 'alice') =>
  (await (await call('profile-appearance', undefined, uid)).json()).profile;
let r = await call('profile-image-search?kind=avatar&q=performer'),
  d = await r.json();
assert.equal(r.status, 200);
assert.equal(r.headers.get('cache-control'), 'private,no-store');
assert.deepEqual(
  d.results.map((x) => x.source),
  ['movie', 'person'],
);
assert.equal((await call('profile-image-search?kind=invalid&q=test')).status, 400);
assert.equal((await call('profile-image-options?kind=backdrop&source=person&id=99')).status, 400);
d = await (await call('profile-image-options?kind=avatar&source=person&id=99')).json();
assert.deepEqual(
  d.images.map((x) => x.path),
  ['/portrait99.jpg', '/portrait99-alt.jpg'],
);
assert.equal(
  (
    await call('profile-tmdb-image', {
      kind: 'avatar',
      source: 'person',
      id: 99,
      path: '/portrait99-alt.jpg',
      userId: 'bob',
    })
  ).status,
  200,
);
d = await read();
assert.equal(d.appearance.avatarType, 'tmdb');
assert.equal(d.appearance.avatarSource, 'person');
assert.equal(d.appearance.avatarTmdbId, 99);
assert.equal(d.appearance.avatarPath, '/portrait99-alt.jpg');
assert.equal(d.name, 'alice');
assert.equal(d.bio, 'Keep this bio');
assert.equal(d.appearance.accent, 'gold');
assert.deepEqual(d.appearance.favorites, [11]);
assert.equal(
  (await read('bob')).appearance.avatarType,
  'character',
  'body userId cannot redirect the save',
);
for (const body of [
  { kind: 'avatar', source: 'movie', id: 11, path: '/portrait99.jpg' },
  { kind: 'avatar', source: 'person', id: 99, path: 'https://bad.test/p.jpg' },
  { kind: 'backdrop', source: 'person', id: 99, path: '/portrait99.jpg' },
  { kind: 'avatar', source: 'person', id: -1, path: '/portrait99.jpg' },
])
  assert.equal((await call('profile-tmdb-image', body)).status, 400);
assert.equal(
  (await read()).appearance.avatarPath,
  '/portrait99-alt.jpg',
  'invalid choices preserve the prior picture',
);
assert.equal(
  (
    await call(
      'profile-tmdb-image',
      { kind: 'avatar', source: 'person', id: 99, path: '/portrait99.jpg' },
      'alice',
      'https://foreign.test',
    )
  ).status,
  403,
);
assert.equal(
  (
    await call('profile-tmdb-image', {
      kind: 'backdrop',
      source: 'movie',
      id: 11,
      path: '/cover11-alt.jpg',
    })
  ).status,
  200,
);
d = await read();
assert.equal(d.appearance.backdropType, 'film');
assert.equal(d.appearance.backdropPath, '/cover11-alt.jpg');
assert.equal(d.appearance.avatarPath, '/portrait99-alt.jpg');
assert.equal(
  (
    await call('profile-appearance', {
      name: 'Alice movie fan',
      bio: d.bio,
      appearance: d.appearance,
    })
  ).status,
  200,
  'a normal profile save preserves the TMDB picture',
);
assert.equal(
  (
    await call('profile-appearance', {
      name: 'Must not save',
      bio: d.bio,
      appearance: { ...d.appearance, avatarPath: '/poster11.jpg' },
    })
  ).status,
  400,
);
assert.equal((await read()).name, 'Alice movie fan');
const jpeg = Uint8Array.from([
  255, 216, 255, 192, 0, 17, 8, 2, 0, 2, 0, 3, 1, 17, 0, 2, 17, 0, 3, 17, 0, 255, 218, 0, 12, 3, 1,
  0, 2, 0, 3, 0, 0, 63, 0, 1, 2, 3, 4, 255, 217,
]);
r = await profile.profileCustomization(
  new Request('https://jeba.test/api/profile-media?kind=avatar', {
    method: 'POST',
    headers: { Origin: 'https://jeba.test', 'Content-Type': 'image/jpeg' },
    body: jpeg,
  }),
  db,
  env,
  'alice',
);
assert.equal(r.status, 200);
assert.equal((await read()).appearance.avatarType, 'upload');
assert.equal((await read()).appearance.backdropPath, '/cover11-alt.jpg');
assert.equal(objects.size, 1);
assert.equal(
  (
    await call('profile-tmdb-image', {
      kind: 'avatar',
      source: 'movie',
      id: 11,
      path: '/poster11-alt.jpg',
    })
  ).status,
  200,
);
assert.equal((await read()).appearance.avatarSource, 'movie');
assert.equal(objects.size, 1, 'switching to TMDB retains the one uploaded picture for reuse');
assert.equal((await read('bob')).appearance.backdropType, 'gradient');
console.log(
  'PASS: device/TMDB switching, movie/person image validation, profile persistence, separate backdrop/picture choices, account isolation, origin checks and safe search results.',
);
