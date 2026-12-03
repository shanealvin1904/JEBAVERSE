# JEBAVERSE

[Open the live website](https://jebaverse-neon-cinema.jokeyconch8.chatgpt.site/cinema/index.html)

This repository contains the complete frontend, backend, database migrations and tests. The running website is hosted with Sites on Cloudflare Workers, D1 and R2. GitHub stores the source; GitHub Pages alone cannot run its account, review, upload and story APIs. Server secrets, accounts and uploaded user files are not included.

A cinema diary and community site with live film discovery, taste-based recommendations, cast profiles, regional streaming listings, character stories and collectible artwork.

## Maintenance and security

Browser source is organized in `src/cinema`; a reproducible build delivers two scripts and one stylesheet per page while preserving the current interface. Unused redesign assets and UI scaffolding have been removed. See [ARCHITECTURE.md](ARCHITECTURE.md), [SECURITY.md](SECURITY.md) and [DEPLOYMENT.md](DEPLOYMENT.md) for source layout, trust boundaries, email setup and hosting portability.

Run `npm run format:check`, `npm test` and `npm run build` before publishing. HTTP tests need a disposable local Worker.

## Accounts

New users register with an email address, username and password, then choose a character. Gmail and other email addresses are accepted. Login works with username or email. Existing ChatGPT users can continue using their original login or add a username/password to the same account from Your account, preserving their films, story progress and owner access.

Passwords use salted native scrypt hashes. Sessions and recovery codes are owned and validated by the server. New users save a private recovery code. Email verification and reset messages use the optional protected Brevo integration; delivery is enabled only after the sender and runtime values are configured. Optional trusted-device PIN access requires password-authenticated setup. Explicit sign-in, lockout and revocation behavior is documented in [LOGIN-AND-STORY-UPDATE.md](LOGIN-AND-STORY-UPDATE.md).

## Character stories and artwork

Every character has a custom animated JEBAVERSE mark, strengths, tradeoffs, recommendations and a separate story world. Each story begins with an epilogue, then reveals the chapters that led there. Read a chapter, choose a path, finish one task and save its ending. Detailed stats and history are expandable. A home-page reminder and navigation dot lead visitors to their story.

Six authored branching worlds refresh at 00:00 UTC (05:30 India time). Choices affect later narration and tasks. Unfinished chapters stay open; the next chapter opens on a later day after the ending is saved. Missed days can raise world pressure, while earned XP and artwork stay safe. Account and character progress are saved in D1.

There are 66 claimable character rewards: eleven per character. Branch posters unlock after a finished chapter, and a four-page original fan comic after two. Movie posters unlock after 3 and 7 completed daily tasks, and an original comic-style cover after 10. Existing character XP rewards, keepsakes, themes and badges remain. Movie images come from the character's actual films through TMDB; original fan artwork is distinguished from film artwork. Unlocking records art in the account collection and does not transfer copyright. See [STORY-WORLDS.md](STORY-WORLDS.md).

## Cinematic image scenes

Discovery and movie pages use moving TMDB images with gentle pan/zoom and crossfades. A movie backdrop picker remembers the selected frame. Pause, reduced-motion support, hidden-tab suspension and image-load cancellation keep motion controllable. The new character marks also respect reduced motion.

The interface shares a glass material, neon lighting, floating navigation and poster shelves. Video playback and trailer-provider calls remain removed. See [CINEMATIC-GALLERY.md](CINEMATIC-GALLERY.md).

## Owner control room

`/cinema/owner` is restricted server-side to `JEBAVERSE_OWNER_ID`, configured in protected hosted runtime settings. It reports registrations, active users, native usernames/email confirmation status, characters, XP, collectibles and visit dates. Private diaries, passwords, recovery hashes and session tokens are excluded. Signup explains the owner-visible fields.

New users join at `/cinema/login`. The Site's sharing setting controls whether visitors can reach it; public access does not grant owner permission.

## Running and publishing

Use Node 22.13+ and the Sites dependency/build helpers. Run `npm run dev` for local development, with all pending Drizzle migrations applied to local D1. The hosted project runs on Cloudflare Workers/D1. Local ChatGPT sign-in is simulated; native email/password login uses the actual local backend.

`TMDB_TOKEN` remains a protected runtime secret for film information and images. Never commit secrets, local environment files, local database state or session data. Credentials and profile records live in D1 and are excluded from the source archive. All earlier migrations are retained; `0005_striped_alex_power.sql` adds native accounts. Migrations 0006 and 0007 add PIN devices, story gates and character visits without removing existing data.

## Verification

The regression suite also covers slow or repeated sign-in submissions, replaced security dialogs, optional email/PIN outages, account changes during security requests and missing saved-film references. Run `npm test` for all isolated test files; HTTP tests below require the local Worker directly rather than a metadata-fixture proxy.

- `node tests/accounts.mjs`: password hashes, sessions, account linking, recovery, rate limits and isolation with real SQLite/native crypto.
- `node tests/accounts-http.mjs`: end-to-end native signup/login and authorization on a disposable local Worker.
- `node tests/stories.mjs`: daily branches, missed days, task milestones, character reward ownership and owner report privacy.
- `node tests/movie-art.mjs`: poster source validation, previews and streamed downloads.
- `node tests/story-task-navigation.mjs`: tasks return to the correct story or community page.
- `node tests/rewards.mjs`: the original XP ledger and duplicate prevention.
- `node tests/api-smoke.mjs`: legacy account and community integration on localhost.
- `node tests/scene-engine.mjs` and `node tests/recommendations.mjs`: image motion and film recommendation behavior.

## Animated epilogues

Opening Your story introduces the selected character through a silent, original four-scene motion comic. Each world has different captions and scenery. The introduction plays once per character per browser session and can be replayed with Watch epilogue. Pause, previous/next, direct scene selection, restart and a full text alternative are available. Hidden tabs and navigation pause the player; reduced-motion preferences disable automatic playback and scene movement. Watching or skipping animation never pays XP or silently acknowledges the epilogue. The final Begin chapter action uses the existing server-authorized story gate.

`node tests/epilogue.mjs` checks the six scripts, playback timing and integration.

## Character development and earned access

Six original fan stories now use character-specific conflicts, supporting casts, scene headings, dialogue and cliffhangers across 48 authored episodes. Choices retain consequences in later narration, missions and character traits. Animated epilogues use the same story edition. Existing accounts, saved decisions and reward IDs are preserved. Each eight-episode story can be replayed in encore chapters.

Five ranks are tracked separately for each character. The server derives ranks, trait bars and unlocks from earned character XP and finished chapters. Scene Finder opens at 40 XP + 1 chapter; Character Double Bill at 150 XP + 3 chapters; downloadable Character Passport at 300 XP + 5 chapters; Cinema Insights at 600 XP + 8 chapters. These features require no payment. Protected endpoints recompute eligibility from the signed-in account; browser-provided XP, rank, character or user IDs cannot grant access.

Scene Finder filters TMDB discovery by character genre, decade, runtime and rating. Double bills use the selected character and saved path choices and can be saved as collections. Passports are personal SVG editions. Insights describe the user’s own saved diary. Basic film discovery and the existing manual double-feature planner remain available. No new runtime secrets are required for these tools.

`node tests/development.mjs` covers ranks, isolation, premium authorization, movie filters, pairings, passports and insights. Existing story and account tests cover continuity and identity.

## Social cinema, artwork studios and character companions

Home now leads with a social review feed and a compact animated character companion. Reviews supports Everyone, Following and My reviews, newest/most-liked ordering, pagination, half-star ratings, watched dates, spoiler hiding, likes, comments and member profiles. Follow a reviewer to bring their next reviews into Following. Diaries and watchlists remain personal; publishing a review is a separate, explicit action. Member profiles expose only screen names, bios, characters, public reviews and social counts.

Opening a film creates a shareable `#film/TMDB_ID` page with poster, moving imagery, synopsis, diary/watchlist actions, community rating distribution, reviews, interactive cast profiles and regional JustWatch/TMDB availability. A member can maintain one public review per canonical film; editing preserves its ID, likes and comments. Earlier title-only reviews remain in the general feed. They are not automatically attached to films because titles can refer to multiple remakes.

Poster Studio unlocks at character rank 2 (40 character XP and 1 finished chapter); Backdrop Studio unlocks at rank 3 (150 character XP and 3 finished chapters). The film page offers Change poster/backdrop, language filtering and Restore original. Choices are private account preferences, saved in D1 and applied across the member’s film cards and pages. Prior choices survive character switches, while new edits require the active character’s own rank. Restoring an original remains available. The server checks both eligibility and that an image belongs to the requested film’s TMDB image set. There are no payments, uploads, arbitrary image URLs or external Patreon connections.

Six original SVG companions represent the selected characters, with cape, head, prop and aura animations. Higher ranks add visual effects. The main panel shows one next story action, a progress bar and the next unlock. Additional cinema tools are in a collapsed drawer; detailed traits remain available on the earned passport. Pause motion, hidden-tab suspension and reduced-motion preferences are supported. No account progress is calculated or granted by the animations.

Migration `0008_bizarre_sunfire.sql` adds canonical movie IDs and review metadata, follows and private film artwork preferences. Earlier migrations are unchanged. Existing accounts, collections, XP and story decisions are preserved. No new runtime secrets are required.

Additional verification:

- `node tests/social.mjs`: review identity/upserts, legacy/remake separation, edit continuity, spoiler and date validation, follow filters, member privacy, origin/method/body bounds, private artwork, image ownership and character-rank authorization with SQLite.
- `node tests/social-ui.mjs`: stale feed responses cannot overwrite a newer filter or another page.
- `node tests/social-http.mjs`: real local Worker authentication, review edits, likes/comments, follow/account isolation, deletion ownership/cleanup and locked-artwork denial. Run only against a disposable local database with The Batman (414906) metadata available through TMDB or a local preview cache.

Migration `0009_jazzy_ezekiel.sql` adds indexes for film/recent reviews, comment threads and follower counts. A chosen backdrop keeps its image while moving subtly; unavailable images fall back to another frame from the same film.

## Review editions and personal profiles

Each review now has its own `#review/REVIEW_ID` page with author information, discussion, rating and regional streaming offers. Authors can give that review a poster and moving backdrop from its film’s verified TMDB image set. Review artwork is visible to members and is independent of personal film artwork. The existing character requirements apply: rank 2 for review posters and rank 3 for review backdrops. Text edits preserve artwork; only the author can change it. Original artwork can always be restored. The writing form now includes a poster/cover preview and inline image pickers. POST /api/reviews accepts optional artwork changes and validates rank, canonical-film image ownership and shape before one transactional save of review text, images and any reward event. Omitted artwork fields preserve the current edition; explicit null restores the original. Choosing a film preserves a typed draft, late lookup responses cannot replace the new film, and late saves cannot close a replacement dialog.

The artwork studio uses fixed portrait/landscape frames, equal captions, explicit selection and a Save button. Language filtering and the footer remain accessible on phone layouts.

The home page uses pointer-responsive letters, a keyboard/touch headline remix, scroll-reactive outlines and stable button hit areas. Its frame loop stops at rest, offscreen, when hidden, and for paused/reduced motion. The home conversation uses three editorial review rows with a fixed poster rail, aligned titles and reviewer/rating metadata, readable excerpts and a quiet action line. Full reviews remain separate; missing posters reserve their place. Row entrances and title underlines follow the typography motion system and respect pause/reduced motion.

Profile customization opens as one simple screen: a compact live preview, separate Profile picture and Backdrop groups with From device / From TMDB choices, screen name, tagline, four visual presets and color swatches. Bio/favorites and More options expand only when needed. Existing typography, avatar, cover, spacing and film-arrangement preferences remain available and survive edits. Presets preserve identity, selected media and favorites. Preferences stay validated and stored per account in the existing appearance record; no new migration is required. Shared presentation defaults and bounds live in public/cinema/profile-look.json; regenerate its browser config with node scripts/generate-profile-look.mjs after changing them.

Customize profile adds a public screen name, tagline, bio, six accent colors, editorial/gallery review layouts, ambient cover styles, four favorite films, character icons, a film backdrop and cropped photo uploads. Core profile customization is free at every character rank. From device uses the existing secure crop/upload flow. From TMDB opens movie/person search for profile pictures and movie backdrop search for covers. Selected images are verified against the canonical movie/person image collection before saving; arbitrary remote URLs are rejected. The new protected profile-image-search, profile-image-options and profile-tmdb-image routes keep the TMDB token server-side and preserve unrelated profile drafts. TMDB avatar paths/source/IDs use the existing appearance JSON, so no migration is needed. Movie and person metadata can be cached for 24 hours. API references: [multi search](https://developer.themoviedb.org/reference/search-multi), [person images](https://developer.themoviedb.org/reference/person-images). The browser crops/resizes photos into JPEGs and strips original photo metadata. The server validates origin, session, file type, JPEG dimensions and size (1.5 MB after resizing), limits upload frequency and stores at most one active image per account per kind in the private `BUCKET` R2 binding. New image IDs replace previous objects; raw object keys never reach the browser. Profile images are available through authenticated image responses to community members. Profiles omit credentials, email addresses and private collections.

Migration `0010_lyrical_forge.sql` adds review-edition artwork, appearance preferences and profile-media metadata. `.openai/hosting.json` now declares the `BUCKET` R2 binding alongside existing D1. Sites provisions the hosted bucket; local previews use local R2. Existing accounts and story progress are preserved.

Movie and individual review pages show country-specific JustWatch/TMDB streaming, rental and purchase listings. “Movie offers” and “All streaming links” use TMDB’s provided title-specific watch URL, where actual content links are available. Separate service buttons open official OTT websites for supported services. The free TMDB endpoint does not supply individual provider deep links; no guessed movie URLs are presented as direct playback links. Reference: https://developer.themoviedb.org/reference/movie-watch-providers

Page navigation uses an expanding, outlined JEBAVERSE typography curtain. Rapid navigation keeps only the newest destination; reduced-motion preferences, Pause motion and background tabs bypass or finish the curtain without trapping navigation. Shared review, film and member routes resume after sign-in. Return destinations are restricted to known routes inside `/cinema/index.html`.

Verification added:

- `node tests/profile-image-sources.mjs`: device/TMDB switching, verified movie/person images, independent picture/backdrop saves, account isolation and origin checks.
- `PROFILE_UPLOAD_FIXTURE=/absolute/path/to/a/cropped-square.jpg node tests/profile-image-sources-http.mjs`: real local Worker TMDB selection and real R2 upload/read/switching; use disposable local data with cached TMDB fixture metadata.
- `node tests/review-composer.mjs`: typed-draft preservation, untouched saved-review loading, stale/detached lookup rejection and changed-image payloads.
- `node tests/interactive-motion.mjs`: bounded poster depth, one settling frame loop, pause/reduced motion, detached cards and pointer handoff.
- `node tests/customization.mjs`: independent review artwork, ownership/rank/image validation, profile settings and privacy, account-owned image storage, file bounds, cleanup and failure preservation.
- `PROFILE_UPLOAD_FIXTURE=/absolute/path/to/a/cropped-square.jpg node tests/customization-http.mjs`: full local Worker profile/review authentication and real local R2 upload/read/replacement/removal. Use only a disposable local database and an image resized by the profile editor; The Batman metadata must be available through TMDB or a local cache. Without the image variable it runs text/profile authorization checks.
- `node tests/page-transitions.mjs`: latest navigation, pause/reduced-motion behavior and background cleanup.
- `node tests/navigation-return.mjs`: shared-link return and external/privileged/malformed destination rejection.
