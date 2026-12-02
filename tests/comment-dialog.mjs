import { scriptOffset, functionSource } from './support/script-source.mjs';
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const source = fs.readFileSync('src/cinema/scripts/community.js', 'utf8');
let active,
  rendered = 0,
  wrongPage = 0;
const requests = [];
const context = vm.createContext({
  account: { id: 'a' },
  show: () => {
    if (active) active.isConnected = false;
    active = {
      isConnected: true,
      innerHTML: '',
      form: {},
      body: { value: 'A local test comment' },
      querySelector(selector) {
        return selector === '#commentform' ? this.form : this.body;
      },
    };
  },
  dialog: { open: true, querySelector: () => active, contains: (view) => view === active },
  api: (path, body) => new Promise((resolve) => requests.push({ path, body, resolve })),
  esc: (s) => String(s),
  encodeURIComponent,
  reviewDate: () => 'Today',
  report: (error) => {
    throw error;
  },
  render: () => rendered++,
  renderCommunity: () => wrongPage++,
});
vm.runInContext(
  source.slice(
    scriptOffset(source, 'async function commentsFor('),
    scriptOffset(source, 'function addMovie('),
  ),
  context,
);
const opened = context.commentsFor('review-a');
requests[0].resolve({ comments: [] });
await opened;
const submitted = active.form.onsubmit({ preventDefault() {}, submitter: { disabled: false } });
assert.equal(requests[1].path, 'comment');
requests[1].resolve({ ok: true });
await new Promise((resolve) => setImmediate(resolve));
assert.equal(requests[2].path, 'comments/review-a');
requests[2].resolve({ comments: [{ name: 'Test person', body: 'A comment' }] });
await submitted;
assert.equal(rendered, 1);
assert.equal(wrongPage, 0, 'posting from Home keeps Home rather than opening Reviews');
const stale = context.commentsFor('review-b');
context.show('Profile editor');
active.innerHTML = 'A newer profile editor';
requests[3].resolve({ comments: [{ name: 'Late person', body: 'Late response' }] });
assert.equal(await stale, false);
assert.equal(
  active.innerHTML,
  'A newer profile editor',
  'a late comment response cannot replace a profile editor',
);
const switched = context.commentsFor('review-c');
context.account = { id: 'b' };
requests[4].resolve({ comments: [{ name: 'Other account', body: 'Private details' }] });
assert.equal(await switched, false);
assert.equal(active.innerHTML, '', 'account changes block pending comment content');
assert.ok(
  !fs.readFileSync('src/cinema/scripts/social.js', 'utf8').includes('commentsFor=async function'),
  'the guarded comment dialog remains the active implementation',
);
console.log(
  'PASS: comments preserve the current page and ignore replaced dialogs and changed accounts.',
);
