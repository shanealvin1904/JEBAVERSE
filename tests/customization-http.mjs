import fs from 'node:fs';
import assert from 'node:assert/strict';
const base = process.env.TEST_ORIGIN || 'http://127.0.0.1:5173';
assert.ok(
  ['127.0.0.1', 'localhost'].includes(new URL(base).hostname),
  'Disposable local database only.',
);
const photo = process.env.PROFILE_UPLOAD_FIXTURE
  ? fs.readFileSync(process.env.PROFILE_UPLOAD_FIXTURE)
  : null;
function client() {
  const jar = new Map();
  return {
    async req(path, body, origin = base, mime = 'application/json') {
      const binary = body instanceof Uint8Array;
      const r = await fetch(base + '/api/' + path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: {
          Origin: origin,
          Cookie: [...jar].map(([k, v]) => k + '=' + v).join('; '),
          ...(body === undefined ? {} : { 'Content-Type': mime }),
        },
        body: body === undefined ? undefined : binary ? body : JSON.stringify(body),
        redirect: 'manual',
      });
      for (const c of r.headers.getSetCookie()) {
        const [kv] = c.split(';'),
          i = kv.indexOf('=');
        if (/Max-Age=0/.test(c)) jar.delete(kv.slice(0, i));
        else jar.set(kv.slice(0, i), kv.slice(i + 1));
      }
      const bytes = new Uint8Array(await r.arrayBuffer());
      let data;
      try {
        data = JSON.parse(new TextDecoder().decode(bytes));
      } catch {
        data = null;
      }
      return { status: r.status, data, bytes, headers: r.headers };
    },
  };
}
const a = client(),
  b = client(),
  anon = client(),
  suffix = crypto.randomUUID().slice(0, 8),
  password = 'A local customization test phrase!';
for (const p of [
  'profile-appearance',
  'review/missing',
  'profile-media/12345678-1234-1234-1234-123456789012',
])
  assert.equal((await anon.req(p)).status, 401);
for (const [i, c] of [a, b].entries()) {
  assert.equal(
    (
      await c.req('auth/signup', {
        email: 'custom_' + i + '_' + suffix + '@example.test',
        username: 'custom_' + i + '_' + suffix,
        password,
      })
    ).status,
    201,
  );
  assert.equal((await c.req('profile-appearance')).status, 403);
  assert.equal(
    (await c.req('character', { character: 'batman', name: 'Local customization ' + i })).status,
    200,
  );
}
const aid = (await a.req('me')).data.user.id,
  bid = (await b.req('me')).data.user.id;
let profile = (await a.req('profile-appearance')).data.profile;
const body = {
  name: 'Local customized profile',
  bio: 'A private local test profile.',
  appearance: {
    ...profile.appearance,
    tagline: 'A test edition.',
    accent: 'gold',
    layout: 'gallery',
    favorites: [414906],
    typography: 'serif',
    avatarFrame: 'halo',
    coverFocusX: 31,
    coverDim: 64,
  },
  userId: bid,
};
assert.equal((await a.req('profile-appearance', body)).status, 200);
let me = (await a.req('me')).data.user;
assert.equal(me.name, body.name);
assert.equal(JSON.parse(me.appearance).layout, 'gallery');
assert.equal(JSON.parse(me.appearance).typography, 'serif');
assert.equal(JSON.parse(me.appearance).coverFocusX, 31);
assert.equal(
  (
    await a.req('profile-appearance', {
      ...body,
      appearance: { ...body.appearance, coverDim: 900 },
    })
  ).status,
  400,
);
assert.equal(JSON.parse((await a.req('me')).data.user.appearance).coverDim, 64);
assert.notEqual((await b.req('me')).data.user.name, body.name);
const review = {
  movieId: 414906,
  body: 'A local review edition test. '.repeat(6),
  rating: 9,
  spoiler: false,
};
let r = await a.req('reviews', review);
assert.equal(r.status, 200);
const rid = r.data.id;
let edition = (await b.req('review/' + rid)).data;
assert.equal(edition.review.user_id, aid);
assert.equal(edition.canCustomize, false);
assert.equal((await b.req('review-artwork', { id: rid, kind: 'poster', path: null })).status, 403);
assert.equal(
  (await a.req('review-artwork', { id: rid, kind: 'poster', path: '/fake.jpg', rank: 5 })).status,
  403,
);
assert.equal((await a.req('profile-appearance', body, 'https://foreign.test')).status, 403);
let photoId = null;
if (photo) {
  r = await a.req('profile-media?kind=avatar', photo, base, 'image/jpeg');
  assert.equal(r.status, 200, r.data?.error || 'photo upload');
  photoId = r.data.id;
  assert.equal((await a.req('me')).data.user.avatar_media_id, photoId);
  r = await b.req('profile-media/' + photoId);
  assert.equal(r.status, 200, 'profile image is visible to signed-in community members');
  assert.equal(r.headers.get('content-type'), 'image/jpeg');
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(r.bytes.length, photo.length);
  assert.equal((await anon.req('profile-media/' + photoId)).status, 401);
  assert.equal((await b.req('profile-media-remove', { kind: 'avatar', userId: aid })).status, 200);
  assert.equal(
    (await a.req('profile-media/' + photoId)).status,
    200,
    'another member cannot remove your image',
  );
  assert.equal(
    (
      await b.req('profile-appearance', {
        ...body,
        appearance: { ...body.appearance, avatarType: 'upload', avatarMediaId: photoId },
      })
    ).status,
    409,
  );
  r = await a.req('profile-media?kind=avatar', photo, base, 'image/jpeg');
  assert.equal(r.status, 200);
  assert.notEqual(r.data.id, photoId);
  assert.equal((await a.req('profile-media/' + photoId)).status, 404);
  photoId = r.data.id;
  assert.equal((await a.req('profile-media-remove', { kind: 'avatar' })).status, 200);
  assert.equal((await a.req('profile-media/' + photoId)).status, 404);
}
const publicMember = (await b.req('members/' + aid)).data.member;
assert.equal('email' in publicMember, false);
assert.equal('collection' in publicMember, false);
assert.equal('object_key' in publicMember, false);
assert.equal((await a.req('delete-post', { id: rid })).status, 200);
assert.equal((await a.req('review/' + rid)).status, 404);
await a.req('auth/logout', {});
assert.equal((await a.req('profile-appearance')).status, 401);
console.log(
  'PASS: real local Worker profile/review routes, onboarding/auth/CSRF, private account isolation, public profile projection, review ownership and ' +
    (photo
      ? 'R2 photo upload/read/replacement/removal boundaries.'
      : 'text preferences. Set PROFILE_UPLOAD_FIXTURE for real image-storage checks.'),
);
