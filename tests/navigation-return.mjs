import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const data = new Map(),
  location = {
    origin: 'https://jeba.test',
    pathname: '/cinema/index.html',
    hash: '#review/123-review',
    search: '',
    href: '',
  },
  window = {};
const context = {
  window,
  location,
  URL,
  URLSearchParams,
  sessionStorage: {
    getItem: (k) => data.get(k),
    setItem: (k, v) => data.set(k, v),
    removeItem: (k) => data.delete(k),
  },
};
vm.runInNewContext(fs.readFileSync('src/cinema/scripts/navigation-return.js', 'utf8'), context);
const nav = window.JebaReturn;
assert.equal(
  nav.safePath('/cinema/index.html#review/123-review'),
  '/cinema/index.html#review/123-review',
);
assert.equal(nav.safePath('/cinema/index.html#film/414906'), '/cinema/index.html#film/414906');
for (const bad of [
  'https://evil.test/cinema/index.html#review/a',
  '//evil.test/path',
  'javascript:alert(1)',
  '/cinema/owner.html',
  '/cinema/index.html#review/<script>',
  '/cinema/index.html#film/0',
  '/other',
  '/cinema/index.html#unknown',
])
  assert.equal(nav.safePath(bad), '/cinema/index.html');
const login = new URL(nav.login('intent=login'), location.origin);
assert.equal(login.searchParams.get('next'), '/cinema/index.html#review/123-review');
assert.equal(login.searchParams.get('intent'), 'login');
location.pathname = '/cinema/login.html';
location.hash = '';
location.search = login.search;
nav.enter();
assert.equal(location.href, '/cinema/index.html#review/123-review');
assert.equal(data.size, 0);
location.search = '?next=https%3A%2F%2Fevil.test';
nav.enter();
assert.equal(location.href, '/cinema/index.html');
console.log(
  'PASS: sign-in resumes shared review/film routes and rejects external, privileged or malformed return destinations.',
);
