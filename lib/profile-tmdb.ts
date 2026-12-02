import { socialMovie, artworkOptions, SocialError } from './social';
export type ProfileImageKind = 'avatar' | 'backdrop';
export type ProfileImageSource = 'movie' | 'person';
export const tmdbImagePath = (path: any): path is string =>
  typeof path === 'string' && /^\/[A-Za-z0-9_-]+\.(jpg|png|webp)$/.test(path);
export function profileImageId(raw: any) {
  if (!/^[1-9]\d{0,8}$/.test(String(raw ?? '')))
    throw new SocialError('Choose a valid movie or person.', 400);
  return Number(raw);
}
async function tmdbJSON(env: any, endpoint: string) {
  if (!env.TMDB_TOKEN) throw new SocialError('TMDB image search is temporarily unavailable.', 503);
  const r = await fetch('https://api.themoviedb.org/3/' + endpoint, {
    headers: { Authorization: 'Bearer ' + env.TMDB_TOKEN },
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok)
    throw new SocialError(
      r.status === 404
        ? 'This image collection could not be found.'
        : 'TMDB images are temporarily unavailable.',
      r.status === 404 ? 404 : 502,
    );
  return r.json() as Promise<any>;
}
async function profilePerson(db: any, env: any, id: number) {
  const key = 'profile-person:' + id,
    hit = await db
      .prepare('SELECT payload,expires FROM preview_cache WHERE cache_key=?')
      .bind(key)
      .first();
  let person: any;
  if (hit && Number(hit.expires) > Date.now())
    try {
      person = JSON.parse(hit.payload);
    } catch {}
  if (!person) {
    person = await tmdbJSON(env, 'person/' + id + '?append_to_response=images');
    if (person.id !== id || typeof person.name !== 'string' || person.adult)
      throw new SocialError('This person could not be found.', 404);
    await db
      .prepare(
        'INSERT INTO preview_cache(cache_key,payload,expires) VALUES(?,?,?) ON CONFLICT(cache_key) DO UPDATE SET payload=excluded.payload,expires=excluded.expires',
      )
      .bind(key, JSON.stringify(person), Date.now() + 86400000)
      .run();
  }
  if (person.id !== id || typeof person.name !== 'string' || person.adult)
    throw new SocialError('This person could not be found.', 404);
  return person;
}
export async function profileImageOptions(
  db: any,
  env: any,
  kind: ProfileImageKind,
  source: ProfileImageSource,
  id: number,
) {
  if (
    !['avatar', 'backdrop'].includes(kind) ||
    !['movie', 'person'].includes(source) ||
    (kind === 'backdrop' && source !== 'movie')
  )
    throw new SocialError('Choose a movie backdrop or a profile picture.', 400);
  profileImageId(id);
  if (source === 'movie') {
    const movie = await socialMovie(db, env, id);
    return {
      id,
      kind,
      source,
      title: movie.title,
      images: artworkOptions(movie, kind === 'avatar' ? 'poster' : 'backdrop'),
    };
  }
  const person = await profilePerson(db, env, id),
    seen = new Set<string>(),
    images: any[] = [];
  for (const image of [
    { file_path: person.profile_path, original: true },
    ...(Array.isArray(person.images?.profiles) ? person.images.profiles : []),
  ]) {
    if (!tmdbImagePath(image.file_path) || seen.has(image.file_path)) continue;
    seen.add(image.file_path);
    images.push({
      path: image.file_path,
      original: !!image.original,
      width: Number(image.width) || 0,
      height: Number(image.height) || 0,
    });
    if (images.length >= 80) break;
  }
  return { id, kind, source, title: person.name, images };
}
export async function searchProfileImages(env: any, kind: ProfileImageKind, raw: string) {
  const query = raw.trim();
  if (!['avatar', 'backdrop'].includes(kind) || query.length > 80)
    throw new SocialError('Search with up to 80 characters.', 400);
  if (query.length < 2) return { results: [] };
  const data = await tmdbJSON(
    env,
    'search/' +
      (kind === 'avatar' ? 'multi' : 'movie') +
      '?include_adult=false&query=' +
      encodeURIComponent(query),
  );
  const results = [];
  for (const row of Array.isArray(data.results) ? data.results : []) {
    const source = kind === 'backdrop' ? 'movie' : row.media_type;
    if (
      row.adult ||
      !['movie', 'person'].includes(source) ||
      !Number.isSafeInteger(row.id) ||
      row.id < 1 ||
      row.id >= 1e9
    )
      continue;
    const path =
        source === 'person'
          ? row.profile_path
          : kind === 'backdrop'
            ? row.backdrop_path || row.poster_path
            : row.poster_path,
      title = source === 'person' ? row.name : row.title;
    if (!tmdbImagePath(path) || typeof title !== 'string') continue;
    results.push({
      id: row.id,
      source,
      title: title.slice(0, 160),
      path,
      year: source === 'movie' ? String(row.release_date || '').slice(0, 4) : '',
    });
    if (results.length >= 18) break;
  }
  return { results };
}
