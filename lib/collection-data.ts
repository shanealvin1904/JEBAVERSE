/** Shared trust boundary for stored, imported and newly saved private collections. */
export class CollectionError extends Error {}

type RecordValue = Record<string, unknown>;
const LIMIT = { films: 1500, diary: 5000, lists: 300, watch: 5000 };
const IMAGE =
  /^https:\/\/image\.tmdb\.org\/t\/p\/(?:original|[wh]\d{2,4})\/[\w.-]+\.(?:jpe?g|png|webp)$/i;
const IMAGE_PATH = /^\/[\w.-]+\.(?:jpe?g|png|webp)$/i;
const KEY = /^[\w-]{1,100}$/;
const record = (value: unknown): RecordValue =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as RecordValue) : {};
export const safeFilmImage = (value: unknown) =>
  typeof value === 'string' && IMAGE.test(value) ? value : '';
const imagePath = (value: unknown) =>
  typeof value === 'string' && IMAGE_PATH.test(value) ? value : '';

export function normalizeCollection(input: unknown, options: { strict?: boolean } = {}) {
  const strict = options.strict === true;
  const fail = (message: string) => {
    if (strict) throw new CollectionError(message);
  };
  const text = (value: unknown, limit: number, fallback = '') => {
    if (value === undefined || value === null) return fallback;
    if (typeof value !== 'string') {
      fail('Collection text must be a string.');
      return fallback;
    }
    if (value.length > limit) fail('Collection text is too long.');
    return value.slice(0, limit);
  };
  const integer = (value: unknown, maximum: number, fallback = 0) => {
    if (value === undefined || value === null || value === '') return fallback;
    if (!Number.isSafeInteger(value) || Number(value) < 0 || Number(value) > maximum) {
      fail('Collection numbers are invalid.');
      return fallback;
    }
    return Number(value);
  };
  const items = (value: unknown, limit: number, required = true): unknown[] => {
    if (!Array.isArray(value)) {
      if (required || value !== undefined) fail('Invalid collection.');
      return [];
    }
    if (value.length > limit) fail('Collection is too large.');
    return value.slice(0, limit);
  };
  const key = (value: unknown, fallback: string) => {
    if (typeof value === 'string' && KEY.test(value)) return value;
    if (!strict && Number.isSafeInteger(value) && Number(value) >= 0) return String(value);
    fail('Collection identifiers are invalid.');
    return fallback;
  };
  const filmId = (value: unknown) => integer(value, 100000, -1);
  const flag = (value: unknown) => {
    if (value !== undefined && typeof value !== 'boolean') fail('Collection flags are invalid.');
    return value === true;
  };
  const image = (value: unknown) => {
    const clean = safeFilmImage(value);
    if (value && !clean) fail('Collection images must be verified TMDB image URLs.');
    return clean;
  };
  const source = record(input);
  const watch = [
    ...new Set(
      items(source.watch, LIMIT.watch)
        .map(filmId)
        .filter((id) => id >= 0),
    ),
  ];
  const diaryKeys = new Set<string>();
  const diary = items(source.diary, LIMIT.diary)
    .map((value, index) => {
      const entry = record(value),
        id = key(entry.id, 'legacy-entry-' + index),
        film = filmId(entry.film);
      if (diaryKeys.has(id)) {
        fail('Duplicate diary entry.');
        return null;
      }
      diaryKeys.add(id);
      let rating = entry.rating === undefined ? 0 : Number(entry.rating);
      if (
        (!['number', 'string'].includes(typeof entry.rating) && entry.rating !== undefined) ||
        !Number.isFinite(rating) ||
        rating < 0 ||
        rating > 5 ||
        !Number.isInteger(rating * 2)
      ) {
        fail('Use a diary rating from 0 to 5 in half-star steps.');
        rating = 0;
      }
      let date = text(entry.date, 10);
      if (
        date &&
        (!/^\d{4}-\d{2}-\d{2}$/.test(date) ||
          Number.isNaN(Date.parse(date)) ||
          new Date(date).toISOString().slice(0, 10) !== date)
      ) {
        fail('Use a valid diary date.');
        date = '';
      }
      if (film < 0) return null;
      return {
        id,
        film,
        date,
        rating,
        review: text(entry.review, 5000),
        rewatch: flag(entry.rewatch),
        spoiler: flag(entry.spoiler),
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
  const listKeys = new Set<string>();
  const lists = items(source.lists, LIMIT.lists)
    .map((value, index) => {
      const list = record(value),
        id = key(list.id, 'legacy-list-' + index);
      if (listKeys.has(id)) {
        fail('Duplicate collection.');
        return null;
      }
      listKeys.add(id);
      return {
        id,
        name: text(list.name, 80, 'Untitled collection'),
        films: [
          ...new Set(
            items(list.films, LIMIT.watch)
              .map(filmId)
              .filter((id) => id >= 0),
          ),
        ],
      };
    })
    .filter((list): list is NonNullable<typeof list> => list !== null);
  const cacheKeys = new Set<number>();
  const filmCache = items(source.filmCache, LIMIT.films, false)
    .map((value) => {
      const film = record(value),
        id = integer(film.id, LIMIT.films + 12, -1),
        tmdb = integer(film.tmdb, 999999999);
      if (id < 12 || !tmdb || cacheKeys.has(id)) {
        fail('Cached film identifiers are invalid.');
        return null;
      }
      cacheKeys.add(id);
      const backdrop = imagePath(film.backdrop);
      if (film.backdrop && !backdrop) fail('Cached backdrop is invalid.');
      return {
        id,
        tmdb,
        title: text(film.title, 300, 'Unknown film'),
        year: typeof film.year === 'number' ? integer(film.year, 3000) : 'TBA',
        minutes: integer(film.minutes, 10000),
        director: text(film.director, 200),
        genre: text(film.genre, 80, 'Film'),
        mood: text(film.mood, 80, 'All films'),
        image: image(film.image),
        backdrop: backdrop || null,
        synopsis: text(film.synopsis, 10000),
        _originalImage: image(film._originalImage),
        _originalBackdrop: imagePath(film._originalBackdrop) || null,
      };
    })
    .filter((film): film is NonNullable<typeof film> => film !== null)
    .sort((a, b) => a.id - b.id);
  const hiddenRecommendations = [
    ...new Set(
      items(source.hiddenRecommendations, LIMIT.watch, false)
        .map((id) => integer(id, 999999999, -1))
        .filter((id) => id > 0),
    ),
  ];
  const recentSelections = [
    ...new Set(
      items(source.recentSelections, 30, false)
        .map((id) => integer(id, 999999999, -1))
        .filter((id) => id > 0),
    ),
  ];
  const genre = typeof source.discoveryGenre === 'string' ? source.discoveryGenre : '';
  const discoveryGenre = [
    '',
    '28',
    '12',
    '14',
    '16',
    '35',
    '18',
    '27',
    '878',
    '53',
    '10749',
    '9648',
  ].includes(genre)
    ? genre
    : '';
  const sceneFrames: Record<string, string> = {};
  const frames = Object.entries(record(source.sceneFrames));
  if (frames.length > 1500) fail('Too many saved movie frames.');
  for (const [id, path] of frames.slice(0, 1500)) {
    const clean = imagePath(path);
    if (/^[1-9]\d{0,8}$/.test(id) && clean) sceneFrames[id] = clean;
    else fail('Invalid saved movie frame.');
  }
  const watchRegion =
    typeof source.watchRegion === 'string' && /^[A-Z]{2}$/.test(source.watchRegion)
      ? source.watchRegion
      : 'IN';
  const sceneMotion = source.sceneMotion !== false;
  return {
    watch,
    diary,
    lists,
    filmCache,
    hiddenRecommendations,
    recentSelections,
    discoveryGenre,
    sceneFrames,
    watchRegion,
    sceneMotion,
  };
}
