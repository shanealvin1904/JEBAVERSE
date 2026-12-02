import { scriptOffset, functionSource } from './support/script-source.mjs';
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source = fs.readFileSync('src/cinema/scripts/development.js', 'utf8'),
  start = scriptOffset(source, 'async function loadEarnedFilters('),
  end = scriptOffset(source, 'async function saveEarnedDoubleBill(', start),
  nodes = {};
for (const [id, value] of Object.entries({
  earnedGenre: '9648',
  earnedDecade: 'all',
  earnedMin: '45',
  earnedMax: '240',
  earnedRating: '7',
}))
  nodes['#' + id] = { value };
nodes['#earnedResults'] = { innerHTML: '' };
nodes['#earnedError'] = { textContent: '' };
let requests = [];
const context = {
  URLSearchParams,
  earnedFeatureVersion: 1,
  earnedFilterRequest: 0,
  document: { querySelector: (q) => nodes[q] },
  api: (q) => new Promise((resolve, reject) => requests.push({ q, resolve, reject })),
  earnedFilmCard: (m) => m.title,
};
vm.createContext(context);
vm.runInContext(source.slice(start, end), context);
const a = context.loadEarnedFilters(1);
nodes['#earnedGenre'].value = '53';
const b = context.loadEarnedFilters(1);
assert.equal(requests.length, 2);
assert.ok(requests[1].q.includes('genre=53'));
requests[1].resolve({ results: [{ title: 'Newer selection' }] });
await b;
assert.equal(nodes['#earnedResults'].innerHTML, 'Newer selection');
requests[0].resolve({ results: [{ title: 'Stale selection' }] });
await a;
assert.equal(
  nodes['#earnedResults'].innerHTML,
  'Newer selection',
  'a slow earlier result cannot overwrite the latest filters',
);
const c = context.loadEarnedFilters(1);
context.earnedFeatureVersion = 2;
nodes['#earnedResults'].innerHTML = 'Another feature';
requests[2].reject(Error('Old request failed'));
await c;
assert.equal(nodes['#earnedResults'].innerHTML, 'Another feature');
assert.equal(
  nodes['#earnedError'].textContent,
  '',
  'a stale failure cannot overwrite a different feature',
);
console.log(
  'PASS: newest-filter wins and stale success/error responses cannot overwrite another earned feature.',
);
