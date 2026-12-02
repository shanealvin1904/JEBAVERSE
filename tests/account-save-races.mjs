import { scriptOffset, functionSource } from './support/script-source.mjs';
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source = fs.readFileSync('src/cinema/scripts/community.js', 'utf8');
let requests = [],
  timers = new Set(),
  updates = 0,
  notices = [];
const context = {
  account: { id: 'alice' },
  accountReady: true,
  cloudQueue: Promise.resolve(),
  state: { watch: [1] },
  syncPayload() {
    return this.state;
  },
  JSON,
  AbortController,
  fetch: async (url, options) => {
    requests.push({ url, options });
    return Response.json({ ok: true });
  },
  setTimeout: (fn) => {
    timers.add(fn);
    return fn;
  },
  clearTimeout: (fn) => timers.delete(fn),
  window: { updateJourneyProgress: () => updates++ },
  document: {},
  toast: (m) => notices.push(m),
};
context.syncPayload = () => context.state;
vm.createContext(context);
vm.runInContext(
  source.slice(
    scriptOffset(source, 'async function api('),
    scriptOffset(source, 'function report('),
  ),
  context,
);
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
assert.equal(JSON.parse(requests[0].options.body).watch.length, 1, 'queued payload is immutable');
assert.equal(requests[0].options.headers['X-Jebaverse-Account'], 'alice');
assert.equal(timers.size, 0);
let release;
context.cloudQueue = new Promise((resolve) => (release = resolve));
context.save();
context.account = { id: 'bob' };
release();
await context.cloudQueue;
assert.equal(requests.length, 1, 'old queued collection is never sent as the new account');
await assert.rejects(context.api('collection', {}, 'alice'), /account changed/);
assert.equal(requests.length, 1);
let resolveFetch;
context.fetch = () => new Promise((resolve) => (resolveFetch = resolve));
const pending = context.api('profile-appearance', {});
context.account = { id: 'carol' };
resolveFetch(Response.json({ progress: { xp: 10 } }));
await assert.rejects(pending, /account changed/);
assert.equal(updates, 0);
assert.equal(timers.size, 0);
context.fetch = (_, opts) =>
  new Promise((_, reject) =>
    opts.signal.addEventListener('abort', () =>
      reject(Object.assign(Error('aborted'), { name: 'AbortError' })),
    ),
  );
const timeout = context.api('profile-appearance', {});
[...timers][0]();
await assert.rejects(timeout, /took too long/);
assert.equal(timers.size, 0);
console.log(
  'PASS: immutable account-bound collection queue, pre/post-response owner checks, no stale progress and timeout cleanup.',
);
