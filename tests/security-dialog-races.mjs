import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { functionSource } from './support/script-source.mjs';
const source = fs.readFileSync('src/cinema/scripts/account-ui.js', 'utf8');
const scenarios = [
  ['configurePassword', '#passwordSetup', '#setupError'],
  ['configurePin', '#devicePinForm', '#devicePinError'],
  ['signOutEverywhere', '#revokeForm', '#revokeError'],
];
for (const [name, formID, errorID] of scenarios)
  for (const outcome of ['success', 'failure', 'switched-account']) {
    let resolve, reject;
    const pending = new Promise((yes, no) => {
      resolve = yes;
      reject = no;
    });
    const fields = new Map();
    const field = (id) => {
      if (!fields.has(id))
        fields.set(id, {
          value: id.includes('Pin') ? '185739' : 'A test-only private password',
          textContent: '',
        });
      return fields.get(id);
    };
    let form = { isConnected: true, querySelector: field };
    let closes = 0,
      recoveries = 0,
      rerenders = 0,
      requests = [];
    const context = {
      account: { id: 'alice', username: 'alice' },
      esc: String,
      document: { querySelector: (id) => (id === formID ? form : field(id)) },
      dialog: {
        open: true,
        contains: (node) => node === form,
        close() {
          closes++;
        },
      },
      show() {},
      toast() {},
      renderAccount() {
        rerenders++;
      },
      location: { href: '' },
      api: (...args) => {
        requests.push(args);
        return pending;
      },
      accountRecoveryDialog() {
        recoveries++;
      },
    };
    vm.createContext(context);
    vm.runInContext(functionSource(source, name), context);
    context[name]();
    const submitter = { disabled: false };
    const task = form.onsubmit({ preventDefault() {}, currentTarget: form, submitter });
    assert.equal(requests[0][2], 'alice', 'security requests retain their original account');
    if (outcome === 'switched-account') context.account = { id: 'bob', username: 'bob' };
    else {
      form.isConnected = false;
      form = { isConnected: true, querySelector: field };
    }
    if (outcome === 'failure') reject(Error('A late error'));
    else resolve({ ok: true, recoveryCode: 'test-only-recovery-code' });
    await task;
    assert.equal(closes, 0, 'a completed PIN request cannot close a replacement dialog');
    assert.equal(recoveries, 0, 'a completed password request cannot replace another dialog');
    assert.equal(rerenders, 0);
    assert.equal(
      context.location.href,
      '',
      'late revoke responses cannot redirect a replacement page',
    );
    assert.equal(field(errorID).textContent, '', 'late errors cannot land in a replacement form');
  }
console.log(
  'PASS: password, PIN and revoke forms ignore detached dialogs and changed accounts on success or failure.',
);
