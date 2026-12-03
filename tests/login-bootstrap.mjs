import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { functionSource } from './support/script-source.mjs';
const source = fs.readFileSync('src/cinema/scripts/login.js', 'utf8');
const context = {
  onboardingRequest: 0,
  emailFlow: null,
  authEmailEnabled: false,
  user: null,
  characters: [],
  intent: 'login',
  pinDevice: null,
  pinMode: false,
  location: { search: '' },
  URLSearchParams,
  error: { textContent: '' },
  host: { innerHTML: '' },
  welcomes: 0,
  renderWelcome() {
    context.welcomes++;
  },
  renderCharacters() {
    throw Error('Unexpected character screen');
  },
  loginJSON: async (path) => {
    if (path === 'me') return { user: null };
    if (path === 'characters')
      return { characters: Array.from({ length: 6 }, (_, i) => ({ id: 'character-' + i })) };
    throw Error('Optional service unavailable');
  },
};
vm.createContext(context);
vm.runInContext(functionSource(source, 'startOnboarding'), context);
await context.startOnboarding();
assert.equal(context.welcomes, 1, 'optional email/device outages must not block password login');
assert.equal(context.host.innerHTML, '');
assert.equal(context.pinMode, false);
assert.equal(context.authEmailEnabled, false);
let release;
const old = new Promise((resolve) => {
  release = resolve;
});
let sequence = 0;
context.loginJSON = async (path) => {
  if (path === 'me') return ++sequence === 1 ? old : { user: { id: 'newer-account' } };
  if (path === 'characters') return { characters: Array(6).fill({ id: 'batman' }) };
  return {};
};
const first = context.startOnboarding(),
  second = context.startOnboarding();
await second;
release({ user: { id: 'older-account' } });
await first;
assert.equal(
  context.user.id,
  'newer-account',
  'an old startup response cannot replace a newer account',
);
console.log(
  'PASS: optional email/PIN failures preserve password entry and newer startup responses retain their account.',
);
