import {
  profileImageOptions,
  profileImageId,
  searchProfileImages,
  tmdbImagePath,
} from './profile-tmdb';
import { profileLook, validProfileLook } from './profile-look';
import { admitAuth, AccountError } from './account-auth';
import { readJSON, BodyError } from './request-body';
import { socialMovie, artworkOptions, SocialError } from './social';
const json = (data: any, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'private,no-store' } });
class ProfileError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
const CHARACTERS = ['batman', 'spider-man', 'darth-vader', 'iron-man', 'harry-potter', 'joker'];
export const PROFILE_ACCENTS = {
  mint: '#94fbe1',
  gold: '#e5c76d',
  violet: '#b9a0f5',
  rose: '#f0a5bd',
  ice: '#91cde7',
  ember: '#eeb28a',
};
const parse = (s: any) => {
  try {
    return JSON.parse(String(s));
  } catch {
    return {};
  }
};
export function cleanAppearance(raw: any) {
  const a = typeof raw === 'string' ? parse(raw) : raw || {};
  return {
    ...profileLook(a),
    tagline: typeof a.tagline === 'string' ? a.tagline.slice(0, 80) : '',
    accent: Object.hasOwn(PROFILE_ACCENTS, a.accent) ? a.accent : 'mint',
    layout: ['editorial', 'gallery'].includes(a.layout) ? a.layout : 'editorial',
    coverStyle: ['aurora', 'grid', 'noir'].includes(a.coverStyle) ? a.coverStyle : 'aurora',
    avatarType: ['upload', 'tmdb'].includes(a.avatarType) ? a.avatarType : 'character',
    avatarSource: a.avatarSource === 'person' ? 'person' : 'movie',
    avatarTmdbId:
      Number.isSafeInteger(a.avatarTmdbId) && a.avatarTmdbId > 0 && a.avatarTmdbId < 1e9
        ? a.avatarTmdbId
        : null,
    avatarPath: tmdbImagePath(a.avatarPath) ? a.avatarPath : null,
    avatarCharacter: CHARACTERS.includes(a.avatarCharacter) ? a.avatarCharacter : 'follow',
    backdropType: ['film', 'upload'].includes(a.backdropType) ? a.backdropType : 'gradient',
    backdropMovieId:
      Number.isSafeInteger(a.backdropMovieId) && a.backdropMovieId > 0 ? a.backdropMovieId : null,
    backdropPath:
      typeof a.backdropPath === 'string' && /^\/[\w-]+\.(jpg|png|webp)$/.test(a.backdropPath)
        ? a.backdropPath
        : null,
    favorites: Array.isArray(a.favorites)
      ? [
          ...new Set<number>(
            a.favorites.filter((id: any) => Number.isSafeInteger(id) && id > 0 && id < 1e9),
          ),
        ].slice(0, 4)
      : [],
  };
}
async function readBody(req: Request) {
  const url = new URL(req.url);
  if (req.headers.get('origin') !== url.origin)
    throw new ProfileError('Invalid request origin.', 403);
  if (req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json')
    throw new ProfileError('JSON required.', 415);
  return (await readJSON(req, 12000)).body;
}
async function mediaFor(db: any, uid: string) {
  return (
    (await db.prepare('SELECT id,kind FROM profile_media WHERE user_id=?').bind(uid).all())
      .results || []
  );
}
async function profileFor(db: any, uid: string) {
  const p = await db
    .prepare('SELECT id,name,bio,character,appearance FROM profiles WHERE id=?')
    .bind(uid)
    .first();
  if (!p) throw new ProfileError('Profile not found.', 404);
  return { ...p, appearance: cleanAppearance(p.appearance), media: await mediaFor(db, uid) };
}
async function bytes(req: Request, limit: number) {
  const len = req.headers.get('content-length');
  if (len && (!/^\d+$/.test(len) || Number(len) > limit))
    throw new ProfileError('Choose an image under 1.5 MB after resizing.', 413);
  const reader = req.body?.getReader();
  if (!reader) throw new ProfileError('Choose an image first.', 400);
  const parts: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > limit) {
        await reader.cancel();
        throw new ProfileError('Choose an image under 1.5 MB after resizing.', 413);
      }
      parts.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const result = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}
