import { admitAuth, AccountError } from './account-auth';
import { readJSON, BodyError } from './request-body';
import { queueReviewReward, progressFor } from './rewards';

const json = (data: any, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'private,no-store' } });
export class SocialError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
const movieId = (value: any) => {
  const s = String(value ?? '');
  if (!/^[1-9]\d{0,8}$/.test(s)) throw new SocialError('Choose a valid film.', 400);
  return Number(s);
};
const imagePath = (p: any): p is string =>
  typeof p === 'string' && /^\/[A-Za-z0-9_-]+\.(jpg|png|webp)$/.test(p);
const parse = (s: any) => {
  try {
    return JSON.parse(String(s));
  } catch {
    return {};
  }
};

// Only verified catalogue metadata is cached. Account artwork remains in its own private table.
export async function socialMovie(db: any, env: any, id: number) {
  const key = 'social-film:' + id,
    hit = await db
      .prepare('SELECT payload,expires FROM preview_cache WHERE cache_key=?')
      .bind(key)
      .first();
  let m: any;
  if (hit && Number(hit.expires) > Date.now()) m = parse(hit.payload);
  else {
    if (!env.TMDB_TOKEN)
      throw new SocialError(
        'Film details are temporarily unavailable. Please try again shortly.',
        503,
      );
    const r = await fetch(
      'https://api.themoviedb.org/3/movie/' + id + '?append_to_response=images',
      {
        headers: { Authorization: 'Bearer ' + env.TMDB_TOKEN },
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!r.ok)
      throw new SocialError(
        r.status === 404
          ? 'This film could not be found.'
          : 'Film details are temporarily unavailable.',
        r.status === 404 ? 404 : 502,
      );
    m = await r.json();
    if (m.id !== id || !m.title || m.adult) throw new SocialError('This film is unavailable.', 404);
    await db
      .prepare(
        'INSERT INTO preview_cache(cache_key,payload,expires) VALUES(?,?,?) ON CONFLICT(cache_key) DO UPDATE SET payload=excluded.payload,expires=excluded.expires',
      )
      .bind(key, JSON.stringify(m), Date.now() + 86400000)
      .run();
  }
  if (m.id !== id || typeof m.title !== 'string' || m.adult)
    throw new SocialError('This film is unavailable.', 404);
  return m;
}
export function artworkOptions(m: any, kind: 'poster' | 'backdrop') {
  const base = kind === 'poster' ? m.poster_path : m.backdrop_path,
    rows = (m.images?.[kind === 'poster' ? 'posters' : 'backdrops'] || [])
      .filter((i: any) => imagePath(i?.file_path))
      .sort((a: any, b: any) => Number(b.vote_average || 0) - Number(a.vote_average || 0));
  const seen = new Set<string>(),
    result: any[] = [];
  if (imagePath(base)) {
    seen.add(base);
    result.push({ path: base, width: 0, height: 0, language: null, original: true });
  }
  for (const i of rows) {
    if (seen.has(i.file_path)) continue;
    seen.add(i.file_path);
    result.push({
      path: i.file_path,
      width: Number(i.width) || 0,
      height: Number(i.height) || 0,
      language: typeof i.iso_639_1 === 'string' ? i.iso_639_1 : null,
      original: false,
    });
    if (result.length >= 120) break;
  }
  return result;
}
export function artworkUnlocks(p: any) {
  return {
    poster: { unlocked: p.development.rank >= 2, rank: 2, xp: 40, chapters: 1 },
    backdrop: { unlocked: p.development.rank >= 3, rank: 3, xp: 150, chapters: 3 },
  };
}
const selectReviews = `SELECT p.*,u.name,u.character,u.appearance AS author_appearance,(SELECT id FROM profile_media pm WHERE pm.user_id=u.id AND pm.kind=\'avatar\') avatar_media_id,(SELECT COUNT(*) FROM likes l WHERE l.post_id=p.id) likes,(SELECT COUNT(*) FROM comments c WHERE c.post_id=p.id) comments,EXISTS(SELECT 1 FROM likes l WHERE l.post_id=p.id AND l.user_id=?) liked,EXISTS(SELECT 1 FROM follows f WHERE f.follower_id=? AND f.followed_id=p.user_id) following,EXISTS(SELECT 1 FROM review_saves rs WHERE rs.post_id=p.id AND rs.user_id=?) saved FROM posts p JOIN profiles u ON u.id=p.user_id`;
async function reviews(db: any, uid: string, url: URL, author?: string) {
  const sort = url.searchParams.get('sort') || 'recent',
    scope = url.searchParams.get('scope') || 'all',
    page = Number(url.searchParams.get('page') || 0);
  if (
    !['recent', 'popular'].includes(sort) ||
    !['all', 'following', 'mine', 'saved'].includes(scope) ||
    !Number.isInteger(page) ||
    page < 0 ||
    page > 10000
  )
    throw new SocialError('Choose a valid review filter.', 400);
  const clauses: string[] = [],
    args: any[] = [uid, uid, uid];
  if (url.searchParams.has('movie')) {
    clauses.push('p.movie_id=?');
    args.push(movieId(url.searchParams.get('movie')));
  }
  if (author) {
    clauses.push('p.user_id=?');
    args.push(author);
  }
  if (scope === 'following') {
    clauses.push(
      'EXISTS(SELECT 1 FROM follows f WHERE f.follower_id=? AND f.followed_id=p.user_id)',
    );
    args.push(uid);
  }
  if (scope === 'mine') {
    clauses.push('p.user_id=?');
    args.push(uid);
  }
  if (scope === 'saved') {
    clauses.push('EXISTS(SELECT 1 FROM review_saves rs WHERE rs.post_id=p.id AND rs.user_id=?)');
    args.push(uid);
  }
  args.push(21, page * 20);
  const rows =
    (
      await db
        .prepare(
          selectReviews +
            (clauses.length ? ' WHERE ' + clauses.join(' AND ') : '') +
            ' ORDER BY ' +
            (sort === 'popular' ? 'likes DESC,' : '') +
            'p.created DESC,p.id DESC LIMIT ? OFFSET ?',
        )
        .bind(...args)
        .all()
    ).results || [];
  return { posts: rows.slice(0, 20), hasMore: rows.length > 20, page };
}
async function bodyJSON(req: Request, url: URL) {
  if (req.headers.get('origin') !== url.origin)
    throw new SocialError('Invalid request origin.', 403);
  if (req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json')
    throw new SocialError('JSON required.', 415);
  return (await readJSON(req, 16000)).body;
}
export async function socialRequest(
  req: Request,
  db: any,
  env: any,
  uid: string,
  character: string,
  progress: () => Promise<any>,
): Promise<Response | null> {
  const url = new URL(req.url),
    path = url.pathname.slice(5),
    known =
      path === 'reviews' ||
      path === 'follow' ||
      path === 'my-artwork' ||
      path === 'artwork' ||
      path === 'review-artwork' ||
      path === 'review-save' ||
      path.startsWith('review/') ||
      path.startsWith('film-social/') ||
      path.startsWith('members/') ||
      path.startsWith('artwork-options/');
  if (!known) return null;
  try {
    const get =
      ['reviews', 'my-artwork'].includes(path) ||
      /^(review|film-social|members|artwork-options)\//.test(path);
    if (req.method !== (get ? 'GET' : 'POST') && !(path === 'reviews' && req.method === 'POST'))
      return json({ error: 'Method not allowed.' }, 405);
    if (req.method === 'GET') {
      if (path === 'reviews') {
        const data = await reviews(db, uid, url),
          count = await db
            .prepare(
              'SELECT COUNT(*) n FROM review_saves rs JOIN posts p ON p.id=rs.post_id WHERE rs.user_id=?',
            )
            .bind(uid)
            .first();
        return json({ ...data, savedCount: Number(count?.n || 0) });
      }
      if (path.startsWith('review/')) {
        const id = path.slice(7);
        if (!/^[\w-]{1,100}$/.test(id)) throw new SocialError('Review not found.', 404);
        const review = await db
          .prepare(selectReviews + ' WHERE p.id=?')
          .bind(uid, uid, uid, id)
          .first();
        if (!review) throw new SocialError('Review not found.', 404);
        const unlocks = artworkUnlocks(await progressFor(db, uid));
        return json({ review, unlocks, canCustomize: review.user_id === uid && !!review.movie_id });
      }
      if (path === 'my-artwork')
        return json({
          artwork:
            (
              await db
                .prepare(
                  'SELECT movie_id,poster_path,backdrop_path FROM film_art_preferences WHERE user_id=?',
                )
                .bind(uid)
                .all()
            ).results || [],
        });
      if (path.startsWith('film-social/')) {
        const id = movieId(path.slice(12)),
          histogram =
            (
              await db
                .prepare(
                  'SELECT rating,COUNT(*) n FROM posts WHERE movie_id=? GROUP BY rating ORDER BY rating',
                )
                .bind(id)
                .all()
            ).results || [],
          count = histogram.reduce((n: number, r: any) => n + Number(r.n), 0),
          total = histogram.reduce((n: number, r: any) => n + Number(r.rating) * Number(r.n), 0);
        const ownReview = await db
          .prepare('SELECT * FROM posts WHERE movie_id=? AND user_id=?')
          .bind(id, uid)
          .first();
        url.searchParams.set('movie', String(id));
        return json({
          count,
          average: count ? Math.round((total / count) * 10) / 20 : null,
          histogram,
          ownReview,
          ...(await reviews(db, uid, url)),
        });
      }
      if (path.startsWith('members/')) {
        const id = path.slice(8);
        if (!/^[\w-]{1,100}$/.test(id)) throw new SocialError('Member not found.', 404);
        const member = await db
          .prepare(
            "SELECT id,name,bio,character,created_at,appearance,(SELECT id FROM profile_media pm WHERE pm.user_id=profiles.id AND pm.kind='avatar') avatar_media_id,(SELECT id FROM profile_media pm WHERE pm.user_id=profiles.id AND pm.kind='backdrop') backdrop_media_id FROM profiles WHERE id=? AND onboarded=1",
          )
          .bind(id)
          .first();
        if (!member) throw new SocialError('Member not found.', 404);
        const counts = await db
          .prepare(
            'SELECT (SELECT COUNT(*) FROM follows WHERE followed_id=?) followers,(SELECT COUNT(*) FROM follows WHERE follower_id=?) following,(SELECT COUNT(*) FROM posts WHERE user_id=?) reviews,EXISTS(SELECT 1 FROM follows WHERE follower_id=? AND followed_id=?) isFollowing',
          )
          .bind(id, id, id, uid, id)
          .first();
        return json({ member, counts, ...(await reviews(db, uid, url, id)) });
      }
      const id = movieId(path.slice(16));
      await admitAuth(db, 'art-options', uid, 60, 600000);
      const m = await socialMovie(db, env, id),
        p = await progressFor(db, uid),
        current = await db
          .prepare(
            'SELECT poster_path,backdrop_path FROM film_art_preferences WHERE user_id=? AND movie_id=?',
          )
          .bind(uid, id)
          .first();
      return json({
        movieId: id,
        title: m.title,
        posters: artworkOptions(m, 'poster'),
        backdrops: artworkOptions(m, 'backdrop'),
        current: current || {},
        unlocks: artworkUnlocks(p),
      });
    }
    const body = await bodyJSON(req, url);
    await admitAuth(db, 'social-' + path, uid, path === 'reviews' ? 25 : 80, 600000);
    if (path === 'reviews') {
      const id = movieId(body.movieId),
        text = typeof body.body === 'string' ? body.body.trim() : '',
        rating = body.rating,
        watched = body.watched || '';
      if (
        !text ||
        text.length > 3000 ||
        !Number.isInteger(rating) ||
        rating < 1 ||
        rating > 10 ||
        typeof body.spoiler !== 'boolean'
      )
        throw new SocialError('Write a review up to 3,000 characters and choose a rating.', 400);
      if (
        typeof watched !== 'string' ||
        (watched &&
          (!/^\d{4}-\d{2}-\d{2}$/.test(watched) ||
            !Number.isFinite(Date.parse(watched)) ||
            new Date(watched).toISOString().slice(0, 10) !== watched ||
            watched > new Date(Date.now() + 14 * 3600000).toISOString().slice(0, 10) ||
            watched < '1870-01-01'))
      )
        throw new SocialError('Choose a valid past date or leave it blank.', 400);
      const m = await socialMovie(db, env, id),
        existing = await db
          .prepare('SELECT id FROM posts WHERE user_id=? AND movie_id=?')
          .bind(uid, id)
          .first(),
        now = new Date().toISOString(),
        postId = String(existing?.id || crypto.randomUUID());
      const artwork = Object.hasOwn(body, 'artwork') ? body.artwork : {};
      if (
        !artwork ||
        typeof artwork !== 'object' ||
        Array.isArray(artwork) ||
        Object.keys(artwork).some((key) => !['poster', 'backdrop'].includes(key))
      )
        throw new SocialError('Choose a valid review poster or cover.', 400);
      const artworkKeys = (['poster', 'backdrop'] as const).filter((kind) =>
        Object.hasOwn(artwork, kind),
      );
      for (const kind of artworkKeys)
        if (!(artwork[kind] === null || imagePath(artwork[kind])))
          throw new SocialError('Choose an available film image.', 400);
      if (artworkKeys.some((kind) => artwork[kind] !== null)) {
        const unlocks = artworkUnlocks(await progressFor(db, uid));
        for (const kind of artworkKeys) {
          if (artwork[kind] === null) continue;
          if (!unlocks[kind].unlocked)
            return json(
              {
                error:
                  'Reach character rank ' +
                  unlocks[kind].rank +
                  ' to customize this review ' +
                  (kind === 'backdrop' ? 'cover' : 'poster') +
                  '.',
                locked: true,
                requiredRank: unlocks[kind].rank,
              },
              403,
            );
          if (!artworkOptions(m, kind).some((image) => image.path === artwork[kind]))
            throw new SocialError('This image does not belong to this review’s film.', 400);
        }
      }
      const event = await queueReviewReward(db, uid, character, m.title, text);
      await db.batch([
        db
          .prepare(
            'INSERT INTO posts(id,user_id,film,movie_id,film_year,poster_path,watched,edited,body,rating,spoiler,created,review_poster_path,review_backdrop_path) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id,movie_id) DO UPDATE SET body=excluded.body,rating=excluded.rating,spoiler=excluded.spoiler,watched=excluded.watched,edited=excluded.created,film=excluded.film,film_year=excluded.film_year,poster_path=excluded.poster_path,review_poster_path=CASE WHEN ? THEN excluded.review_poster_path ELSE posts.review_poster_path END,review_backdrop_path=CASE WHEN ? THEN excluded.review_backdrop_path ELSE posts.review_backdrop_path END',
          )
          .bind(
            postId,
            uid,
            m.title,
            id,
            String(m.release_date || '').slice(0, 4),
            imagePath(m.poster_path) ? m.poster_path : null,
            watched,
            existing ? now : '',
            text,
            rating,
            body.spoiler ? 1 : 0,
            now,
            artwork.poster ?? null,
            artwork.backdrop ?? null,
            Object.hasOwn(artwork, 'poster') ? 1 : 0,
            Object.hasOwn(artwork, 'backdrop') ? 1 : 0,
          ),
        ...(event ? [event] : []),
      ]);
      const saved = await db
        .prepare('SELECT id FROM posts WHERE user_id=? AND movie_id=?')
        .bind(uid, id)
        .first();
      return json({ ok: true, id: saved.id, updated: !!existing, progress: await progress() });
    }
    if (path === 'review-artwork') {
      if (typeof body.id !== 'string' || !/^\w[\w-]{0,99}$/.test(body.id))
        throw new SocialError('Choose a valid review.', 400);
      const review = await db
        .prepare('SELECT id,user_id,movie_id FROM posts WHERE id=?')
        .bind(body.id)
        .first();
      if (!review) throw new SocialError('Review not found.', 404);
      if (review.user_id !== uid)
        throw new SocialError('Only the author can customize this review.', 403);
      if (!review.movie_id)
        throw new SocialError(
          'This older review needs a canonical film before it can use custom artwork.',
          400,
        );
      const kind = body.kind;
      if (!['poster', 'backdrop'].includes(kind) || !(body.path === null || imagePath(body.path)))
        throw new SocialError('Choose an available film image.', 400);
      if (body.path !== null) {
        const p = await progressFor(db, uid),
          unlock = artworkUnlocks(p)[kind as 'poster' | 'backdrop'];
        if (!unlock.unlocked)
          return json(
            {
              error:
                'Reach character rank ' + unlock.rank + ' to customize this review ' + kind + '.',
              locked: true,
              requiredRank: unlock.rank,
            },
            403,
          );
        const m = await socialMovie(db, env, review.movie_id);
        if (!artworkOptions(m, kind).some((i) => i.path === body.path))
          throw new SocialError('This image does not belong to this review’s film.', 400);
      }
      const column = kind === 'poster' ? 'review_poster_path' : 'review_backdrop_path';
      await db
        .prepare('UPDATE posts SET ' + column + '=? WHERE id=? AND user_id=?')
        .bind(body.path, review.id, uid)
        .run();
      return json({
        ok: true,
        review: await db
          .prepare(selectReviews + ' WHERE p.id=?')
          .bind(uid, uid, uid, review.id)
          .first(),
      });
    }
    if (path === 'review-save') {
      if (
        typeof body.id !== 'string' ||
        !/^\w[\w-]{0,99}$/.test(body.id) ||
        typeof body.saved !== 'boolean'
      )
        throw new SocialError('Choose a valid review to save.', 400);
      const post = await db.prepare('SELECT id FROM posts WHERE id=?').bind(body.id).first();
      if (!post) throw new SocialError('This review no longer exists.', 404);
      if (body.saved)
        await db
          .prepare('INSERT OR IGNORE INTO review_saves(user_id,post_id,created) VALUES(?,?,?)')
          .bind(uid, body.id, new Date().toISOString())
          .run();
      else
        await db
          .prepare('DELETE FROM review_saves WHERE user_id=? AND post_id=?')
          .bind(uid, body.id)
          .run();
      const count = await db
        .prepare(
          'SELECT COUNT(*) n FROM review_saves rs JOIN posts p ON p.id=rs.post_id WHERE rs.user_id=?',
        )
        .bind(uid)
        .first();
      return json({ ok: true, saved: body.saved, count: Number(count?.n || 0) });
    }
    if (path === 'follow') {
      if (
        typeof body.userId !== 'string' ||
        typeof body.following !== 'boolean' ||
        body.userId === uid
      )
        throw new SocialError('Choose another member to follow.', 400);
      const target = await db
        .prepare('SELECT id FROM profiles WHERE id=? AND onboarded=1')
        .bind(body.userId)
        .first();
      if (!target) throw new SocialError('Member not found.', 404);
      if (body.following)
        await db
          .prepare('INSERT OR IGNORE INTO follows(follower_id,followed_id,created) VALUES(?,?,?)')
          .bind(uid, body.userId, new Date().toISOString())
          .run();
      else
        await db
          .prepare('DELETE FROM follows WHERE follower_id=? AND followed_id=?')
          .bind(uid, body.userId)
          .run();
      return json({ ok: true, following: body.following });
    }
    const id = movieId(body.movieId),
      kind = body.kind;
    if (!['poster', 'backdrop'].includes(kind) || !(body.path === null || imagePath(body.path)))
      throw new SocialError('Choose an available film image.', 400);
    // Resetting your own saved choice is always allowed, including after changing characters.
    if (body.path !== null) {
      const p = await progressFor(db, uid),
        unlock = artworkUnlocks(p)[kind as 'poster' | 'backdrop'];
      if (!unlock.unlocked)
        return json(
          {
            error:
              'Develop ' +
              p.character.name +
              ' to rank ' +
              unlock.rank +
              ' (' +
              unlock.xp +
              ' XP and ' +
              unlock.chapters +
              ' finished ' +
              (unlock.chapters === 1 ? 'chapter' : 'chapters') +
              ') to change this artwork.',
            locked: true,
            requiredRank: unlock.rank,
          },
          403,
        );
      const m = await socialMovie(db, env, id);
      if (!artworkOptions(m, kind).some((i) => i.path === body.path))
        throw new SocialError('This image does not belong to this film.', 400);
    }
    const column = kind === 'poster' ? 'poster_path' : 'backdrop_path';
    await db
      .prepare(
        'INSERT INTO film_art_preferences(user_id,movie_id,' +
          column +
          ',updated) VALUES(?,?,?,?) ON CONFLICT(user_id,movie_id) DO UPDATE SET ' +
          column +
          '=excluded.' +
          column +
          ',updated=excluded.updated',
      )
      .bind(uid, id, body.path, new Date().toISOString())
      .run();
    const current = await db
      .prepare(
        'SELECT movie_id,poster_path,backdrop_path FROM film_art_preferences WHERE user_id=? AND movie_id=?',
      )
      .bind(uid, id)
      .first();
    return json({ ok: true, current });
  } catch (error) {
    if (error instanceof SocialError || error instanceof AccountError || error instanceof BodyError)
      return json({ error: error.message }, error.status);
    console.error(
      'Social request failed',
      error instanceof Error ? error.message : 'Unknown error',
    );
    return json({ error: 'Could not save that request. Please try again.' }, 503);
  }
}
