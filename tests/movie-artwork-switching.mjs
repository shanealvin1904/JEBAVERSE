import { scriptOffset, functionSource } from './support/script-source.mjs';
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source = fs.readFileSync('src/cinema/scripts/reference-experience.js', 'utf8'),
  requests = [],
  timers = new Map();
let timer = 0;
class FakeImage {
  naturalWidth = 0;
  set src(url) {
    this.url = url;
    requests.push(this);
  }
  async decode() {}
}
const context = vm.createContext({
  Image: FakeImage,
  account: { id: 'a' },
  myArtwork: new Map(),
  sceneImageURL: (path, size) => (path ? 'https://image.tmdb.org/t/p/' + size + path : ''),
  setTimeout: (fn) => {
    timers.set(++timer, fn);
    return timer;
  },
  clearTimeout: (id) => timers.delete(id),
  sceneMotionEnabled: () => false,
});
vm.runInContext(
  source.slice(
    scriptOffset(source, 'class ReferenceFilmSelection'),
    scriptOffset(source, 'let referenceArtwork'),
  ) + ';this.Selection=ReferenceFilmSelection;',
  context,
);
vm.runInContext(
  'let referenceArtwork=new Map(),referenceArtworkOwner=null;' +
    source.slice(
      scriptOffset(source, 'function referenceImage'),
      scriptOffset(source, 'function referenceFilmPool'),
    ),
  context,
);
function imageNode() {
  const attributes = new Map();
  return {
    hidden: false,
    getAttribute: (name) => attributes.get(name),
    set src(value) {
      attributes.set('src', value);
    },
    removeAttribute: (name) => attributes.delete(name),
    get src() {
      return attributes.get('src');
    },
  };
}
const background = imageNode(),
  image = imageNode(),
  message = { hidden: true, textContent: '' },
  opening = { dataset: {} },
  nodes = {
    '.ref-surround': background,
    '.ref-fixed-image': image,
    '.opening-art-message': message,
    '.ref-opening': opening,
  },
  root = { querySelector: (selector) => nodes[selector] };
const films = [1, 2, 3, 4].map((id) => ({ tmdb: id, title: 'Film ' + id })),
  metadata = (id) => ({
    backdrop_path: '/bg' + id + '.jpg',
    images: {
      backdrops: [
        { file_path: '/bg' + id + '.jpg', iso_639_1: null, aspect_ratio: 1.78 },
        { file_path: '/still' + id + '.jpg', iso_639_1: null, aspect_ratio: 1.78 },
      ],
    },
  });
let connected = true,
  title = '';
const selection = new context.Selection(
  films,
  (id) =>
    context
      .referencePrepareArtwork(films[id - 1], metadata(id), 'a')
      .then((openingArtwork) => ({ openingArtwork })),
  (film, movie) => {
    title = film.title;
    if (movie?.openingArtwork) context.referenceApplyArtwork(root, movie.openingArtwork);
  },
  () => connected && context.account.id === 'a',
);
async function finish(id, fail = false) {
  for (const request of requests.filter(
    (request) => request.url.includes(id + '.jpg') && request.onload,
  )) {
    if (fail) request.onerror();
    else {
      request.naturalWidth = 1280;
      await request.onload();
    }
  }
}
const first = selection.select(0),
  second = selection.step(1);
assert.equal(title, 'Film 2');
await finish(2);
await second;
assert.equal(opening.dataset.movie, '2');
assert.ok(image.src.endsWith('/still2.jpg'));
await finish(1);
await first;
assert.equal(
  opening.dataset.movie,
  '2',
  'late first-film images cannot overwrite a newer selection',
);
assert.ok(background.src.endsWith('/bg2.jpg'));
const count = requests.length;
await selection.step(-1);
assert.equal(requests.length, count, 'returning to a prepared film reuses its images');
assert.equal(opening.dataset.movie, '1');
assert.ok(image.src.endsWith('/still1.jpg'));
assert.equal(image.alt, 'Scene from Film 1');
const missing = selection.select(2);
await finish(3, true);
await missing;
assert.equal(opening.dataset.movie, '3');
assert.equal(image.hidden, true);
assert.equal(image.src, undefined, 'failed artwork clears the previous movie');
assert.equal(message.hidden, false);
const retryCount = requests.length,
  retry = selection.select(2);
assert.equal(requests.length, retryCount + 2, 'failed images can be retried');
await finish(3);
await retry;
assert.equal(image.hidden, false);
assert.equal(message.hidden, true);
assert.ok(image.src.endsWith('/still3.jpg'));
const stale = selection.select(3);
context.account.id = 'b';
await finish(4);
await stale;
assert.equal(opening.dataset.movie, '3', 'changed accounts block pending artwork commits');
assert.equal(timers.size, 0);
const timeout = context.referencePreloadImage('/timeout.jpg');
[...timers.values()].forEach((fn) => fn());
assert.equal(await timeout, false);
assert.equal(timers.size, 0);
console.log(
  'PASS: per-film artwork, fast-click race protection, cached return selection, image failure/retry, account guard and preload timeout cleanup.',
);
