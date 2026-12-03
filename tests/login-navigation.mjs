import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source = fs.readFileSync('src/cinema/scripts/login-account.js', 'utf8');
function deferred() {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
function setup() {
  let nodes, currentForm;
  function form() {
    if (currentForm) currentForm.isConnected = false;
    const panel = { setAttribute() {}, removeAttribute() {} };
    currentForm = { isConnected: true, closest: () => panel };
    nodes = {
      '#authIdentifier': { value: 'film_fan' },
      '#authPassword': { value: 'A private test-only password!' },
      '#nativeError': { textContent: '' },
      '.auth-panel': panel,
    };
    currentForm.querySelector = (selector) =>
      selector === '#authPassword,#authPin' ? nodes['#authPassword'] : nodes[selector];
    currentForm.querySelectorAll = () => Object.values(nodes);
    const button = {
      disabled: false,
      innerHTML: 'Log in',
      textContent: 'Log in',
      isConnected: true,
    };
    currentForm.button = button;
    currentForm.controls = [...Object.values(nodes), button].filter(
      (node) => 'value' in node || node === button,
    );
    for (const node of currentForm.controls) {
      node.isConnected = true;
      node.disabled = false;
    }
    return currentForm;
  }
  const first = form(),
    requests = [],
    completed = [];
  const context = {
    intent: 'login',
    user: null,
    host: {
      contains: (node) => node === currentForm,
      querySelectorAll: () => currentForm.controls,
    },
    document: {
      querySelector: (selector) =>
        selector === '#authPassword,#authPin' ? nodes['#authPassword'] : nodes[selector],
    },
    error: { textContent: '' },
    window: { jebaSessionChanged() {} },
    AbortController,
    Response,
    setTimeout,
    clearTimeout,
    fetch: (url, options) => {
      const response = deferred();
      requests.push({ url, options, ...response });
      return response.promise;
    },
    continueAccount: () => completed.push('continue'),
    showLoginRecovery: () => completed.push('recovery'),
  };
  vm.createContext(context);
  vm.runInContext(source, context);
  // Assign callbacks inside the same context, overriding the actual navigation only.
  context.completed = completed;
  vm.runInContext(
    "continueAccount=()=>completed.push('continue');showLoginRecovery=()=>completed.push('recovery');",
    context,
  );
  const submit = (target) =>
    context.submitNativeAuth({
      preventDefault() {},
      submitter: target.button,
      currentTarget: target,
      target,
    });
  return {
    context,
    first,
    requests,
    completed,
    submit,
    replace() {
      const next = form();
      nodes['#authPassword'].value = 'A newer draft to preserve';
      return next;
    },
    nodes: () => nodes,
  };
}
const one = setup();
const pending = one.submit(one.first);
one.replace();
one.requests[0].resolve(Response.json({ ok: true }));
await new Promise(setImmediate);
if (one.requests[1])
  one.requests[1].resolve(Response.json({ user: { id: 'account-a', onboarded: true } }));
await pending;
assert.equal(
  one.nodes()['#authPassword'].value,
  'A newer draft to preserve',
  'a late login must not erase a replacement form',
);
assert.equal(one.requests.length, 1, 'a detached login must not start another account fetch');
assert.equal(one.completed.length, 0, 'a late login must not navigate from a replacement screen');
const failed = setup(),
  rejected = failed.submit(failed.first);
failed.replace();
failed.requests[0].resolve(Response.json({ error: 'Invalid details' }, { status: 401 }));
await rejected;
assert.equal(
  failed.nodes()['#nativeError'].textContent,
  '',
  'a stale error belongs only to the submitted form',
);
const duplicate = setup(),
  first = duplicate.submit(duplicate.first),
  second = duplicate.submit(duplicate.first);
assert.equal(
  duplicate.requests.length,
  1,
  'duplicate submits must not create parallel authentication requests',
);
duplicate.requests[0].resolve(Response.json({ error: 'Try again' }, { status: 401 }));
await Promise.all([first, second]);
assert.equal(duplicate.first.button.disabled, false, 'failed submissions release the controls');
console.log(
  'PASS: sign-in preserves replacement drafts, ignores stale success/errors, serializes submissions and releases controls after failure.',
);

// A stalled network request must release controls and its timer.
const timed = setup();
const timers = new Set();
timed.context.setTimeout = (fn) => {
  timers.add(fn);
  return fn;
};
timed.context.clearTimeout = (fn) => timers.delete(fn);
timed.context.fetch = (url, options) =>
  new Promise((resolve, reject) => {
    options.signal.addEventListener(
      'abort',
      () => reject(Object.assign(Error('aborted'), { name: 'AbortError' })),
      { once: true },
    );
  });
const waiting = timed.submit(timed.first);
for (const timer of timers) timer();
await waiting;
assert.match(timed.nodes()['#nativeError'].textContent, /took too long/);
assert.equal(timed.first.button.disabled, false);
assert.equal(timers.size, 0);
