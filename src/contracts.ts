export type Appearance = "auto" | "light" | "dark";
export interface ItemType { typeId: string; label: string; variants: string[]; sizeScale?: number; upright?: boolean }
/** These room-rule revisions store a deferred, ordered request queue. */
export function serialQuotaSeed(seed: string): boolean { return /^(?:cc9|cc10|cc11):/.test(seed); }
export interface ThemeDefinition {
  id: string; name: string; description: string;
  palette: { bg: string; ui: string; accent: string; text: string; scene: string };
  background: string;
  // Normalized empty play surface within the background.
  playArea?: { x: number; y: number; width: number; height: number };
  items: ItemType[];
}
/** Immutable illustration registry. Zones use normalized top-left coordinates. */
export interface SceneZone {
  id: string; x: number; y: number; width: number; height: number;
  kind: "floor" | "desk" | "shelf" | "counter";
  // Optional normalized continuous outline of the pictured usable surface.
  polygon?: { x: number; y: number }[];
  // Shallow tabletop: anchor the rotated opaque bottom edge on this top.
  contact?: true;
}
export interface SceneDefinition {
  id: string; themeId: string; path: string; width: number; height: number;
  zones: SceneZone[];
}
export interface BoardItem {
  id: string; typeId: string; variant: number;
  x: number; y: number; size: number; angle: number; layer: number;
  blockedBy: string[];
}
export interface Quota { id: string; typeId: string; target: number }
export interface ActiveQuota extends Quota { filled: number }
/** Decorative raised surface. Top face center x/y, screen-space width/depth,
 * and height extending down from the front edge. No collision or hit target. */
export interface PileSurface {
  id: string; x: number; y: number; width: number; depth: number; height: number;
  type: "tray" | "box" | "riser" | "mat"; angle?: number;
}
export interface LevelDefinition {
  seed: string; themeId: string; number: number; width: number; height: number;
  items: BoardItem[]; quotas: Quota[]; solution: string[];
  surfaces?: PileSurface[];
  sceneId?: string;
}
export interface Snapshot {
  remaining: string[]; held: string[]; active: ActiveQuota[]; nextQuota: number;
  // Serial-request rooms: pending quota IDs in original schedule order, excluding every opened basket.
  pendingQuotas?: string[];
  sorted: number; coins: number; capacity: number; completed: boolean; hint: string | null;
}
export interface GameState extends Snapshot { history: Snapshot[] }
/** Ephemeral accepted-tap presentation event. Never part of a saved snapshot. */
export interface ItemTransfer {
  itemId: string; source: "board" | "tray";
  // Captured before filling, including buckets that open and finish in one tap.
  // An absent basket means the board item went into the holding tray.
  basket?: { index: number; quota: ActiveQuota };
}
export interface MoveResult { state: GameState; accepted: boolean; sound: "tap"|"sort"|"basket"|"complete"|"blocked"|"hint"; reason?: string; transfers?: ItemTransfer[] }
export interface Preferences { appearance: Appearance; musicVolume: number; sfxVolume: number }
export interface SaveData { version: 1; levelNumber: number; themeId: string; coins: number; level: LevelDefinition; state: GameState; preferences: Preferences }
