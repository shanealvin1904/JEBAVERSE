import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tsLoader } from './support/load-ts.mjs';
const sql = new DatabaseSync(':memory:');
for (const file of fs
  .readdirSync('drizzle')
  .filter((p) => /^\d+.*\.sql$/.test(p))
  .sort())
  sql.exec(fs.readFileSync('drizzle/' + file, 'utf8'));
function statement(q, args = []) {
  return {
    bind(...a) {
      return statement(q, a);
    },
    async first() {
      return sql.prepare(q).get(...args) || null;
    },
    async all() {
      return { results: sql.prepare(q).all(...args) };
    },
    async run() {
      return { meta: { changes: Number(sql.prepare(q).run(...args).changes) } };
    },
  };
}
const db = {
  prepare: (q) => statement(q),
  async batch(items) {
    sql.exec('BEGIN');
    try {
      const out = [];
      for (const item of items) out.push(await item.run());
      sql.exec('COMMIT');
      return out;
    } catch (e) {
      sql.exec('ROLLBACK');
      throw e;
    }
  },
};
const auth = tsLoader()('lib/account-auth.ts');
const base = 'https://jeba.test',
  password = 'A local test-only movie passphrase!';
const never = async () => null;
const req = (action, body = {}, cookie = '', origin = base) =>
  new Request(base + '/api/auth/' + action, {
    method: 'POST',
    headers: {
      Origin: origin,
      'Content-Type': 'application/json',
      Cookie: cookie,
      'CF-Connecting-IP': '127.0.0.1',
    },
    body: JSON.stringify(body),
  });
const call = async (action, body, cookie = '', external = never) => {
  const r = await auth.handleAccount(req(action, body, cookie), db, external);
  return {
    status: r.status,
    data: r.status === 303 ? {} : await r.json(),
    response: r,
    cookie: r.headers
      .getSetCookie()
      .map((s) => s.split(';')[0])
      .join('; '),
  };
};
assert.throws(() => auth.validateAccount({ email: 'bad', username: 'abc', password }));
assert.throws(() => auth.validateAccount({ email: 'a@gmail.com', username: 'a', password }));
assert.throws(() => auth.validatePassword('short'));
const one = await call('signup', { email: ' First@Gmail.com ', username: 'Film_Fan', password });
assert.equal(one.status, 201);
assert.ok(one.cookie.includes('__Host-jeba_session='));
assert.equal(one.data.recoveryCode.length, 43);
assert.ok(
  one.response.headers
    .getSetCookie()
    .every((s) => s.includes('HttpOnly') && s.includes('Secure') && s.includes('SameSite=Lax')),
);
const stored = sql.prepare('SELECT * FROM account_credentials').get();
assert.equal(stored.username, 'film_fan');
assert.equal(stored.email, 'first@gmail.com');
assert.ok(!stored.password_hash.includes(password));
assert.notEqual(stored.recovery_hash, one.data.recoveryCode);
assert.equal(sql.prepare('SELECT token_hash FROM account_sessions').get().token_hash.length, 64);
let identity = await auth.accountUser(
  new Request(base + '/api/me', { headers: { Cookie: one.cookie } }),
  db,
  never,
);
assert.equal(identity.userId, stored.user_id);
assert.equal(identity.authMethod, 'password');
assert.equal(identity.emailVerified, false);
const securityBefore = JSON.stringify(sql.prepare('SELECT * FROM account_credentials').all());
for (const action of ['change-password', 'pin-setup', 'logout-all', 'link']) {
  const request = req(action, { currentPassword: password, password, pin: '185739' }, one.cookie);
  request.headers.set('X-Jebaverse-Account', 'a-different-account');
  const response = await auth.handleAccount(request, db, never);
  assert.equal(response.status, 409, action + ' rejects an account changed in another tab');
}
assert.equal(
  JSON.stringify(sql.prepare('SELECT * FROM account_credentials').all()),
  securityBefore,
);

