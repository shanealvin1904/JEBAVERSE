import { readJSON, BodyError } from './request-body';
import { scrypt, randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { Buffer } from 'node:buffer';
const SESSION_AGE = 30 * 86400000;
const params = { N: 16384, r: 8, p: 5, maxmem: 32 * 1024 * 1024 };
export const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const randomToken = () => randomBytes(32).toString('base64url');
const derive = (password: string, salt: string) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(password, salt, 32, params, (err, key) => (err ? reject(err) : resolve(key))),
  );
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex');
  return 'scrypt-v1$' + salt + '$' + (await derive(password, salt)).toString('hex');
}
export async function verifyPassword(password: string, encoded: string) {
  const [version, salt, hash] = String(encoded).split('$');
  const valid =
    version === 'scrypt-v1' &&
    /^[a-f0-9]{32}$/.test(salt || '') &&
    /^[a-f0-9]{64}$/.test(hash || '');
  const actual = await derive(password, valid ? salt : '00000000000000000000000000000000');
  return valid && timingSafeEqual(actual, Buffer.from(hash, 'hex'));
}
export function validateAccount(input: any) {
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '',
    username = typeof input.username === 'string' ? input.username.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    throw new AccountError('Enter a valid email address.', 400);
  if (!/^[a-z0-9_]{3,24}$/.test(username))
    throw new AccountError('Use 3–24 letters, numbers or underscores for your username.', 400);
  validatePassword(input.password);
  return { email, username, password: input.password };
}
export function validatePassword(value: any) {
  if (
    typeof value !== 'string' ||
    Array.from(value).length < 15 ||
    Array.from(value).length > 128 ||
    Buffer.byteLength(value) > 1024
  )
    throw new AccountError('Use a password or phrase of 15–128 characters.', 400);
}
export class AccountError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
function cookieNames(req: Request) {
  const secure = new URL(req.url).protocol === 'https:';
  return {
    session: secure ? '__Host-jeba_session' : 'jeba_session_dev',
    mode: secure ? '__Host-jeba_mode' : 'jeba_mode_dev',
    device: secure ? '__Host-jeba_device' : 'jeba_device_dev',
    suffix: '; Path=/; HttpOnly; SameSite=Lax' + (secure ? '; Secure' : ''),
  };
}
function readCookie(req: Request, name: string) {
  const part = (req.headers.get('cookie') || '')
    .split(';')
    .find((p) => p.trim().startsWith(name + '='));
  return part?.trim().slice(name.length + 1) || '';
}
function response(
  req: Request,
  data: any,
  status = 200,
  session?: string,
  mode?: string,
  age = SESSION_AGE,
) {
  const r = Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } }),
    names = cookieNames(req);
  if (session !== undefined)
    r.headers.append(
      'Set-Cookie',
      names.session + '=' + session + '; Max-Age=' + (session ? age / 1000 : 0) + names.suffix,
    );
  if (mode !== undefined)
    r.headers.append(
      'Set-Cookie',
      names.mode + '=' + mode + '; Max-Age=' + (mode ? 365 * 86400 : 0) + names.suffix,
    );
  return r;
}
export async function accountUser(
  req: Request,
  db: any,
  external: () => Promise<any>,
  now = Date.now(),
) {
  const names = cookieNames(req),
    token = readCookie(req, names.session),
    mode = readCookie(req, names.mode);
  if (token) {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
    const row = await db
      .prepare(
        'SELECT c.user_id,c.username,c.email,c.email_verified,s.method FROM account_sessions s JOIN account_credentials c ON c.user_id=s.user_id WHERE s.token_hash=? AND s.expires>?',
      )
      .bind(digest(token), now)
      .first();
    return row
      ? {
          userId: row.user_id,
          displayName: row.username,
          username: row.username,
          email: row.email,
          emailVerified: !!row.email_verified,
          authMethod: row.method === 'pin' ? 'pin' : 'password',
        }
      : null;
  }
  if (mode !== 'platform') return null;
  const user = await external();
  return user ? { ...user, authMethod: 'chatgpt', username: null, emailVerified: false } : null;
}
export async function admitAuth(
  db: any,
  scope: string,
  identifier: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
) {
  await db
    .prepare(
      'DELETE FROM auth_limits WHERE key IN (SELECT key FROM auth_limits WHERE expires<? LIMIT 100)',
    )
    .bind(now)
    .run();
  const key = scope + ':' + digest(identifier) + ':' + Math.floor(now / windowMs);
  const result = await db
    .prepare(
      'INSERT INTO auth_limits(key,count,expires) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1 WHERE count<? RETURNING count',
    )
    .bind(key, now + windowMs, limit)
    .first();
  if (!result) throw new AccountError('Too many attempts. Please wait a while and try again.', 429);
}
function sessionStatement(db: any, uid: string, token: string, now: number) {
  return db
    .prepare(
      "INSERT INTO account_sessions(token_hash,user_id,expires,created,method) VALUES(?,?,?,?,'password')",
    )
    .bind(digest(token), uid, now + SESSION_AGE, new Date(now).toISOString());
}
function deviceResponse(req: Request, data: any, token: string, age = SESSION_AGE) {
  const r = response(req, data),
    n = cookieNames(req);
  r.headers.append(
    'Set-Cookie',
    n.device + '=' + token + '; Max-Age=' + (token ? age / 1000 : 0) + n.suffix,
  );
  return r;
}
async function deviceRow(req: Request, db: any, now: number) {
  const token = readCookie(req, cookieNames(req).device);
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  return db
    .prepare(
      'SELECT d.*,c.username FROM account_devices d JOIN account_credentials c ON c.user_id=d.user_id WHERE d.token_hash=? AND d.expires>?',
    )
    .bind(digest(token), now)
    .first();
}
async function passwordResponse(
  req: Request,
  db: any,
  uid: string,
  data: any,
  status: number,
  token: string,
  now: number,
) {
  const previous = readCookie(req, cookieNames(req).session),
    device = await deviceRow(req, db, now);
  if (previous)
    await db
      .prepare('DELETE FROM account_sessions WHERE token_hash=?')
      .bind(digest(previous))
      .run();
  const r = response(req, data, status, token, 'local');
  if (device && device.user_id !== uid) {
    await db
      .prepare('DELETE FROM account_devices WHERE token_hash=?')
      .bind(device.token_hash)
      .run();
    const n = cookieNames(req);
    r.headers.append('Set-Cookie', n.device + '=; Max-Age=0' + n.suffix);
  }
  return r;
}
async function requirePassword(
  req: Request,
  db: any,
  external: () => Promise<any>,
  body: any,
  now: number,
) {
  const user = await accountUser(req, db, external, now);
  if (!user) throw new AccountError('Log in with your password first.', 401);
  if (typeof body.currentPassword !== 'string' || Buffer.byteLength(body.currentPassword) > 1024)
    throw new AccountError('Enter your current password.', 400);
  await admitAuth(db, 'security-password', user.userId, 5, 900000, now);
  const row = await db
    .prepare('SELECT password_hash FROM account_credentials WHERE user_id=?')
    .bind(user.userId)
    .first();
  if (!row || !(await verifyPassword(body.currentPassword, row.password_hash)))
    throw new AccountError('The current password is incorrect.', 401);
  return user;
}

