import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
let next = 0,
  timers = new Map(),
  rendered = [],
  reduced = false,
  motion = true,
  events = {},
  pageEvents = {};
const classes = new Set(),
  curtain = { className: '', innerHTML: '', offsetWidth: 1, setAttribute() {} };
const main = {
  classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) },
  setAttribute() {},
  removeAttribute() {},
};
const document = {
  hidden: false,
  createElement: () => curtain,
  body: { append() {} },
  addEventListener: (n, f) => (events[n] = f),
};
const window = {
  onhashchange: (e) => rendered.push(e.route),
  addEventListener: (n, f) => (pageEvents[n] = f),
};
let preferenceChanged, reducedChanged;
const query = {
  get matches() {
    return reduced;
  },
  addEventListener: (_, fn) => (reducedChanged = fn),
};
const context = {
  document,
  window,
  main,
  matchMedia: () => query,
  sceneMotionEnabled: () => motion,
  MutationObserver: class {
    constructor(fn) {
      preferenceChanged = fn;
    }
    observe() {}
    disconnect() {}
  },
  setTimeout: (fn, ms) => {
    timers.set(++next, { fn, ms });
    return next;
  },
  clearTimeout: (id) => timers.delete(id),
};
vm.runInNewContext(fs.readFileSync('src/cinema/scripts/page-transitions.js', 'utf8'), context);
window.onhashchange({ route: 'first' });
const stale = [...timers.values()];
window.onhashchange({ route: 'second' });
stale.forEach((t) => t.fn());
assert.equal(rendered.length, 0, 'a superseded animation cannot navigate');
for (const t of [...timers.values()].sort((a, b) => a.ms - b.ms)) t.fn();
assert.deepEqual(rendered, ['second']);
assert.equal(curtain.className, '');
assert.equal(classes.size, 0);
reduced = true;
window.onhashchange({ route: 'reduced' });
assert.equal(rendered.at(-1), 'reduced');
assert.equal(timers.size, 0);
reduced = false;
motion = false;
window.onhashchange({ route: 'paused' });
assert.equal(rendered.at(-1), 'paused');
assert.equal(timers.size, 0);
motion = true;
window.onhashchange({ route: 'background' });
document.hidden = true;
events.visibilitychange();
assert.equal(rendered.at(-1), 'background');
assert.equal(timers.size, 0);
assert.equal(curtain.className, '');
assert.equal(classes.size, 0);
console.log(
  'PASS: latest navigation wins, reduced motion/pause bypass the curtain, and backgrounding cannot strand or duplicate navigation.',
);
document.hidden = false;
window.onhashchange({ route: 'pause-during-entry' });
motion = false;
preferenceChanged();
assert.equal(rendered.at(-1), 'pause-during-entry');
assert.equal(timers.size, 0);
assert.equal(curtain.className, '');
motion = true;
window.onhashchange({ route: 'reduce-during-entry' });
reduced = true;
reducedChanged();
assert.equal(rendered.at(-1), 'reduce-during-entry');
assert.equal(timers.size, 0);
assert.equal(curtain.className, '');
assert.equal(rendered.filter((route) => route === 'reduce-during-entry').length, 1);
console.log(
  'PASS: changing motion preferences during the transition immediately settles the newest page exactly once.',
);
