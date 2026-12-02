import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const events = {},
  documentEvents = {},
  pending = new Map(),
  classes = new Set(),
  callbacks = [];
let sequence = 0,
  observed = 0,
  disconnected = 0,
  reduced = false;
function classList(set = new Set()) {
  return {
    contains: (value) => set.has(value),
    add: (value) => set.add(value),
    toggle: (value, on) => (on ? set.add(value) : set.delete(value)),
  };
}
function style() {
  const values = new Map();
  return {
    values,
    setProperty: (name, value) => values.set(name, value),
    removeProperty: (name) => values.delete(name),
  };
}
let rect = { top: -250, bottom: 902, height: 1152 };
const scene = {
  isConnected: true,
  classList: classList(new Set(['opening-scroll'])),
  getBoundingClientRect: () => rect,
  style: style(),
};
let headingTop = 700;
const heading = {
  isConnected: true,
  firstChild: null,
  classList: classList(),
  getBoundingClientRect: () => ({ top: headingTop }),
  style: style(),
  querySelector() {
    return this.firstChild;
  },
  append(node) {
    this.firstChild = node;
  },
};
const section = {
  isConnected: true,
  classList: classList(),
  getBoundingClientRect: () => ({ top: 650 }),
  style: style(),
};
const main = {
  querySelectorAll: (selector) =>
    selector === '[data-atlas-scene]'
      ? [scene]
      : selector === '.atlas-reveal'
        ? [section]
        : [heading],
};
const document = {
  hidden: false,
  body: { classList: classList(classes) },
  createElement: () => ({ className: '', append() {} }),
  querySelector: () => main,
  addEventListener: (name, fn) => (documentEvents[name] = fn),
};
let intersection;
const context = {
  document,
  innerHeight: 720,
  innerWidth: 1280,
  matchMedia: () => ({
    get matches() {
      return reduced;
    },
    addEventListener: (name, fn) => (events.reduce = fn),
  }),
  requestAnimationFrame: (fn) => {
    pending.set(++sequence, fn);
    return sequence;
  },
  cancelAnimationFrame: (id) => pending.delete(id),
  addEventListener: (name, fn) => (events[name] = fn),
  IntersectionObserver: class {
    constructor(fn) {
      intersection = fn;
    }
    observe() {
      observed++;
    }
    unobserve() {}
    disconnect() {
      disconnected++;
    }
  },
  MutationObserver: class {
    constructor(fn) {
      callbacks.push(fn);
    }
    observe() {}
    disconnect() {
      disconnected++;
    }
  },
};
vm.runInNewContext(fs.readFileSync('src/cinema/scripts/cinema-motion.js', 'utf8'), context);
function flush() {
  const batch = [...pending.values()];
  pending.clear();
  batch.forEach((fn) => fn());
}
assert.equal(context.cinemaScrollProgress({ top: -216, height: 1152 }, 720, true), 0.5);
assert.equal(context.cinemaScrollProgress({ top: 100, height: 1152 }, 720, true), 0);
assert.equal(context.cinemaScrollProgress({ top: -900, height: 1152 }, 720, true), 1);
assert.equal(pending.size, 1);
events.scroll();
events.scroll();
assert.equal(pending.size, 1);
flush();
assert.equal(scene.style.values.get('--scene-scroll'), '0.5787');
assert.equal(heading.style.values.get('--type-progress'), '0.0000');
assert.equal(pending.size, 0, 'scroll motion never starts an endless frame loop');
headingTop = 200;
events.scroll();
flush();
assert.equal(heading.style.values.get('--type-progress'), '1.0000');
headingTop = 700;
events.scroll();
flush();
assert.equal(
  heading.style.values.get('--type-progress'),
  '0.0000',
  'the type reveal follows reverse scrolling',
);
rect = { top: -1100, bottom: 52, height: 1152 };
events.scroll();
flush();
assert.ok(classes.has('home-scrolled'), 'the header becomes a compact edge menu after the opening');
classes.add('motion-off');
callbacks[1]();
assert.equal(scene.style.values.size, 0);
assert.equal(heading.style.values.size, 0);
assert.ok(!classes.has('home-scrolled'));
events.scroll();
assert.equal(pending.size, 0);
classes.delete('motion-off');
reduced = true;
events.reduce();
events.scroll();
assert.equal(pending.size, 0);
reduced = false;
document.hidden = true;
events.scroll();
assert.equal(pending.size, 0);
document.hidden = false;
documentEvents.visibilitychange();
assert.equal(pending.size, 1);
intersection([{ isIntersecting: true, target: section }]);
assert.ok(section.classList.contains('atlas-visible'));
events.pagehide();
assert.equal(pending.size, 0);
assert.equal(disconnected, 3);
events.pageshow({ persisted: true });
assert.equal(pending.size, 1);
flush();
assert.equal(observed, 1, 'completed reveals are not observed again');
console.log(
  'PASS: scroll zoom, reversible typography, compact header, one frame per event, pause/reduced-motion reset and page lifecycle cleanup.',
);
