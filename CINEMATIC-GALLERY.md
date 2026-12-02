# JEBAVERSE — cinematic image galleries

Movie pages, the discovery spotlight, and character login use moving still images. There are no video players, video embeds, trailer requests, or video-provider dependencies in the active application.

## Backdrops

TMDB movie details include credits and images. Backdrops are validated, deduplicated, and limited to eight frames per film. Two image layers preload and crossfade, with slow zoom/pan motion. Changing a frame in the film page saves its TMDB path in the existing account/browser collection, and reopening the film starts with that choice. The discovery spotlight uses the same preference.

Pause/resume controls work across the discovery and movie pages. Reduced-motion and data-saving preferences disable automatic motion; manual frame selection remains available. Hidden tabs stop image rotation. Closing/replacing a movie page destroys its scene and prevents delayed image loads from updating a new view.

The API token remains in the protected server secret TMDB_TOKEN. No paid trailer account is required. Existing database migrations remain intact; historical trailer cache records are unused.

## Layout

A floating glass navigation bar, immersive spotlight, a film selector dock and poster shelves share one material and color system with the watchlist, diary, community, collections, account and character login. Movie pages pair image scenes with a backdrop picker, synopsis, film facts, cast profiles and country-specific streaming listings.

Movie metadata, film recommendations, accounts, cloud collections, community and streaming availability retain their existing backend. TMDB attribution is preserved.

## Local development

Use the existing npm dev/build scripts. Set TMDB_TOKEN through supported local/hosted secret configuration to load live metadata. The example environment file documents its name only; no credential is bundled.
