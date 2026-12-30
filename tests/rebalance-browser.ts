/** Actual pre-update cc7, cc8, cc9 and cc10 saves taken after several moves.
 * Stored boards are authoritative; no old seed generator is needed. */
import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";
import type { SaveData } from "../src/contracts";
import { completionReward } from "../src/engine";
import { isSaveData, SAVE_KEY } from "../src/local-save";
import fixture from "./fixtures/cc7-in-progress.json";
import prior from "./fixtures/cc8-in-progress.json";
import serialPrior from "./fixtures/cc9-in-progress.json";
import assortedPrior from "./fixtures/cc10-in-progress.json";

const url = new URL(process.env.CURIO_TEST_URL || "http://127.0.0.1:4337/");
assert(
	[
		"localhost",
		"127.0.0.1",
		"[::1]",
		process.env.CURIO_ALLOWED_TEST_HOST,
	].includes(url.hostname),
);
for (const name of process.env.CURIO_BROWSERS?.split(",") || [
	"webkit",
	"chromium",
]) {
	const browser = await (name === "webkit" ? webkit : chromium).launch({
		executablePath: process.env[`CURIO_${name.toUpperCase()}_BIN`],
	});
	try {
		for (const source of [fixture, prior, serialPrior, assortedPrior]) {
			assert(isSaveData(source));
			const old: SaveData = source;
			const ctx = await browser.newContext({
				viewport: { width: 440, height: 956 },
				isMobile: true,
				hasTouch: true,
				reducedMotion: "reduce",
			});
			// The check never touches a real player's cloud account.
			await ctx.route("**/*", (route) =>
				new URL(route.request().url()).origin === url.origin
					? route.continue()
					: route.abort(),
			);
			await ctx.addInitScript(
				({ key, save }) => {
					if (localStorage.getItem(key)) return;
					localStorage.setItem(key, JSON.stringify(save));
					localStorage.setItem("curio-cove.install-dismissed.v1", "yes");
					localStorage.setItem("curio-cove.cloud-invite-dismissed.v1", "yes");
				},
				{ key: SAVE_KEY, save: old },
			);
			const page = await ctx.newPage();
			const saved = () =>
				page.evaluate(
					(key) => JSON.parse(localStorage.getItem(key) || "null"),
					SAVE_KEY,
				);
			await page.goto(url.href);
			await page.locator(".piece").first().waitFor({ state: "attached" });
			assert.deepEqual(await saved(), old);
			assert.equal(
				await page.locator(".piece").count(),
				old.state.remaining.length,
			);
			for (const id of old.level.solution.filter((id) =>
				old.state.remaining.includes(id),
			)) {
				const tile = page.locator(`[data-item="${id}"]`);
				assert.equal(await tile.getAttribute("aria-disabled"), "false");
				await tile.focus();
				await tile.press("Space");
				await tile.waitFor({ state: "detached" });
			}
			await page.locator("#next-room").click();
			const next: SaveData = await saved();
			assert(isSaveData(next));
			assert.equal(next.levelNumber, 2);
			assert.equal(next.level.items.length, 82);
			assert.match(next.level.seed, /^cc11:/);
			assert.equal(next.coins, old.coins + completionReward(1));
			assert.deepEqual(next.preferences, old.preferences);
			await page.reload();
			await page.locator(".piece").first().waitFor({ state: "attached" });
			assert.deepEqual(await saved(), next);
			console.log(
				`PASS ${name}: exact ${old.level.seed} room resumed, completed and rewarded once; new 82-item room survived reload`,
			);
			await ctx.close();
		}
	} finally {
		await browser.close();
	}
}
