import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tsLoader } from './support/load-ts.mjs';
const sql = new DatabaseSync(':memory:');
for (const file of fs
  .readdirSync('drizzle')
  .filter((p) => /^\d+.*\.sql$/.test(p))
  .sort())
  sql.exec(fs.readFileSync('drizzle/' + file, 'utf8'));
function statement(query, args = []) {
  return {
    bind(...values) {
      return statement(query, values);
    },
    async first() {
      return sql.prepare(query).get(...args) || null;
    },
    async all() {
      return { results: sql.prepare(query).all(...args) };
    },
    async run() {
      return { meta: { changes: Number(sql.prepare(query).run(...args).changes) } };
    },
  };
}
const db = {
  prepare: (q) => statement(q),
  async batch(statements) {
    sql.exec('BEGIN');
    try {
      const out = [];
      for (const s of statements) out.push(await s.run());
      sql.exec('COMMIT');
      return out;
    } catch (error) {
      sql.exec('ROLLBACK');
      throw error;
    }
  },
};
const load = tsLoader(),
  story = load('lib/stories.ts'),
  rewards = load('lib/rewards.ts'),
  art = load('lib/collectible-art.ts'),
  worlds = load('data/story-worlds.ts'),
  comic = load('lib/comic-book.ts');
const at = (day) => Date.parse('2026-10-' + String(day).padStart(2, '0') + 'T12:00:00Z');
function profile(id, character = 'batman') {
  sql
    .prepare('INSERT INTO profiles(id,name,character,onboarded) VALUES(?,?,?,1)')
    .run(id, id, character);
}
profile('a');
profile('b', 'spider-man');
let s = await story.checkIn(db, 'a', 'batman', at(1));
assert.equal(s.chapter, 1);
assert.equal(s.stage, 'epilogue');
assert.ok(s.epilogue.text);
assert.equal(s.checkinAward.xp, 10);
await story.checkIn(db, 'a', 'batman', at(1));
assert.equal((await rewards.progressFor(db, 'a', at(1))).xp, 10);
assert.equal((await rewards.progressFor(db, 'b', at(1))).xp, 0);
assert.equal(
  await story.chooseStory(db, 'a', 'batman', 0, at(1)),
  false,
  'cannot bypass the opening epilogue',
);
assert.equal(await story.closeChapter(db, 'a', 'batman', at(1)), false);
await story.readEpilogue(db, 'a', 'batman');
assert.equal((await story.storyFor(db, 'a', 'batman', at(1))).stage, 'choice');
assert.equal(await story.chooseStory(db, 'a', 'batman', 0, at(1)), true);
assert.equal(await story.chooseStory(db, 'a', 'batman', 1, at(1)), false);
assert.equal(
  (await rewards.progressFor(db, 'a', at(1))).xp,
  20,
  'Guardian choice earns 10 XP once',
);
await assert.rejects(story.chooseStory(db, 'a', 'batman', 7, at(1)));
assert.equal(
  await story.closeChapter(db, 'a', 'batman', at(1)),
  false,
  'task gates chapter completion',
);
sql
  .prepare('INSERT INTO preview_cache(cache_key,payload,expires) VALUES(?,?,?)')
  .run(
    'reward-facts:414906',
    JSON.stringify({ tmdb: 414906, title: 'The Batman', genres: [53], runtime: 177 }),
    Date.now() + 86400000,
  );
