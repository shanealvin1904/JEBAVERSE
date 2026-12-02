import { scriptOffset, functionSource } from './support/script-source.mjs';
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const development = fs.readFileSync('src/cinema/scripts/development.js', 'utf8');

const target = {
    children: [],
    querySelector() {
      return this.children[0] || null;
    },
    append(node) {
      this.children.push(node);
    },
  },
  host = { querySelector: (selector) => (selector === '#accountCharacter' ? target : null) };
const ctx = vm.createContext({
  document: { createElement: () => ({ setAttribute() {}, innerHTML: '' }) },
  renderCharacterDevelopment: (p) => 'Character XP ' + p.xp,
  renderEarnedFeatures: (p) => ' Unlocked ' + p.xp,
});
vm.runInContext(functionSource(development, 'installDevelopmentAccount'), ctx);
ctx.installDevelopmentAccount(host, { development: {}, xp: 100 });
ctx.installDevelopmentAccount(host, { development: {}, xp: 150 });
assert.equal(
  target.children.length,
  1,
  'progress refresh reuses one panel in its assigned Account section',
);
assert.equal(target.children[0].innerHTML, 'Character XP 150 Unlocked 150');
assert.ok(
  !fs
    .readFileSync('src/cinema/scripts/companion.js', 'utf8')
    .includes('installDevelopmentAccount=function'),
  'a later presentation module cannot move the panel out of its Account section',
);

const source = fs.readFileSync('src/cinema/scripts/reference-experience.js', 'utf8');
const hostNode = {
  isConnected: true,
  dataset: {},
  innerHTML: '',
  attributes: {},
  setAttribute(k, v) {
    this.attributes[k] = v;
  },
  removeAttribute(k) {
    delete this.attributes[k];
  },
};
const pending = [];
const context = vm.createContext({
  document: { querySelector: () => hostNode },
  accountReady: true,
  account: { id: 'a' },
  discoverySeed: () => null,
  journeyProgress: { character: { preferredGenres: [9648] } },
  state: { watch: [0], hiddenRecommendations: [99] },
  films: [{ tmdb: 50 }],
  discoveryFetch: (q) => new Promise((resolve, reject) => pending.push({ q, resolve, reject })),
  addMovie: (m) => ({ id: m.id, image: m.poster_path, title: m.title, year: 2026 }),
  esc: (s) => String(s),
});
vm.runInContext(
  source.slice(
    scriptOffset(source, 'async function loadHomeSuggestions('),
    scriptOffset(source, 'function renderReferenceHome('),
  ),
  context,
);
const first = context.loadHomeSuggestions(hostNode),
  second = context.loadHomeSuggestions(hostNode);
pending[1].resolve({
  results: [
    { id: 99, title: 'Hidden movie', poster_path: '/hidden.jpg' },
    { id: 50, title: 'Saved movie', poster_path: '/saved.jpg' },
    { id: 2, title: 'Latest choice', poster_path: '/latest.jpg' },
  ],
});
await second;
const latest = hostNode.innerHTML;
pending[0].resolve({ results: [{ id: 1, title: 'Stale choice', poster_path: '/stale.jpg' }] });
await first;
assert.equal(hostNode.innerHTML, latest);
assert.ok(latest.includes('Latest choice'));
assert.ok(!latest.includes('Hidden movie'));
assert.ok(!latest.includes('Saved movie'));
const switched = context.loadHomeSuggestions(hostNode);
context.account = { id: 'b' };
pending[2].resolve({ results: [{ id: 3, title: 'Other account', poster_path: '/other.jpg' }] });
await switched;
assert.equal(hostNode.innerHTML, latest, 'pending recommendations cannot paint another account');
context.account = { id: 'a' };
const detached = context.loadHomeSuggestions(hostNode);
hostNode.isConnected = false;
pending[3].reject(new Error('Offline'));
await detached;
assert.equal(hostNode.innerHTML, latest, 'a late error cannot replace a new page');

const status = { textContent: '', setAttribute() {}, removeAttribute() {} },
  lock = { hidden: true },
  retry = { hidden: true },
  root = {
    isConnected: true,
    querySelector: (selector) =>
      selector === '#deviceStatus' ? status : selector === '#pinLockButton' ? lock : retry,
  },
  deviceRequests = [];
const device = vm.createContext({
  referenceAccountDeviceRequest: 0,
  main: { querySelector: () => root },
  account: { id: 'a', username: 'cinema' },
  api: () => new Promise((resolve) => deviceRequests.push(resolve)),
});
vm.runInContext(
  source.slice(
    scriptOffset(source, 'async function refreshAccountDevice('),
    scriptOffset(
      source,
      'renderAccount=function(){',
      scriptOffset(source, 'async function refreshAccountDevice('),
    ),
  ),
  device,
);
const older = device.refreshAccountDevice(),
  newer = device.refreshAccountDevice();
deviceRequests[1]({ available: true });
await newer;
const statusText = status.textContent;
deviceRequests[0]({ available: false });
await older;
assert.equal(status.textContent, statusText);
assert.equal(lock.hidden, false, 'a stale device response cannot hide the current lock action');
const changed = device.refreshAccountDevice();
device.account = { id: 'b', username: 'other' };
deviceRequests[2]({ available: false });
await changed;
assert.equal(
  status.textContent,
  'Checking this browser…',
  'account changes block pending device details',
);
console.log(
  'PASS: stable Account progress placement, latest home recommendations and account-bound device status.',
);
