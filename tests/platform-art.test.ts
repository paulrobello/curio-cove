import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve, sep } from "node:path";
import { themes } from "../src/themes";

type Art = {
  path: string; width: number; height: number; top: number[][]; themes: string[];
  kind?: "riser" | "box" | "tray" | "mat";
};
test("each room has original, bounded transparent depth-surface art", () => {
  const catalog = JSON.parse(readFileSync("src/platform-art.json","utf8")) as Art[];
  const paths = new Set<string>();
  const themeIds = new Set(themes.map(t => t.id));
  expect(catalog.length).toBeGreaterThanOrEqual(10);
  let bytes = 0;
  for (const a of catalog) {
    expect(a.path).toMatch(/^assets\/(platforms|surfaces)\/[a-z0-9-]+\.webp$/);
    expect(paths.has(a.path)).toBe(false);
    paths.add(a.path);
    const data = readFileSync(resolve("public") + sep + a.path);
    bytes += data.length;
    expect(data.subarray(0,4).toString()).toBe("RIFF");
    expect(data.subarray(8,12).toString()).toBe("WEBP");
    expect(data.subarray(12,16).toString()).toBe("VP8X");
    expect(data[20] & 0x10).toBe(0x10);
    // VP8X canvas fields are little-endian 24-bit minus one.
    expect(data.readUIntLE(24,3)+1).toBe(a.width);
    expect(data.readUIntLE(27,3)+1).toBe(a.height);
    expect(a.width).toBeGreaterThan(40);expect(a.height).toBeGreaterThan(40);
    expect(data.length).toBeLessThan(300_000);
    expect(a.top.length).toBe(4);
    const signs = a.top.map((p,i) => {
      expect(p.length).toBe(2);
      for (const x of p) {expect(Number.isFinite(x)).toBe(true);expect(x).toBeGreaterThanOrEqual(0);expect(x).toBeLessThanOrEqual(1)}
      const q=a.top[(i+1)%4],r=a.top[(i+2)%4];
      return Math.sign((q[0]-p[0])*(r[1]-q[1])-(q[1]-p[1])*(r[0]-q[0]));
    });
    expect(signs.every(s=>s===1)).toBe(true); // clockwise in screen coordinates
    expect(a.themes.length).toBeGreaterThan(0);
    for(const id of a.themes) expect(themeIds.has(id as typeof themes[number]["id"])).toBe(true);
    if(a.kind) expect(["riser","box","tray","mat"]).toContain(a.kind);
  }
  for (const theme of themes) expect(catalog.some(a => a.themes.includes(theme.id))).toBe(true);
  expect(bytes).toBeLessThan(2*1024*1024);
});
