/** Real touch and keyboard-independent interaction against a loopback build.
 * CURIO_TEST_URL=http://127.0.0.1:4346 CURIO_BROWSERS=chromium,webkit bun tests/sort-flights-browser.ts
 */
import assert from "node:assert/strict";
import { chromium, webkit, type Page, type Browser } from "playwright";
import type { SaveData } from "../src/contracts";
import { tapItem } from "../src/engine";
import { isSaveData, SAVE_KEY } from "../src/local-save";
import { trayCascadeFixture } from "./tray-flight-fixture";

const url = new URL(process.env.CURIO_TEST_URL || "http://127.0.0.1:4337/");
assert(
	[
		"localhost",
		"127.0.0.1",
		"[::1]",
		process.env.CURIO_ALLOWED_TEST_HOST,
	].includes(url.hostname),
);
const { save, pick } = trayCascadeFixture();
assert(isSaveData(save));
const expected = tapItem(save.level, save.state, pick);
assert(expected.accepted && expected.transfers);
const expectedTransfers = expected.transfers;
interface Marker {
	kind: "sprite" | "receiver";
	item?: string;
	source?: string;
	quota?: string;
	slot?: string;
	x: number;
	y: number;
	duration: number;
	delay: number;
	end?: string;
	pointer: string;
	hidden: string | null;
}
declare global {
	interface Window {
		__sortFlightRecords: Marker[];
	}
}

async function withFixture(
	browser: Browser,
	reducedMotion: "reduce" | "no-preference",
	run: (p: Page) => Promise<void>,
) {
	const ctx = await browser.newContext({
		viewport: { width: 440, height: 956 },
		isMobile: true,
		hasTouch: true,
		deviceScaleFactor: 1,
		colorScheme: "light",
		reducedMotion,
		serviceWorkers: "block",
	});
	const errors: string[] = [];
	try {
		await ctx.route("**/*", (route) =>
			new URL(route.request().url()).origin === url.origin
				? route.continue()
				: route.abort(),
		);
		await ctx.addInitScript(
			({ key, fixture }) => {
				if (!localStorage.getItem(key))
					localStorage.setItem(key, JSON.stringify(fixture));
				localStorage.setItem("curio-cove.install-dismissed.v1", "yes");
				localStorage.setItem("curio-cove.cloud-invite-dismissed.v1", "yes");
				window.__sortFlightRecords = [];
				const animate = Element.prototype.animate;
				Element.prototype.animate = function (frames, options) {
					if (
						this instanceof HTMLElement &&
						(this.classList.contains("flying") ||
							this.classList.contains("flight-receiver"))
					) {
						const r = this.getBoundingClientRect();
						const timing =
							typeof options === "number"
								? { duration: options, delay: 0 }
								: options || {};
						const end = Array.isArray(frames)
							? String(frames.at(-1)?.transform ?? "")
							: "";
						window.__sortFlightRecords.push({
							kind: this.classList.contains("flying") ? "sprite" : "receiver",
							item: this.dataset.flightItem,
							source: this.dataset.flightSource,
							quota: this.dataset.flightQuota,
							slot: this.dataset.flightSlot,
							x: r.x + r.width / 2,
							y: r.y + r.height / 2,
							duration: Number(timing.duration),
							delay: Number(timing.delay || 0),
							end,
							pointer: getComputedStyle(this).pointerEvents,
							hidden: this.getAttribute("aria-hidden"),
						});
					}
					return animate.call(this, frames, options);
				};
			},
			{ key: SAVE_KEY, fixture: save },
		);
		const p = await ctx.newPage();
		p.on("pageerror", (e) => errors.push(String(e)));
		await p.goto(url.href);
		await p.locator(`.piece[data-item="${pick}"]`).waitFor();
		await p.waitForFunction(() =>
			[
				...document.querySelectorAll<HTMLImageElement>(
					".slot.occupied img,.piece img",
				),
			].every((im) => im.complete && im.naturalWidth > 0),
		);
		await p.locator("#fit").tap();
		await run(p);
		assert.deepEqual(errors, [], "No animation/runtime page errors");
	} finally {
		await ctx.close();
	}
}

async function stored(p: Page): Promise<SaveData> {
	return p.evaluate(
		(key) => JSON.parse(localStorage.getItem(key) || "null"),
		SAVE_KEY,
	);
}
async function waitState(p: Page, state: SaveData["state"]) {
	await p.waitForFunction(
		({ key, expected }) =>
			JSON.stringify(JSON.parse(localStorage.getItem(key) || "null")?.state) ===
			expected,
		{ key: SAVE_KEY, expected: JSON.stringify(state) },
	);
	assert.deepEqual((await stored(p)).state, state);
}
const tap = (p: Page, id: string) =>
	p.locator(`.piece[data-item="${id}"]`).tap();
const near = (a: number, b: number, what: string) =>
	assert(Math.abs(a - b) <= 1.1, `${what}: ${a} vs ${b}`);

