# Daily worlds, collectibles and member accounts

## What ships

Six original fan-story settings are tied to the selected character: Gotham After Midnight, Neighborhood Frequencies, Echoes of the Outer Rim, The Midnight Prototype, The Lanterns of the Hidden Library and The Midnight Wildcard. Each includes eight authored episodes, two saved choices per episode, rotating locations and three cinema mission types. After eight episodes, a new act cycles through those episodes with the ongoing world state and daily location variation. This is an authored story engine; it does not call a paid AI service or claim to generate an unlimited novel.

A choice carries its written outcome into the next visit, adds a character-specific continuation paragraph, and can change the following mission. A cautious path lowers world pressure by 1; an exploratory path raises it by 1. A completed daily cinema mission lowers pressure by 2. Each operation is applied once and pressure stays between 0 and 5. The order of events matters at those boundaries. Movie genre/runtime conditions are checked against server-fetched TMDB facts, as in the existing reward ledger.

## Daily progress and missed days

A signed-in visit to the cinema app automatically checks in. The home banner and Journey show today's chapter, daily presence, login streak, mission status, account XP and character XP. Daily rollover is 00:00 UTC (05:30 in India); the interface also displays the next reset in the visitor's local time. The app refreshes on returning to the tab and at rollover while visible.

There are two independent streaks. The account login streak counts consecutive days the signed-in cinema app is visited. The character path streak counts consecutive days that character's world is played. Switching characters preserves each world independently. For every missed day on a path, its next chapter advances without the player and its pressure rises by 1, capped at 5. A return after a gap shows a comeback recap and a familiar character mission. No login is fabricated for absent days, and no previously earned XP, badge or collectible is removed.

Check-in grants up to 10 XP once per account per day. Completing a daily mission grants up to 25 XP once per account per day, across character switches. These rewards share the existing 200 daily action-XP cap; the six lifetime character challenge bonuses remain extra. Repeated visits, retries and refreshing do not repay a daily reward. A character can still complete its narrative mission after another character has already earned that day's account bonus; the interface labels that bonus as an account reward.

## Character vaults

Each character has eight claimable rewards, unlocked only by that character's earned XP or played days:

| Requirement                              | Reward                                   |
| ---------------------------------------- | ---------------------------------------- |
| 50 character XP                          | First personal-edition character poster  |
| 100 character XP                         | A story keepsake                         |
| 150 character XP                         | A character interface theme              |
| 250 character XP                         | Second personal-edition poster           |
| 7 different days played as the character | A character return badge                 |
| 3 completed daily tasks                  | A poster from a character movie via TMDB |
| 7 completed daily tasks                  | A second movie poster                    |
| 10 completed daily tasks                 | An original comic-style cover            |

For Batman, these are The Last Signal, The Detective's Cipher, Gotham Gold, Dawn over Gotham and Seven Nights of Gotham. The other five paths have their own named artwork, keepsakes, palettes and badges. A separate lifetime badge still comes from each character's film/review/collection challenge.

Claims are stored to the account and never paid twice. Themes can be equipped after claiming. Posters, keepsakes and badges open as standalone SVG artwork and download as personal editions with the account's screen name and a stable edition mark. The illustrations are original geometric fan art created for JEBAVERSE, not official merchandise, licensed film posters, scarce tokens or assets with cash value. Signed-in visitors can preview the generic artwork; only an account that has earned and claimed a reward can open/download its personal edition. Earlier generic accent rewards remain compatible with existing accounts.

## Accounts and owner control room

New users register with email, username and password, then choose a character. Existing ChatGPT users can keep using their original login or add password credentials to that same account. See ACCOUNT-LOGIN.md for session, password and recovery behavior. Each account's collection, story chapters, XP and reward claims are keyed to the stable authenticated Site user ID, never a browser-supplied account ID.

`/cinema/owner.html` is the owner control room. `JEBAVERSE_OWNER_ID` is configured only in protected production runtime settings and checked server-side. No first-user owner claiming or client role switch is available. The report has search and pagination, registered/setup counts, daily and seven-day active counts, screen names, account IDs, characters, XP, collectible counts, visit days, registration dates and last-seen dates. Private diary content, passwords, recovery hashes, session tokens and film collections are excluded. Native account usernames and email addresses, with confirmation status, are visible to the owner. Old profiles without a recorded registration date show "Before tracking"; no invented date is backfilled.

The onboarding screen explains which account activity the owner can see and that published community reviews are shared. Opening Site access to anyone with the URL is a separate hosting access setting and does not grant owner dashboard access. Share `/cinema/login.html` for new registrations. No invitation emails or marketing messages are sent by this build.

## Storage and verification

Migration `0004_late_mole_man.sql` adds account visit dates, per-character daily chapters and collectible claims, plus registration/last-seen columns. Prior migrations and user records are preserved. State advances lazily on the next authenticated visit, so no background scheduler or paid story service is required.

`tests/stories.mjs` verifies daily worlds, reward thresholds, character isolation, repeat-safe check-ins, saved choices, mission bonuses, missed-day effects, streaks, persistent claims, owner checks and private report fields using the actual migrations and implementation. `tests/rewards.mjs` retains the earlier XP checks. `tests/api-smoke.mjs` exercises the local authenticated API; local sign-in is simulated. Browser QA uses an isolated local database and metadata fixtures, and production is checked through the normal signed-in browser.

## Simpler story interface

The main story screen now shows a chapter, two choices, one task and one next reward. Detailed metrics and history are expandable. A home-page reminder and a navigation dot point users toward their story. Character logos are custom animated SVG marks and follow the selected character; reduced-motion settings stop their animation. Artwork counts and account-login behavior in ACCOUNT-LOGIN.md supersede the earlier generic-login description.
