import { admitAuth, AccountError } from './account-auth';
import { emblems } from './collectible-art';
const json = (data: any, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
class PremiumError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
const xml = (s: any) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!,
  );
const parse = (s: string) => {
  try {
    return JSON.parse(s);
  } catch {
    return {};
  }
};
async function tmdb(db: any, env: any, path: string) {
  const key = 'earned-film:' + path,
    hit = await db
      .prepare('SELECT payload,expires FROM preview_cache WHERE cache_key=?')
      .bind(key)
      .first();
  if (hit && Number(hit.expires) > Date.now()) return parse(hit.payload);
  if (!env.TMDB_TOKEN)
    throw new PremiumError(
      'Film discovery is temporarily unavailable. Your unlock stays saved.',
      503,
    );

  const r = await fetch('https://api.themoviedb.org/3/' + path, {
    headers: { Authorization: 'Bearer ' + env.TMDB_TOKEN },
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok)
    throw new PremiumError('The film service is temporarily unavailable. Try again shortly.', 502);
  const data = await r.json();
  await db
    .prepare(
      'INSERT INTO preview_cache(cache_key,payload,expires) VALUES(?,?,?) ON CONFLICT(cache_key) DO UPDATE SET payload=excluded.payload,expires=excluded.expires',
    )
    .bind(key, JSON.stringify(data), Date.now() + 6 * 3600000)
    .run();
  return data;
}
function film(movie: any) {
  const poster =
    typeof movie.poster_path === 'string' &&
    /^\/[A-Za-z0-9_-]+\.(jpg|png|webp)$/.test(movie.poster_path)
      ? movie.poster_path
      : null;
  return {
    id: Number(movie.id),
    title: String(movie.title || 'Film').slice(0, 200),
    overview: String(movie.overview || '').slice(0, 1500),
    release_date: String(movie.release_date || ''),
    poster_path: poster,
    vote_average: Number(movie.vote_average) || 0,
    runtime: Number(movie.runtime) || 0,
    genres: Array.isArray(movie.genres) ? movie.genres : [],
    genre_ids: Array.isArray(movie.genre_ids) ? movie.genre_ids.filter(Number.isInteger) : [],
    adult: !!movie.adult,
  };
}
export function diaryInsights(collection: any) {
  const diary = Array.isArray(collection?.diary) ? collection.diary : [],
    cache = Array.isArray(collection?.filmCache) ? collection.filmCache : [];
  // These describe the user's own saved diary; they do not award XP or establish eligibility.
  const curated = [
    { genre: 'Sci-Fi', year: 2017, minutes: 164 },
    { genre: 'Sci-Fi', year: 2024, minutes: 167 },
    { genre: 'Sci-Fi', year: 2014, minutes: 169 },
    { genre: 'Adventure', year: 2022, minutes: 140 },
    { genre: 'Thriller', year: 2022, minutes: 177 },
    { genre: 'Animation', year: 2023, minutes: 140 },
    { genre: 'Animation', year: 2001, minutes: 125 },
    { genre: 'Thriller', year: 2019, minutes: 132 },
    { genre: 'Comedy', year: 2014, minutes: 100 },
    { genre: 'Drama', year: 2014, minutes: 107 },
    { genre: 'Sci-Fi', year: 2016, minutes: 116 },
    { genre: 'Action', year: 2015, minutes: 120 },
  ];
  const genres: Record<string, number> = Object.create(null),
    decades: Record<string, number> = Object.create(null);
  let minutes = 0,
    totalRating = 0,
    ratings = 0;
  for (const entry of diary.slice(0, 10000)) {
    if (!entry || !Number.isInteger(entry.film)) continue;
    const f =
      entry.film < 12 && entry.film >= 0
        ? curated[entry.film]
        : cache.find((f: any) => f?.id === entry.film);
    if (f) {
      const genre = String(f.genre || 'Film').slice(0, 40);
      genres[genre] = (genres[genre] || 0) + 1;
      const year = Number(f.year),
        runtime = Number(f.minutes);
      if (year >= 1900 && year <= 2100) {
        const decade = Math.floor(year / 10) * 10 + 's';
        decades[decade] = (decades[decade] || 0) + 1;
      }
      if (runtime > 0 && runtime <= 600) minutes += runtime;
    }
    const rating = Number(entry.rating);
    if (rating >= 0.5 && rating <= 5) {
      totalRating += rating;
      ratings++;
    }
  }
  const ranked = (items: Record<string, number>) =>
    Object.entries(items)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, count]) => ({ name, count }));
  return {
    entries: diary.length,
    uniqueFilms: new Set(
      diary.filter((e: any) => Number.isInteger(e?.film)).map((e: any) => e.film),
    ).size,
    totalMinutes: minutes,
    averageRating: ratings ? Math.round((totalRating / ratings) * 100) / 100 : null,
    genres: ranked(genres),
    decades: ranked(decades),
    note: 'Based on the films and ratings saved in your own diary. Rewatches count toward viewing time.',
  };
}
export function passportSVG(progress: any, name: string, uid: string) {
  const d = progress.development,
    c = progress.character;
  let serial = 0;
  for (const ch of uid + ':' + c.id) serial = (Math.imul(serial, 31) + ch.charCodeAt(0)) >>> 0;
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 1200" width="900" height="1200"><defs><radialGradient id="glow"><stop stop-color="' +
    c.color +
    '" stop-opacity=".22"/><stop offset="1" stop-color="#080f1c"/></radialGradient></defs><rect width="900" height="1200" fill="#080f1c"/><rect x="32" y="32" width="836" height="1136" rx="24" fill="url(#glow)" stroke="' +
    c.color +
    '" stroke-opacity=".5"/><g font-family="Arial,sans-serif"><text x="75" y="100" fill="' +
    c.color +
    '" font-size="15" letter-spacing="5">JEBAVERSE / CHARACTER PASSPORT</text><text x="75" y="150" fill="#f1f7ee" font-size="32">' +
    xml(name) +
    '</text><text x="75" y="186" fill="#94b5be" font-size="15">' +
    xml(c.name) +
    ' · ' +
    xml(d.arc.title) +
    '</text><g transform="translate(450 410) scale(.85)" color="' +
    c.color +
    '" fill="' +
    c.color +
    '">' +
    emblems[c.id] +
    '</g><text x="75" y="650" fill="' +
    c.color +
    '" font-size="13" letter-spacing="4">RANK ' +
    d.rank +
    ' / 5</text><text x="75" y="700" fill="#eff4ef" font-size="37">' +
    xml(d.rankName) +
    '</text><text x="75" y="745" fill="#a1bfca" font-size="16">' +
    progress.characterXP +
    ' character XP · ' +
    progress.closedChapters +
    ' finished chapters</text>' +
    d.traits
      .map(
        (t: any, i: number) =>
          '<text x="75" y="' +
          (810 + i * 74) +
          '" fill="#b9d3d6" font-size="14">' +
          xml(t.name) +
          ' · ' +
          t.value +
          ' / 100</text><rect x="75" y="' +
          (830 + i * 74) +
          '" width="750" height="5" rx="2" fill="#29404c"/><rect x="75" y="' +
          (830 + i * 74) +
          '" width="' +
          7.5 * t.value +
          '" height="5" rx="2" fill="' +
          c.color +
          '"/>',
      )
      .join('') +
    '<text x="75" y="1085" fill="' +
    c.color +
    '" font-size="12">PERSONAL EDITION ' +
    serial.toString(16).toUpperCase().padStart(8, '0') +
    ' · EARNED THROUGH YOUR STORY</text><text x="75" y="1125" fill="#718c9a" font-size="10">ORIGINAL FAN ART · YOUR PERSONAL CHARACTER EDITION</text></g></svg>'
  );
}
export async function characterPremium(
  req: Request,
  db: any,
  env: any,
  uid: string,
  progress: any,
) {
  try {
    const url = new URL(req.url),
      feature = url.searchParams.get('feature') || '',
      perk = progress.development.features.find((f: any) => f.id === feature);
    if (!perk) return json({ error: 'Choose an earned feature.' }, 400);
    if (!perk.unlocked)
      return json(
        {
          error:
            'Finish ' +
            perk.requiredChapters +
            (perk.requiredChapters === 1 ? ' chapter' : ' chapters') +
            ' and earn ' +
            perk.requiredXP +
            ' XP as ' +
            progress.character.name +
            ' to unlock ' +
            perk.name +
            '.',
          locked: true,
          requiredRank: perk.stage,
        },
        403,
      );
    await admitAuth(db, 'earned-features', uid, 30, 600000);
    if (feature === 'passport') {
      const owner = await db.prepare('SELECT name FROM profiles WHERE id=?').bind(uid).first();
      return new Response(passportSVG(progress, String(owner?.name || 'Film explorer'), uid), {
        headers: {
          'Content-Type': 'image/svg+xml;charset=utf-8',
          'Cache-Control': 'private,no-store',
          'Content-Security-Policy': "default-src 'none'; sandbox",
          'Content-Disposition':
            (url.searchParams.has('download') ? 'attachment' : 'inline') +
            '; filename="jebaverse-' +
            progress.character.id +
            '-passport.svg"',
        },
      });
    }
    if (feature === 'insights') {
      const profile = await db
        .prepare('SELECT collection FROM profiles WHERE id=?')
        .bind(uid)
        .first();
      return json({
        feature,
        character: progress.character.name,
        rank: progress.development.rankName,
        ...diaryInsights(parse(String(profile?.collection || '{}'))),
      });
    }
    const allowedGenres = progress.character.preferredGenres.map(Number);
    let genre = Number(url.searchParams.get('genre') || allowedGenres[0]);
    if (!allowedGenres.includes(genre))
      return json({ error: 'Choose one of your character’s genres.' }, 400);
    if (feature === 'filters') {
      const decade = url.searchParams.get('decade') || 'all',
        min = Number(url.searchParams.get('min') || 45),
        max = Number(url.searchParams.get('max') || 240),
        rating = Number(url.searchParams.get('rating') || 7);
      if (
        !Number.isInteger(min) ||
        !Number.isInteger(max) ||
        min < 30 ||
        max > 400 ||
        min > max ||
        !Number.isFinite(rating) ||
        rating < 0 ||
        rating > 10 ||
        !(decade === 'all' || /^(19[0-9]0|20[0-2]0)$/.test(decade))
      )
        return json({ error: 'Choose a valid decade, runtime range and rating.' }, 400);
      const q = new URLSearchParams({
        include_adult: 'false',
        sort_by: 'vote_average.desc',
        'vote_count.gte': '200',
        with_genres: String(genre),
        'with_runtime.gte': String(min),
        'with_runtime.lte': String(max),
        'vote_average.gte': String(rating),
      });
      if (decade !== 'all') {
        q.set('primary_release_date.gte', decade + '-01-01');
        q.set('primary_release_date.lte', String(Number(decade) + 9) + '-12-31');
      }
      const data = await tmdb(db, env, 'discover/movie?' + q);
      return json({
        feature,
        results: (data.results || [])
          .filter((m: any) => !m.adult && Number.isSafeInteger(m.id) && m.id > 0)
          .slice(0, 20)
          .map(film),
      });
    }
    const alternate = progress.development.choices[1] > progress.development.choices[0];
    genre = allowedGenres[alternate && allowedGenres.length > 1 ? 1 : 0];
    const q = new URLSearchParams({
        include_adult: 'false',
        sort_by: 'popularity.desc',
        'vote_count.gte': '200',
        with_genres: String(genre),
      }),
      data = await tmdb(db, env, 'discover/movie?' + q);
    const candidates = (data.results || []).filter(
      (m: any) => !m.adult && Number.isSafeInteger(m.id),
    );
    if (candidates.length < 2)
      throw new PremiumError('There are not enough films for a double bill right now.', 503);
    const variation = Number(url.searchParams.get('variation') || 0);
    if (!Number.isInteger(variation) || variation < 0 || variation > 1000)
      return json({ error: 'Invalid programme request.' }, 400);
    let seed = 0;
    for (const ch of uid + progress.character.id + new Date().toISOString().slice(0, 10))
      seed = (Math.imul(seed, 31) + ch.charCodeAt(0)) >>> 0;
    const index = (seed + variation * 2) % candidates.length,
      chosen = [
        candidates[index],
        candidates[(index + Math.max(1, Math.floor(candidates.length / 2))) % candidates.length],
      ];
    const movies = await Promise.all(
      chosen.map(async (m: any) => {
        const result = await tmdb(db, env, 'movie/' + m.id);
        if (Number(result.id) !== m.id)
          throw new PremiumError('Film details are temporarily unavailable.', 503);
        return result;
      }),
    );
    const results = movies.filter((m) => !m.adult).map(film);
    if (results.length !== 2 || results[0].id === results[1].id)
      throw new PremiumError('Please try another double bill.', 503);
    return json({
      feature,
      title:
        progress.character.name + ' · ' + progress.development.paths[alternate ? 1 : 0] + ' Cut',
      why: 'Inspired by your ' + progress.character.name + ' path and the choices you have saved.',
      results,
      totalMinutes: results.reduce((n: number, m: any) => n + m.runtime, 0),
    });
  } catch (error) {
    if (error instanceof PremiumError || error instanceof AccountError)
      return json({ error: error.message }, error.status);
    return json(
      { error: 'Your earned feature is temporarily unavailable. Your unlock is safe.' },
      503,
    );
  }
}
