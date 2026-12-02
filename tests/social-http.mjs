import assert from 'node:assert/strict';
const base = process.env.TEST_ORIGIN || 'http://127.0.0.1:5173';
assert.ok(
  ['localhost', '127.0.0.1'].includes(new URL(base).hostname),
  'Run against a disposable local database only.',
);
function client() {
  const jar = new Map();
  return {
    async req(path, body, origin = base) {
      const r = await fetch(base + '/api/' + path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: {
          Origin: origin,
          Cookie: [...jar].map(([k, v]) => k + '=' + v).join('; '),
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        redirect: 'manual',
      });
      for (const c of r.headers.getSetCookie()) {
        const [kv] = c.split(';'),
          i = kv.indexOf('=');
        if (/Max-Age=0/.test(c)) jar.delete(kv.slice(0, i));
        else jar.set(kv.slice(0, i), kv.slice(i + 1));
      }
      const text = await r.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        data = { error: text };
      }
      return { status: r.status, data, headers: r.headers };
    },
  };
}
const a = client(),
  b = client(),
  anon = client(),
  suffix = crypto.randomUUID().slice(0, 8),
  password = 'Local social workflow phrase only!';
for (const path of [
  'reviews',
  'film-social/414906',
  'my-artwork',
  'artwork-options/414906',
  'members/local_seedy',
])
  assert.equal((await anon.req(path)).status, 401, path + ' requires sign-in');
for (const [i, c] of [a, b].entries()) {
  assert.equal(
    (
      await c.req('auth/signup', {
        email: 'social_' + i + '_' + suffix + '@example.test',
        username: 'social_' + i + '_' + suffix,
        password,
      })
    ).status,
    201,
  );
  assert.equal((await c.req('reviews')).status, 403, 'character required');
  assert.equal(
    (await c.req('character', { character: 'batman', name: 'Local social test ' + i })).status,
    200,
  );
}
const aid = (await a.req('me')).data.user.id,
  bid = (await b.req('me')).data.user.id,
  body = {
    movieId: 414906,
    body: 'A local integration test of a thoughtful review. '.repeat(3),
    rating: 9,
    spoiler: true,
    watched: '2026-01-01',
  };
let r = await a.req('reviews', body);
assert.equal(r.status, 200, JSON.stringify(r.data));
const id = r.data.id;
assert.equal((await b.req('like', { id, liked: true })).status, 200);
assert.equal((await b.req('comment', { id, body: 'A local integration reply.' })).status, 200);
r = await a.req('reviews', {
  ...body,
  body: 'An edited local integration review. '.repeat(5),
  rating: 8,
});
assert.equal(r.status, 200);
assert.equal(r.data.id, id);
let d = (await a.req('film-social/414906')).data;
const p = d.posts.find((p) => p.id === id);
assert.equal(p.user_id, aid);
assert.equal(p.rating, 8);
assert.equal(p.likes, 1);
assert.equal(p.comments, 1);
assert.equal(d.ownReview.id, id);
assert.equal((await b.req('film-social/414906')).data.ownReview, null);
assert.equal((await b.req('delete-post', { id })).status, 200);
assert.equal(
  (await a.req('film-social/414906')).data.ownReview.id,
  id,
  'another user cannot delete a review',
);
assert.equal((await b.req('follow', { userId: aid, following: true })).status, 200);
d = (await b.req('reviews?scope=following')).data;
assert.equal(d.posts.length, 1);
assert.equal(d.posts[0].id, id);
assert.equal((await a.req('reviews?scope=following')).data.posts.length, 0);
assert.equal(
  (await b.req('follow', { userId: aid, following: true }, 'https://foreign.test')).status,
  403,
);
assert.equal(
  (
    await b.req('artwork', {
      movieId: 414906,
      kind: 'poster',
      path: '/fake.jpg',
      rank: 5,
      xp: 99999,
      userId: aid,
    })
  ).status,
  403,
);
assert.equal((await b.req('my-artwork')).data.artwork.length, 0);
d = (await b.req('members/' + aid)).data;
assert.equal(d.member.id, aid);
assert.equal(d.counts.followers, 1);
assert.equal('collection' in d.member, false);
assert.equal('email' in d.member, false);
assert.equal((await b.req('owner/members')).status, 403);
assert.equal((await a.req('delete-post', { id })).status, 200);
assert.equal((await a.req('film-social/414906')).data.ownReview, null);
assert.equal((await a.req('comments/' + id)).data.comments.length, 0);
assert.equal((await b.req('like', { id, liked: true })).status, 404);
assert.equal((await a.req('auth/logout', {})).status, 200);
assert.equal((await a.req('reviews')).status, 401);
console.log(
  'PASS: real local Worker authenticated reviews, canonical edits, persistent likes/comments, ownership, following isolation, private member projection, artwork rank-tamper denial, CSRF, deletion cleanup and sign-out protection.',
);