async function cleanup(db: any, uid: string, now: number) {
  await db.batch([
    db
      .prepare(
        'DELETE FROM account_sessions WHERE token_hash IN (SELECT token_hash FROM account_sessions WHERE expires<? LIMIT 100)',
      )
      .bind(now),
    db
      .prepare(
        'DELETE FROM auth_limits WHERE key IN (SELECT key FROM auth_limits WHERE expires<? LIMIT 100)',
      )
      .bind(now),
    db
      .prepare(
        'DELETE FROM account_sessions WHERE token_hash IN (SELECT token_hash FROM account_sessions WHERE user_id=? ORDER BY created DESC LIMIT -1 OFFSET 20)',
      )
      .bind(uid),
  ]);
}
export async function handleAccount(req: Request, db: any, external: () => Promise<any>) {
  try {
    const action = new URL(req.url).pathname.slice('/api/auth/'.length),
      now = Date.now();
    if (action === 'device' && req.method === 'GET') {
      let d = await deviceRow(req, db, now);
      const identity = await accountUser(req, db, external, now);
      if (identity && d?.user_id !== identity.userId) d = null;
      return response(req, {
        available: !!d && d.attempts < 5,
        locked: !!d && d.attempts >= 5,
        username: d?.username || null,
      });
    }
    if (req.method !== 'POST') return response(req, { error: 'Method not allowed.' }, 405);
    if (req.headers.get('origin') !== new URL(req.url).origin)
      return response(req, { error: 'Invalid request origin.' }, 403);
    if (action === 'chatgpt') {
      const previousToken = readCookie(req, cookieNames(req).session);
      if (previousToken)
        await db
          .prepare('DELETE FROM account_sessions WHERE token_hash=?')
          .bind(digest(previousToken))
          .run();
      const names = cookieNames(req),
        r = new Response(null, {
          status: 303,
          headers: {
            Location:
              '/signin-with-chatgpt?return_to=' +
              encodeURIComponent('/cinema/login.html?step=character'),
            'Cache-Control': 'no-store',
          },
        });
      r.headers.append('Set-Cookie', names.session + '=; Max-Age=0' + names.suffix);
      r.headers.append('Set-Cookie', names.mode + '=platform; Max-Age=2592000' + names.suffix);
      return r;
    }
    if (req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json')
      return response(req, { error: 'JSON required.' }, 415);
    const { body } = await readJSON(req, 8192);
    const expectedAccount = req.headers.get('x-jebaverse-account');
    if (
      expectedAccount &&
      ['link', 'change-password', 'pin-setup', 'logout-all'].includes(action)
    ) {
      const identity = await accountUser(req, db, external, now);
      if (!identity || identity.userId !== expectedAccount)
        throw new AccountError(
          'Your account changed. Reload before saving security settings.',
          409,
        );
    }
    const ip = req.headers.get('cf-connecting-ip') || 'local-preview';
    if (action === 'logout' || action === 'lock') {
      const names = cookieNames(req),
        token = readCookie(req, names.session);
      if (token)
        await db
          .prepare('DELETE FROM account_sessions WHERE token_hash=?')
          .bind(digest(token))
          .run();
      const r = response(req, { ok: true }, 200, '', 'signedout');
      if (action === 'logout') {
        const device = readCookie(req, names.device);
        if (device)
          await db
            .prepare('DELETE FROM account_devices WHERE token_hash=?')
            .bind(digest(device))
            .run();
        r.headers.append('Set-Cookie', names.device + '=; Max-Age=0' + names.suffix);
      }
      return r;
    }
    if (action === 'pin-setup') {
      const user = await requirePassword(req, db, external, body, now);
      if (
        typeof body.pin !== 'string' ||
        !/^\d{6}$/.test(body.pin) ||
        /^(\d)\1{5}$/.test(body.pin) ||
        ['123456', '654321', '012345', '543210'].includes(body.pin)
      )
        throw new AccountError(
          'Choose a 6-digit PIN without a simple sequence or repeated digit.',
          400,
        );
      const hash = await hashPassword(body.pin),
        token = randomToken(),
        old = readCookie(req, cookieNames(req).device);
      await db.batch([
        db
          .prepare('DELETE FROM account_devices WHERE token_hash=? OR (user_id=? AND expires<?)')
          .bind(digest(old), user.userId, now),
        db
          .prepare(
            'INSERT INTO account_devices(token_hash,user_id,pin_hash,expires,attempts,created) VALUES(?,?,?,?,0,?)',
          )
          .bind(digest(token), user.userId, hash, now + SESSION_AGE, new Date(now).toISOString()),
        db
          .prepare(
            'DELETE FROM account_devices WHERE token_hash IN (SELECT token_hash FROM account_devices WHERE user_id=? ORDER BY created DESC LIMIT -1 OFFSET 5)',
          )
          .bind(user.userId),
      ]);
      return deviceResponse(req, { ok: true }, token);
    }
    if (action === 'pin-login') {
      await admitAuth(db, 'pin-ip', ip, 30, 900000, now);
      const d = await deviceRow(req, db, now);
      if (!d || d.attempts >= 5)
        throw new AccountError(
          'PIN access is unavailable. Use your password, then set up your device again.',
          401,
        );
      if (typeof body.pin !== 'string' || !/^\d{6}$/.test(body.pin))
        throw new AccountError('Enter your 6-digit PIN.', 400);
      const reserved = await db
        .prepare(
          'UPDATE account_devices SET attempts=attempts+1 WHERE token_hash=? AND attempts<5 RETURNING attempts',
        )
        .bind(d.token_hash)
        .first();
      if (!reserved) throw new AccountError('PIN access is locked. Use your password.', 401);
      if (!(await verifyPassword(body.pin, d.pin_hash)))
        throw new AccountError(
          'Incorrect PIN. ' +
            (5 - reserved.attempts) +
            ' attempts remain before password login is required.',
          401,
        );
      const token = randomToken(),
        age = 12 * 3600000;
      const saved = await db.batch([
        db
          .prepare(
            "INSERT INTO account_sessions(token_hash,user_id,expires,created,method) SELECT ?,?,?,?,'pin' WHERE EXISTS(SELECT 1 FROM account_devices WHERE token_hash=? AND attempts=? AND expires>?)",
          )
          .bind(
            digest(token),
            d.user_id,
            now + age,
            new Date(now).toISOString(),
            d.token_hash,
            reserved.attempts,
            now,
          ),
        db
          .prepare('UPDATE account_devices SET attempts=0 WHERE token_hash=? AND attempts=?')
          .bind(d.token_hash, reserved.attempts),
      ]);
      if (!saved[0].meta?.changes)
        throw new AccountError('Please try again, or use your password.', 409);
      await cleanup(db, d.user_id, now);
      return response(req, { ok: true }, 200, token, 'local', age);
    }
    if (action === 'forget-device') {
      const token = readCookie(req, cookieNames(req).device);
      if (token)
        await db
          .prepare('DELETE FROM account_devices WHERE token_hash=?')
          .bind(digest(token))
          .run();
      return deviceResponse(req, { ok: true }, '');
    }
    if (action === 'logout-all') {
      const user = await requirePassword(req, db, external, body, now);
      await db.batch([
        db.prepare('DELETE FROM account_sessions WHERE user_id=?').bind(user.userId),
        db.prepare('DELETE FROM account_devices WHERE user_id=?').bind(user.userId),
      ]);
      const r = response(req, { ok: true }, 200, '', 'signedout'),
        n = cookieNames(req);
      r.headers.append('Set-Cookie', n.device + '=; Max-Age=0' + n.suffix);
      return r;
    }
    if (action === 'signup' || action === 'link') {
      const fields = validateAccount(body);
      await admitAuth(db, 'signup-ip', ip, 20, 3600000, now);
      let uid = 'acc_' + crypto.randomUUID(),
        verified = 0;
      if (action === 'link') {
        const identity = await accountUser(req, db, external, now);
        if (identity?.authMethod !== 'chatgpt')
          throw new AccountError('Use your existing ChatGPT login before adding a password.', 401);
        if (fields.email !== String(identity.email).toLowerCase())
          throw new AccountError('Use the email address of your existing account.', 400);
        uid = identity.userId;
        verified = 0;
      }
      const existing = await db
        .prepare('SELECT user_id FROM account_credentials WHERE email=? OR username=? OR user_id=?')
        .bind(fields.email, fields.username, uid)
        .first();
      if (existing)
        throw new AccountError('That email or username is already in use. Try logging in.', 409);
      const hash = await hashPassword(fields.password),
        recovery = randomToken(),
        token = randomToken(),
        created = new Date(now).toISOString();
      try {
        await db.batch([
          db
            .prepare('INSERT OR IGNORE INTO profiles(id,name,created_at,last_seen) VALUES(?,?,?,?)')
            .bind(uid, body.username.trim(), created, created),
          db
            .prepare(
              'INSERT INTO account_credentials(user_id,email,username,password_hash,recovery_hash,email_verified,created) VALUES(?,?,?,?,?,?,?)',
            )
            .bind(uid, fields.email, fields.username, hash, digest(recovery), verified, created),
          sessionStatement(db, uid, token, now),
        ]);
      } catch (error) {
        if (/unique constraint/i.test(String(error)))
          throw new AccountError('That email or username is already in use. Try logging in.', 409);
        throw error;
      }
      await cleanup(db, uid, now);
      return await passwordResponse(
        req,
        db,
        uid,
        { ok: true, recoveryCode: recovery },
        201,
        token,
        now,
      );
    }
    if (action === 'login') {
      const identifier =
        typeof body.identifier === 'string' ? body.identifier.trim().toLowerCase() : '';
      if (
        !identifier ||
        identifier.length > 254 ||
        typeof body.password !== 'string' ||
        Buffer.byteLength(body.password) > 1024
      )
        throw new AccountError('Enter your email or username and password.', 400);
      await admitAuth(db, 'login-ip', ip, 60, 900000, now);
      await admitAuth(db, 'login-account', identifier, 10, 900000, now);
      const row = await db
        .prepare(
          'SELECT user_id,password_hash FROM account_credentials WHERE email=? OR username=?',
        )
        .bind(identifier, identifier)
        .first();
      const valid = await verifyPassword(body.password, String(row?.password_hash || ''));
      if (!row || !valid)
        throw new AccountError('The email, username or password is incorrect.', 401);
      const token = randomToken();
      await sessionStatement(db, row.user_id, token, now).run();
      await cleanup(db, row.user_id, now);
      return await passwordResponse(req, db, row.user_id, { ok: true }, 200, token, now);
    }
    if (action === 'recover') {
      const identifier =
        typeof body.identifier === 'string' ? body.identifier.trim().toLowerCase() : '';
      validatePassword(body.password);
      if (
        !identifier ||
        identifier.length > 254 ||
        typeof body.recoveryCode !== 'string' ||
        !/^[A-Za-z0-9_-]{43}$/.test(body.recoveryCode)
      )
        throw new AccountError('Enter your username and the recovery code saved at sign-up.', 400);
      await admitAuth(db, 'recover-ip', ip, 10, 900000, now);
      await admitAuth(db, 'recover-account', identifier, 5, 900000, now);
      const row = await db
        .prepare(
          'SELECT user_id,recovery_hash FROM account_credentials WHERE email=? OR username=?',
        )
        .bind(identifier, identifier)
        .first();
      const supplied = digest(body.recoveryCode);
      if (
        !row ||
        !timingSafeEqual(Buffer.from(supplied, 'hex'), Buffer.from(row.recovery_hash, 'hex'))
      )
        throw new AccountError('The account or recovery code is incorrect.', 401);
      const hash = await hashPassword(body.password),
        recovery = randomToken(),
        next = digest(recovery);
      const changed = await db.batch([
        db
          .prepare(
            'UPDATE account_credentials SET password_hash=?,recovery_hash=? WHERE user_id=? AND recovery_hash=?',
          )
          .bind(hash, next, row.user_id, supplied),
        db
          .prepare(
            'DELETE FROM account_sessions WHERE user_id=? AND EXISTS(SELECT 1 FROM account_credentials WHERE user_id=? AND recovery_hash=?)',
          )
          .bind(row.user_id, row.user_id, next),
        db
          .prepare(
            'DELETE FROM account_devices WHERE user_id=? AND EXISTS(SELECT 1 FROM account_credentials WHERE user_id=? AND recovery_hash=?)',
          )
          .bind(row.user_id, row.user_id, next),
      ]);
      if (!changed[0].meta?.changes)
        throw new AccountError('This recovery code has already been used.', 401);
      return response(req, { ok: true, recoveryCode: recovery }, 200, '', 'signedout');
    }
    if (action === 'change-password') {
      const identity = await accountUser(req, db, external, now);
      if (!identity) throw new AccountError('Log in to your account first.', 401);
      validatePassword(body.password);
      if (
        typeof body.currentPassword !== 'string' ||
        Buffer.byteLength(body.currentPassword) > 1024
      )
        throw new AccountError('Enter your current password.', 400);
      await admitAuth(db, 'change-password', identity.userId, 5, 900000, now);
      const row = await db
        .prepare('SELECT password_hash FROM account_credentials WHERE user_id=?')
        .bind(identity.userId)
        .first();
      if (!row || !(await verifyPassword(body.currentPassword, row.password_hash)))
        throw new AccountError('The current password is incorrect.', 401);
      const hash = await hashPassword(body.password),
        recovery = randomToken(),
        next = digest(recovery),
        token = randomToken();
      const changed = await db.batch([
        db
          .prepare(
            'UPDATE account_credentials SET password_hash=?,recovery_hash=? WHERE user_id=? AND password_hash=?',
          )
          .bind(hash, next, identity.userId, row.password_hash),
        db
          .prepare(
            'DELETE FROM account_sessions WHERE user_id=? AND EXISTS(SELECT 1 FROM account_credentials WHERE user_id=? AND recovery_hash=?)',
          )
          .bind(identity.userId, identity.userId, next),
        db
          .prepare(
            'DELETE FROM account_devices WHERE user_id=? AND EXISTS(SELECT 1 FROM account_credentials WHERE user_id=? AND recovery_hash=?)',
          )
          .bind(identity.userId, identity.userId, next),
        db
          .prepare(
            'INSERT INTO account_sessions(token_hash,user_id,expires,created) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM account_credentials WHERE user_id=? AND recovery_hash=?)',
          )
          .bind(
            digest(token),
            identity.userId,
            now + SESSION_AGE,
            new Date(now).toISOString(),
            identity.userId,
            next,
          ),
      ]);
      if (!changed[0].meta?.changes)
        throw new AccountError('Please try changing your password again.', 409);
      return response(req, { ok: true, recoveryCode: recovery }, 200, token, 'local');
    }
    return response(req, { error: 'Not found.' }, 404);
  } catch (error) {
    if (error instanceof AccountError || error instanceof BodyError) {
      const r = response(req, { error: error.message }, error.status);
      if (error.status === 429) r.headers.set('Retry-After', '900');
      return r;
    }
    console.error('Account service failed', error instanceof Error ? error.name : 'Unknown');
    return response(
      req,
      { error: 'Account access is temporarily unavailable. Please try again.' },
      500,
    );
  }
}
