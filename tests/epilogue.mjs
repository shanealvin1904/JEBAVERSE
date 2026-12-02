import { scriptOffset } from './support/script-source.mjs';
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source = fs.readFileSync('src/cinema/scripts/epilogue.js', 'utf8'),
  callbacks = {},
  query = { matches: false, addEventListener() {} };
let rafs = new Map(),
  next = 0;
const context = {
  document: {
    hidden: false,
    body: { classList: { contains: () => false } },
    addEventListener: (name, fn) => (callbacks[name] = fn),
  },
  MutationObserver: class {
    observe() {}
  },
  matchMedia: () => query,
  sessionStorage: { getItem: () => null, setItem() {} },
  addEventListener() {},
  requestAnimationFrame: (fn) => {
    rafs.set(++next, fn);
    return next;
  },
  cancelAnimationFrame: (id) => rafs.delete(id),
};
context.window = context;
vm.runInNewContext(source, context);
const { Timeline, frames } = context.JebaEpilogue;
assert.equal(Object.keys(frames).length, 6);
for (const [id, scenes] of Object.entries(frames)) {
  assert.equal(scenes.length, 4, id);
  assert.equal(scenes.at(-1)[3], 'rewind');
  for (const scene of scenes) {
    assert.ok(scene[0] && scene[1] && scene[2] && scene[3]);
    assert.ok(scene[2].length <= 210, 'captions are short enough to read');
    assert.doesNotMatch(scene[2], /[<>]/);
  }
}
const t = new Timeline();
for (let i = 0; i < 20; i++) t.step(1000);
assert.equal(t.index, 0, 'a paused story never advances');
t.playing = true;
for (let i = 0; i < 8; i++) t.step(1000);
assert.equal(t.index, 1);
t.playing = false;
const elapsed = t.elapsed;
t.step(99999);
assert.equal(t.elapsed, elapsed);
t.select(3);
assert.equal(t.index, 3);
assert.equal(t.ended, false);
t.playing = true;
for (let i = 0; i < 8; i++) t.step(1000);
assert.equal(t.ended, true);
assert.equal(t.playing, false);
t.step(1000);
assert.equal(t.index, 3, 'the final scene does not loop or auto-acknowledge');
t.select(-100);
assert.equal(t.index, 0);
assert.equal(t.ended, false);
t.select(100);
assert.equal(t.index, 3);
assert.equal(t.elapsed, 0);
t.select(0);
t.playing = true;
t.step(500000);
assert.equal(t.index, 0, 'large suspended-tab gaps cannot skip the whole story');
assert.doesNotMatch(
  source,
  /fetch\(|XMLHttpRequest|story-epilogue|\.mp4|youtube|<video|<iframe/,
  'the player cannot silently write progress or depend on video hosting',
);
const journey = fs.readFileSync('src/cinema/scripts/journey.js', 'utf8');
assert.ok(
  scriptOffset(journey, "if(!journeyProgress.story.epilogueRead)await api('story-epilogue',{})") >=
    0,
);
assert.ok(scriptOffset(journey, 'onText:()=>renderJourney()') >= 0);
assert.ok(journey.includes('▶ Watch epilogue'));
assert.ok(
  fs
    .readFileSync('src/cinema/styles/epilogue.css', 'utf8')
    .match(/@media\s*\(prefers-reduced-motion\s*:\s*reduce\)/),
);
console.log(
  'PASS: six authored four-scene epilogues, readable captions, pause/resume timing, manual scene selection, bounded suspended time, non-looping endings, no player-side XP/progress writes and text/replay/reduced-motion integration.',
);
// Exercise the real player controller with a minimal DOM and deterministic frames.
function node() {
  return {
    isConnected: false,
    dataset: {},
    style: { setProperty() {} },
    classList: { toggle() {} },
    events: {},
    parts: new Map(),
    setAttribute(name, value) {
      this[name] = value;
    },
    querySelector(selector) {
      if (!this.parts.has(selector)) this.parts.set(selector, node());
      return this.parts.get(selector);
    },
    querySelectorAll() {
      return this.dots || (this.dots = Array.from({ length: 4 }, node));
    },
    addEventListener(name, fn) {
      this.events[name] = fn;
    },
    replaceChildren(...children) {
      this.children = children;
    },
  };
}
context.document.createElement = node;
context.document.createTextNode = (s) => s;
context.scrollTo = () => {};
const host = {
  replaceChildren(root) {
    if (this.root) this.root.isConnected = false;
    this.root = root;
    root.isConnected = true;
  },
};
let continued = 0,
  read = 0;
const options = (id = 'batman', user = 'test') => ({
  progress: {
    character: { id, name: id },
    story: { epilogue: { title: 'Epilogue' }, epilogueRead: false, chapter: 1 },
  },
  userId: user,
  host,
  onText: () => read++,
  onContinue: async () => continued++,
});
const ui = context.JebaEpilogue;
assert.equal(ui.mount(options()), true);
assert.equal(rafs.size, 1);
const root = host.root;
assert.equal(root.querySelector('[data-ep-action="continue"]').hidden, true);
function clock(time) {
  const work = [...rafs];
  rafs.clear();
  for (const [, fn] of work) fn(time);
}
clock(1);
for (let i = 1; i <= 8; i++) clock(1 + i * 1000);
assert.equal(root.querySelector('.ep-caption h2').textContent, frames.batman[1][1]);
assert.equal(continued, 0, 'automatic scene progression does not enter the chapter');
context.document.hidden = true;
callbacks.visibilitychange();
assert.equal(rafs.size, 0);
assert.equal(root.dataset.playing, 'false');
context.document.hidden = false;
async function click(action, scene) {
  const button = {
    dataset: scene === undefined ? { epAction: action } : { epScene: String(scene) },
    closest() {
      return this;
    },
    isConnected: true,
  };
  await host.root.events.click({ target: button });
  return button;
}
await click(null, 2);
assert.equal(root.querySelector('.ep-caption h2').textContent, frames.batman[2][1]);
assert.equal(root.dataset.sceneStatic, 'true', 'manually selected paused scenes stay visible');
assert.equal(rafs.size, 0);
await click('text');
assert.equal(read, 1);
assert.equal(continued, 0);
assert.equal(ui.textMode(), true);
assert.equal(
  ui.mount(options()),
  false,
  'text mode cannot re-open the animation on a progress refresh',
);
ui.replay();
assert.equal(ui.mount(options()), true);
await click(null, 3);
await click('continue');
assert.equal(continued, 1);
assert.equal(ui.textMode(), false);
assert.equal(ui.mount(options()), false);
assert.equal(rafs.size, 0);
query.matches = true;
for (const id of Object.keys(frames)) {
  assert.equal(ui.mount(options(id, 'reduced_' + id)), true);
  assert.equal(rafs.size, 0, 'reduced motion does not autoplay');
  for (let i = 0; i < 4; i++) {
    await click(null, i);
    assert.doesNotMatch(
      host.root.querySelector('.ep-stage').innerHTML,
      /undefined/,
      'every character scene has artwork',
    );
  }
  ui.dismiss();
}
console.log(
  'PASS: controller auto-play, persistent pause, hidden-tab suspension, visible manual scenes, no silent acknowledgements, replay/text-mode transitions, explicit chapter continuation and reduced-motion artwork for all six characters.',
);
