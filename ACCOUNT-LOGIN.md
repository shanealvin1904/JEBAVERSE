# Email, username and password accounts

## User flow

New visitors register at `/cinema/login` with an email address, a username and a password. Gmail and other valid email addresses are accepted. Usernames contain 3–24 letters, numbers or underscores and are case-insensitive. Passwords contain 15–128 characters; phrases and password-manager paste are supported. A username or email can be used at login.

Registration creates a server-owned profile and an opaque cookie session, then shows a private recovery code once before character selection. Passwords, session tokens and recovery codes are never placed in browser storage or source code. The recovery code is held temporarily in the page while displayed and cleared when continuing.

Email verification and email reset delivery are not connected. New native account emails are explicitly unverified. Password recovery uses the saved recovery code. If the password is still known, changing it in Your account provides a replacement recovery code. Losing both the password and recovery code leaves no self-service recovery method until a verified email delivery service is added. The interface explains this during signup and recovery.

Existing ChatGPT users can continue signing in with ChatGPT. In Your account, Add username & password attaches credentials to that same profile, preserving its diary, character progress and any existing owner permission. Linking requires an active ChatGPT identity and the same email address supplied by that identity; a separate native account cannot attach an underlying ChatGPT identity. Linking checks the email against the active identity; it does not perform a mailbox verification, so it remains unverified until email verification is connected.

## Backend

`lib/account-auth.ts` handles registration, username/email login, account linking, logout, password changes and recovery. Passwords use native `node:crypto` scrypt with random 128-bit salts, N=16384, r=8 and p=5. This is an [OWASP-listed scrypt configuration](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#scrypt) with about 16 MiB working memory; the implementation allows up to 32 MiB. Native crypto is supported by the existing Workers `nodejs_compat` integration; see [Cloudflare's crypto documentation](https://developers.cloudflare.com/workers/runtime-apis/nodejs/crypto/). No new auth SDK, paid identity provider or browser password database is used.

Sessions contain 256 random bits. D1 stores only SHA-256 token digests, expires them after 30 days and caps retained sessions at 20 per account. Production cookies use the `__Host-` prefix, Secure, HttpOnly, SameSite=Lax and Path=/. Local HTTP development uses separate cookie names. A persistent account-mode cookie prevents logout or an expired local session from silently switching to a different underlying ChatGPT identity. Explicit ChatGPT sign-in uses a same-origin form and the existing hosted authentication route.

Authentication writes require the exact request origin. JSON requests are bounded to 8 KiB. Prepared statements, unique normalized email/username indexes, native timing-safe comparisons, generic login failures, and durable account/IP-based attempt limits protect the entry points. IP limit keys contain a digest rather than raw IP text, and expired limit rows are cleaned in bounded batches. Passwords and recovery codes are never logged.

Recovery codes contain 256 random bits and are stored only as digests. A successful recovery atomically changes the password, rotates the recovery code and revokes password sessions. Password changes require the current password, rotate the code, revoke old sessions and issue a new session for the current browser. No email is sent by this build.

The authenticated account ID is resolved server-side for every private API. Browser-submitted user IDs, owner flags, XP and completed-task counts do not grant access. Owner permission still uses the existing protected `JEBAVERSE_OWNER_ID`; the owner can add password login to the existing account through Your account without transferring permissions to a new profile.

## Storage, privacy and checks

Migration `0005_striped_alex_power.sql` adds credentials, sessions and authentication limits. Existing accounts, stories, films and reward records are preserved. Only password/recovery digests are stored. The owner dashboard can see native usernames and account email addresses, including their confirmation status; it never returns password hashes, recovery hashes or session tokens. Signup explains the owner-visible fields.

Run `node tests/accounts.mjs` for real SQLite and native crypto tests. Run `node tests/accounts-http.mjs` against a disposable localhost Worker for full signup/login, account isolation, onboarding, recovery and permission checks. These tests create only local test accounts. `tests/api-smoke.mjs` preserves the legacy ChatGPT flow checks. Production login is checked with invalid credentials without creating a fake production member.
