import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { tsLoader } from './support/load-ts.mjs';
import { functionSource } from './support/script-source.mjs';

const collection = tsLoader()('lib/collection-data.ts');
const clean = {
  watch: [0, 0, 1],
  diary: [{ id: 'entry-123', film: 0, date: '2026-12-02', rating: 4.5, review: 'A real review.' }],
  lists: [],
};
assert.deepEqual(
  JSON.parse(JSON.stringify(collection.normalizeCollection(clean, { strict: true }))).watch,
  [0, 1],
);
const poison = '</small><img src=x onerror="window.__xssProbe=1">';
for (const patch of [
  { rating: poison },
  { id: 'x\')"><img src=x onerror="window.__xssProbe=1">' },
  { date: '2026-02-31' },
  { film: -1 },
  { rating: 9 },
]) {
  assert.throws(
    () =>
      collection.normalizeCollection(
        { ...clean, diary: [{ ...clean.diary[0], ...patch }] },
        { strict: true },
      ),
    collection.CollectionError,
  );
}
for (const image of [
  'javascript:alert(1)',
  'https://image.tmdb.org/x" onerror="alert(1)',
  'https://image.tmdb.org.evil.test/t/p/w500/a.jpg',
  'https://user@image.tmdb.org/t/p/w500/a.jpg',
  'https://image.tmdb.org/t/p/w500/a.jpg?x="',
]) {
  assert.equal(collection.safeFilmImage(image), '');
  assert.throws(() =>
    collection.normalizeCollection(
      { ...clean, filmCache: [{ id: 12, tmdb: 414906, title: 'Film', image }] },
      { strict: true },
    ),
  );
}
assert.equal(
  collection.safeFilmImage('https://image.tmdb.org/t/p/w500/a.jpg'),
  'https://image.tmdb.org/t/p/w500/a.jpg',
);
const legacy = collection.normalizeCollection({
  ...clean,
  diary: [{ ...clean.diary[0], rating: poison }],
  owner: 'forged',
  xp: 999999,
});
assert.equal(legacy.diary[0].rating, 0);
assert.equal(legacy.owner, undefined);
assert.equal(legacy.xp, undefined);
assert.throws(() =>
  collection.normalizeCollection(
    { ...clean, lists: Array(301).fill({ id: 'list', films: [] }) },
    { strict: true },
  ),
);

class Element {
  constructor(tag) {
    this.tagName = tag;
    this.children = [];
    this.events = {};
  }
  append(...nodes) {
    this.children.push(...nodes);
  }
  addEventListener(name, handler) {
    this.events[name] = handler;
  }
  set innerHTML(_) {
    throw new Error('Untrusted diary rendering must not use an HTML sink.');
  }
}
let deleted;
const context = vm.createContext({
  document: { createElement: (tag) => new Element(tag) },
  films: [{ title: poison, image: 'https://image.tmdb.org/x" onerror="alert(1)' }],
  JebaCollection: collection,
  deleteEntry: (id) => (deleted = id),
});
vm.runInContext(
  functionSource(fs.readFileSync('src/cinema/scripts/app.js', 'utf8'), 'renderDiaryEntry'),
  context,
);
const entry = {
  id: "x');window.__xssProbe=1;//",
  film: 0,
  rating: poison,
  date: poison,
  review: poison,
  spoiler: true,
};
const rendered = context.renderDiaryEntry(entry);
assert.equal(rendered.children[0].src, undefined, 'An invalid poster URL never reaches src.');
const content = rendered.children[1];
assert.equal(content.children[1].textContent, poison, 'A title remains a literal text node.');
assert.equal(
  content.children[2].children[1].textContent,
  poison,
  'A review remains a literal text node.',
);
content.children.at(-1).events.click();
assert.equal(deleted, entry.id, 'The delete ID is passed as data through a bound handler.');
assert.equal(context.__xssProbe, undefined);
assert.equal(
  context.renderDiaryEntry({ ...entry, film: 999 }).children[1].children[1].textContent,
  'Unavailable film',
);
console.log(
  'PASS: bounded collection validation, URL allowlist, legacy normalization, text-only diary DOM and bound delete handlers.',
);

const preferences = collection.normalizeCollection({
  watch: [],
  diary: [],
  lists: [],
  recentSelections: [414906, 414906, 335984],
  discoveryGenre: '878',
  watchRegion: 'IN',
  sceneMotion: false,
  sceneFrames: { 414906: '/still.jpg' },
});
assert.deepEqual(JSON.parse(JSON.stringify(preferences.recentSelections)), [414906, 335984]);
assert.equal(preferences.sceneMotion, false);
assert.equal(preferences.sceneFrames['414906'], '/still.jpg');
assert.equal(preferences.discoveryGenre, '878');
