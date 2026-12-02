import { scriptOffset, functionSource } from './support/script-source.mjs';
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source = fs.readFileSync('src/cinema/scripts/social.js', 'utf8'),
  attributes = new Map(),
  classes = new Set(),
  requests = [];
let ready = false;
const host = {
  innerHTML: '',
  isConnected: true,
  querySelector: () => (ready ? {} : null),
  classList: { toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)) },
  setAttribute: (name, value) => attributes.set(name, value),
  removeAttribute: (name) => attributes.delete(name),
  insertAdjacentHTML(_, text) {
    this.innerHTML += text;
  },
};
const context = {
  document: {
    querySelector: (selector) => (selector === '#socialFeed' ? host : { hidden: false }),
  },
  page: () => 'discover',
  accountReady: true,
  reviewRequest: 0,
  socialRenderVersion: 1,
  socialPage: 0,
  socialScope: 'all',
  socialSort: 'recent',
  socialHasMore: false,
  reviewStore: new Map(),
  URLSearchParams,
  socialReviewCard: (post) => post.body,
  emptyReviews: () => 'Empty',
  esc: (s) => s,
  toast: () => {},
  api: () => new Promise((resolve, reject) => requests.push({ resolve, reject })),
};
vm.createContext(context);
vm.runInContext(
  source.slice(
    scriptOffset(source, 'async function loadSocialFeed('),
    scriptOffset(source, 'function emptyReviews('),
  ),
  context,
);
const first = context.loadSocialFeed();
assert.equal((host.innerHTML.match(/is-skeleton/g) || []).length, 6);
assert.equal(attributes.get('aria-busy'), 'true');
assert.ok(attributes.has('inert'));
requests[0].resolve({ posts: [{ id: 'first', body: 'Existing cards' }], hasMore: false });
await first;
ready = true;
assert.equal(host.innerHTML, 'Existing cards');
assert.equal(attributes.get('aria-busy'), 'false');
assert.ok(!attributes.has('inert'));
context.socialScope = 'following';
const older = context.loadSocialFeed();
assert.equal(host.innerHTML, 'Existing cards', 'filters keep their reserved content while loading');
context.socialScope = 'saved';
const newer = context.loadSocialFeed();
requests[1].reject(Error('Older failure'));
await older;
assert.equal(
  attributes.get('aria-busy'),
  'true',
  'an older request cannot unlock the pending latest filter',
);
requests[2].resolve({ posts: [{ id: 'new', body: 'Saved cards' }], hasMore: false });
await newer;
assert.equal(host.innerHTML, 'Saved cards');
assert.ok(!attributes.has('inert'));
const failed = context.loadSocialFeed();
requests[3].reject(Error('Offline'));
await failed;
assert.ok(host.innerHTML.includes('Try again'));
assert.ok(host.innerHTML.includes('Offline'));
assert.ok(!attributes.has('inert'));
assert.equal(attributes.get('aria-busy'), 'false');
console.log(
  'PASS: reserved review skeletons, stable filter loading, latest-request busy state and usable retry after errors.',
);
