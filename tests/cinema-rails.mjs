import { scriptOffset, functionSource } from './support/script-source.mjs';
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source = fs.readFileSync('src/cinema/scripts/cinematic.js', 'utf8');
const classes = new Set(['grid']),
  handlers = new Map(),
  buttons = [],
  moves = [];
let reduced = false,
  motion = true;
const rail = {
  dataset: {},
  classList: { add: (name) => classes.add(name), remove: (name) => classes.delete(name) },
  querySelector: () => ({}),
  closest: () => ({ querySelector: () => ({ textContent: 'Trending this week' }) }),
  setAttribute() {},
  before() {},
  addEventListener: (name, fn) => handlers.set(name, fn),
  clientWidth: 1200,
  scrollBy: (options) => moves.push(options),
};
const context = {
  page: () => 'discover',
  sceneMotionEnabled: () => motion,
  document: {
    querySelector: () => ({ value: '' }),
    createElement: (tag) =>
      tag === 'div'
        ? { append() {} }
        : {
            setAttribute(_, value) {
              this.label = value;
            },
          },
  },
  main: { querySelectorAll: () => [rail] },
  matchMedia: () => ({ matches: reduced }),
};
context.document.createElement = (tag) => {
  if (tag === 'div')
    return {
      append(node) {
        if (node !== rail) buttons.push(node);
      },
    };
  return {
    setAttribute(_, value) {
      this.label = value;
    },
  };
};
vm.runInNewContext(
  source.slice(
    scriptOffset(source, 'function enhanceRails(){'),
    scriptOffset(source, 'const cinemaPreviousRender='),
  ),
  context,
);
context.enhanceRails();
assert.equal(
  classes.has('grid'),
  false,
  'horizontal rails must not inherit explicit collection columns',
);
assert.equal(classes.has('cinema-rail'), true);
assert.equal(buttons.length, 2);
assert.equal(buttons[0].label, 'Previous films in Trending this week');
context.enhanceRails();
assert.equal(buttons.length, 2, 'enhancing twice must not duplicate wrappers or controls');
buttons[1].onclick();
assert.equal(moves.at(-1).left, 960);
assert.equal(moves.at(-1).behavior, 'smooth');
motion = false;
buttons[0].onclick();
assert.equal(moves.at(-1).behavior, 'instant');
motion = true;
reduced = true;
buttons[1].onclick();
assert.equal(moves.at(-1).behavior, 'instant');
let prevented = false;
handlers.get('keydown')({
  target: rail,
  key: 'ArrowRight',
  preventDefault() {
    prevented = true;
  },
});
assert.ok(prevented);
assert.equal(moves.at(-1).left, 300);
assert.equal(moves.at(-1).behavior, 'instant');
console.log(
  'PASS: rails release collection columns, enhance once, and keep keyboard/button scrolling consistent with motion controls.',
);
