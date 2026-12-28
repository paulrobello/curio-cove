/** Exercise the player's actual examples, including the kitchen mugs; compare layout
 * with the preceding release by running with CURIO_HUD_BASELINE=1 (measure only). */
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium, webkit, type BrowserType, type Page } from "playwright";
import { generateLevel, initialState } from "../src/engine";
import { themes } from "../src/themes";
import type { SaveData } from "../src/contracts";

const base = process.env.CURIO_TEST_URL || "http://127.0.0.1:4337/";
assert(
	[
		"127.0.0.1",
		"localhost",
		"[::1]",
		process.env.CURIO_ALLOWED_TEST_HOST,
	].includes(new URL(base).hostname),
);
const dir = process.env.CURIO_SCREENSHOTS || "/tmp/curio-ui-screenshots";
const measureOnly = process.env.CURIO_HUD_BASELINE === "1";
await mkdir(dir, { recursive: true });

async function checkTargets(page: Page) {
	return page.evaluate(() => {
		const expected = new Map<string, Map<string, number>>();
		for (const item of document.querySelectorAll<HTMLElement>(".piece")) {
			const type = item.dataset.type!;
			const src = item.querySelector("img")!.src;
			const freq = expected.get(type) ?? new Map();
			freq.set(src, (freq.get(src) ?? 0) + 1);
			expected.set(type, freq);
		}
		return [...document.querySelectorAll<HTMLElement>(".basket")].map(
			(basket) => {
				const type = basket.dataset.quota!;
				const counts = expected.get(type) ?? new Map<string, number>();
				const imgs = [...basket.querySelectorAll("img")];
				const shown = imgs.map((img) => img.src);
				return {
					type,
					total: counts.size,
					shown,
					known: shown.every((src) => counts.has(src)),
					top: shown.map((src) => counts.get(src)).sort((a, b) => b! - a!),
					expectedTop: [...counts.values()].sort((a, b) => b - a).slice(0, 3),
					more: basket.querySelector(".pattern-more")?.textContent ?? null,
					minSize: Math.min(
						...imgs.map((img) => Math.min(img.clientWidth, img.clientHeight)),
					),
				};
			},
		);
	});
}
async function assertTargets(page: Page) {
	const results = await checkTargets(page);
	assert.equal(
		new Set(results.map((basket) => basket.type)).size,
		results.length,
		"New rooms must never show duplicate active basket categories",
	);
	for (const v of results) {
		assert(v.known, `${v.type}: only show artwork still present on the board`);
		assert.equal(
			v.shown.length,
			Math.min(3, v.total),
			`${v.type}: display up to three real designs`,
		);
		assert.equal(new Set(v.shown).size, v.shown.length, "No duplicate designs");
		assert.deepEqual(v.top, v.expectedTop, "Most represented designs first");
		assert.equal(v.more, v.total > 3 ? "+" + (v.total - 3) : null);
		assert(v.minSize >= 24, "Every sample remains legible on phone");
	}
	return results;
}

