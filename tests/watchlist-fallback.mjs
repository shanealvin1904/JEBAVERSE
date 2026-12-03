import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { functionSource } from './support/script-source.mjs';
const calls = [],
  notices = [];
const context = {
  state: { watch: [999, 5] },
  films: [{ id: 0 }, , { id: 2 }],
  detail: (id) => calls.push(id),
  toast: (message) => notices.push(message),
  Math: { random: () => 0, floor: Math.floor },
};
vm.createContext(context);
vm.runInContext(
  functionSource(fs.readFileSync('src/cinema/scripts/app.js', 'utf8'), 'shuffle'),
  context,
);
context.shuffle();
assert.deepEqual(calls, [0], 'missing imported references fall back to an available film');
context.state.watch = [999, 2];
context.shuffle();
assert.equal(calls.at(-1), 2, 'available watchlist entries stay preferred');
context.films = [];
context.shuffle();
assert.equal(calls.length, 2);
assert.equal(notices.length, 1, 'empty catalogs display feedback');
console.log(
  'PASS: random film selection handles missing saved films, sparse caches and empty catalogs.',
);
