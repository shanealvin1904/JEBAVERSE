import assert from 'node:assert/strict';
import { tsLoader } from './support/load-ts.mjs';
let payload = { poster: '/verified.jpg' },
  fetched = [];
const db = {
  prepare() {
    return {
      bind() {
        return this;
      },
      async first() {
        return { payload: JSON.stringify(payload), expires: Date.now() + 999999 };
      },
      async run() {},
    };
  },
};
const art = tsLoader({
  fetch: async (url) => {
    fetched.push(url);
    return new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'image/jpeg' } });
  },
})('lib/movie-art.ts');
const reward = { id: 'batman-film-1', tmdb: 414906 };
let r = await art.movieArtworkResponse(
  new Request('https://jeba.test/api/collectible-preview/batman-film-1?download=1'),
  db,
  {},
  reward,
  true,
);
assert.equal(r.status, 302);
assert.equal(r.headers.get('content-disposition'), null);
assert.ok(r.headers.get('location').startsWith('https://image.tmdb.org/'));
r = await art.movieArtworkResponse(
  new Request('https://jeba.test/api/collectible/batman-film-1?download=1'),
  db,
  {},
  reward,
);
assert.equal(r.status, 200);
assert.ok(r.headers.get('content-disposition').includes('attachment'));
assert.equal(r.headers.get('content-type'), 'image/jpeg');
assert.equal((await r.arrayBuffer()).byteLength, 3);
payload = { poster: 'https://evil.test/image.jpg' };
assert.equal(await art.movieArtwork(db, {}, 414906), null);
assert.ok(fetched.every((url) => url.startsWith('https://image.tmdb.org/')));
console.log(
  'PASS: movie-poster source validation, thumbnail redirect, preview/download separation and streamed image downloads.',
);
