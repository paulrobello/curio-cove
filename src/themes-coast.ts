import type { ItemType, ThemeDefinition } from "./contracts";

function catalogue(pack: string, definitions: ReadonlyArray<readonly [string, string]>): ItemType[] {
  return definitions.map(([typeId, label]) => ({
    typeId,
    label,
    variants: [1, 2, 3, 4].map((n) => `assets/${pack}/${typeId}-${n}.webp`),
  }));
}

/** Append variants rather than reordering them: saved boards store variant indices. */
export const coastThemes: ThemeDefinition[] = [
  {
    id: "antique", name: "Antique Shop", description: "Sort brass, porcelain and little seaside heirlooms on the harbor shop’s green counter.",
    palette: { bg: "#f5eddb", ui: "#fffaf0", accent: "#0e6256", text: "#193f36", scene: "#346659" },
    background: "assets/antique/backdrop.webp",
    items: catalogue("antique", [
      ["key", "Keys"], ["shell", "Shells"], ["cup", "Teacups"], ["watch", "Pocket watches"],
      ["spool", "Thread spools"], ["button", "Buttons"], ["perfume", "Perfume bottles"], ["spectacles", "Eyeglasses"],
    ]),
  },
  {
    id: "poolside", name: "Poolside Picnic", description: "Gather bright beach-day finds beside a turquoise tiled pool.",
    palette: { bg: "#fff2da", ui: "#fffaf0", accent: "#006a73", text: "#14384a", scene: "#e1a67d" },
    background: "assets/poolside/backdrop.webp",
    items: catalogue("poolside", [
      ["sunglasses", "Sunglasses"], ["hat", "Sunhats"], ["sandal", "Flip-flops"], ["sunscreen", "Sunscreen"],
      ["bottle", "Water bottles"], ["towel", "Towels"], ["ball", "Beach balls"], ["melon", "Melon slices"],
    ]),
  },
];
