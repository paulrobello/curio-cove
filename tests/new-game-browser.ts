/** Reset is opt-in, durable and recoverable. Run against isolated preview. */
import { chromium, webkit, type BrowserType, type Page } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import {
	generateLevel,
	initialState,
	tapItem,
	buyOverflow,
} from "../src/engine";
import { themes } from "../src/themes";
import { SAVE_KEY, RECOVERY_KEY, RESET_RECOVERY_KEY } from "../src/local-save";
import type { SaveData } from "../src/contracts";
const base =
	process.env.CURIO_TEST_URL ||
	process.env.BASE_URL ||
	"http://127.0.0.1:4337/";
assert(
	[
		"127.0.0.1",
		"localhost",
		"[::1]",
		process.env.CURIO_ALLOWED_TEST_HOST,
	].includes(new URL(base).hostname),
	"Use an isolated test URL",
);
const dir = process.env.CURIO_SCREENSHOTS || "/tmp/curio-ui-screenshots";
await mkdir(dir, { recursive: true });
const old = generateLevel(themes[2], 3, []);
let state = initialState(old, 150);
state = buyOverflow(state).state;
for (const id of old.solution.slice(0, 4))
	state = tapItem(old, state, id).state;
const prior: SaveData = {
	version: 1,
	levelNumber: 3,
	themeId: old.themeId,
	coins: state.coins,
	state,
	level: old,
	preferences: { appearance: "dark", musicVolume: 0.18, sfxVolume: 0.43 },
};
async function stored(p: Page) {
	return p.evaluate((key) => JSON.parse(localStorage.getItem(key)!), SAVE_KEY);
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
		const ctx = await b.newContext({
			viewport: { width: 430, height: 932 },
			isMobile: true,
			hasTouch: true,
			deviceScaleFactor: 1,
			reducedMotion: "reduce",
		});
		await ctx.addInitScript(
			({ prior, saveKey, recoveryKey }) => {
				if (sessionStorage.getItem("test-seeded")) return;
				sessionStorage.setItem("test-seeded", "yes");
				localStorage.setItem(saveKey, JSON.stringify(prior));
				localStorage.setItem(recoveryKey, "prior independent recovery");
				localStorage.setItem("curio-cove.install-dismissed.v1", "yes");
				localStorage.setItem("curio-cove.cloud-invite-dismissed.v1", "yes");
			},
			{ prior, saveKey: SAVE_KEY, recoveryKey: RECOVERY_KEY },
		);
		// No automatic third-party activity permitted in this guest test.
		await ctx.route("**/*", (route) =>
			new URL(route.request().url()).origin === new URL(base).origin
				? route.continue()
				: route.abort(),
		);
		const p = await ctx.newPage();
		await p.goto(base, { waitUntil: "domcontentloaded" });
		await p.locator("#room-name").waitFor();
		await p.locator("#settings").click();
		await p.locator("#new-game").click();
		await p
			.getByRole("heading", { name: "Start over with a new game?" })
			.waitFor();
		await p.screenshot({ path: join(dir, `new-game-confirm-${name}.png`) });
		await p.locator("#cancel-new-game").click();
		assert.deepEqual(await stored(p), prior);
		assert.equal(
			await p.evaluate((k) => localStorage.getItem(k), RESET_RECOVERY_KEY),
			null,
		);
		await p.locator("#new-game").click();
		await p.locator("#confirm-new-game").click();
		await p.waitForFunction(
			(k) => JSON.parse(localStorage.getItem(k)!).levelNumber === 1,
			SAVE_KEY,
			{ timeout: 5000 },
		);
		const fresh = await stored(p),
			expected = generateLevel(themes[0], 1);
		assert.deepEqual(fresh.level, expected);
		assert.equal(fresh.coins, 30);
		assert.deepEqual(fresh.state, initialState(expected, 30));
		assert.deepEqual(fresh.preferences, prior.preferences);
		assert.deepEqual(
			await p.evaluate(
				(k) => JSON.parse(localStorage.getItem(k)!),
				RESET_RECOVERY_KEY,
			),
			prior,
		);
		assert.equal(
			await p.evaluate((k) => localStorage.getItem(k), RECOVERY_KEY),
			"prior independent recovery",
		);
		assert.equal(
			await p.evaluate(() =>
				localStorage.getItem("curio-cove.install-dismissed.v1"),
			),
			"yes",
		);
		assert.equal(
			await p.evaluate(() =>
				localStorage.getItem("curio-cove.cloud-invite-dismissed.v1"),
			),
			"yes",
		);
		await p.reload();
		await p.locator("#room-name").waitFor();
		assert.deepEqual(await stored(p), fresh);
		assert.equal(
			await p.locator("html").getAttribute("data-appearance"),
			"dark",
		);
		await p.locator("#settings").click();
		assert.equal(await p.locator("#musicVolume").inputValue(), "18");
		assert.equal(await p.locator("#sfxVolume").inputValue(), "43");
		await ctx.close();
		console.log(
			"PASS",
			name,
			"new-game cancellation, explicit reset, starter state, prefs and independent recovery retained",
		);
	} finally {
		await b.close();
	}
}