for (const name of process.env.CURIO_BROWSERS?.split(",") || [
	"webkit",
	"chromium",
]) {
	const b = await (name === "webkit" ? webkit : chromium).launch({
		executablePath: process.env[`CURIO_${name.toUpperCase()}_BIN`],
	});
	try {
		await withFixture(b, "no-preference", async (p) => {
			const origins = await p.evaluate(() =>
				Object.fromEntries(
					[...document.querySelectorAll<HTMLElement>("[data-held-item]")].map(
						(slot) => {
							const im = slot.querySelector("img"),
								id = slot.dataset.heldItem;
							if (!im || !id) throw Error("Missing tray sprite");
							const r = im.getBoundingClientRect();
							return [id, [r.x + r.width / 2, r.y + r.height / 2]];
						},
					),
				),
			);
			assert.equal(Object.keys(origins).length, 5);
			await tap(p, pick);
			await waitState(p, expected.state);
			const records = await p.evaluate(() => window.__sortFlightRecords);
			const sprites = records.filter((r) => r.kind === "sprite"),
				receivers = records.filter((r) => r.kind === "receiver");
			assert.equal(
				sprites.length,
				6,
				"One board flight and one per auto-drained item",
			);
			assert.deepEqual(
				sprites.map((s) => [s.source, s.item, s.quota, s.slot]),
				expectedTransfers.map((t) => [
					t.source,
					t.itemId,
					t.basket?.quota.id,
					String(t.basket?.index),
				]),
			);
			assert.deepEqual(
				receivers.map((r) => r.quota),
				["q2", "q5"],
				"Transient closed quotas get their own actual cards rather than the new final type",
			);
			const realTarget = await p
				.locator('.basket[data-quota-id="q6"]')
				.evaluate((el) => {
					const r = el.getBoundingClientRect();
					return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
				});
			for (const sprite of sprites.filter((s) => s.source === "tray")) {
				assert(sprite.item && origins[sprite.item]);
				const [x, y] = origins[sprite.item];
				near(sprite.x, x, `${sprite.item} origin x`);
				near(sprite.y, y, `${sprite.item} origin y`);
				const match = sprite.end?.match(
					/translate\(([-\d.e+]+)px,\s*([-\d.e+]+)px\)/,
				);
				assert(match, `Missing translation for ${sprite.item}`);
				const target =
					sprite.quota === "q6"
						? realTarget
						: receivers.find((r) => r.quota === sprite.quota);
				assert(target);
				near(sprite.x + Number(match[1]), target.x, `${sprite.item} target x`);
				near(sprite.y + Number(match[2]), target.y, `${sprite.item} target y`);
			}
			assert(records.every((r) => r.pointer === "none" && r.hidden === "true"));
			assert(
				sprites[1].delay >= sprites[0].duration &&
					sprites[5].delay >= sprites[4].delay + sprites[4].duration,
			);
			assert(sprites[5].delay + sprites[5].duration <= 1500);
			assert(
				await p.locator("#undo").isEnabled(),
				"Logical action is available during the cascade",
			);
			await p.waitForFunction(
				() => !document.querySelector(".flying,.flight-receiver"),
			);
			assert.deepEqual(
				(await stored(p)).state,
				expected.state,
				"Animation never commits again",
			);
			// Same action, then Undo while the deferred flights exist.
			await p.locator("#undo").tap();
			await waitState(p, save.state);
			await tap(p, pick);
			await waitState(p, expected.state);
			await p.locator("#undo").tap();
			await waitState(p, save.state);
			assert.equal(await p.locator(".flying,.flight-receiver").count(), 0);
			// Changing the viewport invalidates fixed coordinate snapshots, but not the
			// completed logical transaction. A reduced-motion change cancels too.
			await tap(p, pick);
			await waitState(p, expected.state);
			await p.setViewportSize({ width: 390, height: 844 });
			await p.waitForFunction(
				() => !document.querySelector(".flying,.flight-receiver"),
			);
			assert.deepEqual((await stored(p)).state, expected.state);
			await p.locator("#undo").tap();
			await waitState(p, save.state);
			await p.setViewportSize({ width: 440, height: 956 });
			await p.locator("#fit").tap();
			await tap(p, pick);
			await waitState(p, expected.state);
			await p.emulateMedia({ reducedMotion: "reduce" });
			await p.waitForFunction(
				() => !document.querySelector(".flying,.flight-receiver"),
			);
			assert.deepEqual((await stored(p)).state, expected.state);
			await p.locator("#undo").tap();
			await waitState(p, save.state);
			await p.emulateMedia({ reducedMotion: "no-preference" });
			// Repeat, then take another real sorting action before the old cascade
			// finishes. The previous tray IDs can never keep flying to a stale slot.
			await tap(p, pick);
			await waitState(p, expected.state);
			const nextId = "q1-0";
			const subsequent = tapItem(save.level, expected.state, nextId);
			assert(subsequent.accepted);
			await tap(p, nextId);
			await waitState(p, subsequent.state);
			assert.equal(
				await p
					.locator(
						'.flying[data-flight-source="tray"],.flight-receiver[data-flight-quota="q5"]',
					)
					.count(),
				0,
			);
			await p.reload();
			await p.locator(".piece").first().waitFor();
			await waitState(p, subsequent.state);
			assert.equal(await p.locator(".flying,.flight-receiver").count(), 0);
		});
		await withFixture(b, "reduce", async (p) => {
			await tap(p, pick);
			await waitState(p, expected.state);
			assert.deepEqual(await p.evaluate(() => window.__sortFlightRecords), []);
			assert.equal(await p.locator(".flying,.flight-receiver").count(), 0);
			await p.locator("#undo").tap();
			await waitState(p, save.state);
		});
		console.log(
			`PASS ${name}: actual touch cascade, transient quota receiver, exact origins/targets, immediate save, responsive undo and rapid tap, reload, reduced motion`,
		);
	} finally {
		await b.close();
	}
}
