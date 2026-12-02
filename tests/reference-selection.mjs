import { scriptOffset, functionSource } from './support/script-source.mjs';
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const source = fs.readFileSync('src/cinema/scripts/reference-experience.js', 'utf8');
const context = vm.createContext({});
vm.runInContext(
  source.slice(
    scriptOffset(source, 'function referenceTitleLines'),
    scriptOffset(source, 'let referenceArtwork'),
  ) + ';this.Selection=ReferenceFilmSelection;',
  context,
);
for (const title of [
  'The Batman',
  'Everything Everywhere All at Once',
  'Spider-Man: Across the Spider-Verse',
  'An exceptionally long film title with many words that must stay readable',
]) {
  const lines = context.referenceTitleLines(title);
  assert.equal(lines.join(' '), title);
  assert.ok(lines.length <= 3);
  assert.ok(lines.every(Boolean));
}
const movies = [
    { tmdb: 1, title: 'First film' },
    { tmdb: 2, title: 'Second film' },
    { tmdb: 3, title: 'Third film' },
  ],
  pending = [],
  paints = [];
let connected = true,
  owner = 'a';
const selection = new context.Selection(
  movies,
  (id) => new Promise((resolve, reject) => pending.push({ id, resolve, reject })),
  (film, movie) => paints.push({ film: film.tmdb, movie }),
  () => connected && owner === 'a',
);
const first = selection.select(0),
  second = selection.step(1);
assert.deepEqual(
  paints.map((p) => p.film),
  [1, 2],
);
pending[0].resolve({ runtime: 100 });
await first;
assert.equal(paints.length, 2, 'late responses never repaint a newer selection');
pending[1].resolve({ runtime: 120 });
await second;
assert.equal(paints.at(-1).movie.runtime, 120);
const third = selection.step(1);
owner = 'b';
pending[2].resolve({ runtime: 130 });
await third;
assert.equal(paints.at(-1).movie, null, 'account changes block pending metadata');
owner = 'a';
const detached = selection.step(1);
assert.equal(selection.index, 0, 'Next wraps to the first film');
connected = false;
pending[3].resolve({ runtime: 140 });
await detached;
assert.equal(paints.at(-1).movie, null, 'detached views cannot repaint');
connected = true;
const disposed = selection.step(-1);
assert.equal(selection.index, 2, 'Previous wraps to the last film');
selection.dispose();
pending[4].resolve({ runtime: 150 });
await disposed;
assert.equal(paints.at(-1).movie, null, 'disposed requests cannot repaint');
const failed = selection.select(0);
pending[5].reject(new Error('Offline'));
await failed;
assert.equal(paints.at(-1).film, 1, 'film selection still works when metadata fails');
const html = fs.readFileSync('public/cinema/index.html', 'utf8');
assert.ok(html.includes('generated/index.'));
assert.ok(!html.includes('studio-nav.js'));
assert.ok(!html.includes('type-edition.js'));
console.log(
  'PASS: title preservation, wraparound, latest-request/account/view guards and failure recovery.',
);
