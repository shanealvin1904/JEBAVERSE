# Character journeys

## Entry and identity

Visitors enter through `/cinema/login.html`. Create account and Log in now support email/username/password accounts, with the existing ChatGPT login preserved. Passwords are stored only as salted hashes. See ACCOUNT-LOGIN.md. After authentication, a new profile chooses a screen name and a character before entering the cinema interface. Returning visitors with a completed profile enter directly. Changing characters is available from Journey and My universe.

The static cinema shell checks `/api/me` before revealing content. Personal and community API routes also independently require authentication and completed character setup. The public movie metadata and character catalog endpoints support the welcome screen. The Site's existing audience is preserved; adding account onboarding does not make the Site public.

## Paths and tradeoffs

| Character    | Strength                                                                          | Tradeoff                                                                    | One-time challenge                                                 |
| ------------ | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Batman       | 35 XP for a new mystery/thriller diary film with a note of at least 80 characters | Notes under 80 characters earn 10 XP; other genres with a long note earn 20 | Log 3 qualifying mysteries/thrillers: Gotham Detective             |
| Spider-Man   | 30 XP for a qualifying community review                                           | New diary films earn 15 XP                                                  | Review 3 different film titles: Friendly Neighborhood Critic       |
| Darth Vader  | 40 XP for a new diary film of at least 140 minutes                                | Films under 90 minutes earn 10 XP; other runtimes earn 20                   | Log 3 epics: Outer Rim Commander                                   |
| Iron Man     | 45 XP for a new collection of at least 3 different films                          | New diary films earn 15 XP                                                  | Create 3 distinct qualifying collections: Stark Workshop Architect |
| Harry Potter | 35 XP for a new fantasy, adventure or animation diary film                        | Other genres earn 10 XP                                                     | Log 3 qualifying films: Keeper of the Hidden Library               |
| Joker        | Each new diary film earns a fixed surprise of 10–40 XP                            | The amount may be below the normal 20 XP                                    | Log films across 3 primary genres: Carnival Wild Card              |

Every completed challenge grants its badge and 100 XP once. Base rewards outside a character modifier are 20 XP for a new diary film, 15 XP for a qualifying review and 15 XP for a qualifying collection. Review text must contain at least 80 trimmed characters. Recommendations include a character-specific genre shelf alongside the existing personal taste shelves.

## Progress and cosmetics

Every 150 total XP advances one level. Themes unlock at 0 XP (Neon Mint), 150 XP (Midnight Violet), 450 XP (Solar Amber) and 900 XP (Afterglow Rose). Unlocked themes can be equipped on Journey and are saved to the account. The theme changes interface accents; selecting a character alone does not grant an unlock.

There is a 200 action-XP limit per UTC day, with challenge bonuses extra. The local reset time is displayed. Up to 30 reward actions are admitted each day. No purchases, real-world prizes, streak penalties or cash value are involved. All movie features remain available to every character.

## Server rules and data

`data/characters.json` is the shared catalog. `lib/rewards.ts` calculates rewards on the server. `reward_events` records the account, character chosen at action time, action identity, status, XP and supporting metadata. A unique ledger key prevents repeat diary-film XP, repeat review-title XP and repeated collection-film-set XP across character changes. Joker's amount is fixed for an account and TMDB film ID, so retries cannot reroll it. Historical diary entries are preserved without retroactive XP.

The server obtains film runtime and genres from TMDB using the protected `TMDB_TOKEN`. It caches those facts for 24 hours. If metadata is temporarily unavailable, the reward remains pending and can be retried from Journey; the original character rules still apply. The browser cannot submit an XP amount or unlock a theme by claiming a higher total. This is a recreational diary reward system, not proof that a film was watched. Review deduplication uses normalized titles, so alternate titles and remakes are not a full canonical film identity system.

Migration `drizzle/0003_lovely_mister_sinister.sql` adds `onboarded`, `reward_theme` and the reward ledger without removing existing profiles, collections or posts. Existing users complete character setup once. Keep all prior migrations when deploying.

## Verification

Run `node tests/rewards.mjs` for SQLite checks using the actual migration files and reward implementation. Run `node tests/api-smoke.mjs` only against a disposable localhost Sites development server with migrations applied. Local sign-in is simulated. Browser QA can use isolated movie metadata fixtures without moving production access tokens into the development environment. Production sign-in remains the normal managed flow.

## Daily worlds update

The selected character now has a daily branching story and five exclusive claimable rewards. Character XP, daily check-ins, missed-day effects, collectible downloads and the owner-only member dashboard are documented in STORY-WORLDS.md. The earlier generic accent rewards remain compatible, while the main reward vault is now character-specific.
