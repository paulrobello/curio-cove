# Curio Cove — long-running game design

## Product intent

Aimee enjoys untimed hidden-object and quota-based sorting games and often plays hundreds or thousands of levels. Curio Cove starts directly in a puzzle. It should never require reading a long tutorial, waiting, watching an interlude, paying real money or purchasing a boost to advance. The first puzzle demonstrates the interaction through visible, distinctive categories and direct feedback. Optional contextual help is available without interrupting the game.

## Rules and progression

- Three active buckets request specific counted categories. A valid visible item fills the matching bucket, otherwise occupies one of five holding slots.
- Every new request is four or five items. Completing a basket opens the earliest queued quota whose category is not already active and automatically sorts matching held items; if all remaining categories are already active, the vacancy stays open until another request can rotate in. The persisted pending quota IDs and bounded undo history preserve this order across local/cloud reloads. Layers reveal previously covered items as removals occur. New rooms feature distinct active basket categories rather than duplicate targets. Each active basket previews up to three distinct actual remaining patterns; additional designs still count.
- A full holding tray must not destroy objects or reset a game. Rejected moves leave state unchanged. Free undo/restart; paid-but-earned hints must not worsen a solvable position.
- Completion awards generous coins exactly once. Optional hints and room-local extra slots are conveniences, never requirements. No cash purchases.
- Rotate illustrated worlds and gently grow difficulty through board length (80–100 collectibles), variety, natural layered overlap, and more batches of four- or five-item requests. Category-specific artwork scales plus per-item variation make large props and small trinkets distinct. Layout scoring distributes categories broadly and never forces more than 40% opaque coverage over an item. Trace each room’s continuous open floor with one normalized concave polygon, excluding furniture fronts, water, walls, and rails. Trace broad tabletops and combine adjacent portions of the same piece. Place full conservative opaque footprints within floor and shelf outlines, and the bottom-contact band on actual shallow tabletop outlines. Scatter over these complete domains with smooth nearby and broad density scoring, separating matching types and patterns while avoiding artificial strip seams and isolated stacks. Difficulty caps instead of becoming impossibly tedious at high levels. Do not introduce countdowns later.
- Each game board is a deterministic seed and a finite, bounded logical layout; the generator produces a constructive legal completion witness with base capacity, verifying it without hints/boosters. No runtime model calls, waits for image generation, or server requests to create levels.
- A saved board stores its full level definition, state, remaining/held items, quota queue, coins, and bounded undo snapshots. Adding a world or a sprite must never invalidate an old board. Theme IDs, item IDs and sprite variant indices are stable — append, never reorder/remove in a compatible generation.

## Asset library and variety

Art is fixed 2D or isometric, not navigable 3D. Each world is a versioned content pack: a separate visual backdrop, a finite play region, category labels and independent transparent sprites (at least two visual variants per category where practical), palette, and later audio mood. Art themes can differ substantially without changing the familiar UI.

1. Art direction and label/recognizability brief per room.
2. Generate the empty play surface and a clearly spaced sprite atlas or individual graphical objects using authorized image generation. Keep originals outside the web deliverable; record provider, source and derivation.
3. Visually inspect each item, preserve true alpha and safe margins; crop and encode optimized runtime assets. Reject ambiguous objects and artifacts rather than creating surprise categories.
4. Register packs in the typed theme catalog, with stable IDs and explicit play region. Generate silhouette metadata with `uv run --no-project --with pillow python scripts/generate-sprite-masks.py`. The deterministic engine intersects approximate rotated opaque footprints instead of treating transparent margins as blockers. Generate boards and test every category/variant. Pixel art, painterly storybook, contemporary flat illustration and richly shaded textures may coexist on different boards, but colors and shapes remain easy to distinguish.
5. Add backgrounds, variants and categories over time, with representative mobile tests and no-save-loss compatibility checks. Upcoming packs are data rather than engine branches.

Each authored world maintains a larger catalog of genuine object categories, not merely extra colors. Seeded rooms draw a varied 14–15-category assortment (all if the catalog has fewer), retain a good balance of object sizes, and repeat only as many category requests as the board requires. Thousands of levels come from independent item choices, layout seeds, overlapping subsets and quota order, not thousands of pre-rendered images. Fresh themed packs increase variation multiplicatively. A game with thousands of seeded levels is not the same as having thousands of unique art assets; the initial curated packs are the foundation for the growing asset library.

## UX and infrastructure

- Guest play, no sign-in gate. Compact HUD with large touch targets and clear icon/word/number cues; maximize unobstructed room area, with natural pan and pinch zoom and no tiny required targets. Responsive iPhone Pro Max (430/440 CSS px) plus other sizes, safe areas and independent light/dark/auto.
- Immediate local autosave, exact restoration mid-turn; optional public verified social accounts with user-scoped private saves on a dedicated database. Explicit choice when cloud and device progress differ. Never put secrets in the site.
- Installable static PWA, offline app shell and starter packs, no network-dependent moves. Future larger world library can use on-demand cached packs to avoid requiring a large initial download.
- GitHub Pages at curio.pardev.net. Keep deploy batches verified, stable and small. E2B test spend ceiling: $50 for this task; short-lived isolated sandboxes, kill and verify.
- Original ElevenLabs SFX and original instrumental Suno music, controlled separately and silence possible.

## Release acceptance

- Real generated transparent assets render against every scene, not flattened UI mockups.
- Automated base-capacity completion across thousands of generated boards and high-level seeds; repeat seed determinism, no invalid blocked taps, no duplicate reward, held auto-sort, undo, full tray, and save round-trip.
- Browser smoke at large iPhone widths: tap, rotate basket, hold, pan/zoom, pause/resume, accessibility, offline reload, settings. Test public deployment and verify stable version, icons and social image.
- Cloud: confirm dedicated schema and verified-email access, guest network silence, owner row isolation, opt-in login and explicit conflict choices. Do not claim real cross-device login/restore without actual verification.
