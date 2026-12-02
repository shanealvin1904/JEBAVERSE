# Login and story update

## Account behavior

Registration creates a native account, establishes a new session, shows a private recovery code once, and offers optional device PIN setup. The normal login form stays available even when a remembered account is present. ChatGPT sign-in requires explicit provider selection; an ambient platform session cannot silently become the application identity. Existing account IDs, owner roles, films and progress are preserved.

A 6-digit PIN is quick access for one trusted browser. Setup requires the account password. A random 256-bit device credential is held in a Secure, HttpOnly, SameSite=Lax, host-only cookie on HTTPS; the database stores its SHA-256 digest and a salted scrypt PIN hash. No PIN or bearer token is stored in localStorage. The device expires after 30 days. Five incorrect PIN attempts lock the device until password-authenticated enrollment. Successful PIN login creates a fresh 12-hour session. PIN sessions cannot open member administration.

“Lock with PIN” revokes the current server session while retaining the trusted device. “Sign out” revokes the current session and forgets that browser’s PIN credential. “Sign out all devices” requires the password and revokes all native sessions and PIN devices. Password change and recovery also revoke all PIN devices and other native sessions. A third-party provider session remains governed by that provider, while the site’s signed-out mode prevents automatic provider fallback.

Passwords remain salted scrypt (N=16384, r=8, p=5). Native sessions are random opaque bearer values, with only their digests stored server-side. Auth POST requests require the exact site Origin and JSON except the normal provider form. Requests are bounded while streaming, before JSON parsing. Login, recovery, enrollment and PIN attempts are throttled. Sensitive account responses use no-store. Password/recovery values are never returned by member reporting.

Email verification and recovery email delivery are **not connected**. Addresses remain unverified, and no claim of mailbox ownership is made. The saved one-time recovery code is the native password recovery method. This release does not claim an independent penetration test or MFA certification; a device PIN is a convenience credential, not a claim of hardware-backed authentication.

## Story sequence

The user requested the epilogue first. Each of six worlds now opens with an authored epilogue: a glimpse of an ending, followed by a rewind into the story. The server records its acknowledgment separately for each character and refuses story decisions until it is acknowledged.

Then: read the current chapter → choose Guardian or Explorer → finish the cinema task → read and save that chapter’s ending. An unfinished chapter stays open across daily resets. A new chapter can open on a later day only after the ending is saved. Calendar gaps never skip unread chapters. Actual character visits are tracked independently, so returning to the same chapter counts for login rewards and does not create missed-day penalties.

Guardian choices award up to 10 XP and lower pressure by 1. Explorer choices award up to 15 XP and raise pressure by 1. Choices influence later narration and tasks. Decision/check-in/task bonuses are paid at most once per account per day across character changes, subject to the 200 action-XP daily limit. Earned rewards are not removed after an absence.

Each character has 11 claimable rewards, 66 overall. A finished chapter unlocks the poster for its actual branch. Two finished chapters unlock a four-page original fan comic, using that character’s first two saved endings. Movie posters remain available after 3 and 7 daily tasks, with the older cover reward after 10. Comic pages, previews and complete downloads are authorized by the server against the requesting account’s claims. The complete book downloads as a standalone HTML document with embedded SVG pages, which can also be printed to PDF.

Original fan comics and artwork are labeled as such. Movie posters come from TMDB. Collecting art does not transfer copyright or imply an official studio/publisher release or monetary value.

## Database and checks

Append-only migrations 0006 and 0007 add trusted devices, session methods, story readers, chapter endings and character visits. Old migrations and existing records are retained.

Run `node tests/accounts.mjs`, `node tests/stories.mjs`, and the existing rewards/artwork/navigation/motion/recommendation tests. `tests/accounts-http.mjs` runs native auth, PIN lockout, revocation and story authorization against a **local-only disposable Worker**, never production. Build with the Sites helper. Local metadata fixtures and disposable accounts are excluded from publication.
