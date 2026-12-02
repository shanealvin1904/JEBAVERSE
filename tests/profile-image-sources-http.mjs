import fs from 'node:fs';
import assert from 'node:assert/strict';
const base = process.env.TEST_ORIGIN || 'http://127.0.0.1:5173';
assert.ok(
  ['localhost', '127.0.0.1'].includes(new URL(base).hostname),
  'Disposable local environment only.',
);
const fixture = process.env.PROFILE_UPLOAD_FIXTURE
  ? fs.readFileSync(process.env.PROFILE_UPLOAD_FIXTURE)
  : null;
function client() {
  const cookies = new Map();
  return {
    async req(path, body, origin = base) {
      const binary = body instanceof Uint8Array,
        r = await fetch(base + '/api/' + path, {
          method: body === undefined ? 'GET' : 'POST',
          headers: {
            Origin: origin,
            Cookie: [...cookies].map(([k, v]) => k + '=' + v).join('; '),
            ...(body === undefined
              ? {}
              : { 'Content-Type': binary ? 'image/jpeg' : 'application/json' }),
          },
          body: body === undefined ? undefined : binary ? body : JSON.stringify(body),
          redirect: 'manual',
        });
      for (const raw of r.headers.getSetCookie()) {
        const part = raw.split(';')[0],
          at = part.indexOf('=');
        if (/Max-Age=0/.test(raw)) cookies.delete(part.slice(0, at));
        else cookies.set(part.slice(0, at), part.slice(at + 1));
      }
      const bytes = new Uint8Array(await r.arrayBuffer());
      let data = null;
      try {
        data = JSON.parse(new TextDecoder().decode(bytes));
      } catch {}
      return { status: r.status, data, bytes, headers: r.headers };
    },
  };
}
const anon = client(),
  a = client(),
  b = client(),
  suffix = crypto.randomUUID().slice(0, 8);
for (const path of [
  'profile-image-search?kind=avatar&q=Robert',
  'profile-image-options?kind=avatar&source=person&id=11288',
])
  assert.equal((await anon.req(path)).status, 401);
assert.equal((await anon.req('profile-tmdb-image', {})).status, 401);
for (const [index, c] of [a, b].entries()) {
  assert.equal(
    (
      await c.req('auth/signup', {
        email: 'image_' + index + '_' + suffix + '@example.test',
        username: 'image_' + index + '_' + suffix,
        password: 'A local-only image source test phrase!',
      })
    ).status,
    201,
  );
  assert.equal(
    (await c.req('character', { character: 'batman', name: 'Local image source ' + index })).status,
    200,
  );
}
const bob = (await b.req('me')).data.user.id;
let options = await a.req('profile-image-options?kind=avatar&source=person&id=11288');
assert.equal(options.status, 200, options.data?.error);
const portrait = options.data.images[0].path;
assert.equal(
  (
    await a.req('profile-tmdb-image', {
      kind: 'avatar',
      source: 'person',
      id: 11288,
      path: portrait,
      userId: bob,
    })
  ).status,
  200,
);
let me = (await a.req('me')).data.user,
  appearance = JSON.parse(me.appearance);
assert.equal(appearance.avatarType, 'tmdb');
assert.equal(appearance.avatarSource, 'person');
assert.equal(appearance.avatarPath, portrait);
assert.equal(JSON.parse((await b.req('me')).data.user.appearance).avatarType, undefined);
options = await a.req('profile-image-options?kind=backdrop&source=movie&id=414906');
assert.equal(options.status, 200, options.data?.error);
const cover = options.data.images[1]?.path || options.data.images[0].path;
assert.equal(
  (
    await a.req('profile-tmdb-image', {
      kind: 'backdrop',
      source: 'movie',
      id: 414906,
      path: cover,
    })
  ).status,
  200,
);
appearance = JSON.parse((await a.req('me')).data.user.appearance);
assert.equal(appearance.backdropPath, cover);
assert.equal(appearance.avatarPath, portrait);
assert.equal(
  (
    await a.req('profile-tmdb-image', {
      kind: 'avatar',
      source: 'person',
      id: 11288,
      path: '/wrong-person.jpg',
    })
  ).status,
  400,
);
assert.equal(
  (
    await a.req(
      'profile-tmdb-image',
      { kind: 'avatar', source: 'person', id: 11288, path: portrait },
      'https://foreign.test',
    )
  ).status,
  403,
);
const p = (await a.req('profile-appearance')).data.profile;
assert.equal(
  (
    await a.req('profile-appearance', {
      name: p.name,
      bio: 'Local test bio.',
      appearance: p.appearance,
    })
  ).status,
  200,
);
assert.equal(JSON.parse((await a.req('me')).data.user.appearance).avatarPath, portrait);
if (fixture) {
  const upload = await a.req('profile-media?kind=avatar', fixture);
  assert.equal(upload.status, 200, upload.data?.error);
  appearance = JSON.parse((await a.req('me')).data.user.appearance);
  assert.equal(appearance.avatarType, 'upload');
  assert.equal(appearance.backdropPath, cover);
  const image = await b.req('profile-media/' + upload.data.id);
  assert.equal(image.status, 200);
  assert.equal(image.headers.get('content-type'), 'image/jpeg');
  assert.equal(image.bytes.length, fixture.length);
  assert.equal((await anon.req('profile-media/' + upload.data.id)).status, 401);
  assert.equal(
    (
      await a.req('profile-tmdb-image', {
        kind: 'avatar',
        source: 'person',
        id: 11288,
        path: portrait,
      })
    ).status,
    200,
  );
  assert.equal(JSON.parse((await a.req('me')).data.user.appearance).avatarType, 'tmdb');
  await a.req('profile-media-remove', { kind: 'avatar' });
}
await a.req('auth/logout', {});
assert.equal((await a.req('profile-image-options?kind=avatar&source=person&id=11288')).status, 401);
console.log(
  'PASS: real local Worker image choices, TMDB portrait/backdrop persistence, profile round-trip, account/origin boundaries and ' +
    (fixture
      ? 'real device JPEG storage plus switching back to TMDB.'
      : 'TMDB persistence. Set PROFILE_UPLOAD_FIXTURE to verify real device storage.'),
);