export function jpegDimensions(b: Uint8Array) {
  if (
    b.length < 24 ||
    b[0] !== 255 ||
    b[1] !== 216 ||
    b[b.length - 2] !== 255 ||
    b[b.length - 1] !== 217
  )
    throw new ProfileError('Use a valid JPEG image.', 400);
  let pos = 2,
    dimensions: { width: number; height: number } | null = null;
  while (pos + 4 < b.length) {
    if (b[pos++] !== 255) throw new ProfileError('This image could not be read.', 400);
    while (b[pos] === 255) pos++;
    const marker = b[pos++];
    if (marker === 217) break;
    if (marker === 1 || (marker >= 208 && marker <= 215)) continue;
    const size = (b[pos] << 8) | b[pos + 1];
    if (size < 2 || pos + size > b.length) break;
    if (marker === 218) {
      if (!dimensions || size < 6 || pos + size >= b.length - 2) break;
      return dimensions;
    }
    if ([192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207].includes(marker)) {
      const components = b[pos + 7];
      if (dimensions || components < 1 || components > 4 || size < 8 + components * 3) break;
      dimensions = {
        width: (b[pos + 5] << 8) | b[pos + 6],
        height: (b[pos + 3] << 8) | b[pos + 4],
      };
    }
    pos += size;
  }
  throw new ProfileError('This image could not be read.', 400);
}
export async function profileCustomization(
  req: Request,
  db: any,
  env: any,
  uid: string,
): Promise<Response | null> {
  const url = new URL(req.url),
    path = url.pathname.slice(5),
    known =
      [
        'profile-appearance',
        'profile-backdrop',
        'profile-media',
        'profile-media-remove',
        'profile-image-search',
        'profile-image-options',
        'profile-tmdb-image',
      ].includes(path) || path.startsWith('profile-media/');
  if (!known) return null;
  try {
    if (path.startsWith('profile-media/')) {
      if (req.method !== 'GET') return json({ error: 'Method not allowed.' }, 405);
      const id = path.slice(14);
      if (!/^[a-f0-9-]{36}$/.test(id)) throw new ProfileError('Image not found.', 404);
      const media = await db
        .prepare('SELECT object_key,mime,size FROM profile_media WHERE id=?')
        .bind(id)
        .first();
      if (!media || !env.BUCKET) throw new ProfileError('Image not found.', 404);
      const object = await env.BUCKET.get(media.object_key);
      if (!object) throw new ProfileError('Image not found.', 404);
      return new Response(object.body, {
        headers: {
          'Content-Type': 'image/jpeg',
          'Content-Length': String(media.size),
          'Cache-Control': 'private,max-age=3600',
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "default-src 'none'; sandbox",
          'Content-Disposition': 'inline',
        },
      });
    }
    if (path === 'profile-appearance' && req.method === 'GET')
      return json({ profile: await profileFor(db, uid), accents: PROFILE_ACCENTS });
    if (path === 'profile-image-search' || path === 'profile-image-options') {
      if (req.method !== 'GET') return json({ error: 'Method not allowed.' }, 405);
      const kind = url.searchParams.get('kind');
      if (kind !== 'avatar' && kind !== 'backdrop')
        throw new ProfileError('Choose a profile picture or backdrop.', 400);
      await admitAuth(db, 'profile-image-search', uid, 80, 600000);
      if (path === 'profile-image-search')
        return json(await searchProfileImages(env, kind, url.searchParams.get('q') || ''));
      const source = url.searchParams.get('source');
      if (source !== 'movie' && source !== 'person')
        throw new ProfileError('Choose a movie or person.', 400);
      return json(
        await profileImageOptions(
          db,
          env,
          kind,
          source,
          profileImageId(url.searchParams.get('id')),
        ),
      );
    }
    if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
    if (path === 'profile-media') {
      if (req.headers.get('origin') !== url.origin)
        throw new ProfileError('Invalid request origin.', 403);
      if (req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'image/jpeg')
        throw new ProfileError('Your browser must resize this photo as a JPEG first.', 415);
      const kind = url.searchParams.get('kind');
      if (!['avatar', 'backdrop'].includes(kind || ''))
        throw new ProfileError('Choose a profile picture or cover.', 400);
      await admitAuth(db, 'profile-uploads', uid, 12, 600000);
      if (!env.BUCKET)
        throw new ProfileError(
          'Photo storage is temporarily unavailable. Please try again shortly.',
          503,
        );
      const data = await bytes(req, 1500000),
        d = jpegDimensions(data);
      if (
        d.width < 64 ||
        d.height < 64 ||
        d.width > 2400 ||
        d.height > 1600 ||
        d.width * d.height > 3840000 ||
        (kind === 'avatar' && (d.width !== d.height || d.width > 1024)) ||
        (kind === 'backdrop' &&
          (d.width < 320 || d.width / d.height < 1.2 || d.width / d.height > 4))
      )
        throw new ProfileError('Resize this photo using the profile image editor.', 400);
      const id = crypto.randomUUID(),
        key = 'profiles/' + id + '.jpg',
        old = await db
          .prepare('SELECT object_key FROM profile_media WHERE user_id=? AND kind=?')
          .bind(uid, kind)
          .first();
      await env.BUCKET.put(key, data, { httpMetadata: { contentType: 'image/jpeg' } });
      try {
        await db.batch([
          db
            .prepare(
              'INSERT INTO profile_media(id,user_id,kind,object_key,mime,size,created) VALUES(?,?,?,?,?,?,?) ON CONFLICT(user_id,kind) DO UPDATE SET id=excluded.id,object_key=excluded.object_key,mime=excluded.mime,size=excluded.size,created=excluded.created',
            )
            .bind(id, uid, kind, key, 'image/jpeg', data.length, new Date().toISOString()),
          db
            .prepare("UPDATE profiles SET appearance=json_set(appearance,?,'upload') WHERE id=?")
            .bind(kind === 'avatar' ? '$.avatarType' : '$.backdropType', uid),
        ]);
      } catch (error) {
        await env.BUCKET.delete(key);
        throw error;
      }
      if (old?.object_key)
        try {
          await env.BUCKET.delete(old.object_key);
        } catch {}
      return json({ ok: true, id, kind, profile: await profileFor(db, uid) });
    }
    const body = await readBody(req);
    await admitAuth(db, 'profile-design', uid, 40, 600000);
    if (path === 'profile-tmdb-image') {
      const kind = body.kind,
        source = body.source;
      if (
        !['avatar', 'backdrop'].includes(kind) ||
        !['movie', 'person'].includes(source) ||
        !tmdbImagePath(body.path)
      )
        throw new ProfileError('Choose an available TMDB image.', 400);
      const id = profileImageId(body.id),
        options = await profileImageOptions(db, env, kind, source, id);
      if (!options.images.some((image) => image.path === body.path))
        throw new ProfileError('This image does not belong to the chosen movie or person.', 400);
      if (kind === 'avatar')
        await db
          .prepare(
            "UPDATE profiles SET appearance=json_set(appearance,'$.avatarType','tmdb','$.avatarSource',?,'$.avatarTmdbId',?,'$.avatarPath',?) WHERE id=?",
          )
          .bind(source, id, body.path, uid)
          .run();
      else
        await db
          .prepare(
            "UPDATE profiles SET appearance=json_set(appearance,'$.backdropType','film','$.backdropMovieId',?,'$.backdropPath',?) WHERE id=?",
          )
          .bind(id, body.path, uid)
          .run();
      return json({ ok: true, profile: await profileFor(db, uid) });
    }
    if (path === 'profile-media-remove') {
      const kind = body.kind;
      if (!['avatar', 'backdrop'].includes(kind))
        throw new ProfileError('Choose a profile picture or cover.', 400);
      const old = await db
        .prepare('SELECT object_key FROM profile_media WHERE user_id=? AND kind=?')
        .bind(uid, kind)
        .first();
      await db.batch([
        db.prepare('DELETE FROM profile_media WHERE user_id=? AND kind=?').bind(uid, kind),
        db
          .prepare('UPDATE profiles SET appearance=json_set(appearance,?,?) WHERE id=?')
          .bind(
            kind === 'avatar' ? '$.avatarType' : '$.backdropType',
            kind === 'avatar' ? 'character' : 'gradient',
            uid,
          ),
      ]);
      if (old?.object_key && env.BUCKET)
        try {
          await env.BUCKET.delete(old.object_key);
        } catch {}
      return json({ ok: true, profile: await profileFor(db, uid) });
    }
    if (path === 'profile-backdrop') {
      const id = body.movieId;
      if (!Number.isSafeInteger(id) || id < 1 || id >= 1e9 || typeof body.path !== 'string')
        throw new ProfileError('Choose a film backdrop.', 400);
      const movie = await socialMovie(db, env, id);
      if (!artworkOptions(movie, 'backdrop').some((i) => i.path === body.path))
        throw new ProfileError('This image does not belong to that film.', 400);
      await db
        .prepare(
          "UPDATE profiles SET appearance=json_set(appearance,'$.backdropType','film','$.backdropMovieId',?,'$.backdropPath',?) WHERE id=?",
        )
        .bind(id, body.path, uid)
        .run();
      return json({ ok: true, profile: await profileFor(db, uid) });
    }
    const name = typeof body.name === 'string' ? body.name.trim() : '',
      bio = typeof body.bio === 'string' ? body.bio.trim() : '',
      a = body.appearance;
    if (
      !name ||
      name.length > 40 ||
      bio.length > 240 ||
      !a ||
      typeof a !== 'object' ||
      Array.isArray(a) ||
      typeof a.tagline !== 'string' ||
      a.tagline.length > 80 ||
      !Object.hasOwn(PROFILE_ACCENTS, a.accent) ||
      !['editorial', 'gallery'].includes(a.layout) ||
      !['aurora', 'grid', 'noir'].includes(a.coverStyle) ||
      !['character', 'upload', 'tmdb'].includes(a.avatarType) ||
      !['follow', ...CHARACTERS].includes(a.avatarCharacter) ||
      !['gradient', 'film', 'upload'].includes(a.backdropType) ||
      !Array.isArray(a.favorites) ||
      a.favorites.length > 4 ||
      a.favorites.some((id: any) => !Number.isSafeInteger(id) || id < 1 || id >= 1e9) ||
      new Set(a.favorites).size !== a.favorites.length
    )
      throw new ProfileError('Check your profile name, bio and appearance choices.', 400);
    if (!validProfileLook(a))
      throw new ProfileError('Choose a valid typography, avatar or cover setting.', 400);
    const media = await mediaFor(db, uid);
    if (
      (a.avatarType === 'upload' && !media.some((m: any) => m.kind === 'avatar')) ||
      (a.backdropType === 'upload' && !media.some((m: any) => m.kind === 'backdrop'))
    )
      throw new ProfileError('Upload your own profile image first.', 409);
    const clean = cleanAppearance(a);
    if (clean.avatarType === 'tmdb') {
      if (!['movie', 'person'].includes(a.avatarSource) || !clean.avatarTmdbId || !clean.avatarPath)
        throw new ProfileError('Choose a TMDB profile picture first.', 400);
      const options = await profileImageOptions(
        db,
        env,
        'avatar',
        clean.avatarSource === 'person' ? 'person' : 'movie',
        clean.avatarTmdbId,
      );
      if (!options.images.some((image) => image.path === clean.avatarPath))
        throw new ProfileError(
          'This profile picture does not belong to the chosen movie or person.',
          400,
        );
    }
    if (clean.backdropType === 'film') {
      if (!clean.backdropMovieId || !clean.backdropPath)
        throw new ProfileError('Choose a film cover first.', 400);
      const m = await socialMovie(db, env, clean.backdropMovieId);
      if (!artworkOptions(m, 'backdrop').some((i) => i.path === clean.backdropPath))
        throw new ProfileError('This cover does not belong to that film.', 400);
    }
    await Promise.all(clean.favorites.map((id) => socialMovie(db, env, id)));
    await db
      .prepare('UPDATE profiles SET name=?,bio=?,appearance=? WHERE id=?')
      .bind(name, bio, JSON.stringify(clean), uid)
      .run();
    return json({ ok: true, profile: await profileFor(db, uid) });
  } catch (error) {
    if (
      error instanceof ProfileError ||
      error instanceof SocialError ||
      error instanceof AccountError ||
      error instanceof BodyError
    )
      return json({ error: error.message }, error.status);
    console.error(
      'Profile customization failed',
      error instanceof Error ? error.message : 'Unknown error',
    );
    return json({ error: 'Your profile could not be saved. Please try again.' }, 503);
  }
}
