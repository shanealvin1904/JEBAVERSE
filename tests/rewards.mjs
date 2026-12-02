import { tsLoader } from './support/load-ts.mjs';
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import ts from 'typescript';
const sql = new DatabaseSync(':memory:');
for (const file of fs
  .readdirSync('drizzle')
  .filter((p) => /^\d+.*\.sql$/.test(p))
  .sort()
  .slice(0, 3))
  sql.exec(fs.readFileSync('drizzle/' + file, 'utf8'));
sql
  .prepare(
    'INSERT INTO profiles(id,name,collection) VALUES(\'legacy\',\'Legacy Collector\',\'{"watch":[0],"diary":[],"lists":[]}\')',
  )
  .run();
sql.exec(fs.readFileSync('drizzle/0003_lovely_mister_sinister.sql', 'utf8'));
assert.equal(
  sql.prepare("SELECT name FROM profiles WHERE id='legacy'").get().name,
  'Legacy Collector',
);
assert.equal(sql.prepare("SELECT onboarded FROM profiles WHERE id='legacy'").get().onboarded, 0);
function prepared(query, args = []) {
  return {
    bind(...values) {
      return prepared(query, values);
    },
    async first() {
      return sql.prepare(query).get(...args) || null;
    },
    async all() {
      return { results: sql.prepare(query).all(...args) };
    },
    async run() {
      const result = sql.prepare(query).run(...args);
      return { meta: { changes: Number(result.changes) } };
    },
  };
}
const db = {
  prepare: (query) => prepared(query),
  async batch(statements) {
    sql.exec('BEGIN');
    try {
      const results = [];
      for (const statement of statements) results.push(await statement.run());
      sql.exec('COMMIT');
      return results;
    } catch (e) {
      sql.exec('ROLLBACK');
      throw e;
    }
  },
};
for (const file of fs
  .readdirSync('drizzle')
  .filter((p) => /^\d+.*\.sql$/.test(p))
  .sort()
  .slice(4))
  sql.exec(fs.readFileSync('drizzle/' + file, 'utf8'));
const lib = tsLoader()('lib/rewards.ts');
const now = Date.now();
const profile = (uid, char) =>
  sql
    .prepare('INSERT INTO profiles(id,name,character,onboarded) VALUES(?,?,?,1)')
    .run(uid, uid, char);
const facts = (id, genres, runtime) =>
  sql
    .prepare('INSERT OR REPLACE INTO preview_cache(cache_key,payload,expires) VALUES(?,?,?)')
    .run(
      'reward-facts:' + id,
      JSON.stringify({ tmdb: id, title: 'Film ' + id, genres, runtime }),
      now + 86400000,
    );
