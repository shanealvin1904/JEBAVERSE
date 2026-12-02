import { scriptOffset, functionSource } from './support/script-source.mjs';
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source = fs.readFileSync('src/cinema/scripts/community.js', 'utf8'),
  notices = [],
  sent = [];
const context = {
  account: { id: 'alice' },
  accountReady: true,
  cloudQueue: Promise.resolve(),
  state: { watch: [1], diary: [], lists: [] },
  window: { JebaCollectionStatus: (...args) => notices.push(args) },
  JSON,
  syncPayload: () => context.state,
  api: async (path, body, owner) => {
    sent.push({ path, body, owner });
    throw Error('Offline');
  },
};
vm.createContext(context);
vm.runInContext(
  source.slice(
    scriptOffset(source, 'let collectionRevision='),
    scriptOffset(source, ';installCache(', scriptOffset(source, 'let collectionRevision=')),
  ) + ';',
  context,
);
context.save();
context.state.watch.push(2);
await context.cloudQueue;
assert.deepEqual(sent[0].body.watch, [1]);
assert.equal(notices.at(-1)[0], 'error');
assert.equal(context.window.jebaCollectionSaveStatus().status, 'error');
context.api = async (path, body, owner) => {
  sent.push({ path, body, owner });
  return { ok: true };
};
assert.equal(context.window.retryJebaCollection(), true);
await context.cloudQueue;
assert.deepEqual(sent[1].body.watch, [1], 'retry replays the exact failed snapshot');
assert.equal(sent[1].owner, 'alice');
assert.equal(notices.at(-1)[0], 'saved');
assert.equal(context.window.retryJebaCollection(), false);
let release;
context.cloudQueue = new Promise((resolve) => (release = resolve));
context.state.watch = [3];
context.save();
context.state.watch = [3, 4];
context.save();
release();
await context.cloudQueue;
assert.equal(sent.length, 3, 'obsolete queued saves are coalesced');
assert.deepEqual(sent.at(-1).body.watch, [3, 4]);
context.api = async () => {
  throw Error('Offline again');
};
context.save();
await context.cloudQueue;
context.account = { id: 'bob' };
assert.equal(
  context.window.retryJebaCollection(),
  false,
  'a different account cannot replay another collection',
);
context.account = { id: 'alice' };
let failFirst, started;
const ready = new Promise((resolve) => (started = resolve));
context.api = () =>
  new Promise((_, reject) => {
    failFirst = reject;
    started();
  });
context.state.watch = [5];
context.save();
await ready;
context.state.watch = [5, 6];
context.save();
context.api = async (path, body, owner) => {
  sent.push({ path, body, owner });
  return { ok: true };
};
const previousErrors = notices.filter((n) => n[0] === 'error').length;
failFirst(Error('Old failure'));
await context.cloudQueue;
assert.equal(
  notices.filter((n) => n[0] === 'error').length,
  previousErrors,
  'an older failure cannot replace the newest save status',
);
assert.deepEqual(sent.at(-1).body.watch, [5, 6]);
assert.equal(notices.at(-1)[0], 'saved');
let releaseReward;
context.cloudQueue = new Promise((resolve) => (releaseReward = resolve));
context.state.diary = [{ id: 'entry-one', film: 0 }];
const beforeRewardWrites = sent.length;
context.save();
context.state.diary.push({ id: 'entry-two', film: 1 });
context.save();
releaseReward();
await context.cloudQueue;
assert.equal(
  sent.length - beforeRewardWrites,
  2,
  'diary and collection changes retain their server reward events',
);
assert.equal(sent.at(-2).body.diary.length, 1);
assert.equal(sent.at(-1).body.diary.length, 2);
console.log(
  'PASS: failed-save recovery, immutable retries, safe write coalescing, retained reward actions, account isolation and latest-save feedback.',
);
