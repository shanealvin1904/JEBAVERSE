/** Transactional account mail. Secrets are read only by the Worker. */
export type EmailEnvironment = Record<string, string | undefined>;
export function emailConfiguration(env: EmailEnvironment) {
  const key = env.BREVO_API_KEY?.trim();
  const sender = env.JEBAVERSE_EMAIL_FROM?.trim();
  try {
    const origin = new URL(env.JEBAVERSE_APP_ORIGIN || '');
    if (!key || !sender || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(sender)) return null;
    if (
      origin.protocol !== 'https:' ||
      origin.username ||
      origin.password ||
      origin.pathname !== '/' ||
      origin.search ||
      origin.hash
    )
      return null;
    return { key, sender, origin: origin.origin };
  } catch {
    return null;
  }
}
export async function sendAccountEmail(
  env: EmailEnvironment,
  recipient: string,
  purpose: 'verify' | 'reset',
  token: string,
  transport: typeof fetch = fetch,
) {
  const config = emailConfiguration(env);
  if (!config) throw new Error('Email delivery is not configured.');
  // A fragment keeps the one-time token out of server URLs and request referrers.
  const link = config.origin + '/cinema/login.html?flow=' + purpose + '#token=' + token;
  const title =
    purpose === 'verify' ? 'Verify your JEBAVERSE email' : 'Reset your JEBAVERSE password';
  const expiry = purpose === 'verify' ? '24 hours' : '30 minutes';
  const response = await transport('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': config.key,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(8000),
    body: JSON.stringify({
      sender: { name: 'JEBAVERSE', email: config.sender },
      to: [{ email: recipient }],
      subject: title,
      textContent:
        title +
        '\n\nOpen this link to continue:\n' +
        link +
        '\n\nThis link expires in ' +
        expiry +
        ' and can be used once. If you did not request it, ignore this email. Your account stays unchanged.',
      tags: ['account-' + purpose],
      // Keep security links intact: no click or open tracking on account messages.
      headers: { 'X-Mailin-Track-Click': '0', 'X-Mailin-Track-Open': '0' },
    }),
  });
  if (!response.ok) throw new Error('Email provider rejected the message.');
  // Never log provider bodies: they may contain account addresses or tracking data.
  await response.body?.cancel();
}