assert.equal(
  (await call('signup', { email: 'other@gmail.com', username: 'FILM_FAN', password })).status,
  409,
);
assert.equal(
  (await call('signup', { email: 'FIRST@gmail.com', username: 'other_name', password })).status,
  409,
);
assert.equal(
  (await call('login', { identifier: 'film_fan', password: 'wrong password' })).status,
  401,
);
assert.equal(
  (await call('login', { identifier: 'not_here', password: 'wrong password' })).status,
  401,
);
const secondSession = await call('login', { identifier: 'FIRST@GMAIL.COM', password });
assert.equal(secondSession.status, 200);
assert.notEqual(secondSession.cookie, one.cookie);
const two = await call('signup', { email: 'second@gmail.com', username: 'second_fan', password });
assert.equal(two.status, 201);
const secondIdentity = await auth.accountUser(
  new Request(base + '/api/me', { headers: { Cookie: two.cookie } }),
  db,
  never,
);
assert.notEqual(secondIdentity.userId, identity.userId);
const foreign = await auth.handleAccount(
  req(
    'signup',
    { email: 'foreign@gmail.com', username: 'foreign', password },
    '',
    'https://evil.test',
  ),
  db,
  never,
);
assert.equal(foreign.status, 403);
let logout = await call('logout', {}, secondSession.cookie);
assert.equal(logout.status, 200);
assert.equal(
  await auth.accountUser(
    new Request(base + '/api/me', { headers: { Cookie: secondSession.cookie } }),
    db,
    never,
  ),
  null,
);
assert.equal(
  await auth.accountUser(
    new Request(base + '/api/me', { headers: { Cookie: logout.cookie } }),
    db,
    async () => ({ userId: 'external-owner', email: 'owner@gmail.com' }),
  ),
  null,
  'logout must not silently fall back to a ChatGPT account',
);
const change = await call(
  'change-password',
  { currentPassword: password, password: password + ' changed' },
  one.cookie,
);
assert.equal(change.status, 200);
assert.equal(
  await auth.accountUser(
    new Request(base + '/api/me', { headers: { Cookie: one.cookie } }),
    db,
    never,
  ),
  null,
  'password change revokes other sessions',
);
assert.equal((await call('login', { identifier: 'film_fan', password })).status, 401);
assert.equal(
  (await call('login', { identifier: 'film_fan', password: password + ' changed' })).status,
  200,
);
assert.equal(
  (
    await call('recover', {
      identifier: 'film_fan',
      recoveryCode: one.data.recoveryCode,
      password: password + ' reset',
    })
  ).status,
  401,
  'old recovery code is invalid after rotation',
);
const reset = await call('recover', {
  identifier: 'film_fan',
  recoveryCode: change.data.recoveryCode,
  password: password + ' reset',
});
assert.equal(reset.status, 200);
assert.notEqual(reset.data.recoveryCode, change.data.recoveryCode);
assert.equal(
  await auth.accountUser(
    new Request(base + '/api/me', { headers: { Cookie: change.cookie } }),
    db,
    never,
  ),
  null,
  'recovery revokes sessions',
);
assert.equal(
  (
    await call('recover', {
      identifier: 'film_fan',
      recoveryCode: change.data.recoveryCode,
      password: password + ' reset2',
    })
  ).status,
  401,
  'a recovery code can be used only once',
);
assert.equal(
  (await call('login', { identifier: 'film_fan', password: password + ' reset' })).status,
  200,
);
const external = async () => ({
  userId: 'external-owner',
  email: 'owner@gmail.com',
  displayName: 'Owner',
});
sql
  .prepare(
    'INSERT INTO profiles(id,name,collection) VALUES(\'external-owner\',\'Owner\',\'{"watch":[1],"diary":[],"lists":[]}\')',
  )
  .run();
assert.equal(
  (
    await call(
      'link',
      { email: 'other@gmail.com', username: 'owner_name', password },
      '__Host-jeba_mode=platform',
      external,
    )
  ).status,
  400,
);
const link = await call(
  'link',
  { email: 'owner@gmail.com', username: 'owner_name', password },
  '__Host-jeba_mode=platform',
  external,
);
assert.equal(link.status, 201);
const linked = await auth.accountUser(
  new Request(base + '/api/me', { headers: { Cookie: link.cookie } }),
  db,
  never,
);
assert.equal(linked.userId, 'external-owner');
assert.equal(linked.emailVerified, false);
assert.equal(
  sql.prepare("SELECT collection FROM profiles WHERE id='external-owner'").get().collection,
  '{"watch":[1],"diary":[],"lists":[]}',
);
assert.equal(
  (
    await call(
      'link',
      { email: 'owner@gmail.com', username: 'fake_owner', password },
      two.cookie,
      external,
    )
  ).status,
  401,
  'a local account cannot link an underlying different ChatGPT identity',
);

assert.equal(
  await auth.accountUser(new Request(base + '/api/me'), db, external),
  null,
  'SSO must require explicit provider selection',
);
assert.equal(
  (
    await auth.accountUser(
      new Request(base + '/api/me', { headers: { Cookie: '__Host-jeba_mode=platform' } }),
      db,
      external,
    )
  ).userId,
  'external-owner',
);
const provider = await call('chatgpt', {}, '', external);
assert.equal(provider.status, 303);
assert.ok(provider.cookie.includes('__Host-jeba_mode=platform'));
const deviceCookie = (r) =>
  r.response.headers
    .getSetCookie()
    .map((s) => s.split(';')[0])
    .find((s) => s.startsWith('__Host-jeba_device='));
