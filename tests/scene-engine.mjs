import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source = fs.readFileSync('src/cinema/scripts/scene-engine.js', 'utf8');
let requests = [],
  changes = [],
  timers = new Map(),
  nextTimer = 0;
const listeners = new Map(),
  query = { matches: false, addEventListener() {}, removeEventListener() {} };
const element = () => ({
  children: [],
  dataset: {},
  classList: {
    values: new Set(),
    add(s) {
      this.values.add(s);
    },
    remove(s) {
      this.values.delete(s);
    },
    toggle(s, v) {
      v ? this.values.add(s) : this.values.delete(s);
    },
  },
  append(child) {
    this.children.push(child);
  },
  remove() {
    this.removed = true;
  },
});
class Image {
  set src(value) {
    this.url = value;
    requests.push(this);
  }
}
const document = {
  hidden: false,
  createElement: element,
  addEventListener: (name, fn) => listeners.set(fn, name),
  removeEventListener: (_name, fn) => listeners.delete(fn),
};
const context = {
  document,
  Image,
  navigator: {},
  matchMedia: () => query,
  setTimeout: (fn) => {
    timers.set(++nextTimer, fn);
    return nextTimer;
  },
  clearTimeout: (id) => timers.delete(id),
};
context.window = context;
vm.runInNewContext(source, context);
const { filmSceneImages, sceneImageURL, MovingBackdrop } = context.window;
assert.equal(sceneImageURL('/a.jpg'), 'https://image.tmdb.org/t/p/w1280/a.jpg');
for (const bad of [
  'https://other.example/a.jpg',
  '/../a.jpg',
  '/evil.svg',
  '/bad.jpg?token=secret',
  '/a/b.jpg',
])
  assert.equal(sceneImageURL(bad), '');
const images = filmSceneImages({
  backdrop_path: '/a.jpg',
  images: {
    backdrops: [
      { file_path: '/a.jpg' },
      { file_path: '/b.jpg' },
      { file_path: 'https://other.example/c.jpg' },
    ],
  },
});
assert.equal(images.length, 2);
assert.equal(
  filmSceneImages({}, { image: 'https://image.tmdb.org/t/p/w500/poster.jpg' }).length,
  1,
);
const host = element(),
  scene = new MovingBackdrop(host, images, { onChange: (i, manual) => changes.push([i, manual]) });
requests.shift().onload();
await new Promise(setImmediate);
assert.equal(scene.index, 0);
assert.equal(host.children[0].src, images[0].url);
scene.setMotion(false);
assert.equal(timers.size, 0);
assert.equal(host.classList.values.has('motion-paused'), true);
scene.select(1, true);
requests.shift().onload();
await new Promise(setImmediate);
assert.equal(scene.index, 1);
assert.deepEqual(changes.at(-1), [1, true]);
scene.setMotion(true);
assert.equal(timers.size, 1);
document.hidden = true;
scene.visibility();
assert.equal(timers.size, 0);
document.hidden = false;
query.matches = true;
scene.setMotion(true);
assert.equal(scene.moving, false);
assert.equal(timers.size, 0);
scene.select(0);
const pending = requests.shift();
scene.destroy();
pending.onload();
await new Promise(setImmediate);
assert.equal(scene.index, 1, 'late images must not update disposed scenes');
assert.equal(listeners.size, 0);
assert.equal(
  host.children.every((image) => image.removed),
  true,
);
query.matches = false;
const fallback = new MovingBackdrop(element(), images);
requests.shift().onerror();
await new Promise(setImmediate);
requests.shift().onload();
await new Promise(setImmediate);
assert.equal(fallback.index, 1, 'broken backdrops fall through to another image');
fallback.destroy();
const pinned = new MovingBackdrop(element(), images, { cycle: false });
requests.shift().onload();
await new Promise(setImmediate);
assert.equal(pinned.moving, true, 'chosen artwork can still move');
assert.equal(timers.size, 0, 'chosen artwork never rotates away automatically');
pinned.select(1);
requests.shift().onerror();
await new Promise(setImmediate);
requests.shift().onload();
await new Promise(setImmediate);
assert.equal(pinned.index, 0, 'chosen scenes retain a failed-image fallback');
assert.equal(timers.size, 0);
pinned.destroy();
const html = fs.readFileSync('public/cinema/index.html', 'utf8'),
  login = fs.readFileSync('public/cinema/login.html', 'utf8'),
  api = fs.readFileSync('app/api/[...path]/route.ts', 'utf8');
assert.doesNotMatch(
  html + login,
  /<video|<iframe|youtube-engine|free-playback|native-engine|playback\.js|\.mp4/i,
);
assert.ok(api.includes('append_to_response=credits,images'));
assert.doesNotMatch(api, /resolveFreeTrailers|resolveNativePreviews/);
console.log(
  'PASS: film-owned TMDB images, URL validation, deduplication, manual selection, pause/reduced motion, hidden-tab suspension, failed images, close cancellation and video removal.',
);