await db.batch(
  await rewards.queueCollectionRewards(
    db,
    'a',
    'batman',
    {},
    { watch: [], lists: [], diary: [{ id: 'entry-one', film: 4, review: 'A'.repeat(80) }] },
    at(1),
  ),
);
await rewards.settleRewards(db, {}, 'a');
await story.syncDailyTask(db, 'a', 'batman', at(1));
let p = await rewards.progressFor(db, 'a', at(1));
assert.equal(p.characterXP, 80);
assert.equal((await story.storyFor(db, 'a', 'batman', at(1))).stage, 'resolution');
assert.equal(
  await story.claimReward(db, 'a', 'batman', 'batman-path-0', at(1)),
  false,
  'read and save ending before poster unlock',
);
s = await story.checkIn(db, 'a', 'batman', at(2));
assert.equal(s.chapter, 1, 'unfinished ending holds chapter across midnight');
assert.equal(s.day, '2026-10-01');
assert.equal(await story.closeChapter(db, 'a', 'batman', at(2)), true);
assert.equal(
  (await story.storyFor(db, 'a', 'batman', at(2))).canAdvance,
  true,
  'finishing an older chapter can open the next eligible chapter now',
);
assert.equal(await story.claimReward(db, 'a', 'batman', 'batman-path-0', at(2)), true);
assert.equal(
  await story.claimReward(db, 'a', 'batman', 'batman-path-1', at(2)),
  false,
  'poster belongs to the actual selected branch',
);
assert.equal(await story.claimReward(db, 'a', 'batman', 'spider-man-path-0', at(2)), false);
s = await story.checkIn(db, 'a', 'batman', at(2));
assert.equal(s.chapter, 2);
assert.equal(s.epilogueRead, true);
assert.ok(s.branchText.includes('Gordon'));
assert.equal(s.task.kind, 'review');
assert.equal(await story.chooseStory(db, 'a', 'batman', 1, at(2)), true);
const event = await rewards.queueReviewReward(db, 'a', 'batman', 'Arrival', 'A'.repeat(80), at(2));
await db.batch([event]);
await rewards.settleRewards(db, {}, 'a');
await story.syncDailyTask(db, 'a', 'batman', at(2));
await story.syncDailyTask(db, 'a', 'batman', at(2));
assert.equal((await rewards.progressFor(db, 'a', at(2))).xp, 145);
await story.closeChapter(db, 'a', 'batman', at(2));
assert.equal(
  (await story.checkIn(db, 'a', 'batman', at(2))).chapter,
  2,
  'next chapter waits for next daily reset',
);
const vault = await story.characterVault(db, 'a', 'batman');
assert.equal(vault.closedChapters, 2);
assert.ok(vault.vault.find((r) => r.id === 'batman-book').unlocked);
assert.equal(await story.claimReward(db, 'a', 'batman', 'batman-book', at(2)), true);
assert.equal(await story.claimReward(db, 'b', 'spider-man', 'spider-man-book', at(2)), false);
const edition = await comic.comicEdition(
  db,
  'a',
  worlds.vaultFor('batman').find((r) => r.kind === 'book'),
);
assert.equal(edition.pages.length, 4);
assert.equal(edition.path, 'Detective / Vigilante');
assert.ok(edition.pages[1].panels[1].includes('accountant'));
assert.ok(edition.pages[3].panels[0].includes('Riddler'));
assert.ok(!comic.comicPageSVG(edition, 0, '<script>&').includes('<script>'));
s = await story.checkIn(db, 'a', 'batman', at(5));
assert.equal(s.chapter, 3, 'missed days do not skip unread chapters');
assert.equal(s.missed, 2);
assert.equal(s.loginStreak, 1);
assert.equal(s.tension, 2);
assert.equal(s.task.kind, 'pathlog', 'comeback task is familiar');
const before = (await rewards.progressFor(db, 'a', at(5))).xp;
await story.checkIn(db, 'a', 'spider-man', at(5));
await story.readEpilogue(db, 'a', 'spider-man');
await story.chooseStory(db, 'a', 'spider-man', 1, at(5));
const switched = (await rewards.progressFor(db, 'a', at(5))).xp;
await story.checkIn(db, 'a', 'joker', at(5));
await story.readEpilogue(db, 'a', 'joker');
await story.chooseStory(db, 'a', 'joker', 1, at(5));
assert.equal(
  (await rewards.progressFor(db, 'a', at(5))).xp,
  switched,
  'character switching cannot farm check-in or decision XP',
);
assert.equal(switched, before + 15);
assert.equal(story.isOwner('a', {}), false);
assert.equal(story.isOwner('b', { JEBAVERSE_OWNER_ID: 'a' }), false);
assert.equal(story.isOwner('a', { JEBAVERSE_OWNER_ID: 'a' }), true);
const dashboard = await story.memberDashboard(db, '', 0, at(5));
assert.equal(dashboard.summary.total, 2);
assert.equal('collection' in dashboard.members[0], false);
assert.equal((await story.memberDashboard(db, '%', 0, at(5))).total, 0);
profile('artist');
for (let day = 1; day <= 10; day++)
  sql
    .prepare(
      'INSERT INTO story_chapters(user_id,character,day,chapter,streak,choice,completed,closed,created) VALUES(?,?,?,?,?,0,1,1,?)',
    )
    .run(
      'artist',
      'batman',
      '2026-09-' + String(day).padStart(2, '0'),
      day,
      day,
      '2026-09-01T00:00:00Z',
    );
const artVault = await story.characterVault(db, 'artist', 'batman');
assert.equal(artVault.completedTasks, 10);
assert.ok(artVault.vault.find((r) => r.id === 'batman-film-2').unlocked);
assert.ok(artVault.vault.find((r) => r.id === 'batman-comic').unlocked);
assert.ok(artVault.vault.find((r) => r.id === 'batman-book').unlocked);
assert.equal(artVault.vault.find((r) => r.id === 'batman-path-1').unlocked, false);
assert.equal((await story.characterVault(db, 'artist', 'spider-man')).completedTasks, 0);
profile('daily');
for (let day = 1; day <= 7; day++) await story.checkIn(db, 'daily', 'batman', at(day));
const daily = await story.storyFor(db, 'daily', 'batman', at(7));
assert.equal(daily.chapter, 1);
assert.equal(daily.missed, 0, 'daily returns to a held chapter are not missed days');
const dailyVault = await story.characterVault(db, 'daily', 'batman');
assert.equal(dailyVault.characterDays, 7);
assert.ok(dailyVault.vault.find((r) => r.id === 'batman-seven').unlocked);
const all = worlds.allVaultRewards();
assert.equal(all.length, 66);
assert.equal(new Set(all.map((r) => r.id)).size, 66);
for (const reward of all) {
  const svg = art.collectibleSVG(reward, '<script>& Test', 'a');
  assert.ok(svg.startsWith('<svg'));
  assert.ok(!svg.includes('<script>'));
  assert.ok(svg.includes('PERSONAL EDITION'));
  assert.ok(!svg.includes('https://'));
}
for (const [character, world] of Object.entries(worlds.WORLDS)) {
  assert.equal(world.episodes.length, 8);
  assert.ok(worlds.EPILOGUES[character].text);
  assert.equal(story.chapterDefinition(character, 9, '2026-10-09').act, 2);
}
console.log(
  'PASS: epilogue-first gates, saved chapter endings, sequential daily chapters, branch XP and poster eligibility, repeat/switch-safe awards, 66 character rewards, choice-based four-page comics, missed-day continuity, private account reporting and artwork escaping.',
);
