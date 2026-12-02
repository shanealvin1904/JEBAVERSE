import { scriptOffset, functionSource } from './support/script-source.mjs';
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source = fs.readFileSync('src/cinema/scripts/recommendations.js', 'utf8');
const fn = source.slice(
  scriptOffset(source, 'function discoverySeed'),
  scriptOffset(source, 'async function discoveryFetch'),
);
const c = vm.createContext({
  films: [
    { id: 0, tmdb: 10 },
    { id: 1, tmdb: 20 },
    { id: 2, tmdb: 30 },
  ],
  state: { diary: [], watch: [] },
  lastSelected: null,
});
vm.runInContext(fn, c);
assert.equal(c.discoverySeed(), null);
c.state.watch = [0];
assert.equal(c.discoverySeed().film.tmdb, 10);
c.state.diary = [{ film: 1, rating: 4 }];
assert.equal(c.discoverySeed().film.tmdb, 20);
c.state.diary.push({ film: 2, rating: 1 });
assert.equal(c.discoverySeed().film.tmdb, 20);
c.lastSelected = { id: 2, tmdb: 30 };
assert.equal(c.discoverySeed().film.tmdb, 30);
c.lastSelected = { id: 2, tmdb: 999 };
assert.equal(c.discoverySeed().film.tmdb, 20);
console.log(
  'PASS: cold start, watchlist seed, positive rating seed, low-rating exclusion, recent selection and stale-ID guard.',
);
let wake,
  now = 2000,
  renders = 0,
  route = 'discover',
  query = '';
const doc = {
    hidden: false,
    addEventListener: (_, fn) => (wake = fn),
    querySelector: () => ({ value: query }),
  },
  dialog = { open: false };
vm.runInNewContext(
  source.slice(scriptOffset(source, "document.addEventListener('visibilitychange'")),
  {
    document: doc,
    dialog,
    page: () => route,
    Date: { now: () => now },
    discoveryLastRender: 1000,
    render: () => renders++,
  },
);
assert.equal(renders, 1);
wake();
assert.equal(renders, 1, 'a quick tab return must not replace the active homepage');
now = 602000;
wake();
assert.equal(renders, 2);
dialog.open = true;
wake();
assert.equal(renders, 2);
dialog.open = false;
doc.hidden = true;
wake();
assert.equal(renders, 2);
doc.hidden = false;
query = 'Dune';
wake();
assert.equal(renders, 2);
query = '';
route = 'film/414906';
wake();
assert.equal(renders, 2);
console.log(
  'PASS: tab returns preserve fresh home content, open dialogs, searches and movie pages.',
);
