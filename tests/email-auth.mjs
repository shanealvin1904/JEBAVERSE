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
function statement(query, args = []) {
  return {
    bind(...values) {
      return statement(query, values);
    },
    async first() {
      return sql.prepare(query).get(...args) || null;
    },
    async run() {
      return { meta: { changes: Number(sql.prepare(query).run(...args).changes) } };
    },
  };
}
const db = {
  prepare: (query) => statement(query),
  async batch(items) {
    sql.exec('BEGIN');
    try {
      const results = [];
      for (const item of items) results.push(await item.run());
      sql.exec('COMMIT');
      return results;
    } catch (err) {
      sql.exec('ROLLBACK');
      throw err;
    }
  },
};
const load = tsLoader();
const auth = load('lib/account-auth.ts');
const email = load('lib/email-auth.ts');
const provider = load('lib/transactional-email.ts');
const base = 'https://jeba.test',
  password = 'A test-only cinema passphrase!';
const env = {
  BREVO_API_KEY: 'test-only-provider-key',
  JEBAVERSE_EMAIL_FROM: 'sender@example.test',
  JEBAVERSE_APP_ORIGIN: base,
};
const never = async () => null,
  messages = [];
const transport = async (url, init) => {
  assert.equal(url, 'https://api.brevo.com/v3/smtp/email');
  assert.equal(init.headers['api-key'], env.BREVO_API_KEY);
  messages.push(JSON.parse(init.body));
  return new Response(null, { status: 201 });
};
function req(action, body = {}, cookie = '', origin = base) {
  return new Request(base + '/api/auth/' + action, {
    method: 'POST',
    headers: {
      Origin: origin,
      'Content-Type': 'application/json',
      Cookie: cookie,
      'CF-Connecting-IP': 'email-tests',
    },
    body: JSON.stringify(body),
  });
}
async function call(
  action,
  body = {},
  cookie = '',
  time = Date.now(),
  mail = transport,
  config = env,
) {
  const response = await email.handleEmailAuth(
    req(action, body, cookie),
    db,
    never,
    config,
    mail,
    time,
  );
  return { status: response.status, data: await response.json() };
}
const signup = await auth.handleAccount(
  req('signup', { email: 'fan@example.test', username: 'film_fan', password }),
  db,
  never,
);
const cookie = signup.headers
  .getSetCookie()
  .map((v) => v.split(';')[0])
  .join('; ');
const row = sql.prepare('SELECT * FROM account_credentials').get();
const now = Date.now();
assert.equal((await call('request-reset', { identifier: 'film_fan' }, '', now)).status, 200);
assert.equal(messages.length, 0, 'unverified accounts cannot reset by email');
const missing = await call('request-reset', { identifier: 'missing' }, '', now);
assert.deepEqual(
  missing.data,
  (await call('request-reset', { identifier: 'film_fan' }, '', now)).data,
);
assert.equal((await call('request-verification', {}, '', now)).status, 401);
assert.equal((await call('request-verification', {}, cookie, now)).status, 200);
assert.equal(messages.length, 1);
assert.equal(messages[0].to[0].email, row.email);
const tokenFromMessage = (message) =>
  new URLSearchParams(new URL(message.textContent.match(/https:\/\/\S+/)[0]).hash.slice(1)).get(
    'token',
  );
