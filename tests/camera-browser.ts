/** Actual wide room, non-destructive pan/pinch and exact Fit on mobile Safari/Chromium. */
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
		"127.0.0.1",
		"localhost",
		"[::1]",
		process.env.CURIO_ALLOWED_TEST_HOST,
	].includes(new URL(base).hostname),
	"isolated test host required",
);
const dest = process.env.CURIO_SCREENSHOTS || "/tmp/curio-ui-screenshots";
await mkdir(dest, { recursive: true });
const room = generateLevel(themes[1], 2, []);
assert(room.width > 960, "Expected a wide room in level 2");
const save = {
	version: 1,
	levelNumber: 2,
	themeId: room.themeId,
	coins: 100,
	level: room,
	state: initialState(room, 100),
	preferences: { appearance: "light", musicVolume: 0, sfxVolume: 0 },
};
async function rect(p: Page) {
	return p.evaluate(() => ({
		world: document.querySelector("#world")!.getBoundingClientRect().toJSON(),
		view: document.querySelector("#viewport")!.getBoundingClientRect().toJSON(),
		count: document.querySelectorAll(".piece").length,
		scroll: {
			viewportLeft: document.querySelector("#viewport")!.scrollLeft,
			viewportTop: document.querySelector("#viewport")!.scrollTop,
			documentLeft: document.documentElement.scrollLeft,
			documentTop: document.documentElement.scrollTop,
			windowX: window.scrollX,
			windowY: window.scrollY,
			visualX: window.visualViewport?.offsetLeft,
			visualY: window.visualViewport?.offsetTop,
			worldTransform: getComputedStyle(document.querySelector("#world")!)
				.transform,
		},
	}));
}
async function stepWait(
	p: Page,
	label: string,
	predicate: (arg: any) => boolean,
	arg?: unknown,
) {
	try {
		await p.waitForFunction(predicate, arg, { timeout: 5000 });
		console.log("camera:", label, "PASS", JSON.stringify(await rect(p)));
	} catch (error) {
		const trace = await p.evaluate(() => (window as any).__cameraEvents || []);
		// Retain input and camera geometry on test failure, rather than accepting a
		// no-op or masking a browser-specific event bug.
		throw Error(
			label +
				" failed; rect=" +
				JSON.stringify(await rect(p)) +
				"; initial=" +
				JSON.stringify(arg) +
				"; pointer trace=" +
				JSON.stringify(trace) +
				"; " +
				String(error),
		);
	}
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
		const c = await b.newContext({
			viewport: { width: 430, height: 932 },
			isMobile: true,
			hasTouch: true,
			deviceScaleFactor: 1,
			reducedMotion: "reduce",
		});
		await c.addInitScript((save) => {
			localStorage.setItem("curio-cove.save.v1", JSON.stringify(save));
			localStorage.setItem("curio-cove.install-dismissed.v1", "yes");
			localStorage.setItem("curio-cove.cloud-invite-dismissed.v1", "yes");
		}, save);
		const p = await c.newPage();
		p.on("pageerror", (e) => console.error("camera page error:", e));
		await p.addInitScript(() => {
			const trace: any[] = [];
			(window as any).__cameraEvents = trace;
			for (const type of [
				"pointerdown",
				"pointermove",
				"pointerup",
				"pointercancel",
				"lostpointercapture",
				"touchstart",
				"touchmove",
				"touchend",
				"touchcancel",
			])
				window.addEventListener(
					type,
					(e: Event) => {
						const event = e as PointerEvent;
						if (trace.length >= 80) trace.shift();
						trace.push({
							name: e.type,
							target:
								(e.target as Element)?.id || (e.target as Element)?.className,
							button: event.button,
							buttons: event.buttons,
							pointerId: event.pointerId,
							pointerType: event.pointerType,
							x: event.clientX,
							y: event.clientY,
							trusted: event.isTrusted,
						});
					},
					true,
				);
		});
		await p.goto(base, { waitUntil: "domcontentloaded" });
		await p.locator(".piece").first().waitFor({ state: "attached" });
		await p.waitForFunction(
			() =>
				[...document.querySelectorAll<HTMLImageElement>(".piece img")].every(
					(im) => im.complete && im.naturalWidth > 0,
				),
			undefined,
			{ timeout: 18000 },
		);
		// Decode background and wait for the initial camera to settle after painting
		// the full basket/room HUD. Browser rendering schedules differ.
		await p.evaluate(async () => {
			const background = getComputedStyle(
				document.querySelector("#world")!,
			).backgroundImage;
			const url = background.match(/^url\(["']?(.*?)["']?\)$/)?.[1];
			if (url) {
				const image = new Image();
				image.src = url;
				await image.decode();
			}
			await new Promise<void>((resolve) =>
				requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
			);
		});
		await stepWait(p, name + " initial centered camera", () => {
			const w = document.querySelector("#world")!.getBoundingClientRect(),
				v = document.querySelector("#viewport")!.getBoundingClientRect();
			return (
				w.width > v.width + 10 &&
				w.height > v.height + 10 &&
				Math.abs(w.left + w.width / 2 - (v.left + v.width / 2)) < 2 &&
				Math.abs(w.top + w.height / 2 - (v.top + v.height / 2)) < 2
			);
		});
		const a = await rect(p);
		console.log("camera:", name, "before drag", JSON.stringify(a));
		assert(
			a.world.width > a.view.width + 10 && a.world.height > a.view.height + 10,
			"Wide room must open with both axes scrollable",
		);
		await p.screenshot({ path: join(dest, `wide-room-${name}.png`) });
		const x = a.view.x + a.view.width / 2,
			y = a.view.y + a.view.height / 2;
		await p.mouse.move(x, y);
		await p.mouse.down();
		await p.mouse.move(x + 55, y + 18, { steps: 6 });
		await p.mouse.up();
		await stepWait(
			p,
			name + " physical drag",
			(before) => {
				const r = document.querySelector("#world")!.getBoundingClientRect();
				return r.x > before.x + 2 && r.y > before.y + 2;
			},
			a.world,
		);
		const after = await rect(p);
		assert.equal(after.count, a.count, "Pan must not consume an item");
		// Pointer stream exercises two-finger gesture math without actual hardware.
		const pointer = (id: number, clientX: number, clientY: number) => ({
			pointerId: id,
			pointerType: "touch",
			isPrimary: id === 1,
			clientX,
			clientY,
			button: 0,
			bubbles: true,
			cancelable: true,
		});
		await p.dispatchEvent("#viewport", "pointerdown", pointer(1, x - 45, y));
		await p.dispatchEvent("#viewport", "pointerdown", pointer(2, x + 45, y));
		await p.dispatchEvent("#viewport", "pointermove", pointer(1, x - 72, y));
		await p.dispatchEvent("#viewport", "pointermove", pointer(2, x + 72, y));
		await p.dispatchEvent("#viewport", "pointerup", pointer(1, x - 72, y));
		await p.dispatchEvent("#viewport", "pointerup", pointer(2, x + 72, y));
		await stepWait(
			p,
			name + " pinch spread",
			(width) =>
				document.querySelector("#world")!.getBoundingClientRect().width >
				width + 10,
			after.world.width,
		);

		assert.equal((await rect(p)).count, a.count);
		await p.locator("#fit").click();
		await stepWait(p, name + " fit", () => {
			const w = document.querySelector("#world")!.getBoundingClientRect(),
				v = document.querySelector("#viewport")!.getBoundingClientRect();
			return (
				w.left >= v.left - 1 &&
				w.right <= v.right + 1 &&
				w.top >= v.top - 1 &&
				w.bottom <= v.bottom + 1
			);
		});
		await p.screenshot({ path: join(dest, `wide-fit-${name}.png`) });
		await c.close();
		console.log(
			"PASS " +
				name +
				" wide-room pan on both axes, pinch, fit, unchanged items",
		);
	} finally {
		await b.close();
	}
}
