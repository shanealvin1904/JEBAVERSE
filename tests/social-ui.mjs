import { scriptOffset, functionSource } from './support/script-source.mjs';
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source = fs.readFileSync('src/cinema/scripts/social.js', 'utf8'),
  start = scriptOffset(source, 'async function loadSocialFeed('),
  end = scriptOffset(source, 'function emptyReviews(', start);
let requests = [];
const host = {
    innerHTML: '',
    isConnected: true,
    insertAdjacentHTML(_, s) {
      this.innerHTML += s;
    },
  },
  load = { hidden: false };
const context = {
  page: () => 'community',
  URLSearchParams,
  reviewRequest: 0,
  socialRenderVersion: 1,
  accountReady: true,
  socialPage: 0,
  socialScope: 'all',
  socialSort: 'recent',
  socialHasMore: false,
  reviewStore: new Map(),
  document: { querySelector: (q) => (q === '#socialFeed' ? host : load) },
  api: (q) => new Promise((resolve, reject) => requests.push({ q, resolve, reject })),
  socialReviewCard: (p) => p.body,
  emptyReviews: () => 'No reviews',
  esc: (s) => s,
  toast: () => {},
};
vm.createContext(context);
vm.runInContext(source.slice(start, end), context);
const a = context.loadSocialFeed();
context.socialScope = 'following';
const b = context.loadSocialFeed();
requests[1].resolve({ posts: [{ id: 'new', body: 'Following feed' }], hasMore: false });
await b;
requests[0].resolve({ posts: [{ id: 'old', body: 'Wrong earlier feed' }], hasMore: true });
await a;
assert.equal(host.innerHTML, 'Following feed');
assert.equal(
  load.hidden,
  true,
  'slow earlier responses cannot replace Following or its pagination',
);
const c = context.loadSocialFeed();
context.socialRenderVersion++;
host.innerHTML = 'A movie page';
requests[2].reject(Error('Late failure'));
await c;
assert.equal(host.innerHTML, 'A movie page', 'a stale error cannot replace another page');
const d = context.loadSocialFeed();
host.innerHTML = 'A movie page';
host.isConnected = false;
requests[3].resolve({ posts: [{ id: 'gone', body: 'Detached page' }], hasMore: false });
await d;
assert.equal(host.innerHTML, 'A movie page');
console.log(
  'PASS: newest review filter wins; stale success/failure and detached page responses cannot overwrite the current view.',
);

const rememberStart = scriptOffset(source, 'function rememberSocialFilm('),
  rememberEnd = scriptOffset(source, 'function openSocialFilm(', rememberStart),
  recSource = fs.readFileSync('src/cinema/scripts/recommendations.js', 'utf8'),
  seedStart = scriptOffset(recSource, 'function discoverySeed('),
  seedEnd = scriptOffset(recSource, 'async function discoveryFetch(', seedStart);
let writes = 0;
const selection = {
  lastSelected: null,
  films: [
    { id: 0, tmdb: 11, title: 'First film' },
    { id: 1, tmdb: 22, title: 'Review-discovered film' },
  ],
  state: { diary: [], watch: [], recentSelections: [11] },
  save: () => writes++,
};
vm.createContext(selection);
vm.runInContext(
  source.slice(rememberStart, rememberEnd) + recSource.slice(seedStart, seedEnd),
  selection,
);
selection.rememberSocialFilm(selection.films[1]);
assert.equal(
  selection.discoverySeed().film.tmdb,
  22,
  'films opened through a review or deep link update recommendations',
);
assert.equal(selection.state.recentSelections[0], 22);
selection.rememberSocialFilm(selection.films[1]);
assert.equal(writes, 1, 'repainting the same film does not queue another cloud write');
selection.rememberSocialFilm(selection.films[0]);
assert.equal(selection.discoverySeed().film.tmdb, 11);
assert.equal(new Set(selection.state.recentSelections).size, 2);
console.log(
  'PASS: review/deep-link film selection seeds recommendations once and keeps a distinct recent history.',
);