const verification = tokenFromMessage(messages[0]);
assert.equal(verification.length, 43);
assert.equal(
  sql.prepare('SELECT token_hash FROM account_email_tokens').get().token_hash,
  auth.digest(verification),
);
assert.ok(
  !JSON.stringify(sql.prepare('SELECT * FROM account_email_tokens').all()).includes(verification),
  'plaintext tokens are never stored',
);
assert.equal((await call('verify-email', { token: verification }, '', now + 86400001)).status, 400);
assert.equal((await call('verify-email', { token: verification }, '', now + 1)).status, 200);
assert.equal(
  (await call('verify-email', { token: verification }, '', now + 2)).status,
  400,
  'verification links are consumed once',
);
assert.equal(sql.prepare('SELECT email_verified FROM account_credentials').get().email_verified, 1);
assert.equal((await call('request-reset', { identifier: 'film_fan' }, '', now + 10)).status, 200);
const reset = tokenFromMessage(messages.at(-1));
assert.equal(
  (await call('reset-password', { token: reset, password }, '', now + 1800011)).status,
  400,
);
assert.equal(
  (await call('reset-password', { token: reset, password: 'short' }, '', now + 11)).status,
  400,
);
assert.equal(sql.prepare('SELECT count(*) n FROM account_sessions').get().n, 1);
sql
  .prepare(
    'INSERT INTO account_devices(token_hash,user_id,pin_hash,expires,attempts,created) VALUES(?,?,?,?,0,?)',
  )
  .run('device-hash', row.user_id, 'pin-hash', now + 100000, new Date(now).toISOString());
const changed = await call(
  'reset-password',
  { token: reset, password: password + ' renewed' },
  '',
  now + 12,
);
assert.equal(changed.status, 200);
assert.equal(changed.data.recoveryCode.length, 43);
assert.equal(sql.prepare('SELECT count(*) n FROM account_sessions').get().n, 0);
assert.equal(sql.prepare('SELECT count(*) n FROM account_devices').get().n, 0);
assert.equal(sql.prepare('SELECT count(*) n FROM account_email_tokens').get().n, 0);
assert.equal(
  (await call('reset-password', { token: reset, password }, '', now + 13)).status,
  400,
  'reset replay is rejected',
);
assert.ok(
  await auth.verifyPassword(
    password + ' renewed',
    sql.prepare('SELECT password_hash FROM account_credentials').get().password_hash,
  ),
);
assert.notEqual(
  sql.prepare('SELECT recovery_hash FROM account_credentials').get().recovery_hash,
  row.recovery_hash,
);
assert.equal(
  (
    await email.handleEmailAuth(
      req('request-reset', { identifier: 'film_fan' }, '', 'https://evil.test'),
      db,
      never,
      env,
      transport,
      now,
    )
  ).status,
  403,
);
assert.equal(
  (await call('request-reset', { identifier: 'film_fan' }, '', now + 3600000, transport, {}))
    .status,
  503,
);
for (const origin of [
  'http://jeba.test',
  'https://user:pass@jeba.test',
  'https://jeba.test/poison',
  'https://jeba.test/?next=evil',
  'https://jeba.test/#token',
])
  assert.equal(provider.emailConfiguration({ ...env, JEBAVERSE_APP_ORIGIN: origin }), null);
const before = messages.length;
const failed = await call(
  'request-reset',
  { identifier: 'film_fan' },
  '',
  now + 3600001,
  async () => new Response('private provider error', { status: 500 }),
);
assert.equal(failed.status, 200, 'provider errors do not reveal account existence');
assert.deepEqual(failed.data, missing.data);
assert.equal(
  sql.prepare('SELECT count(*) n FROM account_email_tokens').get().n,
  0,
  'failed delivery tokens are removed',
);
assert.equal(messages.length, before);
// Credential changes invalidate an older link even if it is still unexpired.
await call('request-reset', { identifier: 'film_fan' }, '', now + 7200000);
const stale = tokenFromMessage(messages.at(-1));
sql
  .prepare('UPDATE account_credentials SET recovery_hash=?')
  .run(auth.digest('rotated-credential'));
assert.equal(
  (await call('reset-password', { token: stale, password }, '', now + 7200001)).status,
  400,
);
console.log(
  'PASS: verified-address-only recovery, hashed one-time tokens, expiry/replay, atomic session/PIN revocation, credential-change invalidation, origin/canonical-link guards, provider failure privacy and disabled-delivery behavior.',
);
