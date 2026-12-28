/**
 * Every shipped theme is data, not an engine branch. Verify real asset paths,
 * transparent sprites, stable category IDs, and base-capacity solutions.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve, sep } from "node:path";
import { themes } from "../src/themes";
import { generateLevel, initialState, tapItem } from "../src/engine";

const publicRoot = resolve("public") + sep;
function getAsset(relative: string) {
  expect(relative).toMatch(/^assets\/[a-z0-9-]+\/[a-z0-9-]+\.webp$/);
  const path = resolve(publicRoot, relative);
  expect(path.startsWith(publicRoot)).toBe(true);
  const bytes = readFileSync(path);
  expect(bytes.subarray(0, 4).toString()).toBe("RIFF");
  expect(bytes.subarray(8, 12).toString()).toBe("WEBP");
  return bytes;
}

describe("modular visual assets", () => {
  test("every declared world uses distinct valid assets and transparent sprite art", () => {
    const themeIds = new Set<string>();
    const shapes = new Set<string>();
    const paths = new Set<string>();
    let totalBytes = 0;
    for (const theme of themes) {
      expect(theme.id).toMatch(/^[a-z0-9-]+$/);
      expect(themeIds.has(theme.id)).toBe(false);
      themeIds.add(theme.id);
      expect(theme.items.length).toBeGreaterThanOrEqual(8);
      const background = getAsset(theme.background);
      expect(background.length).toBeLessThan(500_000);
      totalBytes += background.length;
      const types = new Set<string>();
      for (const item of theme.items) {
        expect(item.typeId).toMatch(/^[a-z0-9-]+$/);
        expect(types.has(item.typeId)).toBe(false);
        types.add(item.typeId);
        expect(item.label.trim()).not.toBe("");
        expect(item.variants.length).toBeGreaterThanOrEqual(2);
        for (const sprite of item.variants) {
          expect(paths.has(sprite)).toBe(false);
          paths.add(sprite);
          const data = getAsset(sprite);
          expect(data.length).toBeLessThan(100_000);
          // VP8X extended format declares alpha in its feature bit field.
          expect(data.subarray(12, 16).toString()).toBe("VP8X");
          expect(data[20] & 0x10).toBe(0x10);
          const hash = createHash("sha256").update(data).digest("hex");
          expect(shapes.has(hash)).toBe(false);
          shapes.add(hash);
          totalBytes += data.length;
        }
      }
    }
    expect(themeIds.size).toBeGreaterThanOrEqual(11);
    expect(paths.size).toBeGreaterThanOrEqual(256);
    // Keep the first offline bundle manageable. Split into optional caches
    // rather than silently shipping a huge prefetch to every phone.
    expect(totalBytes).toBeLessThan(15 * 1024 * 1024);
  });

  // This sweep generates each board twice (176 generations across 11
  // illustrated rooms and eight difficulty levels), then replays every
  // witness. The bounded scene placement search is intentionally more
  // thorough than the old pile layout; allow the full sweep on slower CI.
  test("actual art catalogs support deterministic no-boost boards at every difficulty", () => {
    for (const theme of themes) {
      for (const n of [1, 3, 12, 60, 250, 1000, 10000, 100000]) {
        const level = generateLevel(theme, n);
        expect(generateLevel(theme, n)).toEqual(level);
        expect(level.themeId).toBe(theme.id);
        const catalog = new Map(theme.items.map(type => [type.typeId, type]));
        for (const item of level.items) {
          expect(catalog.get(item.typeId)?.variants[item.variant]).toBeDefined();
        }
        let state = initialState(level, 0);
        for(const id of level.solution) {
          const result = tapItem(level,state,id);
          expect(result.accepted).toBe(true);
          state = result.state;
          expect(state.held.length).toBeLessThanOrEqual(5);
        }
        expect(state.completed).toBe(true);
      }
    }
  }, 30_000);
});
