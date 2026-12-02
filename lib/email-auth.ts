import { randomBytes } from 'node:crypto';
import {
  AccountError,
  accountUser,
  admitAuth,
  digest,
  hashPassword,
  validatePassword,
} from './account-auth';
import { readJSON, BodyError } from './request-body';
import { emailConfiguration, sendAccountEmail, type EmailEnvironment } from './transactional-email';

const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
const generic = {
  ok: true,
  message:
    'If this matches a verified account, a reset link has been requested. Check your inbox and spam folder.',
};
const tokenValid = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);

export async function handleEmailAuth(
  req: Request,
  db: any,
  external: () => Promise<any>,
  env: EmailEnvironment,
  transport: typeof fetch = fetch,
  now = Date.now(),
) {
  try {
    const action = new URL(req.url).pathname.slice('/api/auth/'.length);
    if (action === 'email-options' && req.method === 'GET')
      return reply({ enabled: !!emailConfiguration(env) });
    if (req.method !== 'POST') return reply({ error: 'Method not allowed.' }, 405);
    if (req.headers.get('origin') !== new URL(req.url).origin)
      return reply({ error: 'Invalid request origin.' }, 403);
    if (req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json')
      return reply({ error: 'JSON required.' }, 415);
    const { body } = await readJSON(req, 8192);
    const ip = req.headers.get('cf-connecting-ip') || 'local-preview';
    if (action === 'request-verification' || action === 'request-reset') {
      if (!emailConfiguration(env))
        return reply(
          {
            error:
              'Email delivery is not available yet. Use your recovery code or try again later.',
          },
          503,
        );
      await admitAuth(db, 'email-ip', ip, 20, 3600000, now);
      let row: any;
      const purpose = action === 'request-verification' ? 'verify' : 'reset';
      if (purpose === 'verify') {
        const user = await accountUser(req, db, external, now);
        if (!user || user.authMethod !== 'password')
          throw new AccountError('Sign in with your password to verify your email.', 401);
        row = await db
          .prepare(
            'SELECT user_id,email,email_verified,recovery_hash FROM account_credentials WHERE user_id=?',
          )
          .bind(user.userId)
          .first();
        if (!row) throw new AccountError('Add a username and password first.', 400);
        if (row.email_verified) return reply({ ok: true, verified: true });
        await admitAuth(db, 'verify-account', user.userId, 3, 900000, now);
      } else {
        const identifier =
          typeof body.identifier === 'string' ? body.identifier.trim().toLowerCase() : '';
        if (!identifier || identifier.length > 254)
          throw new AccountError('Enter your email or username.', 400);
        await admitAuth(db, 'reset-account', identifier, 3, 900000, now);
        row = await db
          .prepare(
            'SELECT user_id,email,email_verified,recovery_hash FROM account_credentials WHERE email=? OR username=?',
          )
          .bind(identifier, identifier)
          .first();
      }
      if (row && (purpose === 'verify' || row.email_verified)) {
        // Bound the shared free sending allowance as well as per-account attempts.
        await admitAuth(db, 'email-budget', 'transactional', 240, 86400000, now);
        const token = randomBytes(32).toString('base64url');
        const hash = digest(token);
        await db.batch([
          db.prepare('DELETE FROM account_email_tokens WHERE expires<?').bind(now),
          db
            .prepare(
              'DELETE FROM account_email_tokens WHERE user_id=? AND purpose=? AND token_hash IN (SELECT token_hash FROM account_email_tokens WHERE user_id=? AND purpose=? ORDER BY created DESC LIMIT -1 OFFSET 2)',
            )
            .bind(row.user_id, purpose, row.user_id, purpose),
          db
            .prepare(
              'INSERT INTO account_email_tokens(token_hash,user_id,purpose,email,credential_snapshot,expires,created) VALUES(?,?,?,?,?,?,?)',
            )
            .bind(
              hash,
              row.user_id,
              purpose,
              row.email,
              row.recovery_hash,
              now + (purpose === 'verify' ? 86400000 : 1800000),
              now,
            ),
        ]);
        try {
          await sendAccountEmail(env, row.email, purpose, token, transport);
        } catch {
          await db.prepare('DELETE FROM account_email_tokens WHERE token_hash=?').bind(hash).run();
          if (purpose === 'verify')
            return reply(
              { error: 'The verification email could not be sent. Please try again later.' },
              503,
            );
          // A provider failure must not reveal whether an anonymous account exists.
        }
      }
      return reply(
        purpose === 'verify'
          ? { ok: true, message: 'Verification email requested. Check your inbox and spam folder.' }
          : generic,
      );
    }
    if (action === 'verify-email' || action === 'reset-password') {
      await admitAuth(db, 'email-confirm-ip', ip, 30, 900000, now);
      if (!tokenValid(body.token))
        throw new AccountError('This link is invalid or has expired. Request a new one.', 400);
      const hash = digest(body.token);
      if (action === 'verify-email') {
        const result = await db.batch([
          db
            .prepare(
              "UPDATE account_credentials SET email_verified=1 WHERE EXISTS(SELECT 1 FROM account_email_tokens t WHERE t.token_hash=? AND t.purpose='verify' AND t.expires>? AND t.user_id=account_credentials.user_id AND t.email=account_credentials.email AND t.credential_snapshot=account_credentials.recovery_hash)",
            )
            .bind(hash, now),
          db
            .prepare(
              "DELETE FROM account_email_tokens WHERE user_id IN (SELECT user_id FROM account_email_tokens WHERE token_hash=? AND purpose='verify' AND expires>?) AND purpose='verify' AND EXISTS(SELECT 1 FROM account_credentials c WHERE c.user_id=account_email_tokens.user_id AND c.email_verified=1 AND c.email=account_email_tokens.email AND c.recovery_hash=account_email_tokens.credential_snapshot)",
            )
            .bind(hash, now),
        ]);
        if (!result[0].meta?.changes)
          throw new AccountError('This link is invalid or has expired. Request a new one.', 400);
        return reply({ ok: true });
      }
      validatePassword(body.password);
      const passwordHash = await hashPassword(body.password);
      const recoveryCode = randomBytes(32).toString('base64url');
      const recoveryHash = digest(recoveryCode);
      const result = await db.batch([
        db
          .prepare(
            "UPDATE account_credentials SET password_hash=?,recovery_hash=? WHERE email_verified=1 AND EXISTS(SELECT 1 FROM account_email_tokens t WHERE t.token_hash=? AND t.purpose='reset' AND t.expires>? AND t.user_id=account_credentials.user_id AND t.email=account_credentials.email AND t.credential_snapshot=account_credentials.recovery_hash)",
          )
          .bind(passwordHash, recoveryHash, hash, now),
        db
          .prepare(
            'DELETE FROM account_sessions WHERE user_id IN (SELECT user_id FROM account_credentials WHERE recovery_hash=?)',
          )
          .bind(recoveryHash),
        db
          .prepare(
            'DELETE FROM account_devices WHERE user_id IN (SELECT user_id FROM account_credentials WHERE recovery_hash=?)',
          )
          .bind(recoveryHash),
        db
          .prepare(
            'DELETE FROM account_email_tokens WHERE user_id IN (SELECT user_id FROM account_credentials WHERE recovery_hash=?)',
          )
          .bind(recoveryHash),
      ]);
      if (!result[0].meta?.changes)
        throw new AccountError('This link is invalid or has expired. Request a new one.', 400);
      return reply({ ok: true, recoveryCode });
    }
    return reply({ error: 'Not found.' }, 404);
  } catch (error) {
    if (error instanceof AccountError || error instanceof BodyError) {
      const response = reply({ error: error.message }, error.status);
      if (error.status === 429) response.headers.set('Retry-After', '900');
      return response;
    }
    console.error('Account email service failed', error instanceof Error ? error.name : 'Unknown');
    return reply(
      { error: 'Account email is temporarily unavailable. Please try again later.' },
      500,
    );
  }
}