async function geometry(p: Page, label: string) {
	const g = await p.evaluate(() => {
		const r = (s: string) => document.querySelector(s)!.getBoundingClientRect();
		const stage = r("#viewport");
		return {
			w: innerWidth,
			h: innerHeight,
			board: [stage.x, stage.y, stage.width, stage.height],
			overflow: document.documentElement.scrollWidth > innerWidth,
			overlap: [".mast", ".orders", ".holding", ".tool-row", ".zoom-bar"].some(
				(s) => {
					const x = r(s);
					return (
						x.right > stage.left &&
						x.left < stage.right &&
						x.bottom > stage.top &&
						x.top < stage.bottom
					);
				},
			),
			controls: [
				"#out",
				"#in",
				"#fit",
				"#settings",
				"#undo",
				"#hint",
				"#about",
				"#add-slot",
			].map((s) => {
				const x = r(s);
				return [s, x.width, x.height, x.bottom];
			}),
		};
	});
	console.log("HUD geometry", label, JSON.stringify(g));
	if (!measureOnly) {
		assert(!g.overflow && !g.overlap);
		for (const [id, w, h, bottom] of g.controls)
			assert(
				Number(w) >= 44 && Number(h) >= 44 && Number(bottom) <= g.h + 1,
				`${id} touch target / fold`,
			);
		if (g.w >= 390 && g.w < 760)
			assert(
				g.board[3] / g.h > (label.endsWith("returning") ? 0.7 : 0.62),
				"Search area should dominate the phone",
			);
	}
}
for (const name of (process.env.CURIO_BROWSERS || "chromium,webkit").split(
	",",
)) {
	const kind: BrowserType = name === "webkit" ? webkit : chromium;
	const browser = await kind.launch({
		executablePath: process.env["CURIO_" + name.toUpperCase() + "_BIN"],
	});
	try {
		for (const [width, height] of [
			[430, 932],
			[440, 956],
			[320, 568],
		]) {
			const ctx = await browser.newContext({
				viewport: { width, height },
				isMobile: true,
				hasTouch: true,
				reducedMotion: "reduce",
				deviceScaleFactor: 1,
			});
			const p = await ctx.newPage();
			await p.goto(base);
			await p.locator(".piece").first().waitFor({ state: "attached" });
			await geometry(p, name + " first-play");
			if (await p.locator("#offer-dismiss").isVisible())
				await p.locator("#offer-dismiss").click();
			await geometry(p, name + " returning");
			if (!measureOnly) {
				await assertTargets(p);
				await p.screenshot({
					path: join(dir, `compact-classroom-${name}-${width}.png`),
					animations: "disabled",
				});
			}
			await ctx.close();
		}
		if (measureOnly) continue;
		// A valid kitchen board with mugs as an active order and distinct mug patterns.
		const theme = themes.find((t) => t.id === "kitchen")!;
		let level;
		for (let i = 1; i <= 160; i++) {
			const l = generateLevel(theme, i);
			if (
				l.quotas.slice(0, 3).some((q) => q.typeId === "mug") &&
				new Set(
					l.items.filter((it) => it.typeId === "mug").map((it) => it.variant),
				).size >= 2
			) {
				level = l;
				break;
			}
		}
		assert(level, "Kitchen mug fixture");
		const save: SaveData = {
			version: 1,
			themeId: theme.id,
			levelNumber: level.number,
			level,
			state: initialState(level, 30),
			coins: 30,
			preferences: { appearance: "light", musicVolume: 0, sfxVolume: 0 },
		};
		const ctx = await browser.newContext({
			viewport: { width: 430, height: 932 },
			isMobile: true,
			hasTouch: true,
			reducedMotion: "reduce",
			deviceScaleFactor: 1,
		});
		await ctx.addInitScript((s) => {
			localStorage.setItem("curio-cove.save.v1", JSON.stringify(s));
			localStorage.setItem("curio-cove.install-dismissed.v1", "yes");
			localStorage.setItem("curio-cove.cloud-invite-dismissed.v1", "yes");
		}, save);
		const p = await ctx.newPage();
		await p.goto(base);
		await p.locator('[data-quota="mug"] img').first().waitFor();
		let reps = await assertTargets(p);
		assert(reps.find((b) => b.type === "mug")!.shown.length >= 2);
		await p.screenshot({
			path: join(dir, `compact-kitchen-${name}.png`),
			animations: "disabled",
		});
		// Verify actual remaining thumbnails update after picking and after every basket replacement.
		for (const id of level.solution) {
			await p.locator(`.piece[data-item="${id}"]`).press("Space");
			reps = await assertTargets(p);
		}
		assert.equal(reps.length, 0);
		console.log(
			"PASS actual kitchen mug patterns and every subsequent basket",
			name,
		);
		await ctx.close();
	} finally {
		await browser.close();
	}
}