assert.equal(
  (await call('pin-setup', { pin: '482709', currentPassword: password })).status,
  401,
  'anonymous PIN setup forbidden',
);
assert.equal(
  (await call('pin-setup', { pin: '482709', currentPassword: 'incorrect' }, two.cookie)).status,
  401,
  'PIN setup requires password reauthentication',
);
assert.equal(
  (await call('pin-setup', { pin: '111111', currentPassword: password }, two.cookie)).status,
  400,
  'trivial PIN rejected',
);
const setup = await call('pin-setup', { pin: '482709', currentPassword: password }, two.cookie);
assert.equal(setup.status, 200);
const device = deviceCookie(setup);
assert.ok(device);
assert.ok(
  setup.response.headers
    .getSetCookie()
    .every((s) => s.includes('HttpOnly') && s.includes('Secure')),
);
assert.equal(
  (await call('pin-login', { pin: '482709' })).status,
  401,
  'PIN alone on a new browser cannot log in',
);
const unlock = await call('pin-login', { pin: '482709' }, device);
assert.equal(unlock.status, 200);
const pinIdentity = await auth.accountUser(
  new Request(base + '/api/me', { headers: { Cookie: unlock.cookie } }),
  db,
  never,
);
assert.equal(pinIdentity.userId, secondIdentity.userId);
assert.equal(pinIdentity.authMethod, 'pin');
assert.ok(
  unlock.response.headers
    .getSetCookie()
    .find((s) => s.includes('jeba_session'))
    .includes('Max-Age=43200'),
);
const locked = await call('lock', {}, unlock.cookie + '; ' + device);
assert.equal(locked.status, 200);
assert.equal(
  await auth.accountUser(
    new Request(base + '/api/me', { headers: { Cookie: unlock.cookie } }),
    db,
    external,
  ),
  null,
  'lock revokes actual server session',
);
assert.equal(
  (await call('pin-login', { pin: '482709' }, device)).status,
  200,
  'lock preserves trusted device',
);
for (let i = 0; i < 5; i++)
  assert.equal((await call('pin-login', { pin: '999998' }, device)).status, 401);
assert.equal(
  (await call('pin-login', { pin: '482709' }, device)).status,
  401,
  'correct PIN cannot bypass exhausted attempts',
);
const other = await call('pin-setup', { pin: '729048', currentPassword: password }, two.cookie);
assert.equal(other.status, 200);
assert.equal(
  (await call('pin-login', { pin: '729048' }, deviceCookie(other))).status,
  200,
  'password reauthentication can enroll a new device',
);
const switchedAccount = await call(
  'signup',
  { email: 'switched@example.test', username: 'switched', password },
  deviceCookie(other) + '; ' + two.cookie,
);
assert.equal(switchedAccount.status, 201);
assert.equal(
  (await call('pin-login', { pin: '729048' }, deviceCookie(other))).status,
  401,
  'switching accounts forgets the previous account device',
);
const secondLogin = await call('login', { identifier: 'second_fan', password });
const allOut = await call('logout-all', { currentPassword: password }, secondLogin.cookie);
assert.equal(allOut.status, 200);
assert.equal(
  sql.prepare('SELECT COUNT(*) n FROM account_devices WHERE user_id=?').get(secondIdentity.userId)
    .n,
  0,
);
assert.equal(
  await auth.accountUser(
    new Request(base + '/api/me', { headers: { Cookie: two.cookie } }),
    db,
    never,
  ),
  null,
);
const bodyTooLarge = await auth.handleAccount(
  new Request(base + '/api/auth/login', {
    method: 'POST',
    headers: { Origin: base, 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: 'x'.repeat(9000) }),
  }),
  db,
  never,
);
assert.equal(bodyTooLarge.status, 413, 'stream body is bounded without Content-Length');
const declaredTooLarge = await auth.handleAccount(
  new Request(base + '/api/auth/login', {
    method: 'POST',
    headers: { Origin: base, 'Content-Type': 'application/json', 'Content-Length': '9000' },
    body: '{}',
  }),
  db,
  never,
);
assert.equal(declaredTooLarge.status, 413);
const now = Date.now();
for (let i = 0; i < 3; i++) await auth.admitAuth(db, 'test-rate', 'person', 3, 900000, now);
await assert.rejects(auth.admitAuth(db, 'test-rate', 'person', 3, 900000, now));
await auth.admitAuth(db, 'test-rate', 'person', 3, 900000, now + 900000);
assert.equal(
  await auth.accountUser(
    new Request(base + '/api/me', { headers: { Cookie: two.cookie } }),
    db,
    never,
    Date.now() + 31 * 86400000,
  ),
  null,
  'sessions expire',
);
const bad = await auth.handleAccount(
  new Request(base + '/api/auth/login', {
    method: 'POST',
    headers: { Origin: base, 'Content-Type': 'application/json' },
    body: '{',
  }),
  db,
  never,
);
assert.equal(bad.status, 400);
console.log(
  'PASS: native scrypt hashes, email/username validation and uniqueness, secure cookie sessions, isolated accounts, logout/revocation, recovery-code rotation, password change, existing-account linking, identity precedence, rate limits, expiry, origin checks and malformed requests.',
);
