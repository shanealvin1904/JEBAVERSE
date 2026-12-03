# Account and content security

Passwords are salted with native scrypt. Session, device and recovery credentials are stored as hashes. Production session cookies use Secure, HttpOnly, SameSite=Lax and the __Host prefix. Changing or recovering a password revokes old access; PIN setup requires password confirmation and failed attempts lock the device. Write endpoints check origin and ownership on the server. Account security changes carry the original account identifier; the server rejects a request if the signed-in account changed before it arrived. Login and security dialogs ignore responses belonging to a replaced form, and sign-in requests have a bounded wait.

## Collection and HTML boundaries

Stored collections and imported browser data pass through the same bounded normalizer used by collection saves. The server rejects malformed entry IDs, dates, ratings and image URLs. Legacy browser data is repaired conservatively. Only approved TMDB image URLs and filenames are accepted. Unknown properties cannot become server-owned XP or identity fields.

Diary entries use DOM nodes, textContent and bound events for user-supplied values. Cached poster fallbacks use a validated data attribute and a fixed event handler, rather than nesting user data in JavaScript source. Public reviews, comments, names and bios use escaped text or textContent. Tests cover the confirmed collection injection paths. This is a targeted audit, not a claim that every possible vulnerability has been eliminated.

## Email verification and password reset

Delivery is enabled only when BREVO_API_KEY, JEBAVERSE_EMAIL_FROM and a valid HTTPS JEBAVERSE_APP_ORIGIN are configured. Links are built from that fixed origin, never from a request Host header. Only verified account addresses can request email password recovery. Existing accounts continue to work with their passwords and saved recovery codes.

Verification links expire after 24 hours; reset links after 30 minutes. Tokens contain 32 random bytes and only their hashes are stored. Links carry tokens in the URL fragment; the entry page removes the fragment before rendering. Opening a link alone changes nothing: verification or reset requires an explicit form submission. Reset consumes the link, rotates the recovery code, revokes sessions and trusted PIN devices, and requires a new sign-in. A credential snapshot invalidates links after other password/recovery changes.

Anonymous reset requests return the same message for unknown, unverified and eligible accounts. Delivery failures do not reveal account existence. Requests are limited by IP, account and a shared daily sending budget. The free provider allowance can still be exhausted; real delivery monitoring and domain authentication remain operational responsibilities.

Never put provider keys, session cookies, recovery codes, local databases or real email-link tokens into source, test fixtures or screenshots. Configure production secrets through protected runtime settings. Do not send real users unsolicited test emails.

Report suspected security problems privately to the repository owner. Do not post working secrets or personal account data in public issues.
