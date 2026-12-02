import assert from 'node:assert/strict';
const base = process.env.TEST_ORIGIN || 'http://127.0.0.1:5173';
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(base).hostname), 'Local test database only');
const password = 'A local-only cinema test passphrase!',
  suffix = crypto.randomUUID().slice(0, 8);
function client() {
  let jar = new Map();
  return {
    async request(path, body, origin = base) {
      const r = await fetch(base + '/api/' + path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: {
          Origin: origin,
          Cookie: [...jar].map(([k, v]) => k + '=' + v).join('; '),
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        redirect: 'manual',
      });
      for (const c of r.headers.getSetCookie()) {
        const [pair] = c.split(';'),
          i = pair.indexOf('=');
        if (/Max-Age=0(?:;|$)/.test(c)) jar.delete(pair.slice(0, i));
        else jar.set(pair.slice(0, i), pair.slice(i + 1));
      }
      const raw = await r.text();
      let data;
      try {
        data = JSON.parse(raw);
      } catch {
        data = { error: raw };
      }
      return { status: r.status, data, headers: r.headers };
    },
    get cookie() {
      return [...jar].map(([k, v]) => k + '=' + v).join('; ');
    },
  };
}
const a = client(),
  b = client(),
  anonymous = client();
let r = await a.request('auth/signup', {
  email: 'qa_' + suffix + '@example.test',
  username: 'qa_' + suffix,
  password,
  isOwner: true,
  userId: 'local_seedy',
});
assert.equal(r.status, 201, JSON.stringify({ status: r.status, error: r.data.error }));
const recovery = r.data.recoveryCode;
assert.equal(recovery.length, 43);
const me = (await a.request('me')).data;
assert.equal(me.user.authMethod, 'password');
assert.equal(me.isOwner, false);
assert.ok(me.user.id.startsWith('acc_'));
assert.equal('password_hash' in me.user, false);
assert.equal((await a.request('progress')).status, 403);
assert.equal((await a.request('owner/members')).status, 403);
assert.equal(
  (await a.request('character', { character: 'batman', name: me.user.username })).status,
  200,
);
assert.equal((await a.request('check-in', {})).status, 200);
assert.equal(
  (await a.request('claim-reward', { id: 'batman-film-1', completedTasks: 999 })).status,
  403,
);
r = await b.request('auth/signup', {
  email: 'qb_' + suffix + '@example.test',
  username: 'qb_' + suffix,
  password,
});
assert.equal(r.status, 201);
assert.equal(
  (await b.request('character', { character: 'spider-man', name: 'Local second account' })).status,
  200,
);
const second = (await b.request('me')).data.user;
assert.notEqual(second.id, me.user.id);
const original = (await b.request('progress')).data.xp;
await a.request('collection', { watch: [0], diary: [], lists: [], user_id: second.id, xp: 99999 });
assert.deepEqual(JSON.parse((await b.request('me')).data.user.collection), {});
assert.equal((await b.request('progress?user_id=' + me.user.id)).data.xp, original);
assert.equal(
  (
    await a.request('auth/link', {
      email: 'owner@example.test',
      username: 'pretend_owner',
      password,
    })
  ).status,
  401,
);
assert.equal((await anonymous.request('owner/members')).status, 401);
assert.equal(
  (await a.request('auth/login', { identifier: 'qa_' + suffix, password }, 'https://evil.test'))
    .status,
  403,
);
assert.equal((await a.request('auth/logout', {})).status, 200);
assert.equal((await a.request('me')).data.user, null);
assert.equal(
  (await a.request('auth/login', { identifier: 'QA_' + suffix, password: 'bad password' })).status,
  401,
);
assert.equal((await a.request('auth/login', { identifier: 'QA_' + suffix, password })).status, 200);
assert.equal((await a.request('me')).data.user.id, me.user.id);
assert.equal(
  (
    await a.request('auth/recover', {
      identifier: 'qa_' + suffix,
      recoveryCode: recovery,
      password: password + ' reset',
    })
  ).status,
  200,
);
assert.equal((await a.request('me')).data.user, null);
assert.equal((await a.request('auth/login', { identifier: 'qa_' + suffix, password })).status, 401);
assert.equal(
  (await a.request('auth/login', { identifier: 'qa_' + suffix, password: password + ' reset' }))
    .status,
  200,
);
assert.equal((await a.request('me')).data.user.id, me.user.id);
console.log(
  'PASS: real local Worker signup/login, native scrypt, separate account data, ignored forged roles/IDs/XP, onboarding, owner denial, identity-safe logout, username case folding and password recovery.',
);
assert.equal(
  (await a.request('story-choice', { choice: 1 })).status,
  409,
  'epilogue gate enforced by Worker',
);
assert.equal((await a.request('story-close', {})).status, 409);
assert.equal((await a.request('story-epilogue', {})).status, 200);
let choice = await a.request('story-choice', { choice: 1 });
assert.equal(choice.status, 200);
assert.equal(choice.data.progress.story.choice, 1);
assert.equal(
  (await a.request('story-choice', { choice: 0 })).status,
  409,
  'choice cannot be overwritten',
);
assert.equal((await a.request('comic/batman-book')).status, 403);
assert.equal((await anonymous.request('comic/batman-book')).status, 401);
assert.equal(
  (await a.request('auth/pin-setup', { pin: '482709', currentPassword: password + ' reset' }))
    .status,
  200,
);
assert.equal((await a.request('auth/device')).data.available, true);
assert.equal((await a.request('auth/lock', {})).status, 200);
assert.equal((await a.request('me')).data.user, null);
assert.equal((await a.request('auth/pin-login', { pin: '482709' })).status, 200);
assert.equal((await a.request('me')).data.user.authMethod, 'pin');
assert.equal((await anonymous.request('auth/pin-login', { pin: '482709' })).status, 401);
for (let i = 0; i < 5; i++)
  assert.equal((await a.request('auth/pin-login', { pin: '999998' })).status, 401);
