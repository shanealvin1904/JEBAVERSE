# Deployment and portability

The current project is hosted by Sites on Cloudflare Workers, D1 and R2. `.openai/hosting.json` identifies the existing project and resource bindings; it contains no secrets. Preserve its project ID when updating this deployment.

The static cinema interface alone is not the full application. Authentication, reviews, collections, character progress, TMDB access and image uploads need the Worker API and its databases.

## Production values

- TMDB_TOKEN: protected TMDB access token.
- JEBAVERSE_OWNER_ID: account allowed into owner administration.
- BREVO_API_KEY: protected Brevo API credential, never a browser build variable.
- JEBAVERSE_EMAIL_FROM: a sender verified in Brevo.
- JEBAVERSE_APP_ORIGIN: the canonical HTTPS origin visitors use, without a path, query or fragment.

The last three values enable account email delivery together. Until configured, account passwords, recovery codes and device PINs continue to work; the UI does not claim emails were sent. Brevo must also allow transactional sending for the account. Verify one real message through the account UI before announcing email delivery to users.

The new `0012_special_the_executioner.sql` migration adds hashed email tokens and indexes. Earlier migrations are immutable. Deployments must apply pending migrations before serving code that uses them. Back up live data before a manual migration on another host.

## Moving to another host

The browser sources and API business logic are in this repository. A move requires provisioning a compatible Worker runtime, D1/SQLite and R2/object storage, applying migrations, securely copying database/media data, configuring secrets and replacing Sites-specific identity/connector bindings where used. Existing ChatGPT sign-in depends on Sites and will need an explicit migration plan. Native username/password authentication is implemented by the application.

Do not publish a static-only copy and expect accounts to work. Do not copy local preview identities or databases into production. Keep existing hosted resource bindings until a tested data migration is complete.

## Checks

Run `npm run format:check`, `npm test`, TypeScript checking and the production build. Run HTTP tests only with a disposable local Worker, then visually check home, account, film/review pages and login at desktop and phone widths. Publish the exact reviewed source and retain the previous deployment for rollback.
