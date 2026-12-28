# Curio Cove: implementation contract v1

A relaxed illustrated 2D/fixed-camera search and sorting PWA. Start playing immediately, with no timer, mandatory tutorial, ads, energy, cutscenes, or forced power-ups. A large pan/zoom scene with visible independently tappable objects; stable UI. Three active quota baskets, complete a quota to rotate a new one from the queue. Five holding slots; when a matching basket arrives, eligible holding items should automatically sort. Base-capacity levels must be solvable without power-ups. Never consume an item on a rejected tap. Free undo/restart; hints and extra slots purchased with generously earned coins. Coins only earned in gameplay, no paid purchases. Restore a mid-board save exactly.

## Source ownership
- `src/engine.ts`, `tests/engine.test.ts`: engine agent.
- `src/main.ts`, `src/style.css`, `index.html`, `tests/ui-browser.ts`: UI agent. No external infrastructure changes. Coordinate contracts.
- `src/cloud.ts`, `src/local-save.ts`, `tests/cloud*.test.ts`, `docs/CLOUD.md`: cloud agent.
- `public/assets/**`, `src/themes.ts`, `docs/ASSETS.md`, `asset-sources/**`: art agent. Root owns further visual batches and integration.
- `public/audio/**`, `src/audio.ts`, `docs/AUDIO.md`: audio agent.
- `public/icons/**`, `public/manifest.webmanifest`, `public/og.*`, `docs/LAUNCH-KIT.md`: launch kit agent.
- `src/pwa.ts`, `public/sw.js`, project metadata, integration and release: root.

### Engine API
Shared types in src/contracts.ts (root). Engine exports `generateLevel(theme: ThemeDefinition, level: number): LevelDefinition`, `initialState(level: LevelDefinition, coins: number): GameState`, `tapItem(level: LevelDefinition, state: GameState, itemId: string): MoveResult`, `hintItem(level: LevelDefinition, state: GameState): string | null`, `isExposed(level: LevelDefinition,state: GameState,itemId: string): boolean`, `buyHint(level,state)` and `buyOverflow(state)` returning MoveResult, `undo(state): GameState`. Immutable state, deterministic solve witness persisted in level definition only for tests/hints, stable generation independent of locale. Tests verify hundreds/thousands levels, no-boost witness. UI can use remaining list and exposed target. Finished status derived from state.completed, no repeated rewards. Ensure no dead-end traps except player choices; free undo and restart.

### Theme API
ThemeDefinition has id/name/description/palette (bg/ui/accent/text/scene), background relative path (under public/assets), items array of {typeId,label,variants: string[]}, prefer 8–12 categories per theme with multiple color/pattern/icon variants where possible. URLs relative (no leading slash). Background is an empty play surface, sprites isolated with transparent backgrounds. Maintain provenance source outside web bundle; optimize runtime derivatives. Art style can differ by theme while UI controls retain consistent layout. `src/themes.ts` exports `themes: ThemeDefinition[]`. For seed stable type ids. First theme should be classroom or bright craft, antique later. Actual assets are not flattened screenshots, no misleading painted-in interactive items.

### Persistence and cloud API
Local snapshots shape SaveData {version:1, levelNumber, themeId, coins, level, state, preferences: {appearance:"auto"|"light"|"dark", musicVolume:number,sfxVolume:number}}. Persist the complete LevelDefinition so future modular packs never change a saved puzzle. Stable category IDs and sprite variant indices are append-only. Game state includes engine-defined fields below. Local read/write validated, separate account/cloud per existing game-saves package. Public guest first, verified-email social auth only on dedicated DB with owner-scoped rows. Do not provision/upload production or change live service without root coordination. API src/local-save.ts exports `loadSave(): SaveData|null`, `saveProgress(data:SaveData):void`, `isSaveData(value:unknown):value is SaveData`. src/cloud.ts export `createCloud(options:{local:()=>SaveData|null; apply:(save:SaveData)=>void; changed:()=>void}): CloudController|null`, interface CloudController { readonly status:string; readonly accountEmail:string|null; readonly pending: boolean; signIn():Promise<void>; signOut():Promise<void>; sync():Promise<void>; preview():Promise<void>; resolve(choice:"local"|"cloud"):Promise<void>; cancelPreview():void; other:SaveData|null }. Use null if config absent, no cloud traffic while guest. UI exposes guest play and sign-in only when configured.

### Audio API
`playSfx(name: "tap"|"sort"|"basket"|"complete"|"blocked"|"hint"):void`, `setAudioPreferences(music:number,sfx:number):void`, `startMusic():void` (user gesture only), `stopMusic():void`. Use actual original ElevenLabs SFX + original Suno song skill instrumental if reachable, never copyrighted references. Separate volume/mute controls. If generation unavailable, safe silent fallback and explicit blocker.

### PWA
Mobile large iPhone 430/440 CSS width, responsive desktop/tablet, safe area inset, gestures. CSS appearance auto/light/dark. Need offline cached board assets after successful install/visit, local first, update version notice. Build clean via Bun Makefile. Paul granted standing approval on Dec 27 to push and deploy verified Curio Cove batches in the current task. Root coordinates live auth provisioning and deployment; agents do not publish independently.
