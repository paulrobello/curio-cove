/** Verify genuine decorative 3/4 surfaces and independent puzzle input on fresh rooms. */
import { chromium, webkit, type BrowserType, type Page } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { generateLevel, initialState } from "../src/engine";
import { themes } from "../src/themes";
const base =
	process.env.CURIO_TEST_URL ||
	process.env.BASE_URL ||
	"http://127.0.0.1:4337/";
assert(
	[
		"localhost",
		"127.0.0.1",
		"[::1]",
		process.env.CURIO_ALLOWED_TEST_HOST,
	].includes(new URL(base).hostname),
	"Use isolated test host",
);
const dir = process.env.CURIO_SCREENSHOTS || "/tmp/curio-ui-screenshots";
await mkdir(dir, { recursive: true });
async function ready(p: Page) {
	await p.locator(".piece").first().waitFor({ state: "attached" });
	await p.waitForFunction(
		() =>
			[
				...document.querySelectorAll<HTMLImageElement>(
					".piece img,.surface-artwork:is(img)",
				),
			].every((im) => im.complete && im.naturalWidth > 0),
		undefined,
		{ timeout: 20000 },
	);
	await p.evaluate(async () => {
		const paths = [
			...document.querySelectorAll<SVGImageElement>("#surfaces svg image"),
		]
			.map((im) => im.getAttribute("href"))
			.filter(Boolean);
		const bg = getComputedStyle(
			document.querySelector("#world")!,
		).backgroundImage.match(/^url\(["']?(.*?)["']?\)$/)?.[1];
		if (bg) paths.push(bg);
		await Promise.all(
			[...new Set(paths)].map(async (path) => {
				const im = new Image();
				im.src = path!;
				await im.decode();
			}),
		);
		await new Promise<void>((r) =>
			requestAnimationFrame(() => requestAnimationFrame(() => r())),
		);
	});
}
for (const name of process.env.CURIO_BROWSERS?.split(",") || [
	"webkit",
	"chromium",
]) {
	const bt: BrowserType = name === "webkit" ? webkit : chromium;
	const b = await bt.launch({
		headless: true,
		executablePath:
			process.env["CURIO_" + name.toUpperCase() + "_BIN"] || undefined,
	});
	try {
		for (let n = 1; n <= 2; n++) {
			const level = generateLevel(themes[n - 1], n, []);
			assert(
				level.surfaces?.length,
				"Fresh level should contain pile geometry",
			);
			const save = {
				version: 1,
				levelNumber: n,
				themeId: level.themeId,
				coins: 100,
				level,
				state: initialState(level, 100),
				preferences: { appearance: "light", musicVolume: 0, sfxVolume: 0 },
			};
			const ctx = await b.newContext({
				viewport: { width: 430, height: 932 },
				isMobile: true,
				hasTouch: true,
				reducedMotion: "reduce",
				deviceScaleFactor: 1,
			});
			await ctx.addInitScript((save) => {
				localStorage.setItem("curio-cove.save.v1", JSON.stringify(save));
				localStorage.setItem("curio-cove.cloud-invite-dismissed.v1", "yes");
				localStorage.setItem("curio-cove.install-dismissed.v1", "yes");
			}, save);
			const p = await ctx.newPage();
			const errors: string[] = [];
			p.on("pageerror", (e) => errors.push(String(e)));
			await p.goto(base, { waitUntil: "domcontentloaded" });
			await ready(p);
			const render = await p.evaluate(() => ({
				surfaceLayer: parseInt(
					getComputedStyle(document.querySelector("#surfaces")!).zIndex,
				),
				itemLayer: parseInt(
					getComputedStyle(document.querySelector("#pieces")!).zIndex,
				),
				piles: [...document.querySelectorAll<HTMLElement>(".pile-surface")].map(
					(g) => {
						const child = g.firstElementChild!,
							r = child.getBoundingClientRect();
						return {
							id: g.dataset.surface,
							mode: g.dataset.renderer,
							none:
								getComputedStyle(g).pointerEvents === "none" &&
								getComputedStyle(child).pointerEvents === "none",
							w: r.width,
							h: r.height,
						};
					},
				),
				items: document.querySelectorAll(".piece").length,
			}));
			console.log("depth", name, level.themeId, JSON.stringify(render));
			assert.equal(render.piles.length, level.surfaces!.length);
			assert.equal(render.items, level.items.length);
			assert(render.surfaceLayer < render.itemLayer);
			assert(
				render.piles.every((s) => s.none && s.w > 10 && s.h > 10),
				"Decorative illustrated surfaces cannot intercept input",
			);
			assert(
				render.piles.some((s) => s.mode?.startsWith("raster")),
				"The first worlds should include actual generated prop artwork",
			);
			await p.screenshot({
				path: join(dir, `depth-${level.themeId}-${name}.png`),
			});
			await p.locator("#fit").click();
			// Fit is exact; original engine world coordinates and witness are unchanged.
			await p.waitForFunction(() => {
				const w = document.querySelector("#world")!.getBoundingClientRect(),
					v = document.querySelector("#viewport")!.getBoundingClientRect();
				return (
					w.left >= v.left - 1 &&
					w.right <= v.right + 1 &&
					w.top >= v.top - 1 &&
					w.bottom <= v.bottom + 1
				);
			});
			await p.screenshot({
				path: join(dir, `depth-${level.themeId}-fit-${name}.png`),
			});
			const target = level.solution[0];
			const hit = await p.evaluate((id) => {
				const button = document.querySelector<HTMLButtonElement>(
					`.piece[data-item="${id}"]`,
				)!;
				if (!button || button.dataset.exposed !== "true") return null;
				const r = button.getBoundingClientRect(),
					im = button.querySelector("img")!,
					canvas = document.createElement("canvas");
				canvas.width = canvas.height = 48;
				const ctx = canvas.getContext("2d")!,
					factor = 48 / Math.max(im.naturalWidth, im.naturalHeight),
					w = im.naturalWidth * factor,
					h = im.naturalHeight * factor;
				ctx.drawImage(im, (48 - w) / 2, (48 - h) / 2, w, h);
				const alpha = ctx.getImageData(0, 0, 48, 48).data,
					scale =
						button.getBoundingClientRect().width /
						Math.max(button.clientWidth, 1),
					size =
						Number(button.style.getPropertyValue("--size").replace("px", "")) *
						scale;
				const angle =
					(parseFloat(button.style.getPropertyValue("--angle")) * Math.PI) /
					180;
				for (let v = 12; v < 37; v += 3)
					for (let u = 12; u < 37; u += 3) {
						if (alpha[(v * 48 + u) * 4 + 3] < 128) continue;
						const dx = (u / 48 - 0.5) * size,
							dy = (v / 48 - 0.5) * size,
							x =
								r.x + r.width / 2 + dx * Math.cos(angle) - dy * Math.sin(angle),
							y =
								r.y +
								r.height / 2 +
								dx * Math.sin(angle) +
								dy * Math.cos(angle);
						if (document.elementFromPoint(x, y)?.closest(".piece") === button)
							return { x, y };
					}
				return null;
			}, target);
			assert(
				hit,
				"A visible opaque point on the initial exposed item must be physically selectable",
			);
			await p.mouse.click(hit.x, hit.y);
			await p.waitForFunction(
				(id) => !document.querySelector(`.piece[data-item="${id}"]`),
				target,
				{ timeout: 5000 },
			);
			assert.equal(
				await p.locator(".pile-surface").count(),
				level.surfaces!.length,
				"Platforms stay fixed after picking objects",
			);
			assert.deepEqual(errors, []);
			await ctx.close();
		}
	} finally {
		await b.close();
	}
}
