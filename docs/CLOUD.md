# Progress and optional cloud saves

Curio Cove is a guest-first game. Each accepted action saves the exact room,
including its seed, geometry, variants, dependencies, quota queue, remaining
and held objects, active baskets, coins, preferences and up to 20 undo
snapshots. The saved room is not regenerated on reload. Stable theme/category
IDs and existing sprite variant positions must remain available in later
content releases. A future incompatible schema must have an explicit migrator
or preserve the old data, never silently coerce it.

The local writer uses a Web Lock so another tab cannot overwrite the active
room. A newly active tab reloads the persisted copy before gameplay. If local
storage fails or Web Locks aren't provided, the game can play in memory; cloud
sync is disabled when the durable local writer is unavailable. Incompatible
local data is held in a separate recovery entry before replacement, and
replacing a room from the cloud also retains its previous local copy.
Save validation checks nested records, IDs, counts, blockers, solution ordering,
bounded history and numeric fields. A single save is limited to 120 KiB so the
shared package's 512 KiB envelope can retain up to three prior copies.

The adapter uses the pinned `@paulrobello/game-saves` implementation and its
owner-scoped compare-and-swap revisions. Guests perform no cloud requests.
First upload and divergent progress require an explicit choice; cloud preview
never uploads. Local changes persist immediately, with best-effort sync after
gameplay and while the active tab is online; reconnect resumes sync. Leaving a
comparison pauses automatic sync until it is resolved. Disconnect retains both
copies. No balances are merged or summed.

## Production setup (administrator)

Only do this for the new game; don't alter other games' database access.

1. Provision a dedicated `curio-cove` database on the existing par-rt-db
   service. Preview the pinned package's `schema.json`, then apply it using
   the established administrative workflow. Verify the `saves` table has
   `ownerField: userId` and the unique `by_user_game` index.
2. Keep anonymous database access disabled. Enable verified-email admission
   for this dedicated database only (not an individual email allowlist).
   Google OAuth is the account chooser exposed by this client.
3. Add the exact deployed HTTPS game origin (e.g. `https://curio.pardev.net`)
   to the service's allowed origins, preserving existing origins. Check the
   selected site and service hosts are same-site over HTTPS; retain the
   existing server-side Google callback. Verify credentialed CORS for this
   origin without wildcard origins or weakening cookie rules.
4. Set the public Vite build-time variables `VITE_GAME_SAVES_ORIGIN` (HTTPS
   service origin, no path) and `VITE_GAME_SAVES_DB` (dedicated database
   identifier). The game ID is `curio-cove`. Never include administrator
   credentials, OAuth secrets or bearer tokens in build settings or the site.
   Both variables are required for cloud controls. Leave them absent in offline
   and mock development.
5. After deployment on the canonical HTTPS origin, test with two separate
   authorized disposable Google accounts and distinct rooms. Verify guest
   network silence, chooser and completed sign-in, first upload choice, exact
   mid-board restore after reload and on a second device, offline/reconnect,
   preview/cancel without writes, stale-revision conflict, sign-out preserving
   progress, and each account's inability to read or change the other account's
   rows through the API. Verify an unrelated origin is rejected. A working
   chooser alone is not a completed login or a verified owner-isolation test.

The local/mock integration tests cover exact high-level boards, corruption,
undo/boosters, first upload, preview/cancel, conflict, stale revisions, separate
mock user IDs, storage failure, offline and tab ownership guards. They do not
prove real Google OAuth, CORS/cookie behavior or production access rules; do
the above deployed checks separately. No live credentials or production writes
are required to run these tests.

## Initial production configuration

The dedicated game database was created with the shared game-save schema. Verified
`ownerField: userId`, unique `by_user_game` index, verified-email access enabled,
anonymous database access disabled, and the exact HTTPS site origin allowed.
Existing origins and unrelated server configuration were preserved. Production
public build variables are set, and the anonymous CORS preflight permits the game
origin but not an unrelated origin. The actual Google account chooser and real
two-account cross-device restore still require browser/account verification.
