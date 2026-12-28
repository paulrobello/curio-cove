/** Device-local play stats UI, true accepted moves, no undo farming, reset retention. */
import { chromium, webkit, type BrowserType, type Page } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { generateLevel, initialState, completionReward } from "../src/engine";
import { themes } from "../src/themes";
import type { SaveData } from "../src/contracts";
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
	"Use isolated test URL",
);
const dir = process.env.CURIO_SCREENSHOTS || "/tmp/curio-ui-screenshots";
await mkdir(dir, { recursive: true });
const level = generateLevel(themes[0], 1, []);
const fixture: SaveData = {
	version: 1,
	levelNumber: 1,
	themeId: level.themeId,
	coins: 100,
	level,
	state: initialState(level, 100),
	preferences: { appearance: "light", musicVolume: 0, sfxVolume: 0 },
};
async function openStats(p: Page) {
	await p.locator("#settings").click();
	await p.locator("#view-stats").click();
	await p.getByRole("heading", { name: "Play stats", exact: true }).waitFor();
}
async function value(p: Page, key: string) {
	return Number(
		(await p.locator(`[data-stat="${key}"]`).innerText()).replace(
			/[^0-9]/g,
			"",
		),
	);
}
async function take(p: Page, id: string) {
	const tile = p.locator(`[data-item="${id}"]`);
	assert.equal(await tile.getAttribute("aria-disabled"), "false");
	await tile.focus();
	await tile.press("Space");
	await tile.waitFor({ state: "detached" });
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
			reducedMotion: "reduce",
			deviceScaleFactor: 1,
		});
		await ctx.addInitScript((fixture) => {
			if (sessionStorage.getItem("stats-seeded")) return;
			sessionStorage.setItem("stats-seeded", "yes");
			localStorage.setItem("curio-cove.save.v1", JSON.stringify(fixture));
			localStorage.setItem("curio-cove.install-dismissed.v1", "yes");
			localStorage.setItem("curio-cove.cloud-invite-dismissed.v1", "yes");
		}, fixture);
		await ctx.route("**/*", (route) =>
			new URL(route.request().url()).origin === new URL(base).origin
				? route.continue()
				: route.abort(),
		);
		const p = await ctx.newPage();
		await p.goto(base, { waitUntil: "domcontentloaded" });
		await p.locator(".piece").first().waitFor({ state: "attached" });
		await openStats(p);
		assert.equal(await value(p, "sessions"), 0);
		assert.equal(await value(p, "itemsSorted"), 0);
		await p.locator("#close").click();
		// Complete one actual matching move, undo it, and replay the exact same item.
		const first = level.items.find(
			(i) =>
				!i.blockedBy.length &&
				fixture.state.active.some((q) => q.typeId === i.typeId),
		);
		assert(first);
		await take(p, first.id);
		await p.locator("#undo").click();
		await take(p, first.id);
		await p.locator("#hint").click();
		await p.locator("#add-slot").click();
		await p.locator("#buy-space").click();
		await openStats(p);
		assert.equal(
			await value(p, "itemsSorted"),
			1,
			"Undo/re-pick must not farm sorted count",
		);
		assert.equal(await value(p, "sessions"), 1);
		assert.equal(await value(p, "hintsUsed"), 1);
		assert.equal(await value(p, "extraSlotsAdded"), 1);
		assert.equal(await value(p, "roomsCompleted"), 0);
		await p.screenshot({ path: join(dir, `stats-${name}.png`) });
		await p.locator("#stats-done").click();
		await p.locator("#restart").click();
		await p.locator("#restart-now").click();
		// Actual room completion should count once, with the true earned coins.
		for (const id of level.solution) await take(p, id);
		await p.locator("#next-room").waitFor();
		await openStats(p);
		assert.equal(await value(p, "itemsSorted"), level.items.length);
		assert.equal(await value(p, "roomsCompleted"), 1);
		assert.equal(await value(p, "coinsEarned"), completionReward(level.number));
		await p.locator("#stats-done").click();
		await p.locator("#new-game").click();
		await p.locator("#confirm-new-game").click();
		await p.waitForFunction(
			() =>
				!document.querySelector("#next-room") ||
				document.querySelector("#win")!.hasAttribute("hidden"),
		);
		await openStats(p);
		assert.equal(await value(p, "itemsSorted"), level.items.length);
		assert.equal(
			await value(p, "roomsCompleted"),
			1,
			"New game keeps lifetime stats",
		);
		assert.equal(await value(p, "hintsUsed"), 1);
		assert.equal(await value(p, "extraSlotsAdded"), 1);
		await p.locator("#close").click();
		await p.reload();
		await p.locator("#room-name").waitFor();
		await openStats(p);
		assert.equal(await value(p, "itemsSorted"), level.items.length);
		assert.equal(await value(p, "roomsCompleted"), 1);
		assert.equal(await value(p, "hintsUsed"), 1);
		assert.equal(await value(p, "extraSlotsAdded"), 1);
		await ctx.close();
		console.log(
			"PASS",
			name,
			"device-local stats, accepted moves, undo dedup, hint/slot actions, completion, reset and reload",
		);
	} finally {
		await b.close();
	}
}
