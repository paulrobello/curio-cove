/**
 * Run against the built Vite preview or a dev server (no production credentials):
 *   CURIO_TEST_URL=http://127.0.0.1:4337 CURIO_BROWSERS=chromium,webkit bun tests/ui-browser.ts
 *   CURIO_SCREENSHOTS=/tmp/curio-screenshots ... (optional)
 * Only loopback / explicitly named test hosts are allowed. Tests never call OAuth.
 */
import { chromium, webkit, type Page, type BrowserType } from "playwright";
import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
import { join } from "node:path";
import type { SaveData } from "../src/contracts";
const base =
	process.env.CURIO_TEST_URL ||
	process.env.BASE_URL ||
	"http://127.0.0.1:4337/";
const testHost = new URL(base).hostname;
if (
	![
		"localhost",
		"127.0.0.1",
		"[::1]",
		process.env.CURIO_ALLOWED_TEST_HOST,
	].includes(testHost)
)
	throw Error("Browser tests must use an isolated test server.");
const dest = process.env.CURIO_SCREENSHOTS || "/tmp/curio-ui-screenshots";
const args = process.env.CURIO_BROWSERS?.split(",") || ["webkit", "chromium"];
const types: Record<string, BrowserType> = { webkit, chromium };
await mkdir(dest, { recursive: true });
async function snap(page: Page, file: string) {
	await page.screenshot({ path: join(dest, file), animations: "disabled" });
}
async function saved(page: Page): Promise<SaveData> {
	const s = await page.evaluate(() =>
		JSON.parse(localStorage.getItem("curio-cove.save.v1") || "null"),
	);
	assert(s, "A valid local game should be persisted");
	return s;
}
async function dimensions(page: Page) {
	const d = await page.evaluate(() => ({
		w: innerWidth,
		h: innerHeight,
		scroll: document.documentElement.scrollWidth,
		buttons: document.querySelector(".tool-row")!.getBoundingClientRect()
			.bottom,
		stage: document.querySelector("#stage")!.getBoundingClientRect().height,
	}));
	assert(d.scroll <= d.w, `Horizontal overflow ${JSON.stringify(d)}`);
	assert(d.buttons <= d.h + 1, `Tools below fold ${JSON.stringify(d)}`);
	assert(d.stage > 150);
}
async function waitStored(page: Page) {
	await page.waitForFunction(
		() => !!localStorage.getItem("curio-cove.save.v1"),
		undefined,
		{ timeout: 10_000 },
	);
}
async function artLoaded(page: Page) {
	await page.waitForFunction(
		() =>
			[...document.querySelectorAll<HTMLImageElement>(".piece img,.basket img")]
				.length > 5 &&
			[
				...document.querySelectorAll<HTMLImageElement>(
					".piece img,.basket img",
				),
			].every((im) => im.complete && im.naturalWidth > 0),
		undefined,
		{ timeout: 18000 },
	);
}
async function test(browserName: string, w: number, h: number, full: boolean) {
	const bt = types[browserName];
	assert(bt, "Unknown browser: " + browserName);
	const browser = await bt.launch({
		headless: true,
		executablePath:
			process.env["CURIO_" + browserName.toUpperCase() + "_BIN"] || undefined,
	});
	try {
		const ctx = await browser.newContext({
			viewport: { width: w, height: h },
			deviceScaleFactor: 1,
			isMobile: w < 760,
			hasTouch: w < 760,
			colorScheme: "light",
			reducedMotion: "reduce",
		});
		const p = await ctx.newPage();
		const errors: string[] = [];
		p.on("pageerror", (e) => errors.push(String(e)));
		// Hosted auth services are not under test, and a guest must not contact them.
		const unexpected: string[] = [];
		await ctx.route("**/*", async (r) => {
			const u = new URL(r.request().url());
			if (["http:", "https:"].includes(u.protocol) && u.hostname !== testHost) {
				unexpected.push(u.origin + u.pathname);
				await r.abort();
			} else await r.continue();
		});
		await p.goto(base, { waitUntil: "domcontentloaded" });
		await p.locator("#room-name").waitFor();
		await waitStored(p);
		await artLoaded(p);
		await dimensions(p);
		await snap(p, `${browserName}-${w}-room.png`);
		const opening = await saved(p);
		assert.equal(opening.levelNumber, 1);
		assert.equal(await p.locator(".basket").count(), 3);
		assert.equal(await p.locator(".occupied").count(), 0);
		if (full) {
			// One real, visible hit through hit-testing, not a programmatic click.
			const hit = await p.evaluate(() => {
				const stage = document
					.querySelector("#viewport")!
					.getBoundingClientRect();
				for (const b of document.querySelectorAll<HTMLButtonElement>(
					'.piece[data-exposed="true"]',
				)) {
					const r = b.getBoundingClientRect(),
						x = r.x + r.width / 2,
						y = r.y + r.height / 2;
					if (
						x > stage.x + 14 &&
						x < stage.right - 14 &&
						y > stage.y + 14 &&
						y < stage.bottom - 48 &&
						document.elementFromPoint(x, y)?.closest(".piece") === b
					)
						return { x, y };
				}
				return null;
			});
			assert(hit, "An exposed item should be hittable in the initial view");
			await p.mouse.click(hit.x, hit.y);
			await p.waitForFunction(
				(n: number) => document.querySelectorAll(".piece").length === n - 1,
				opening.level.items.length,
			);
			assert.equal(
				(await saved(p)).state.remaining.length,
				opening.level.items.length - 1,
			);
			await p.getByRole("button", { name: "Undo", exact: true }).click();
			assert.deepEqual((await saved(p)).state, opening.state);
			await p.locator("#hint").click();
			const hinted = await saved(p);
			assert(hinted.state.hint);
			assert.equal(hinted.coins, opening.coins - 10);
			assert.equal(await p.locator(".piece.hinted").count(), 1);
			await p.locator("#add-slot").click();
			await p.locator("#buy-space").click();
			assert.equal((await saved(p)).state.capacity, 6);
			await p.locator("#settings").click();
			await p.getByRole("button", { name: "Dark", exact: true }).click();
			await p.locator("#musicVolume").focus();
			await p.locator("#musicVolume").press("Home");
			await p.locator("#sfxVolume").focus();
			await p.locator("#sfxVolume").press("Home");
			await p.locator("#sfxVolume").press("ArrowRight");
			await snap(p, `${browserName}-${w}-settings-dark.png`);
			await p.locator("#close").click();
			await p.reload();
			await p.waitForSelector(".slot");
			await artLoaded(p);
			const restored = await saved(p);
			assert.equal(restored.preferences.appearance, "dark");
			assert.equal(restored.preferences.musicVolume, 0);
			assert.equal(restored.preferences.sfxVolume, 0.01);
			assert.equal(restored.state.capacity, 6);
			const initialTransform = await p
				.locator("#world")
				.evaluate((el) => getComputedStyle(el).transform);
			await p.locator("#in").click();
			await p.waitForFunction(
				initial => getComputedStyle(document.querySelector("#world")!).transform !== initial,
				initialTransform,
				{ timeout: 3000 },
			);
			await p.locator("#fit").click();
			// Complete this room via the same accessible button activations available to a keyboard
			// player. Test a physical hit above independently. An oracle is never used by the UI.
			await p.locator("#settings").click();
			await p.locator("#restart").click();
			await p.locator("#restart-now").click();
			for (const id of opening.level.solution) {
				const b = p.locator('.piece[data-item="' + id + '"]');
				assert.equal(
					await b.getAttribute("aria-disabled"),
					"false",
					id + " should be selectable",
				);
				await b.focus();
				await b.press("Space");
			}
			await p.locator("#next-room").waitFor();
			assert((await saved(p)).state.completed);
			await p.locator("#next-room").click();
			assert.equal((await saved(p)).levelNumber, 2);
			await artLoaded(p);
			await snap(p, `${browserName}-${w}-room-2.png`);
		}
		assert.deepEqual(errors, []);
		assert.deepEqual(
			unexpected,
			[],
			"Guest made an unexpected off-origin request",
		);
		await ctx.close();
		console.log(
			`PASS ${browserName} ${w}×${h}${full ? " game + settings + save + full level" : ""}`,
		);
	} finally {
		await browser.close();
	}
}
for (const b of args) {
	await test(b, 430, 932, true);
	await test(b, 440, 956, false);
	await test(b, 1280, 860, false);
}
