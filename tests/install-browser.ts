/** Run against isolated Vite preview: CURIO_TEST_URL=http://127.0.0.1:4337 bun tests/install-browser.ts */
import { chromium, webkit, type Page, type BrowserType } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
const url =
	process.env.CURIO_TEST_URL ||
	process.env.BASE_URL ||
	"http://127.0.0.1:4337/";
const hostname = new URL(url).hostname;
assert(
	[
		"localhost",
		"127.0.0.1",
		"[::1]",
		process.env.CURIO_ALLOWED_TEST_HOST,
	].includes(hostname),
	"Use an isolated test URL",
);
const dest = process.env.CURIO_SCREENSHOTS || "/tmp/curio-ui-screenshots";
await mkdir(dest, { recursive: true });
const iosUA =
	"Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1";
const chromeUA =
	"Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Mobile Safari/537.36";
async function open(p: Page) {
	await p.goto(url, { waitUntil: "domcontentloaded" });
	await p.locator("#room-name").waitFor();
}
async function bounds(p: Page) {
	const rect = await p.evaluate(() => {
		const r = (selector: string) =>
			document.querySelector(selector)!.getBoundingClientRect().toJSON();
		return {
			offer: r("#install-offer"),
			board: r("#viewport"),
			controls: r(".tool-row"),
			tray: r(".holding"),
			action: r("#offer-install"),
			dismiss: r("#offer-dismiss"),
			w: innerWidth,
			h: innerHeight,
			scroll: document.documentElement.scrollWidth,
		};
	});
	assert(
		rect.offer.bottom <= rect.board.top ||
			rect.offer.right <= rect.board.left ||
			rect.offer.top >= rect.board.bottom,
		"Install offer must not cover the playing area",
	);
	assert(
		rect.offer.bottom <= rect.tray.top || rect.offer.right <= rect.tray.left,
		"Install offer must not cover tray",
	);
	assert(rect.controls.bottom <= rect.h + 1, "Game tools fit on-screen");
	assert(rect.scroll <= rect.w, "No horizontal overflow");
	assert(
		rect.action.height >= 44 &&
			rect.dismiss.height >= 44 &&
			rect.dismiss.width >= 44,
		"44px touch targets",
	);
	assert(
		rect.board.height > 100,
		"Reserved offer space must leave a usable board",
	);
}
async function launch(browser: BrowserType, name: string) {
	return browser.launch({
		headless: true,
		executablePath:
			process.env["CURIO_" + name.toUpperCase() + "_BIN"] || undefined,
	});
}
const args = process.env.CURIO_BROWSERS?.split(",") || ["webkit", "chromium"];
if (args.includes("webkit")) {
	const b = await launch(webkit, "webkit");
	try {
		const ctx = await b.newContext({
			userAgent: iosUA,
			viewport: { width: 430, height: 932 },
			isMobile: true,
			hasTouch: true,
			deviceScaleFactor: 1,
		});
		const p = await ctx.newPage();
		await open(p);
		await p.locator("#install-offer").waitFor({ state: "visible" });
		await bounds(p);
		await p.screenshot({ path: join(dest, "install-first-iphone.png") });
		await p.locator("#offer-install").click();
		await p
			.getByRole("heading", { name: "Add to Home Screen", exact: true })
			.waitFor();
		assert(
			(await p.locator("#sheet-body").innerText()).includes("Share button"),
		);
		await p.screenshot({ path: join(dest, "install-safari-guide.png") });
		await p.locator("#done-panel").click();
		await p.locator("#install-offer").waitFor({ state: "hidden" });
		await p.reload();
		await p.locator("#room-name").waitFor();
		assert(!(await p.locator("#install-offer").isVisible()));
		await p.locator("#settings").click();
		await p.locator("#settings-install").click();
		await p
			.getByRole("heading", { name: "Add to Home Screen", exact: true })
			.waitFor();
		await ctx.close();
		const standalone = await b.newContext({
			userAgent: iosUA,
			viewport: { width: 440, height: 956 },
			isMobile: true,
			hasTouch: true,
		});
		await standalone.addInitScript(() =>
			Object.defineProperty(navigator, "standalone", {
				value: true,
				configurable: true,
			}),
		);
		const q = await standalone.newPage();
		await open(q);
		assert(!(await q.locator("#install-offer").isVisible()));
		await q.locator("#settings").click();
		assert.equal(await q.locator("#settings-install").count(), 0);
		await standalone.close();
		const landscape = await b.newContext({
			userAgent: iosUA,
			viewport: { width: 844, height: 390 },
			isMobile: true,
			hasTouch: true,
		});
		const land = await landscape.newPage();
		await open(land);
		await bounds(land);
		await landscape.close();
		console.log(
			"PASS WebKit Safari first offer, guidance, dismiss/reload, Settings, standalone, short landscape",
		);
	} finally {
		await b.close();
	}
}
if (args.includes("chromium")) {
	const b = await launch(chromium, "chromium");
	try {
		const ctx = await b.newContext({
			viewport: { width: 440, height: 956 },
			userAgent: chromeUA,
			hasTouch: true,
			isMobile: true,
			deviceScaleFactor: 1,
		});
		const p = await ctx.newPage();
		await open(p);
		await bounds(p);
		// Browser installation surfaces are not opened by automated tests. A deferred
		// BeforeInstallPrompt-shaped event verifies gesture gating and one-shot choice.
		const prevented = await p.evaluate(() => {
			const win = window as Window & { testPromptCalls?: number };
			win.testPromptCalls = 0;
			const event = Object.assign(
				new Event("beforeinstallprompt", { cancelable: true }),
				{
					prompt: () => {
						win.testPromptCalls!++;
						return Promise.resolve();
					},
					userChoice: Promise.resolve({ outcome: "dismissed" }),
				},
			);
			window.dispatchEvent(event);
			return event.defaultPrevented;
		});
		assert(prevented);
		assert.equal(await p.evaluate(() => (window as any).testPromptCalls), 0);
		await p.locator("#offer-install").click();
		assert.equal(await p.evaluate(() => (window as any).testPromptCalls), 1);
		await p.locator("#install-offer").waitFor({ state: "hidden" });
		await p.locator("#settings").click();
		await p.locator("#settings-install").waitFor();
		await p.locator("#close").click();
		await p.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
		await p.reload();
		await p.locator("#room-name").waitFor();
		assert(!(await p.locator("#install-offer").isVisible()));
		await p.locator("#settings").click();
		assert.equal(await p.locator("#settings-install").count(), 0);
		await ctx.close();
		const dismiss = await b.newContext({
			viewport: { width: 430, height: 932 },
			userAgent: chromeUA,
			hasTouch: true,
			isMobile: true,
		});
		const d = await dismiss.newPage();
		await open(d);
		await d.locator("#offer-dismiss").click();
		await d.reload();
		await d.locator("#room-name").waitFor();
		assert(!(await d.locator("#install-offer").isVisible()));
		await d.locator("#settings").click();
		await d.locator("#settings-install").waitFor();
		await dismiss.close();
		console.log(
			"PASS Chromium first offer, native prompt requires click, appinstalled suppression, explicit dismissal persistence",
		);
	} finally {
		await b.close();
	}
}