facts(335984, [878], 164);
facts(693134, [878], 167);
facts(157336, [878], 169);
facts(414906, [53], 176);
facts(329865, [9648, 878], 116);
facts(496243, [53], 132);
facts(129, [14, 16], 125);
facts(545611, [12], 140);
facts(569094, [16], 140);
assert.equal(lib.actionXP('batman', 'log', { genres: [53], noteLength: 80 }, 'a'), 35);
assert.equal(lib.actionXP('batman', 'log', { genres: [53], noteLength: 79 }, 'a'), 10);
assert.equal(lib.actionXP('spider-man', 'review', {}, 'a'), 30);
assert.equal(lib.actionXP('spider-man', 'log', {}, 'a'), 15);
assert.equal(lib.actionXP('darth-vader', 'log', { runtime: 140 }, 'a'), 40);
assert.equal(lib.actionXP('darth-vader', 'log', { runtime: 89 }, 'a'), 10);
assert.equal(lib.actionXP('darth-vader', 'log', { runtime: 90 }, 'a'), 20);
assert.equal(lib.actionXP('iron-man', 'collection', {}, 'a'), 45);
assert.equal(lib.actionXP('harry-potter', 'log', { genres: [14] }, 'a'), 35);
assert.equal(lib.actionXP('harry-potter', 'log', { genres: [18] }, 'a'), 10);
const roll = lib.actionXP('joker', 'log', { tmdb: 335984 }, 'a');
assert.ok([10, 15, 20, 25, 30, 35, 40].includes(roll));
assert.equal(lib.actionXP('joker', 'log', { tmdb: 335984 }, 'a'), roll);
assert.equal(lib.filmIdentity({ filmCache: [{ id: 12, tmdb: 99 }] }, 12), 99);
assert.equal(lib.filmIdentity({}, 0), 335984);
assert.equal(lib.filmIdentity({}, '0'), null);
profile('vader', 'darth-vader');
const collection = {
  watch: [],
  lists: [],
  diary: [0, 1, 2].map((film, i) => ({ id: 'entry-' + i, film, review: '' })),
};
await db.batch(await lib.queueCollectionRewards(db, 'vader', 'darth-vader', {}, collection, now));
await lib.settleRewards(db, {}, 'vader');
let progress = await lib.progressFor(db, 'vader', now);
assert.equal(progress.xp, 220);
assert.equal(progress.todayXP, 120);
assert.equal(progress.mission.completed, true);
assert.equal(progress.badges.length, 1);
assert.equal(progress.cosmetics.find((t) => t.id === 'violet').unlocked, true);
assert.equal(progress.cosmetics.find((t) => t.id === 'amber').unlocked, false);
await db.batch(await lib.queueCollectionRewards(db, 'vader', 'joker', {}, collection, now));
await lib.settleRewards(db, {}, 'vader');
assert.equal(
  (await lib.progressFor(db, 'vader', now)).xp,
  220,
  'duplicates and character switches cannot repay film XP',
);
sql.prepare("UPDATE profiles SET character='joker' WHERE id='vader'").run();
progress = await lib.progressFor(db, 'vader', now);
assert.equal(progress.xp, 220);
assert.equal(progress.badges.length, 1);
assert.equal(progress.character.id, 'joker');
profile('other', 'batman');
assert.equal((await lib.progressFor(db, 'other', now)).xp, 0, 'progress is account-owned');
profile('iron', 'iron-man');
let previous = { watch: [], diary: [], lists: [] };
let next = { ...previous, lists: [{ id: 'collection-1', name: 'First', films: [0, 1, 2] }] };
await db.batch(await lib.queueCollectionRewards(db, 'iron', 'iron-man', previous, next, now));
await lib.settleRewards(db, {}, 'iron');
assert.equal((await lib.progressFor(db, 'iron', now)).xp, 45);
previous = next;
next = {
  ...previous,
  lists: [...previous.lists, { id: 'collection-2', name: 'Copied', films: [2, 0, 1] }],
};
await db.batch(await lib.queueCollectionRewards(db, 'iron', 'iron-man', previous, next, now));
await lib.settleRewards(db, {}, 'iron');
assert.equal(
  (await lib.progressFor(db, 'iron', now)).xp,
  45,
  'copied film sets cannot farm collection XP',
);
profile('reviewer', 'spider-man');
for (const film of [' Dune ', 'dune', 'Interstellar', 'Arrival']) {
  const event = await lib.queueReviewReward(
    db,
    'reviewer',
    'spider-man',
    film,
    'A'.repeat(80),
    now,
  );
  await db.batch(event ? [event] : []);
}
await lib.settleRewards(db, {}, 'reviewer');
progress = await lib.progressFor(db, 'reviewer', now);
assert.equal(progress.xp, 190);
assert.equal(progress.mission.completed, true);
assert.equal(progress.badges.length, 1);
assert.equal(
  await lib.queueReviewReward(db, 'reviewer', 'spider-man', 'Short', 'A'.repeat(79), now),
  undefined,
);
profile('cap', 'batman');
for (let i = 0; i < 20; i++) {
  const event = await lib.queueReviewReward(db, 'cap', 'batman', 'Film ' + i, 'A'.repeat(80), now);
  await db.batch([event]);
}
for (let i = 0; i < 3; i++) await lib.settleRewards(db, {}, 'cap');
progress = await lib.progressFor(db, 'cap', now);
assert.equal(progress.xp, 200);
assert.equal(progress.todayXP, 200, 'action cap is enforced by the ledger');
profile('pending', 'harry-potter');
const late = {
  watch: [],
  lists: [],
  diary: [{ id: 'late-entry', film: 12, review: '' }],
  filmCache: [{ id: 12, tmdb: 999 }],
};
await db.batch(await lib.queueCollectionRewards(db, 'pending', 'harry-potter', {}, late, now));
await lib.settleRewards(db, {}, 'pending');
assert.equal((await lib.progressFor(db, 'pending', now)).pending, 1);
sql.prepare("UPDATE profiles SET character='joker' WHERE id='pending'").run();
facts(999, [14], 120);
await lib.settleRewards(db, {}, 'pending');
progress = await lib.progressFor(db, 'pending', now);
assert.equal(progress.xp, 35, 'pending actions keep the character chosen at action time');
assert.equal(progress.pending, 0);
console.log(
  'PASS: migration preservation, six character rules, fixed wildcard rewards, verified film identity, account isolation, one-time XP, badges, character switches, copied collections, review deduplication, daily caps, cosmetic eligibility and pending rewards.',
);
