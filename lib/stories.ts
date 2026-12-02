import { ARCS, ARC_ANIMATION } from '../data/cinematic-arcs';
import { WORLDS, WORLD_BRANCHES, vaultFor, allVaultRewards, EPILOGUES } from '../data/story-worlds';
const DAY = 86400000;
export const storyDay = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);
const clamp = (n: number) => Math.max(0, Math.min(5, n));
const numberDay = (day: string) => Date.parse(day + 'T00:00:00Z') / DAY;
const results = async (db: any, sql: string, ...args: any[]) =>
  (
    await db
      .prepare(sql)
      .bind(...args)
      .all()
  ).results || [];
const parse = (value: string) => {
  try {
    return JSON.parse(value);
  } catch {
    return {};
  }
};
export const isOwner = (uid: string, env: Record<string, string | undefined>) =>
  !!env.JEBAVERSE_OWNER_ID && uid === env.JEBAVERSE_OWNER_ID;
export function chapterDefinition(character: string, chapter: number, day: string) {
  const w = WORLDS[character];
  let hash = 0;
  for (const c of day + character) hash = (Math.imul(hash, 31) + c.charCodeAt(0)) >>> 0;
  const episode = w.episodes[(chapter - 1) % w.episodes.length];
  const place = w.locations[hash % w.locations.length];
  const arc = ARCS[character],
    shot = arc.chapters[(chapter - 1) % arc.chapters.length];
  const cinema: any = {
    epilogueFrames: ARC_ANIMATION[character],
    title: arc.title,
    logline: arc.logline,
    cast: arc.cast,
    slug: shot.slug,
    dialogue: shot.dialogue,
    hook: shot.hook,
    episode: ((chapter - 1) % 8) + 1,
    total: 8,
    actLabel:
      (chapter - 1) % 8 < 3
        ? 'ACT I · THE SIGNAL'
        : (chapter - 1) % 8 < 6
          ? 'ACT II · THE COST'
          : 'ACT III · THE RECKONING',
    season: Math.floor((chapter - 1) / 8) + 1,
    paths: arc.paths,
    legacy: '',
  };
  return {
    cinema,
    world: w.name,
    place,
    act: Math.floor((chapter - 1) / w.episodes.length) + 1,
    title: episode[0],
    text: episode[1].replaceAll('{place}', place).replaceAll('{artifact}', w.artifact),
    choices: [
      {
        id: 0,
        label: episode[2],
        outcome: episode[3],
        path: arc.paths[0],
        effect: arc.paths[0] + ' · pressure −1',
      },
      {
        id: 1,
        label: episode[4],
        outcome: episode[5],
        path: arc.paths[1],
        effect: arc.paths[1] + ' · pressure +1',
      },
    ],
    task: w.tasks[(chapter - 1) % w.tasks.length],
  };
}
function earnedStatement(
  db: any,
  uid: string,
  character: string,
  kind: string,
  day: string,
  xp: number,
  title: string,
  now: number,
) {
  return db
    .prepare(
      "INSERT OR IGNORE INTO reward_events(id,user_id,kind,character,entity_key,dedupe_key,xp,status,meta,created) SELECT ?,?,?,?,?,?,MIN(?,MAX(0,200-(SELECT COALESCE(SUM(xp),0) FROM reward_events WHERE user_id=? AND kind!='mission' AND status='earned' AND created LIKE ?))),'earned',?,?",
    )
    .bind(
      crypto.randomUUID(),
      uid,
      kind,
      character,
      day,
      kind + ':' + day,
      xp,
      uid,
      storyDay(now) + '%',
      JSON.stringify({ title }),
      new Date(now).toISOString(),
    );
}
export async function checkIn(db: any, uid: string, character: string, now = Date.now()) {
  const day = storyDay(now),
    latest = await db
      .prepare(
        'SELECT * FROM story_chapters WHERE user_id=? AND character=? ORDER BY day DESC LIMIT 1',
      )
      .bind(uid, character)
      .first();
  const visit = await db
    .prepare(
      'SELECT day FROM (SELECT day FROM character_visits WHERE user_id=? AND character=? UNION SELECT day FROM story_chapters WHERE user_id=? AND character=?) WHERE day<=? ORDER BY day DESC LIMIT 1',
    )
    .bind(uid, character, uid, character, day)
    .first();
  const gap = visit ? Math.max(0, numberDay(day) - numberDay(visit.day)) : 0,
    missed = visit ? Math.max(0, gap - 1) : 0;
  const chapter = latest ? latest.chapter + (latest.day < day ? 1 : 0) : 1,
    streak = latest && gap === 1 ? latest.streak + 1 : 1,
    tension = clamp((latest?.tension || 0) + Math.min(5, missed));
  const saved = await db.batch([
    db
      .prepare('INSERT OR IGNORE INTO account_visits(user_id,day,created) VALUES(?,?,?)')
      .bind(uid, day, new Date(now).toISOString()),
    db
      .prepare(
        'UPDATE story_chapters SET tension=MIN(5,tension+?),missed=missed+? WHERE user_id=? AND character=? AND day<? AND closed=0 AND NOT EXISTS(SELECT 1 FROM character_visits WHERE user_id=? AND character=? AND day=?)',
      )
      .bind(missed, missed, uid, character, day, uid, character, day),
    db
      .prepare('INSERT OR IGNORE INTO character_visits(user_id,character,day) VALUES(?,?,?)')
      .bind(uid, character, day),
    ...(!latest || (latest.day < day && latest.closed)
      ? [
          db
            .prepare(
              'INSERT OR IGNORE INTO story_chapters(user_id,character,day,chapter,streak,missed,base_tension,tension,created) VALUES(?,?,?,?,?,?,?,?,?)',
            )
            .bind(
              uid,
              character,
              day,
              chapter,
              streak,
              missed,
              tension,
              tension,
              new Date(now).toISOString(),
            ),
        ]
      : []),
    earnedStatement(
      db,
      uid,
      character,
      'checkin',
      day,
      10,
      WORLDS[character].name + ' · daily return',
      now,
    ),
    db.prepare('UPDATE profiles SET last_seen=? WHERE id=?').bind(new Date(now).toISOString(), uid),
  ]);
  return {
    ...(await storyFor(db, uid, character, now)),
    firstVisitToday: !!saved[0].meta?.changes,
  };
}
export function taskQualifies(character: string, kind: string, event: any) {
  const meta = parse(event.meta);
  if (kind === 'review') return event.kind === 'review' && meta.noteLength >= 80;
  if (kind === 'collection') return event.kind === 'collection' && meta.filmIds?.length >= 3;
  if (event.kind !== 'log') return false;
  if (character === 'batman')
    return meta.noteLength >= 80 && meta.genres?.some((g: number) => [9648, 53].includes(g));
  if (character === 'darth-vader') return meta.runtime >= 140;
  const genres: Record<string, number[]> = {
    'spider-man': [28, 12],
    'iron-man': [878, 28],
    'harry-potter': [14, 12, 16],
  };
  return character === 'joker' || meta.genres?.some((g: number) => genres[character]?.includes(g));
}
async function definitionForRow(db: any, uid: string, character: string, row: any) {
  const def = chapterDefinition(character, row.chapter, row.day);
  const previous = await db
    .prepare(
      'SELECT chapter,choice,completed FROM story_chapters WHERE user_id=? AND character=? AND day<? ORDER BY day DESC LIMIT 1',
    )
    .bind(uid, character, row.day)
    .first();
  def.task =
    WORLDS[character].tasks[
      row.missed > 0
        ? 0
        : (row.chapter - 1 + (previous?.choice === 1 ? 1 : 0)) % WORLDS[character].tasks.length
    ];
  const memory = await db
    .prepare(
      'SELECT COUNT(*) n,SUM(CASE WHEN choice=0 THEN 1 ELSE 0 END) a,SUM(CASE WHEN choice=1 THEN 1 ELSE 0 END) b FROM story_chapters WHERE user_id=? AND character=? AND day<? AND choice>=0',
    )
    .bind(uid, character, row.day)
    .first();
  const earlier = await db
    .prepare(
      'SELECT chapter,choice FROM story_chapters WHERE user_id=? AND character=? AND day<? AND choice>=0 ORDER BY day LIMIT 1',
    )
    .bind(uid, character, row.day)
    .first();
  if (earlier && Number(memory?.n) > 1) {
    const initial = chapterDefinition(character, earlier.chapter, row.day);
    def.cinema.legacy =
      'Your first turning point: ' +
      initial.choices[earlier.choice].label +
      '. ' +
      ARCS[character].echoes[Number(memory.a) >= Number(memory.b) ? 0 : 1];
  }
  if (def.cinema.episode === 8)
    def.choices = def.choices.map((choice: any) => ({
      ...choice,
      outcome: choice.outcome + ' ' + ARCS[character].endings[choice.id],
    }));
  const previousScene =
    previous?.choice >= 0 ? chapterDefinition(character, previous.chapter, row.day) : null;
  return {
    ...def,
    branchText: previousScene
      ? 'You chose “' +
        previousScene.choices[previous.choice].label +
        '”. ' +
        previousScene.choices[previous.choice].outcome
      : null,
    priorMission: previous ? !!previous.completed : null,
  };
}
export async function syncDailyTask(db: any, uid: string, character: string, now = Date.now()) {
  const day = storyDay(now),
    row = await db
      .prepare(
        'SELECT * FROM story_chapters WHERE user_id=? AND character=? AND day<=? ORDER BY day DESC LIMIT 1',
      )
      .bind(uid, character, day)
      .first();
  if (!row || row.choice < 0 || row.completed || row.closed) return;
  const def = await definitionForRow(db, uid, character, row);
  const actions = await results(
    db,
    "SELECT kind,meta FROM reward_events WHERE user_id=? AND character=? AND status='earned' AND kind IN ('log','review','collection') AND created>=? AND created<=?",
    uid,
    character,
    row.created,
    new Date(now).toISOString(),
  );
  if (!actions.some((event: any) => taskQualifies(character, def.task.kind, event))) return;
  await db.batch([
    db
      .prepare(
        'UPDATE story_chapters SET completed=1,tension=MAX(0,tension-2) WHERE user_id=? AND character=? AND day=? AND completed=0',
      )
      .bind(uid, character, row.day),
    earnedStatement(
      db,
      uid,
      character,
      'storytask',
      day,
      25,
      def.task.title + ' · daily mission',
      now,
    ),
  ]);
}
export async function readEpilogue(db: any, uid: string, character: string) {
  await db
    .prepare(
      'INSERT INTO story_readers(user_id,character,epilogue_read) VALUES(?,?,1) ON CONFLICT(user_id,character) DO UPDATE SET epilogue_read=1',
    )
    .bind(uid, character)
    .run();
}
export async function closeChapter(db: any, uid: string, character: string, now = Date.now()) {
  const s = await storyFor(db, uid, character, now);
  if (!s || !s.epilogueRead || s.choice < 0 || !s.completed) return false;
  await db
    .prepare(
      'UPDATE story_chapters SET closed=1 WHERE user_id=? AND character=? AND day=? AND choice>=0 AND completed=1',
    )
    .bind(uid, character, s.day)
    .run();
  return true;
}
export async function chooseStory(
  db: any,
  uid: string,
  character: string,
  choice: number,
  now = Date.now(),
) {
  if (![0, 1].includes(choice)) throw Error('Choose one of today’s two story paths.');
  await checkIn(db, uid, character, now);
  const s = await storyFor(db, uid, character, now);
  if (!s?.epilogueRead || s.choice >= 0 || s.closed) return false;
  const update = await db.batch([
    db
      .prepare(
        'UPDATE story_chapters SET choice=?,tension=MAX(0,MIN(5,tension+CASE ? WHEN 0 THEN -1 ELSE 1 END)) WHERE user_id=? AND character=? AND day=? AND choice=-1 AND closed=0',
      )
      .bind(choice, choice, uid, character, s.day),
    db
      .prepare(
        "INSERT OR IGNORE INTO reward_events(id,user_id,kind,character,entity_key,dedupe_key,xp,status,meta,created) SELECT ?,?,'decision',?,?,?,MIN(?,MAX(0,200-(SELECT COALESCE(SUM(xp),0) FROM reward_events WHERE user_id=? AND kind!='mission' AND status='earned' AND created LIKE ?))),'earned',?,? WHERE EXISTS(SELECT 1 FROM story_chapters WHERE user_id=? AND character=? AND day=? AND choice=?)",
      )
      .bind(
        crypto.randomUUID(),
        uid,
        character,
        s.day,
        'decision:' + storyDay(now),
        choice === 0 ? 10 : 15,
        uid,
        storyDay(now) + '%',
        JSON.stringify({ title: s.choices[choice].label, choice }),
        new Date(now).toISOString(),
        uid,
        character,
        s.day,
        choice,
      ),
  ]);
  return !!update[0].meta?.changes;
}
export async function storyFor(db: any, uid: string, character: string, now = Date.now()) {
  const day = storyDay(now),
    row = await db
      .prepare(
        'SELECT * FROM story_chapters WHERE user_id=? AND character=? AND day<=? ORDER BY day DESC LIMIT 1',
      )
      .bind(uid, character, day)
      .first();
  if (!row) return null;
  const reader = await db
    .prepare('SELECT epilogue_read FROM story_readers WHERE user_id=? AND character=?')
    .bind(uid, character)
    .first();
  const w = WORLDS[character],
    def = await definitionForRow(db, uid, character, row);
  const visited = await results(
    db,
    'SELECT day FROM account_visits WHERE user_id=? ORDER BY day DESC LIMIT 400',
    uid,
  );
  let loginStreak = 0;
  for (let i = 0; i < visited.length; i++) {
    if (numberDay(day) - numberDay(visited[i].day) !== i) break;
    loginStreak++;
  }
  const history = await results(
    db,
    'SELECT day,chapter,choice,completed,closed,missed,tension FROM story_chapters WHERE user_id=? AND character=? ORDER BY day DESC LIMIT 7',
    uid,
    character,
  );
  const previous = history.find((h: any) => h.day < day),
    previousDef = previous ? chapterDefinition(character, previous.chapter, previous.day) : null;
  const dailyAwards = await results(
    db,
    "SELECT kind,xp,character FROM reward_events WHERE user_id=? AND status='earned' AND entity_key=? AND kind IN ('checkin','storytask','decision')",
    uid,
    day,
  );
  const recap = [];
  for (let i = Math.min(3, row.missed); i > 0; i--)
    recap.push(w.episodes[(row.chapter - i - 1 + w.episodes.length) % w.episodes.length][0]);
  return {
    ...def,
    day: row.day,
    today: day,
    epilogue: EPILOGUES[character],
    epilogueRead: !!reader?.epilogue_read,
    closed: !!row.closed,
    canAdvance: !!row.closed && row.day < day,
    stage: !reader?.epilogue_read
      ? 'epilogue'
      : row.closed
        ? 'finished'
        : row.choice < 0
          ? 'choice'
          : !row.completed
            ? 'task'
            : 'resolution',
    decisionAward: dailyAwards.find((r: any) => r.kind === 'decision') || null,
    chapter: row.chapter,
    character,
    streak: row.streak,
    loginStreak,
    missed: row.missed,
    tension: row.tension,
    metric: w.metric,
    status: row.tension >= 3 ? w.danger : w.calm,
    choice: row.choice,
    completed: !!row.completed,
    outcome: row.choice >= 0 ? def.choices[row.choice].outcome : null,
    taskEffect: row.completed
      ? 'Your mission steadied the world: pressure −2.'
      : 'Complete today’s mission to steady the world: pressure −2.',
    recap,
    previousOutcome: previousDef
      ? previous.choice >= 0
        ? previousDef.choices[previous.choice].outcome
        : 'Last time, you left the story at a crossroads.'
      : null,
    history: history.map((h: any) => ({
      ...h,
      title: chapterDefinition(character, h.chapter, h.day).title,
    })),
    checkinAward: dailyAwards.find((r: any) => r.kind === 'checkin') || null,
    taskAward: dailyAwards.find((r: any) => r.kind === 'storytask') || null,
    nextAt: new Date((Math.floor(now / DAY) + 1) * DAY).toISOString(),
  };
}
export async function characterVault(db: any, uid: string, character: string) {
  const total = await db
    .prepare(
      "SELECT COALESCE(SUM(xp),0) xp FROM reward_events WHERE user_id=? AND character=? AND status='earned'",
    )
    .bind(uid, character)
    .first();
  const days = await db
    .prepare(
      'SELECT COUNT(*) n FROM (SELECT day FROM character_visits WHERE user_id=? AND character=? UNION SELECT day FROM story_chapters WHERE user_id=? AND character=?)',
    )
    .bind(uid, character, uid, character)
    .first();
  const completed = await db
    .prepare(
      'SELECT COUNT(*) n FROM story_chapters WHERE user_id=? AND character=? AND completed=1',
    )
    .bind(uid, character)
    .first();
  const claims = await results(
    db,
    'SELECT reward_id,created FROM character_rewards WHERE user_id=?',
    uid,
  );
  const endings = await results(
    db,
    'SELECT choice,COUNT(*) n FROM story_chapters WHERE user_id=? AND character=? AND closed=1 GROUP BY choice',
    uid,
    character,
  );
  const closedChapters = endings.reduce((n: number, e: any) => n + Number(e.n), 0);
  const xp = Number(total?.xp) || 0,
    played = Number(days?.n) || 0;
  return {
    closedChapters,
    characterXP: xp,
    characterDays: played,
    completedTasks: Number(completed?.n) || 0,
    vault: vaultFor(character).map((reward: any) => {
      const claim = claims.find((r: any) => r.reward_id === reward.id);
      return {
        ...reward,
        unlocked:
          xp >= reward.xp &&
          played >= reward.days &&
          (Number(completed?.n) || 0) >= (reward.tasks || 0) &&
          closedChapters >= (reward.chapters || 0) &&
          (!reward.decisions ||
            Number(endings.find((e: any) => e.choice === reward.path)?.n || 0) >= reward.decisions),
        claimed: !!claim,
        claimedAt: claim?.created || null,
        artUrl: claim ? '/api/collectible/' + reward.id : null,
      };
    }),
  };
}
export async function claimReward(
  db: any,
  uid: string,
  character: string,
  id: string,
  now = Date.now(),
) {
  const vault = await characterVault(db, uid, character),
    reward = vault.vault.find((r: any) => r.id === id);
  if (!reward || !reward.unlocked) return false;
  await db
    .prepare(
      'INSERT OR IGNORE INTO character_rewards(user_id,reward_id,character,created) VALUES(?,?,?,?)',
    )
    .bind(uid, id, character, new Date(now).toISOString())
    .run();
  if (reward.kind === 'theme')
    await db.prepare('UPDATE profiles SET reward_theme=? WHERE id=?').bind(id, uid).run();
  return true;
}
export async function canEquipCharacterTheme(db: any, uid: string, id: string) {
  const reward = allVaultRewards().find((r: any) => r.id === id && r.kind === 'theme');
  if (!reward) return null;
  const claim = await db
    .prepare('SELECT reward_id FROM character_rewards WHERE user_id=? AND reward_id=?')
    .bind(uid, id)
    .first();
  return claim ? reward : null;
}
export async function memberDashboard(db: any, query: string, page: number, now = Date.now()) {
  const today = storyDay(now),
    week = storyDay(now - 6 * DAY),
    safe = query.slice(0, 60).replace(/[\\%_]/g, '\\$&'),
    filter = '%' + safe + '%';
  const count = await db
    .prepare(
      "SELECT COUNT(*) n FROM profiles WHERE name LIKE ? ESCAPE '\\' OR id LIKE ? ESCAPE '\\'",
    )
    .bind(filter, filter)
    .first();
  const summary = await db
    .prepare(
      'SELECT COUNT(*) total,COALESCE(SUM(onboarded),0) ready,COALESCE(SUM(CASE WHEN created_at>=? THEN 1 ELSE 0 END),0) new_week FROM profiles',
    )
    .bind(week)
    .first();
  const active = await db
    .prepare(
      'SELECT COUNT(DISTINCT user_id) week,COUNT(DISTINCT CASE WHEN day=? THEN user_id END) today FROM account_visits WHERE day>=?',
    )
    .bind(today, week)
    .first();
  const members = await results(
    db,
    "SELECT p.id,p.name,(SELECT username FROM account_credentials a WHERE a.user_id=p.id) username,(SELECT email FROM account_credentials a WHERE a.user_id=p.id) email,(SELECT email_verified FROM account_credentials a WHERE a.user_id=p.id) email_verified,p.character,p.onboarded,p.created_at,p.last_seen,(SELECT COALESCE(SUM(xp),0) FROM reward_events r WHERE r.user_id=p.id AND r.status='earned') xp,(SELECT COUNT(*) FROM character_rewards c WHERE c.user_id=p.id) collectibles,(SELECT COUNT(*) FROM account_visits a WHERE a.user_id=p.id) visit_days FROM profiles p WHERE p.name LIKE ? ESCAPE '\\' OR p.id LIKE ? ESCAPE '\\' ORDER BY p.last_seen DESC,p.id LIMIT 25 OFFSET ?",
    filter,
    filter,
    page * 25,
  );
  return {
    summary: { ...summary, active_week: active?.week || 0, active_today: active?.today || 0 },
    members,
    page,
    total: Number(count?.n) || 0,
    pageSize: 25,
  };
}
