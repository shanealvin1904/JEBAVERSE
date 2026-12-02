import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const frames = new Map();
let next = 0,
  allowed = true;
const context = {
  Math,
  requestAnimationFrame: (fn) => {
    const id = ++next;
    frames.set(id, fn);
    return id;
  },
  cancelAnimationFrame: (id) => frames.delete(id),
};
vm.createContext(context);
const code = fs.readFileSync('src/cinema/scripts/interactive-ui.js', 'utf8').split('(() => {')[0];
vm.runInContext(code + ';this.Motion=JebaCardMotion;this.target=jebaCardTarget;', context);
const makeCard = () => {
  const styles = new Map(),
    classes = new Set();
  return {
    isConnected: true,
    styles,
    classes,
    style: { setProperty: (k, v) => styles.set(k, v), removeProperty: (k) => styles.delete(k) },
    classList: { add: (n) => classes.add(n), remove: (n) => classes.delete(n) },
    getBoundingClientRect: () => ({ left: 10, top: 20, width: 200, height: 300 }),
  };
};
const card = makeCard(),
  motion = new context.Motion(() => allowed);
const target = context.target(100000, -100000, card.getBoundingClientRect());
assert.ok(Math.abs(target.rx) <= 2.4);
assert.ok(Math.abs(target.ry) <= 3.2);
assert.ok(target.x <= 92 && target.y >= 8);
motion.point(card, 200, 250);
motion.point(card, 200, 250);
assert.equal(frames.size, 1);
let ticks = 0;
while (frames.size && ticks++ < 200) {
  const [id, fn] = frames.entries().next().value;
  frames.delete(id);
  fn();
}
assert.ok(ticks < 80);
assert.equal(frames.size, 0, 'motion settles without an idle loop');
assert.ok(card.styles.size > 0);
motion.leave();
ticks = 0;
while (frames.size && ticks++ < 200) {
  const [id, fn] = frames.entries().next().value;
  frames.delete(id);
  fn();
}
assert.equal(card.styles.size, 0);
assert.equal(card.classes.size, 0);
assert.equal(frames.size, 0);
motion.point(card, 50, 50);
allowed = false;
const [id, fn] = frames.entries().next().value;
frames.delete(id);
fn();
assert.equal(card.styles.size, 0);
assert.equal(motion.card, null);
allowed = true;
motion.point(card, 50, 50);
const second = makeCard();
motion.point(second, 90, 100);
assert.equal(card.classes.size, 0, 'moving to another poster releases the first');
second.isConnected = false;
const [goneId, goneTick] = frames.entries().next().value;
frames.delete(goneId);
goneTick();
assert.equal(motion.card, null);
assert.equal(frames.size, 0);
console.log(
  'PASS: bounded poster depth, one frame loop, settling, pause/reduced-motion gate, detached cards and pointer handoff.',
);