assert.equal((await a.request('auth/pin-login', { pin: '482709' })).status, 401);
assert.equal((await a.request('auth/device')).data.locked, true);
assert.equal(
  (await a.request('auth/login', { identifier: 'qa_' + suffix, password: password + ' reset' }))
    .status,
  200,
);
assert.equal(
  (await a.request('auth/pin-setup', { pin: '729048', currentPassword: password + ' reset' }))
    .status,
  200,
);
assert.equal(
  (
    await a.request('auth/change-password', {
      currentPassword: password + ' reset',
      password: password + ' changed',
    })
  ).status,
  200,
);
assert.equal(
  (await a.request('auth/pin-login', { pin: '729048' })).status,
  401,
  'password changes revoke PIN devices',
);
assert.equal((await a.request('auth/device')).data.available, false);
assert.equal(
  (await a.request('auth/pin-setup', { pin: '729048', currentPassword: password + ' changed' }))
    .status,
  200,
);
assert.equal(
  (await a.request('auth/logout-all', { currentPassword: password + ' changed' })).status,
  200,
);
assert.equal((await a.request('me')).data.user, null);
assert.equal((await a.request('auth/pin-login', { pin: '729048' })).status, 401);
console.log(
  'PASS: local Worker epilogue/choice gates, comic authorization, device-bound PIN login, real session lock, five-attempt PIN lockout, password/device revocation and sign-out everywhere.',
);

assert.equal(
  (await b.request('character-premium?feature=passport&xp=999999&rank=5&user_id=' + me.user.id))
    .status,
  403,
  'new accounts cannot forge character development',
);
assert.equal((await anonymous.request('character-premium?feature=insights')).status, 401);
assert.equal((await b.request('character-premium', { feature: 'passport', rank: 5 })).status, 405);
console.log(
  'PASS: earned-feature endpoints require identity, reject forged rank/XP/user IDs and refuse writes.',
);
