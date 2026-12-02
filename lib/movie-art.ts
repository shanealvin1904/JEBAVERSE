export async function movieArtwork(db: any, env: Record<string, string | undefined>, id: number) {
  const key = 'collectible-film:' + id;
  let poster = '';
  try {
    const hit = await db
      .prepare('SELECT payload,expires FROM preview_cache WHERE cache_key=?')
      .bind(key)
      .first();
    if (hit && hit.expires > Date.now()) poster = JSON.parse(hit.payload).poster;
  } catch {}
  if (!poster && env.TMDB_TOKEN) {
    const r = await fetch('https://api.themoviedb.org/3/movie/' + id, {
      headers: { Authorization: 'Bearer ' + env.TMDB_TOKEN },
      signal: AbortSignal.timeout(7000),
    });
    if (r.ok) {
      const m = (await r.json()) as any;
      if (
        m.id === id &&
        typeof m.poster_path === 'string' &&
        /^\/[A-Za-z0-9._-]+$/.test(m.poster_path)
      ) {
        poster = m.poster_path;
        await db
          .prepare(
            'INSERT INTO preview_cache(cache_key,payload,expires) VALUES(?,?,?) ON CONFLICT(cache_key) DO UPDATE SET payload=excluded.payload,expires=excluded.expires',
          )
          .bind(key, JSON.stringify({ poster }), Date.now() + 86400000)
          .run();
      }
    }
  }
  if (!/^\/[A-Za-z0-9._-]+$/.test(poster)) return null;
  return 'https://image.tmdb.org/t/p/w780' + poster;
}
export async function movieArtworkResponse(
  req: Request,
  db: any,
  env: Record<string, string | undefined>,
  reward: any,
  preview = false,
) {
  const image = await movieArtwork(db, env, reward.tmdb);
  if (!image)
    return Response.json(
      { error: 'Movie artwork is temporarily unavailable. Please try again.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  if (preview || !new URL(req.url).searchParams.has('download'))
    return new Response(null, {
      status: 302,
      headers: { Location: image, 'Cache-Control': 'private,no-store' },
    });
  const r = await fetch(image, { signal: AbortSignal.timeout(10000) });
  if (!r.ok)
    return Response.json(
      { error: 'The artwork could not be downloaded. Please try again.' },
      { status: 502 },
    );
  return new Response(r.body, {
    headers: {
      'Content-Type': r.headers.get('content-type') || 'image/jpeg',
      'Content-Disposition': 'attachment; filename="' + reward.id + '.jpg"',
      'Cache-Control': 'private,no-store',
      'X-Artwork-Source': 'TMDB · Original artwork belongs to its respective rights holders',
    },
  });
}
