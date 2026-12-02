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
      const result = [];
      for (const s of statements) result.push(await s.run());
      sql.exec('COMMIT');
      return result;
    } catch (e) {
      sql.exec('ROLLBACK');
      throw e;
    }
  },
};
let upstream = [];
const load = tsLoader({
  fetch: async (url) => {
    const u = new URL(url);
    upstream.push(u);
    if (u.pathname.endsWith('discover/movie'))
      return Response.json({
        results: [
          {
            id: 11,
            title: 'A test film',
            genre_ids: [53],
            poster_path: '/a.jpg',
            release_date: '2020-01-01',
            vote_average: 8,
          },
          {
            id: 22,
            title: 'Another test film',
            genre_ids: [53],
            poster_path: '/b.jpg',
            release_date: '2021-01-01',
            vote_average: 7.5,
          },
          { id: 33, title: 'Adult result', adult: true },
        ],
      });
    const id = Number(u.pathname.split('/').at(-1));
    return Response.json({
      id,
      title: id === 11 ? 'A test film' : 'Another test film',
      runtime: id === 11 ? 110 : 125,
      poster_path: '/film.jpg',
      genres: [{ id: 53, name: 'Thriller' }],
    });
  },
});
const rewards = load('lib/rewards.ts'),
  stories = load('lib/stories.ts'),
  premium = load('lib/character-premium.ts'),
  arcs = load('data/cinematic-arcs.ts');
function user(id, char, xp, chapters, a = 0, b = 0) {
  sql.prepare('INSERT INTO profiles(id,name,character,onboarded,collection) VALUES(?,?,?,1,?)').run(
    id,
    id,
    char,
    JSON.stringify({
      diary: [
        { film: 4, rating: 4.5 },
        { film: 4, rating: 4 },
        { film: 1, rating: 5 },
      ],
      filmCache: [],
    }),
  );
  if (xp)
    sql
      .prepare(
        "INSERT INTO reward_events(id,user_id,kind,character,entity_key,dedupe_key,xp,status,created) VALUES(?,?,'fixture',?,'fixture','fixture',?,'earned',?)",
      )
      .run(crypto.randomUUID(), id, char, xp, new Date().toISOString());
  for (let i = 0; i < chapters; i++)
    sql
      .prepare(
        'INSERT INTO story_chapters(user_id,character,day,chapter,streak,choice,completed,closed,created) VALUES(?,?,?,?,?,?,1,1,?)',
      )
      .run(
        id,
        char,
        '2026-09-' + String(i + 1).padStart(2, '0'),
        i + 1,
        i + 1,
        i < a ? 0 : 1,
        '2026-09-01T00:00:00Z',
      );
}
user('new', 'batman', 0, 0);
let p = await rewards.progressFor(db, 'new');
assert.equal(p.development.rank, 1);
assert.equal(p.development.features.filter((f) => f.unlocked).length, 0);
user('xp_only', 'batman', 1000, 0);
assert.equal(
  (await rewards.progressFor(db, 'xp_only')).development.rank,
  1,
  'XP alone cannot bypass chapter requirements',
);
user('chapters_only', 'batman', 0, 8);
assert.equal(
  (await rewards.progressFor(db, 'chapters_only')).development.rank,
  1,
  'chapters alone cannot bypass XP requirements',
);
for (const [i, stage] of arcs.FEATURE_STAGES.entries()) {
  const id = 'stage' + i;
  user(id, 'batman', stage.xp, stage.chapters, stage.chapters);
  const d = (await rewards.progressFor(db, id)).development;
  assert.equal(d.rank, i + 1);
  assert.equal(d.features.filter((f) => f.unlocked).length, i);
  assert.ok(d.traits.every((t) => t.value >= 10 && t.value <= 100));
}
const high = await rewards.progressFor(db, 'stage4');
assert.equal(high.development.rankName, 'Guardian of Gotham');
assert.equal(high.development.nextRank, null);
assert.equal(high.development.percent, 100);
assert.ok(high.development.traits[2].value > 10);
sql.prepare("UPDATE profiles SET character='spider-man' WHERE id='stage4'").run();
const switched = await rewards.progressFor(db, 'stage4');
assert.equal(switched.development.rank, 1);
assert.equal(switched.characterXP, 0);
assert.equal(switched.development.features.filter((f) => f.unlocked).length, 0);
sql.prepare("UPDATE profiles SET character='batman' WHERE id='stage4'").run();
const request = (feature, extra = '') =>
    new Request('https://jeba.test/api/character-premium?feature=' + feature + extra),
  env = { TMDB_TOKEN: 'local-test-only' };
