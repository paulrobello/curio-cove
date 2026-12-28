import type { ItemType, ThemeDefinition } from "./contracts";

function catalogue(pack: string, definitions: ReadonlyArray<readonly [string, string]>): ItemType[] {
  return definitions.map(([typeId, label]) => ({
    typeId,
    label,
    variants: [1, 2].map((n) => `assets/${pack}/${typeId}-${n}.webp`),
  }));
}

/** Each theme ID and category ID is stable; sprite variant arrays are append-only. */
export const expansionCoastThemes: ThemeDefinition[] = [
  {
    id: "lost-property", name: "Lost Property", description: "Sort the treasures traveling through a sunny vintage railway station.",
    palette: { bg: "#f5ecdc", ui: "#fffaf0", accent: "#215a4d", text: "#183f37", scene: "#d6c7ac" },
    background: "assets/lost-property/backdrop.webp",
    items: catalogue("lost-property", [
      ["suitcase", "Suitcases"], ["umbrella", "Umbrellas"], ["passport", "Passports"], ["camera", "Cameras"],
      ["headphones", "Headphones"], ["pillow", "Travel pillows"], ["magnet", "Souvenir ships"], ["map", "Maps"],
    ]),
  },
  {
    id: "holiday", name: "Holiday Workshop", description: "Put festive finds in their baskets on a warmly lit workshop table.",
    palette: { bg: "#f8eed9", ui: "#fff9eb", accent: "#8c263b", text: "#253e35", scene: "#ded1b5" },
    background: "assets/holiday/backdrop.webp",
    items: catalogue("holiday", [
      ["gift", "Presents"], ["bauble", "Ornaments"], ["cane", "Candy canes"], ["candle", "Candles"],
      ["cookie", "Cookies"], ["mitten", "Mittens"], ["bell", "Bells"], ["star", "Stars"],
    ]),
  },
  {
    id: "music-studio", name: "Record & Rhythm", description: "Find bright guitars, records and retro gear in a contemporary music studio.",
    palette: { bg: "#f2ecff", ui: "#fff9ff", accent: "#57389c", text: "#242747", scene: "#c5bdd8" },
    background: "assets/music-studio/backdrop.webp",
    items: catalogue("music-studio", [
      ["guitar", "Guitars"], ["mic", "Microphones"], ["headphones", "Headphones"], ["keys", "Keyboards"],
      ["pedal", "Effects pedals"], ["drum", "Drums"], ["record", "Records"], ["cassette", "Cassettes"],
    ]),
  },
];
