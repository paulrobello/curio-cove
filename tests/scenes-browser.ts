/** Verify the authored integrated room, independently pickable objects and saved legacy compatibility. */
import { chromium, webkit, type BrowserType, type Page } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { generateLevel, initialState, itemTouchesZone } from "../src/engine";
import { themes } from "../src/themes";
import { SPRITE_MASKS } from "../src/sprite-masks";
import { sceneById } from "../src/scenes";
import type { SaveData, LevelDefinition, SceneZone } from "../src/contracts";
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
	"Use an isolated test host",
);
const dir = process.env.CURIO_SCREENSHOTS || "/tmp/curio-ui-screenshots";
await mkdir(dir, { recursive: true });
const starter = generateLevel(themes[0], 1);
const authored = sceneById(starter.sceneId);
assert(
	authored && authored.themeId === "classroom",
	"A fresh classroom board must use its authored connected room",
);
assert(
	!starter.surfaces?.length,
	"An authored room must not be covered by modular platforms",
);
function saveFor(level: LevelDefinition): SaveData {
	return {
		version: 1,
		levelNumber: level.number,
		themeId: level.themeId,
		coins: 30,
		level,
		state: initialState(level, 30),
		preferences: { appearance: "light", musicVolume: 0, sfxVolume: 0 },
	};
}
async function ready(p: Page) {
	await p.locator(".piece").first().waitFor({ state: "attached" });
	await p.waitForFunction(
		() =>
			[...document.querySelectorAll<HTMLImageElement>(".piece img")].length >
				0 &&
			[...document.querySelectorAll<HTMLImageElement>(".piece img")].every(
				(im) => im.complete && im.naturalWidth > 0,
			),
		undefined,
		{ timeout: 18000 },
	);
	return p.evaluate(async () => {
		const el = document.querySelector("#world")!,
			url = getComputedStyle(el).backgroundImage.match(
				/^url\(["']?(.*?)["']?\)$/,
			)?.[1];
		if (!url) throw Error("No room painting");
		const im = new Image();
		im.src = url;
		await im.decode();
		await new Promise<void>((done) =>
			requestAnimationFrame(() => requestAnimationFrame(() => done())),
		);
		return {
			url,
			w: im.naturalWidth,
			h: im.naturalHeight,
			scene: (el as HTMLElement).dataset.sceneId,
			box: el.getBoundingClientRect().toJSON(),
			nativeWidth: (el as HTMLElement).offsetWidth,
			nativeHeight: (el as HTMLElement).offsetHeight,
		};
	});
}
async function readSave(p: Page): Promise<SaveData> {
	await p.waitForFunction(
		() => !!localStorage.getItem("curio-cove.save.v1"),
		undefined,
		{ timeout: 10000 },
	);
	return p.evaluate(() =>
		JSON.parse(localStorage.getItem("curio-cove.save.v1")!),
	);
}
async function fit(p: Page) {
	await p.locator("#fit").click();
	await p.waitForFunction(() => {
		const r = document.querySelector("#world")!.getBoundingClientRect(),
			v = document.querySelector("#viewport")!.getBoundingClientRect();
		return (
			r.left >= v.left - 1 &&
			r.right <= v.right + 1 &&
			r.top >= v.top - 1 &&
			r.bottom <= v.bottom + 1
		);
	});
}
for (const name of process.env.CURIO_BROWSERS?.split(",") || [
	"webkit",
	"chromium",
]) {
	const browserType: BrowserType = name === "webkit" ? webkit : chromium;
	const b = await browserType.launch({
		headless: true,
		executablePath:
			process.env["CURIO_" + name.toUpperCase() + "_BIN"] || undefined,
	});
	try {
		const ctx = await b.newContext({
			viewport: { width: 430, height: 932 },
			deviceScaleFactor: 1,
			isMobile: true,
			hasTouch: true,
			reducedMotion: "reduce",
			colorScheme: "light",
		});
		// No fixture save on first visit: verify the actual new-player experience.
		const p = await ctx.newPage(),
			errors: string[] = [];
		p.on("pageerror", (e) => errors.push(String(e)));
		await p.goto(base, { waitUntil: "domcontentloaded" });
		const bg = await ready(p),
			saved = await readSave(p),
			level = saved.level;
		assert.equal(saved.levelNumber, 1);
		assert(
			level.items.length === 80,
			"Opening room offers a substantial search challenge",
		);
		assert(
			level.items.filter((item) => item.blockedBy.length > 0).length /
				level.items.length >=
				0.35,
			"Opening room visibly layers overlapping objects throughout the scene",
		);
		assert.equal(
			new Set(saved.state.active.map((basket) => basket.typeId)).size,
			saved.state.active.length,
			"Every active basket has a different category",
		);
		assert.equal(level.sceneId, authored.id);
		assert.equal(bg.scene, authored.id);
		assert(
			decodeURIComponent(new URL(bg.url).pathname).endsWith(
				"/" + authored.path,
			),
		);
		assert.equal(bg.w, authored.width);
		assert.equal(bg.h, authored.height);
		assert(
			Math.abs(
				bg.nativeWidth / bg.nativeHeight / (authored.width / authored.height) -
					1,
			) < 0.005,
			"Native aspect is undistorted",
		);
		assert.equal(await p.locator(".pile-surface").count(), 0);
		assert.equal(
			await p.locator("dialog[open]").count(),
			0,
			"No mandatory modal or tutorial before gameplay",
		);
		const zones = await p.locator(".piece").evaluateAll((els) =>
			els.map((el) => ({
				id: (el as HTMLElement).dataset.item,
				zone: (el as HTMLElement).dataset.zone,
				kind: (el as HTMLElement).dataset.zoneKind,
			})),
		);
		assert.equal(zones.length, level.items.length);
		for (const it of level.items) {
			const marker = zones.find((z) => z.id === it.id);
			const zone: SceneZone | undefined = authored.zones.find(
				(z) => z.id === marker?.zone,
			);
			assert(zone, "Each collectible must occupy an authored placement zone");
			assert.equal(marker!.kind, zone.kind);
			const path = themes[0].items.find((t) => t.typeId === it.typeId)
				?.variants[it.variant];
			assert(
				itemTouchesZone(level, it, zone, path ? SPRITE_MASKS[path] : undefined),
				"Sprite footprint or bottom contact fits the exact authored zone",
			);
		}
		const layout = await p.evaluate(() => ({
			w: innerWidth,
			h: innerHeight,
			scroll: document.documentElement.scrollWidth,
			bottom: document.querySelector(".tool-row")!.getBoundingClientRect()
				.bottom,
			stage: document.querySelector("#viewport")!.getBoundingClientRect()
				.height,
		}));
		assert(
			layout.scroll <= layout.w &&
				layout.bottom <= layout.h + 1 &&
				layout.stage > 150,
			"First-play room and tools fit the phone",
		);
		await p.screenshot({ path: join(dir, `scene-classroom-${name}.png`) });
		await fit(p);
		await p.screenshot({ path: join(dir, `scene-classroom-full-${name}.png`) });
		// A real click on an opaque part of an exposed witness sprite. No mask or
		// decoration can claim its click; verify its exact ID leaves the room.
		const witness = level.solution[0];
		const hit = await p.evaluate((id) => {
			const candidate = document.querySelector<HTMLButtonElement>(
				`[data-item="${id}"]`,
			)!;
			if (!candidate || candidate.dataset.exposed !== "true") return null;
			const r = candidate.getBoundingClientRect(),
				im = candidate.querySelector("img")!;
			const canvas = document.createElement("canvas");
			canvas.width = canvas.height = 48;
			const c = canvas.getContext("2d")!;
			const z = 48 / Math.max(im.naturalWidth, im.naturalHeight),
				w = im.naturalWidth * z,
				h = im.naturalHeight * z;
			c.drawImage(im, (48 - w) / 2, (48 - h) / 2, w, h);
			const alpha = c.getImageData(0, 0, 48, 48).data,
				size =
					(parseFloat(candidate.style.getPropertyValue("--size")) * r.width) /
					candidate.clientWidth,
				angle =
					(parseFloat(candidate.style.getPropertyValue("--angle")) * Math.PI) /
					180;
			for (let v = 8; v < 41; v += 3)
				for (let u = 8; u < 41; u += 3) {
					if (alpha[(v * 48 + u) * 4 + 3] < 170) continue;
					const dx = (u / 48 - 0.5) * size,
						dy = (v / 48 - 0.5) * size,
						x = r.x + r.width / 2 + dx * Math.cos(angle) - dy * Math.sin(angle),
						y =
							r.y + r.height / 2 + dx * Math.sin(angle) + dy * Math.cos(angle);
					if (document.elementFromPoint(x, y)?.closest(".piece") === candidate)
						return { x, y };
				}
			return null;
		}, witness);
		assert(hit, "Opaque initial item is visibly reachable");
		await p.mouse.click(hit.x, hit.y);
		await p.waitForFunction(
			(id) => !document.querySelector(`[data-item="${id}"]`),
			witness,
			{ timeout: 5000 },
		);
		assert.equal(await p.locator(".piece").count(), level.items.length - 1);
		assert.equal(await p.locator(".pile-surface").count(), 0);
		assert.deepEqual(errors, []);
		await ctx.close();
		// Old saved rooms retain their original authored tabletop and platforms,
		// rather than being re-generated onto incompatible new furniture art.
		const old = generateLevel(themes[0], 1, []);
		assert(!old.sceneId && old.surfaces?.length);
		const legacy = await b.newContext({
			viewport: { width: 430, height: 932 },
			isMobile: true,
			hasTouch: true,
		});
		await legacy.addInitScript((save) => {
			localStorage.setItem("curio-cove.save.v1", JSON.stringify(save));
			localStorage.setItem("curio-cove.install-dismissed.v1", "yes");
			localStorage.setItem("curio-cove.cloud-invite-dismissed.v1", "yes");
		}, saveFor(old));
		const q = await legacy.newPage();
		await q.goto(base, { waitUntil: "domcontentloaded" });
		const oldBg = await ready(q);
		assert(!oldBg.scene);
		assert(
			decodeURIComponent(new URL(oldBg.url).pathname).endsWith(
				"/" + themes[0].background,
			),
		);
		assert.equal(
			await q.locator(".pile-surface").count(),
			old.surfaces!.length,
		);
		assert.deepEqual((await readSave(q)).level, old);
		await legacy.close();
		console.log(
			"PASS",
			name,
			"fresh connected classroom scene, zones, fit, physical opaque tap, older board preservation",
		);
	} finally {
		await b.close();
	}
}