let r = await premium.characterPremium(
  request('filters', '&xp=99999&user_id=stage4&character=spider-man'),
  db,
  env,
  'new',
  p,
);
assert.equal(r.status, 403);
assert.equal(upstream.length, 0, 'locked features do not contact TMDB');
r = await premium.characterPremium(request('filters', '&min=200&max=90'), db, env, 'stage4', high);
assert.equal(r.status, 400);
r = await premium.characterPremium(request('filters', '&genre=878'), db, env, 'stage4', high);
assert.equal(r.status, 400);
r = await premium.characterPremium(request('filters', '&decade=2025'), db, env, 'stage4', high);
assert.equal(r.status, 400);
r = await premium.characterPremium(
  request('filters', '&genre=53&min=90&max=150&rating=7.5&decade=1990'),
  db,
  env,
  'stage4',
  high,
);
assert.equal(r.status, 200);
let data = await r.json();
assert.equal(data.results.length, 2);
assert.equal(data.results[0].genre_ids[0], 53);
assert.equal(upstream.at(-1).searchParams.get('with_runtime.lte'), '150');
assert.equal(upstream.at(-1).searchParams.get('primary_release_date.lte'), '1999-12-31');
const calls = upstream.length;
await premium.characterPremium(
  request('filters', '&genre=53&min=90&max=150&rating=7.5&decade=1990'),
  db,
  env,
  'stage4',
  high,
);
assert.equal(upstream.length, calls, 'movie metadata is cached');
r = await premium.characterPremium(request('double'), db, env, 'stage4', high);
assert.equal(r.status, 200);
data = await r.json();
assert.equal(data.results.length, 2);
assert.notEqual(data.results[0].id, data.results[1].id);
assert.equal(data.totalMinutes, 235);
assert.ok(data.title.includes('Batman'));
assert.ok(data.why.includes('saved'));
r = await premium.characterPremium(request('insights'), db, env, 'stage4', high);
assert.equal(r.status, 200);
data = await r.json();
assert.equal(data.entries, 3);
assert.equal(data.uniqueFilms, 2);
assert.equal(data.totalMinutes, 521);
assert.equal(data.averageRating, 4.5);
assert.equal(data.genres[0].name, 'Thriller');
const svg = premium.passportSVG(high, '<script>alert(1)</script>', 'stage4');
assert.ok(svg.includes('&lt;script&gt;'));
assert.ok(!svg.includes('<script>'));
r = await premium.characterPremium(request('passport', '&download=1'), db, env, 'stage4', high);
assert.equal(r.status, 200);
assert.ok(r.headers.get('content-disposition').includes('attachment'));
assert.equal(r.headers.get('cache-control'), 'private,no-store');
for (const [id, arc] of Object.entries(arcs.ARCS)) {
  assert.equal(arc.chapters.length, 8);
  assert.equal(arc.ranks.length, 5);
  assert.equal(arcs.ARC_ANIMATION[id].length, 4);
  assert.notEqual(arc.paths[0], arc.paths[1]);
  for (let i = 0; i < 8; i++) {
    const def = stories.chapterDefinition(id, i + 1, '2026-10-01');
    assert.equal(def.cinema.title, arc.title);
    assert.equal(def.cinema.slug, arc.chapters[i].slug);
    assert.ok(def.cinema.dialogue[0].speaker);
    assert.ok(def.cinema.hook);
    assert.equal(def.choices[0].path, arc.paths[0]);
    assert.ok(!def.text.includes('{place}'));
  }
}
console.log(
  'PASS: five character ranks, dual XP/chapter requirements, trait bounds, cross-character isolation, four server-checked feature gates, tamper rejection, filtered live discovery/caching, distinct double bills, diary insights, safe downloadable passports and 48 character-specific scenes.',
);
