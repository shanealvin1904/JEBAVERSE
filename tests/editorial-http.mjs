import assert from 'node:assert/strict';
const base = process.env.TEST_ORIGIN || 'http://127.0.0.1:5173';
assert.ok(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
function client() {
  const jar = new Map();
  return {
    async req(path, body, owner) {
      const r = await fetch(base + '/api/' + path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: {
          Origin: base,
          Cookie: [...jar].map(([k, v]) => k + '=' + v).join('; '),
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
          ...(owner ? { 'X-Jebaverse-Account': owner } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      for (const raw of r.headers.getSetCookie()) {
        const part = raw.split(';')[0],
          at = part.indexOf('=');
        if (/Max-Age=0/.test(raw)) jar.delete(part.slice(0, at));
        else jar.set(part.slice(0, at), part.slice(at + 1));
      }
      return { status: r.status, data: await r.json() };
    },
  };
}
const a = client(),
  b = client(),
  anon = client(),
  suffix = crypto.randomUUID().slice(0, 8);
assert.equal((await anon.req('reviews?scope=saved')).status, 401);
assert.equal((await anon.req('review-save', {})).status, 401);
for (const [index, c] of [a, b].entries()) {
  assert.equal(
    (
      await c.req('auth/signup', {
        email: 'edition_' + index + '_' + suffix + '@example.test',
        username: 'edition_' + index + '_' + suffix,
        password: 'A local-only editorial test phrase!',
      })
    ).status,
    201,
  );
  assert.equal(
    (await c.req('character', { character: 'batman', name: 'Local editorial ' + index })).status,
    200,
  );
}
const aid = (await a.req('me')).data.user.id,
  bid = (await b.req('me')).data.user.id,
  profile = (await a.req('profile-appearance')).data.profile;
assert.equal(
  (
    await a.req(
      'profile-appearance',
      { name: 'Wrong account', bio: '', appearance: profile.appearance },
      bid,
    )
  ).status,
  409,
);
assert.equal((await a.req('me')).data.user.name, 'Local editorial 0');
assert.equal((await a.req('collection', { watch: [], diary: [], lists: [] }, bid)).status, 409);
assert.equal(
  (await a.req('profile-image-options?kind=avatar&source=person&id=11288', undefined, bid)).status,
  409,
);
const review = {
  movieId: 414906,
  body: 'An isolated local saved review test. '.repeat(5),
  rating: 8,
  spoiler: false,
};
let result = await a.req('reviews', review, aid);
assert.equal(result.status, 200);
const id = result.data.id;
result = await b.req('review-save', { id, saved: true }, bid);
assert.equal(result.status, 200);
assert.equal(result.data.count, 1);
await b.req('review-save', { id, saved: true }, bid);
assert.equal((await b.req('reviews?scope=saved')).data.savedCount, 1);
assert.equal((await a.req('reviews?scope=saved')).data.savedCount, 0);
assert.equal((await b.req('review/' + id)).data.review.saved, 1);
assert.equal((await a.req('review/' + id)).data.review.saved, 0);
assert.equal((await b.req('review-save', { id, saved: false }, aid)).status, 409);
await a.req('reviews', { ...review, body: 'An edited local saved review. '.repeat(5) }, aid);
assert.equal((await b.req('reviews?scope=saved')).data.posts[0].id, id);
assert.equal((await b.req('delete-post', { id })).status, 200);
assert.equal(
  (await b.req('reviews?scope=saved')).data.savedCount,
  1,
  'non-author delete cannot clear bookmarks',
);
assert.equal((await a.req('delete-post', { id }, aid)).status, 200);
assert.equal((await b.req('reviews?scope=saved')).data.savedCount, 0);
assert.equal((await b.req('review-save', { id, saved: true })).status, 404);
console.log(
  'PASS: real local Worker private bookmarks, edit continuity, author-owned deletion cleanup, 401/409 account checks and unchanged profiles after rejected saves.',
);
