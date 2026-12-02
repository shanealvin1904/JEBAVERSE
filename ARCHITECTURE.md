# JEBAVERSE architecture

The existing cinema interface is a classic JavaScript application, backed by a Vinext/Next API on Cloudflare Workers. React remains necessary for the framework shell and server routes. The root page redirects to the account entry page. The unused shadcn scaffold and its dependencies have been removed.

## Browser source and delivery

- `src/cinema/pages`: authored home, login and owner HTML templates.
- `src/cinema/scripts`: current application scripts, with readable formatting.
- `src/cinema/styles`: styles used by the current interface.
- `cinema.config.mjs`: explicit script execution order and CSS cascade per page.
- `scripts/build-cinema.mjs`: reproducible esbuild transformation into content-hashed assets.
- `public/cinema`: static images, fonts, character icons, profile options and generated entry pages.

Every entry loads one stylesheet and two scripts: an early navigation/session guard and the application. Scripts retain classic global bindings because the current interface has inline handlers and shared mutable state. Converting them to modules requires an intentional migration of those handlers; wrapping them in a module would silently break existing functionality.

Generated HTML, bundles and source maps are ignored by Git and rebuilt before development or production builds through the Vite plugin. Do not edit generated files. Source maps remain available for debugging. The builder rebases local font URLs and retains stylesheet order. The styles still contain historical overrides needed by the current design; reducing requests does not mean those rules have all been redesigned or deduplicated.

21 unreferenced design assets and the unused component scaffold were removed. Current feature files retain their names so maintenance can proceed without changing their behavior or the visual design.

## Server and storage

- `app/api/[...path]/route.ts`: authenticated API dispatch and external film-service proxy.
- `lib/account-auth.ts`: password sessions, recovery codes, device PINs and throttling.
- `lib/email-auth.ts`: verification and password-reset token lifecycle.
- `lib/transactional-email.ts`: server-only Brevo transport and canonical link configuration.
- `lib/collection-data.ts`: shared validation for server saves, browser storage and imports.
- `lib/social.ts`, `lib/profile-customization.ts`, `lib/stories.ts`: community, images and character progress.
- `db/schema.ts` and `drizzle`: D1 schema and append-only migrations.
- R2 stores uploaded profile media; D1 stores ownership and metadata.

## Development

Use Node 22.13 or newer. Install from the lockfile, then run `npm run dev`. The existing Sites setup applies local migrations. `npm run assets:build` rebuilds the browser entries independently. `npm run format` and `npm run format:check` share the committed Prettier configuration. Generated files, migration history and third-party plugin source are excluded from formatting.

`npm test` builds browser assets and runs the isolated Node/SQLite test suite. HTTP integration tests are separate because they create disposable accounts and content in a running local Worker. Never point them at production.
