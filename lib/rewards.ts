import { developmentFor } from './development';
import { characterVault } from './stories';
import { allVaultRewards, WORLDS } from '../data/story-worlds';
import catalog from '../data/characters.json';
export const CHARACTERS = catalog;
export const COSMETICS = [
  { id: 'mint', name: 'Neon Mint', color: '#94fbe1', xp: 0 },
  { id: 'violet', name: 'Midnight Violet', color: '#c4b0ff', xp: 150 },
  { id: 'amber', name: 'Solar Amber', color: '#ffda9c', xp: 450 },
  { id: 'rose', name: 'Afterglow Rose', color: '#ffb1d3', xp: 900 },
];
const curated = [
  335984, 693134, 157336, 545611, 414906, 569094, 129, 496243, 120467, 244786, 329865, 76341,
];
type Store = any;
type EventKind = 'log' | 'review' | 'collection' | 'mission';
export const characterById = (id: string) => CHARACTERS.find((c) => c.id === id);
const parse = (value: string, fallback: any = {}) => {
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};
const rows = async (db: Store, sql: string, ...args: any[]): Promise<any[]> =>
  (
    await db
      .prepare(sql)
      .bind(...args)
      .all()
  ).results || [];
const dayOf = (now: number) => new Date(now).toISOString().slice(0, 10);
async function digest(value: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(bytes)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
export function filmIdentity(collection: any, id: unknown) {
  if (!Number.isInteger(id) || Number(id) < 0) return null;
  const value =
    Number(id) < 12
      ? curated[Number(id)]
      : (Array.isArray(collection.filmCache) ? collection.filmCache : []).find(
          (f: any) => f.id === id,
        )?.tmdb;
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}
export function actionXP(character: string, kind: EventKind, meta: any, uid: string) {
  if (kind === 'review') return character === 'spider-man' ? 30 : 15;
  if (kind === 'collection') return character === 'iron-man' ? 45 : 15;
  if (kind === 'mission') return 100;
  const genres = meta.genres || [],
    runtime = Number(meta.runtime) || 0,
    note = Number(meta.noteLength) || 0;
  if (character === 'batman')
    return note < 80 ? 10 : genres.some((id: number) => [9648, 53].includes(id)) ? 35 : 20;
  if (character === 'spider-man' || character === 'iron-man') return 15;
  if (character === 'darth-vader')
    return runtime >= 140 ? 40 : runtime > 0 && runtime < 90 ? 10 : 20;
  if (character === 'harry-potter')
    return genres.some((id: number) => [14, 12, 16].includes(id)) ? 35 : 10;
  if (character === 'joker') {
    let hash = 2166136261;
    for (const c of uid + ':' + meta.tmdb) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619) >>> 0;
    return [10, 15, 20, 25, 30, 35, 40][hash % 7];
  }
  return 20;
}
async function queueEvent(
  db: Store,
  uid: string,
  character: string,
  kind: EventKind,
  entity: string,
  dedupe: string,
  meta: any,
  now: number,
) {
  return db
    .prepare(
      "INSERT OR IGNORE INTO reward_events(id,user_id,kind,character,entity_key,dedupe_key,xp,status,meta,created) SELECT ?,?,?,?,?,?,0,'pending',?,? WHERE (SELECT COUNT(*) FROM reward_events WHERE user_id=? AND kind!='mission' AND created LIKE ?)<30",
    )
    .bind(
      crypto.randomUUID(),
      uid,
      kind,
      character,
      entity,
      dedupe,
      JSON.stringify(meta),
      new Date(now).toISOString(),
      uid,
      dayOf(now) + '%',
    );
}
export async function queueCollectionRewards(
  db: Store,
  uid: string,
  character: string,
  previous: any,
  next: any,
  now = Date.now(),
) {
  const statements: any[] = [];
  const oldEntries = new Set((previous.diary || []).map((e: any) => e?.id));
  const oldFilms = new Set((previous.diary || []).map((e: any) => filmIdentity(previous, e?.film)));
  const fresh = (next.diary || [])
    .filter((e: any) => e && typeof e.id === 'string' && !oldEntries.has(e.id))
    .slice(0, 5);
  for (const entry of fresh) {
    const tmdb = filmIdentity(next, entry.film);
    if (!tmdb || oldFilms.has(tmdb)) continue;
    statements.push(
      await queueEvent(
        db,
        uid,
        character,
        'log',
        String(tmdb),
        'log:' + tmdb,
        { tmdb, noteLength: String(entry.review || '').trim().length },
        now,
      ),
    );
  }
  for (const list of (next.lists || []).slice(0, 100)) {
    if (
      !list ||
      typeof list.id !== 'string' ||
      !/^[\w-]{8,100}$/.test(list.id) ||
      !Array.isArray(list.films)
    )
      continue;
    const old = (previous.lists || []).find((item: any) => item.id === list.id);
    if (old && new Set(old.films).size >= 3) continue;
    const ids = [
      ...new Set<number>(
        list.films.map((id: any) => filmIdentity(next, id)).filter((id: any) => id !== null),
      ),
    ]
      .sort((a, b) => a - b)
      .slice(0, 50);
    if (ids.length < 3) continue;
    statements.push(
      await queueEvent(
        db,
        uid,
        character,
        'collection',
        list.id,
        'collection:' + (await digest(ids.join(','))),
        { filmIds: ids, name: String(list.name || 'Your collection').slice(0, 80) },
        now,
      ),
    );
  }
  return statements;
}
export async function queueReviewReward(
  db: Store,
  uid: string,
  character: string,
  film: string,
  body: string,
  now = Date.now(),
) {
  if (body.trim().length < 80) return;
  const key = await digest(
    film
      .normalize('NFKC')
      .toLocaleLowerCase('en')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim(),
  );
  return queueEvent(
    db,
    uid,
    character,
    'review',
    key,
    'review:' + key,
    { title: film.slice(0, 200), noteLength: body.trim().length },
    now,
  );
}
async function movieFacts(db: Store, env: Record<string, string | undefined>, id: number) {
  try {
    const hit = await db
      .prepare('SELECT payload,expires FROM preview_cache WHERE cache_key=?')
      .bind('reward-facts:' + id)
      .first();
    if (hit && Number(hit.expires) > Date.now()) return parse(hit.payload, null);
  } catch {}
  if (!env.TMDB_TOKEN) return null;
  try {
    const response = await fetch('https://api.themoviedb.org/3/movie/' + id, {
      headers: { Authorization: 'Bearer ' + env.TMDB_TOKEN },
      signal: AbortSignal.timeout(4500),
    });
    if (response.status === 404) return { invalid: true };
    if (!response.ok) return null;
    const movie = (await response.json()) as any;
    if (Number(movie.id) !== id) return { invalid: true };
    const facts = {
      tmdb: id,
      title: String(movie.title || 'Film').slice(0, 200),
      runtime: Number(movie.runtime) || 0,
      genres: (movie.genres || []).map((g: any) => g.id).filter(Number.isInteger),
    };
    try {
      await db
        .prepare(
          'INSERT INTO preview_cache(cache_key,payload,expires) VALUES(?,?,?) ON CONFLICT(cache_key) DO UPDATE SET payload=excluded.payload,expires=excluded.expires',
        )
        .bind('reward-facts:' + id, JSON.stringify(facts), Date.now() + 86400000)
        .run();
    } catch {}
    return facts;
  } catch {
    return null;
  }
}
export function missionCount(character: string, events: any[]) {
  const meta = events
    .filter((e) => e.status === 'earned')
    .map((e) => ({ ...parse(e.meta), kind: e.kind }));
  if (character === 'batman')
    return meta.filter(
      (m) =>
        m.kind === 'log' &&
        m.noteLength >= 80 &&
        m.genres?.some((id: number) => [9648, 53].includes(id)),
    ).length;
  if (character === 'spider-man')
    return meta.filter((m) => m.kind === 'review' && m.noteLength >= 80).length;
  if (character === 'darth-vader')
    return meta.filter((m) => m.kind === 'log' && m.runtime >= 140).length;
  if (character === 'iron-man')
    return meta.filter((m) => m.kind === 'collection' && m.filmIds?.length >= 3).length;
  if (character === 'harry-potter')
    return meta.filter(
      (m) => m.kind === 'log' && m.genres?.some((id: number) => [14, 12, 16].includes(id)),
    ).length;
  if (character === 'joker')
    return new Set(meta.filter((m) => m.kind === 'log' && m.genres?.length).map((m) => m.genres[0]))
      .size;
  return 0;
}
export async function settleRewards(
  db: Store,
  env: Record<string, string | undefined>,
  uid: string,
) {
  const pending = await rows(
    db,
    "SELECT * FROM reward_events WHERE user_id=? AND status='pending' ORDER BY created,id LIMIT 8",
    uid,
  );
  for (const event of pending) {
    let meta = parse(event.meta),
      valid = true;
    if (event.kind === 'log') {
      const facts = await movieFacts(db, env, Number(meta.tmdb));
      if (!facts) continue;
      valid = !facts.invalid;
      meta = { ...meta, ...facts };
    }
    if (event.kind === 'collection') {
      const facts = await Promise.all(
        (meta.filmIds || []).slice(0, 3).map((id: number) => movieFacts(db, env, id)),
      );
      if (facts.some((f) => !f)) continue;
      valid = facts.length === 3 && facts.every((f) => !f.invalid);
    }
    if (!valid) {
      await db
        .prepare(
          "UPDATE reward_events SET status='invalid' WHERE id=? AND user_id=? AND status='pending'",
        )
        .bind(event.id, uid)
        .run();
      continue;
    }
    const xp = actionXP(event.character, event.kind, meta, uid);
    await db
      .prepare(
        "UPDATE reward_events SET xp=MIN(?,MAX(0,200-(SELECT COALESCE(SUM(xp),0) FROM reward_events WHERE user_id=? AND kind!='mission' AND status='earned' AND created LIKE ?))),status='earned',meta=? WHERE id=? AND user_id=? AND status='pending'",
      )
      .bind(xp, uid, event.created.slice(0, 10) + '%', JSON.stringify(meta), event.id, uid)
      .run();
  }
  for (const character of CHARACTERS) {
    const events = await rows(
      db,
      "SELECT kind,status,meta FROM reward_events WHERE user_id=? AND character=? AND status='earned' AND kind!='mission' ORDER BY created DESC LIMIT 500",
      uid,
      character.id,
    );
    if (missionCount(character.id, events) < character.mission.goal) continue;
    await db
      .prepare(
        "INSERT OR IGNORE INTO reward_events(id,user_id,kind,character,entity_key,dedupe_key,xp,status,meta,created) VALUES(?,?,'mission',?,?,?,100,'earned',?,?)",
      )
      .bind(
        crypto.randomUUID(),
        uid,
        character.id,
        character.id,
        'mission:' + character.id,
        JSON.stringify({ title: character.mission.title, badge: character.mission.badge }),
        new Date().toISOString(),
      )
      .run();
  }
}
export async function progressFor(db: Store, uid: string, now = Date.now()) {
  const profile = await db
    .prepare('SELECT character,reward_theme FROM profiles WHERE id=?')
    .bind(uid)
    .first();
  const character = characterById(profile?.character) || CHARACTERS[0];
  const total = await db
    .prepare("SELECT COALESCE(SUM(xp),0) xp FROM reward_events WHERE user_id=? AND status='earned'")
    .bind(uid)
    .first();
  const today = await db
    .prepare(
      "SELECT COALESCE(SUM(xp),0) xp FROM reward_events WHERE user_id=? AND status='earned' AND kind!='mission' AND created LIKE ?",
    )
    .bind(uid, dayOf(now) + '%')
    .first();
  const pending = await db
    .prepare("SELECT COUNT(*) n FROM reward_events WHERE user_id=? AND status='pending'")
    .bind(uid)
    .first();
  const events = await rows(
    db,
    "SELECT kind,character,xp,status,meta,created FROM reward_events WHERE user_id=? AND status='earned' ORDER BY created DESC,id DESC LIMIT 500",
    uid,
  );
  const earnedBadges = await rows(
    db,
    "SELECT character,meta FROM reward_events WHERE user_id=? AND kind='mission' AND status='earned'",
    uid,
  );
  const vault = await characterVault(db, uid, character.id);
  const selectedTheme = allVaultRewards().find(
    (r) => r.id === profile?.reward_theme && r.kind === 'theme',
  );
  const themeClaim = selectedTheme
    ? await db
        .prepare('SELECT reward_id FROM character_rewards WHERE user_id=? AND reward_id=?')
        .bind(uid, selectedTheme.id)
        .first()
    : null;
  const xp = Number(total?.xp) || 0,
    level = Math.floor(xp / 150) + 1,
    badges = earnedBadges.map((e) => ({ character: e.character, ...parse(e.meta) })),
    completed = badges.some((b) => b.character === character.id);
  return {
    ...vault,
    development: await developmentFor(db, uid, character.id, vault),
    world: WORLDS[character.id].name,
    themeColor: themeClaim
      ? selectedTheme?.color
      : COSMETICS.find((c) => c.id === profile?.reward_theme && xp >= c.xp)?.color ||
        COSMETICS[0].color,
    xp,
    level,
    levelProgress: xp % 150,
    nextLevelAt: level * 150,
    todayXP: Number(today?.xp) || 0,
    dailyLimit: 200,
    pending: Number(pending?.n) || 0,
    character,
    mission: {
      ...character.mission,
      progress: completed
        ? character.mission.goal
        : Math.min(
            character.mission.goal,
            missionCount(
              character.id,
              events.filter((e) => e.character === character.id),
            ),
          ),
      completed,
    },
    badges,
    cosmetics: COSMETICS.map((c) => ({ ...c, unlocked: xp >= c.xp })),
    theme: themeClaim
      ? selectedTheme?.id
      : COSMETICS.find((c) => c.id === profile?.reward_theme && xp >= c.xp)?.id || 'mint',
    recent: events.slice(0, 10).map((e) => ({
      kind: e.kind,
      character: e.character,
      xp: e.xp,
      title: parse(e.meta).title || parse(e.meta).name || 'Collection',
      created: e.created,
    })),
  };
}
