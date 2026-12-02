import { handleEmailAuth } from '../../../lib/email-auth';
import { CollectionError, normalizeCollection } from '../../../lib/collection-data';
import { characterPremium } from '../../../lib/character-premium';
import { profileCustomization } from '../../../lib/profile-customization';
import { socialRequest } from '../../../lib/social';
import { readJSON, BodyError } from '../../../lib/request-body';
import { comicEdition, comicPageSVG } from '../../../lib/comic-book';
import { movieArtworkResponse } from '../../../lib/movie-art';
import { admitAuth, AccountError, accountUser, handleAccount } from '../../../lib/account-auth';
import { WORLDS, allVaultRewards } from '../../../data/story-worlds';
import {
  isOwner,
  checkIn,
  readEpilogue,
  closeChapter,
  chooseStory,
  syncDailyTask,
  storyFor,
  claimReward,
  canEquipCharacterTheme,
  memberDashboard,
} from '../../../lib/stories';
import { collectibleSVG } from '../../../lib/collectible-art';
import {
  CHARACTERS,
  COSMETICS,
  characterById,
  queueCollectionRewards,
  queueReviewReward,
  settleRewards,
  progressFor,
} from '../../../lib/rewards';
import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '../../chatgpt-auth';
export const dynamic = 'force-dynamic';
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
async function handler(req: Request) {
  try {
    const url = new URL(req.url),
      path = url.pathname.slice(5),
      db = env.DB!;
    if (
      /^auth\/(email-options|request-verification|request-reset|verify-email|reset-password)$/.test(
        path,
      )
    )
      return handleEmailAuth(req, db, getChatGPTUser, env as unknown as Record<string, string>);
    if (path.startsWith('auth/')) return handleAccount(req, db, getChatGPTUser);
    const user = await accountUser(req, db, getChatGPTUser);
    const expectedAccount = req.headers.get('x-jebaverse-account');
    if (expectedAccount && (!user || user.userId !== expectedAccount))
      return json(
        { error: user ? 'Your account changed. Reload before saving.' : 'Sign in to continue.' },
        user ? 409 : 401,
      );
    const runtime = env as unknown as Record<string, string>;
    const progress = async (uid: string, character: string) => {
      await settleRewards(db, runtime, uid);
      await syncDailyTask(db, uid, character);
      return { ...(await progressFor(db, uid)), story: await storyFor(db, uid, character) };
    };
    if (path === 'characters' && req.method === 'GET')
      return json({
        characters: CHARACTERS.map((c) => ({ ...c, world: WORLDS[c.id].name })),
        cosmetics: COSMETICS,
      });
    if (path === 'watch-regions' || path.startsWith('person/') || path.startsWith('providers/')) {
      if (req.method !== 'GET') return json({ error: 'Method not allowed' }, 405);
      const token = (env as unknown as Record<string, string>).TMDB_TOKEN;
      if (!token) return json({ error: 'Movie information is unavailable.' }, 503);
      const match = path.match(/^(person|providers)\/(\d+)$/);
      if (path !== 'watch-regions' && !match) return json({ error: 'Invalid identifier' }, 400);
      const endpoint =
        path === 'watch-regions'
          ? 'watch/providers/regions'
          : match![1] === 'person'
            ? 'person/' + match![2] + '?append_to_response=movie_credits'
            : 'movie/' + match![2] + '/watch/providers';
      const r = await fetch('https://api.themoviedb.org/3/' + endpoint, {
        headers: { Authorization: 'Bearer ' + token },
        signal: AbortSignal.timeout(10000),
      });
      if (!r.ok)
        return json(
          {
            error:
              r.status === 404
                ? 'Information not found.'
                : 'Information is temporarily unavailable.',
          },
          r.status === 404 ? 404 : 502,
        );
      return json(await r.json());
    }
    if (path === 'discovery') {
      const token = (env as unknown as Record<string, string>).TMDB_TOKEN;
      if (!token) return json({ error: 'Movie discovery is unavailable.' }, 503);
      const kind = url.searchParams.get('kind') || 'trending',
        seed = url.searchParams.get('seed') || '',
        genre = url.searchParams.get('genre') || '';
      const genres = ['28', '12', '14', '16', '35', '18', '27', '878', '53', '10749', '9648'];
      let endpoint = '';
      if (kind === 'similar' && /^\d+$/.test(seed))
        endpoint = 'movie/' + seed + '/recommendations?include_adult=false';
      else if (kind === 'trending') endpoint = 'trending/movie/week';
      else if (kind === 'now') endpoint = 'movie/now_playing';
      else if (kind === 'gems')
        endpoint =
          'discover/movie?include_adult=false&sort_by=vote_average.desc&vote_count.gte=250&vote_count.lte=3000';
      else if (kind === 'genre' && genres.includes(genre))
        endpoint =
          'discover/movie?include_adult=false&sort_by=popularity.desc&with_genres=' + genre;
      else return json({ error: 'Invalid discovery filter' }, 400);
      const response = await fetch('https://api.themoviedb.org/3/' + endpoint, {
        headers: { Authorization: 'Bearer ' + token },
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) return json({ error: 'Discovery is temporarily unavailable.' }, 502);
      const data = (await response.json()) as { results?: Array<{ adult?: boolean }> };
      return json({ results: (data.results || []).filter((m) => !m.adult) });
    }
    if (path === 'search' || path.startsWith('movie/')) {
      const token = (env as unknown as Record<string, string>).TMDB_TOKEN;
      if (!token) return json({ error: 'Live search is not configured yet.' }, 503);
      const query = url.searchParams.get('q')?.trim().slice(0, 120) || '';
      if (path === 'search' && query.length < 2) return json({ results: [] });
      const id = path.split('/')[1];
      if (path !== 'search' && !/^\d+$/.test(id)) return json({ error: 'Invalid film' }, 400);
      const upstream =
        path === 'search'
          ? `search/movie?query=${encodeURIComponent(query)}&include_adult=false`
          : `movie/${id}?append_to_response=credits,images`;
      const response = await fetch('https://api.themoviedb.org/3/' + upstream, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok)
        return json({ error: 'Movie service is temporarily unavailable. Please try again.' }, 502);
      return json(await response.json());
    }
    if (path === 'me' && req.method === 'GET') {
      if (!user) return json({ user: null });
      const now = new Date().toISOString();
      await db
        .prepare('INSERT OR IGNORE INTO profiles(id,name,created_at,last_seen) VALUES(?,?,?,?)')
        .bind(user.userId, 'Film explorer', now, now)
        .run();
      await db.prepare('UPDATE profiles SET last_seen=? WHERE id=?').bind(now, user.userId).run();
      const credentials = await db
        .prepare('SELECT username,email,email_verified FROM account_credentials WHERE user_id=?')
        .bind(user.userId)
        .first();
      const p = await db
        .prepare(
          "SELECT id,name,bio,character,collection,onboarded,reward_theme,created_at,last_seen,appearance,(SELECT id FROM profile_media pm WHERE pm.user_id=profiles.id AND pm.kind='avatar') avatar_media_id,(SELECT id FROM profile_media pm WHERE pm.user_id=profiles.id AND pm.kind='backdrop') backdrop_media_id FROM profiles WHERE id=?",
        )
        .bind(user.userId)
        .first();
      return json({
        user: {
          ...p,
          authMethod: user.authMethod,
          username: credentials?.username || user.username,
          email: credentials?.email || user.email,
          emailVerified: !!credentials?.email_verified,
        },
        isOwner: isOwner(user.userId, runtime),
      });
    }
    if (!user) return json({ error: 'Sign in to continue.' }, 401);
    const profile = await db
      .prepare('SELECT character,onboarded,collection FROM profiles WHERE id=?')
      .bind(user.userId)
      .first();
    if (path === 'owner/members' && req.method === 'GET') {
      if (!isOwner(user.userId, runtime)) return json({ error: 'Owner access only.' }, 403);
      if (user.authMethod === 'pin')
        return json({ error: 'Use password sign-in to open member administration.' }, 403);
      const page = Number(url.searchParams.get('page') || 0);
      if (!Number.isInteger(page) || page < 0 || page > 10000)
        return json({ error: 'Invalid page' }, 400);
      return json(await memberDashboard(db, url.searchParams.get('q') || '', page));
    }
    if (path !== 'character' && !profile?.onboarded)
      return json(
        { error: 'Choose your character to enter the verse.', needsCharacter: true },
        403,
      );
    const customization = await profileCustomization(req, db, runtime, user.userId);
    if (customization) return customization;
    const social = await socialRequest(
      req,
      db,
      runtime,
      user.userId,
      String(profile?.character || 'batman'),
      () => progress(user.userId, String(profile?.character || 'batman')),
    );
    if (social) return social;
    if (path === 'character-premium') {
      if (req.method !== 'GET') return json({ error: 'Method not allowed.' }, 405);
      return characterPremium(req, db, runtime, user.userId, await progressFor(db, user.userId));
    }
    if (path === 'progress' && req.method === 'GET')
      return json(await progress(user.userId, String(profile?.character || 'batman')));
    if (path.startsWith('collectible-preview/') && req.method === 'GET') {
      const reward = allVaultRewards().find((r) => r.id === path.slice(20));
      if (!reward) return json({ error: 'Collectible not found.' }, 404);
      if (reward.kind === 'movie-art') return movieArtworkResponse(req, db, runtime, reward, true);
      return new Response(collectibleSVG(reward, 'YOUR NAME · PREVIEW', 'preview'), {
        headers: {
          'Content-Type': 'image/svg+xml;charset=utf-8',
          'Cache-Control': 'private,max-age=86400',
          'Content-Security-Policy': "default-src 'none'; sandbox",
        },
      });
    }
    if (path.startsWith('comic/') && req.method === 'GET') {
      const id = path.slice(6),
        reward = allVaultRewards().find((r) => r.id === id && r.kind === 'book');
      if (!reward) return json({ error: 'Comic not found.' }, 404);
      const claim = await db
        .prepare('SELECT reward_id FROM character_rewards WHERE user_id=? AND reward_id=?')
        .bind(user.userId, id)
        .first();
      if (!claim) return json({ error: 'Earn and collect this comic first.' }, 403);
      const edition = await comicEdition(db, user.userId, reward);
      if (!edition) return json({ error: 'Complete two story chapters first.' }, 403);
      if (url.searchParams.get('download') === 'book') {
        const owner = await db
          .prepare('SELECT name FROM profiles WHERE id=?')
          .bind(user.userId)
          .first();
        const html =
          '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>JEBAVERSE · Your original comic</title><style>body{margin:0;background:#050b14}svg{display:block;max-width:900px;width:100%;height:auto;margin:auto;page-break-after:always}@media print{@page{margin:0;size:portrait}svg{height:100vh;width:auto}}</style>' +
          edition.pages
            .map((_: any, i: number) =>
              comicPageSVG(edition, i, String(owner?.name || 'Film explorer')),
            )
            .join('') +
          '</html>';
        return new Response(html, {
          headers: {
            'Content-Type': 'text/html;charset=utf-8',
            'Cache-Control': 'private,no-store',
            'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
            'Content-Disposition': 'attachment; filename="' + id + '.html"',
          },
        });
      }
      if (!url.searchParams.has('page')) return json(edition);
      const page = Number(url.searchParams.get('page'));
      if (!Number.isInteger(page) || page < 0 || page >= edition.pages.length)
        return json({ error: 'Page not found.' }, 404);
      const owner = await db
        .prepare('SELECT name FROM profiles WHERE id=?')
        .bind(user.userId)
        .first();
      return new Response(comicPageSVG(edition, page, String(owner?.name || 'Film explorer')), {
        headers: {
          'Content-Type': 'image/svg+xml;charset=utf-8',
          'Cache-Control': 'private,no-store',
          'Content-Security-Policy': "default-src 'none'; sandbox",
          'Content-Disposition':
            (url.searchParams.has('download') ? 'attachment' : 'inline') +
            '; filename="' +
            id +
            '-page-' +
            (page + 1) +
            '.svg"',
        },
      });
    }
    if (path.startsWith('collectible/') && req.method === 'GET') {
      const id = path.slice(12),
        reward = allVaultRewards().find((r) => r.id === id);
      if (!reward) return json({ error: 'Collectible not found.' }, 404);
      const claim = await db
        .prepare('SELECT reward_id FROM character_rewards WHERE user_id=? AND reward_id=?')
        .bind(user.userId, id)
        .first();
      if (!claim) return json({ error: 'Earn and claim this collectible first.' }, 403);
      if (reward.kind === 'movie-art') return movieArtworkResponse(req, db, runtime, reward);
      const owner = await db
        .prepare('SELECT name FROM profiles WHERE id=?')
        .bind(user.userId)
        .first();
      return new Response(
        collectibleSVG(reward, String(owner?.name || 'Film explorer'), user.userId),
        {
          headers: {
            'Content-Type': 'image/svg+xml;charset=utf-8',
            'Cache-Control': 'private,no-store',
            'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
            'Content-Disposition':
              (url.searchParams.has('download') ? 'attachment' : 'inline') +
              '; filename="' +
              reward.id +
              '.svg"',
          },
        },
      );
    }
    if (path === 'feed' && req.method === 'GET') {
      const feed = await db
        .prepare(
          `SELECT p.*,u.name,(SELECT COUNT(*) FROM likes l WHERE l.post_id=p.id) likes,(SELECT COUNT(*) FROM comments c WHERE c.post_id=p.id) comments,EXISTS(SELECT 1 FROM likes l WHERE l.post_id=p.id AND l.user_id=?) liked FROM posts p JOIN profiles u ON p.user_id=u.id ORDER BY p.created DESC LIMIT 50`,
        )
        .bind(user?.userId || '')
        .all();
      return json({ posts: feed.results });
    }
    if (path.startsWith('comments/') && req.method === 'GET')
      return json({
        comments: (
          await db
            .prepare(
              'SELECT c.*,p.name FROM comments c JOIN profiles p ON p.id=c.user_id WHERE c.post_id=? ORDER BY created LIMIT 100',
            )
            .bind(path.slice(9))
            .all()
        ).results,
      });
    if (!user) return json({ error: 'Sign in to continue.' }, 401);
    if (req.method !== 'POST') return json({ error: 'Not found' }, 404);
    if (req.headers.get('origin') !== url.origin)
      return json({ error: 'Invalid request origin' }, 403);
    if (req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json')
      return json({ error: 'JSON required' }, 415);
    const { body, raw } = await readJSON(
      req,
      ['posts', 'comment', 'like', 'delete-post'].includes(path) ? 16000 : 300000,
    );
    const uid = user.userId;
    if (['posts', 'comment', 'like', 'delete-post'].includes(path))
      await admitAuth(db, 'community-' + path, uid, path === 'like' ? 120 : 40, 600000);
    await db
      .prepare('INSERT OR IGNORE INTO profiles(id,name,created_at,last_seen) VALUES(?,?,?,?)')
      .bind(uid, 'Film explorer', new Date().toISOString(), new Date().toISOString())
      .run();
    if (path === 'character') {
      if (!characterById(body.character)) return json({ error: 'Choose a valid character' }, 400);
      const existing = await db
        .prepare('SELECT name,onboarded FROM profiles WHERE id=?')
        .bind(uid)
        .first();
      const name = existing?.onboarded
        ? String(existing.name)
        : String(body.name || existing?.name || '').trim();
      if (!name || name.length > 40)
        return json({ error: 'Choose a screen name of 1–40 characters.' }, 400);
      await db
        .prepare('UPDATE profiles SET character=?,name=?,onboarded=1 WHERE id=?')
        .bind(body.character, name, uid)
        .run();
      return json({ ok: true, progress: await progressFor(db, uid) });
    }
    if (path === 'check-in') {
      const checkin = await checkIn(db, uid, String(profile?.character || 'batman'));
      return json({
        ok: true,
        firstVisitToday: checkin.firstVisitToday,
        progress: await progress(uid, String(profile?.character || 'batman')),
      });
    }
    if (path === 'story-epilogue') {
      await readEpilogue(db, uid, String(profile?.character || 'batman'));
      return json({
        ok: true,
        progress: await progress(uid, String(profile?.character || 'batman')),
      });
    }
    if (path === 'story-close') {
      const saved = await closeChapter(db, uid, String(profile?.character || 'batman'));
      return json(
        {
          ok: saved,
          ...(!saved
            ? { error: 'Read the epilogue, choose a path and finish the task first.' }
            : {}),
          progress: await progress(uid, String(profile?.character || 'batman')),
        },
        saved ? 200 : 409,
      );
    }
    if (path === 'story-choice') {
      if (!Number.isInteger(body.choice) || ![0, 1].includes(body.choice))
        return json({ error: 'Choose a valid story path.' }, 400);
      const saved = await chooseStory(db, uid, String(profile?.character || 'batman'), body.choice);
      return json(
        {
          ok: saved,
          ...(!saved
            ? { error: 'Read the opening epilogue first, or continue your saved choice.' }
            : {}),
          progress: await progress(uid, String(profile?.character || 'batman')),
        },
        saved ? 200 : 409,
      );
    }
    if (path === 'claim-reward') {
      if (
        typeof body.id !== 'string' ||
        !(await claimReward(db, uid, String(profile?.character || 'batman'), body.id))
      )
        return json(
          { error: 'Earn this character’s requirement before claiming the reward.' },
          403,
        );
      return json({
        ok: true,
        progress: await progress(uid, String(profile?.character || 'batman')),
      });
    }
    if (path === 'reward-theme') {
      const characterTheme = await canEquipCharacterTheme(db, uid, body.theme);
      if (characterTheme) {
        await db
          .prepare('UPDATE profiles SET reward_theme=? WHERE id=?')
          .bind(body.theme, uid)
          .run();
        return json({
          ok: true,
          progress: await progress(uid, String(profile?.character || 'batman')),
        });
      }
      const cosmetic = COSMETICS.find((c) => c.id === body.theme);
      if (!cosmetic) return json({ error: 'Choose a valid reward theme' }, 400);
      const balance = await progressFor(db, uid);
      if (balance.xp < cosmetic.xp)
        return json({ error: 'Earn ' + cosmetic.xp + ' XP to unlock this theme.' }, 403);
      await db
        .prepare('UPDATE profiles SET reward_theme=? WHERE id=?')
        .bind(cosmetic.id, uid)
        .run();
      return json({ ok: true, progress: await progressFor(db, uid) });
    }
    if (path === 'profile') {
      const name = String(body.name || '').trim(),
        bio = String(body.bio || '').trim();
      if (!name || name.length > 40 || bio.length > 240)
        return json({ error: 'Use a name up to 40 characters and bio up to 240.' }, 400);
      await db.prepare('UPDATE profiles SET name=?,bio=? WHERE id=?').bind(name, bio, uid).run();
      return json({ ok: true });
    }
    if (path === 'collection') {
      let collection;
      try {
        collection = normalizeCollection(body, { strict: true });
      } catch (error) {
        if (error instanceof CollectionError) return json({ error: error.message }, 400);
        throw error;
      }
      let previous = {};
      try {
        previous = JSON.parse(String(profile?.collection || '{}'));
      } catch {}
      const events = await queueCollectionRewards(
        db,
        uid,
        String(profile?.character || 'batman'),
        previous,
        collection,
      );
      await db.batch([
        db
          .prepare('UPDATE profiles SET collection=? WHERE id=?')
          .bind(JSON.stringify(collection), uid),
        ...events,
      ]);
      return json({
        ok: true,
        progress: await progress(uid, String(profile?.character || 'batman')),
      });
    }
    if (path === 'posts') {
      const text = String(body.body || '').trim(),
        film = String(body.film || '').trim(),
        rating = Number(body.rating);
      if (
        !text ||
        text.length > 3000 ||
        !film ||
        film.length > 200 ||
        !Number.isInteger(rating) ||
        rating < 1 ||
        rating > 10
      )
        return json({ error: 'Add a film, review (up to 3,000 characters) and rating.' }, 400);
      const event = await queueReviewReward(
        db,
        uid,
        String(profile?.character || 'batman'),
        film,
        text,
      );
      await db.batch([
        db
          .prepare(
            'INSERT INTO posts(id,user_id,film,body,rating,spoiler,created) VALUES(?,?,?,?,?,?,?)',
          )
          .bind(
            crypto.randomUUID(),
            uid,
            film,
            text,
            rating,
            body.spoiler ? 1 : 0,
            new Date().toISOString(),
          ),
        ...(event ? [event] : []),
      ]);
      return json({
        ok: true,
        progress: await progress(uid, String(profile?.character || 'batman')),
      });
    }
    if (path === 'delete-post') {
      await db.batch([
        db
          .prepare(
            'DELETE FROM review_saves WHERE post_id IN (SELECT id FROM posts WHERE id=? AND user_id=?)',
          )
          .bind(body.id, uid),
        db
          .prepare(
            'DELETE FROM comments WHERE post_id IN (SELECT id FROM posts WHERE id=? AND user_id=?)',
          )
          .bind(body.id, uid),
        db
          .prepare(
            'DELETE FROM likes WHERE post_id IN (SELECT id FROM posts WHERE id=? AND user_id=?)',
          )
          .bind(body.id, uid),
        db.prepare('DELETE FROM posts WHERE id=? AND user_id=?').bind(body.id, uid),
      ]);
      return json({ ok: true });
    }
    if (path === 'like' || path === 'comment') {
      const post = await db
        .prepare('SELECT id FROM posts WHERE id=?')
        .bind(String(body.id))
        .first();
      if (!post) return json({ error: 'Review no longer exists.' }, 404);
      if (path === 'like') {
        if (body.liked)
          await db
            .prepare('INSERT OR IGNORE INTO likes(post_id,user_id) VALUES(?,?)')
            .bind(body.id, uid)
            .run();
        else
          await db
            .prepare('DELETE FROM likes WHERE post_id=? AND user_id=?')
            .bind(body.id, uid)
            .run();
      } else {
        const text = String(body.body || '').trim();
        if (!text || text.length > 1000)
          return json({ error: 'Write a comment up to 1,000 characters.' }, 400);
        await db
          .prepare('INSERT INTO comments(id,post_id,user_id,body,created) VALUES(?,?,?,?,?)')
          .bind(crypto.randomUUID(), body.id, uid, text, new Date().toISOString())
          .run();
      }
      return json({ ok: true });
    }
    return json({ error: 'Not found' }, 404);
  } catch (error) {
    if (error instanceof BodyError || error instanceof AccountError)
      return json({ error: error.message }, error.status);
    console.error('API request failed', error instanceof Error ? error.message : 'Unknown error');
    return json({ error: 'Could not complete that request. Please try again.' }, 500);
  }
}
export const GET = handler;
export const POST = handler;
