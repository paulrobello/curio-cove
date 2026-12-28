/** Isolated browser tests. Set CURIO_CLOUD_CONFIGURED=1 when the supplied preview is built
 * with VITE_GAME_SAVES_ORIGIN=https://cloud-invite.invalid VITE_GAME_SAVES_DB=mock_curio.
 * All off-origin requests are intercepted; no real popup or cloud action occurs.
 */
import {
	chromium,
	webkit,
	type BrowserType,
	type Page,
	type BrowserContext,
} from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
const base =
	process.env.CURIO_TEST_URL ||
	process.env.BASE_URL ||
	"http://127.0.0.1:4337/";
const host = new URL(base).hostname;
assert(
	[
		"localhost",
		"127.0.0.1",
		"[::1]",
		process.env.CURIO_ALLOWED_TEST_HOST,
	].includes(host),
	"Use an isolated test server",
);
const configured = process.env.CURIO_CLOUD_CONFIGURED === "1";
const mockOrigin =
	process.env.CURIO_MOCK_CLOUD_ORIGIN || "https://cloud-invite.invalid";
const mockDb = process.env.CURIO_MOCK_CLOUD_DB || "mock_curio";
const args = process.env.CURIO_BROWSERS?.split(",") || ["webkit", "chromium"];
const dest = process.env.CURIO_SCREENSHOTS || "/tmp/curio-ui-screenshots";
await mkdir(dest, { recursive: true });
async function protect(ctx: BrowserContext) {
	const requests: string[] = [];
	await ctx.route("**/*", async (route) => {
		const u = new URL(route.request().url());
		if (u.origin === new URL(base).origin) return route.continue();
		if (["http:", "https:"].includes(u.protocol)) {
			requests.push(u.origin + u.pathname);
			// Intentional mock rejection: no login credentials, account or save writes.
			return route.fulfill({
				status: 401,
				contentType: "application/json",
				headers: {
					"access-control-allow-origin": new URL(base).origin,
					"access-control-allow-credentials": "true",
				},
				body: "{}",
			});
		}
		return route.continue();
	});
	await ctx.addInitScript(() => {
		const w = window as Window & { fakeGooglePopupCount?: number };
		w.fakeGooglePopupCount = 0;
		window.open = (() => {
			w.fakeGooglePopupCount!++;
			return { opener: null, location: { href: "" }, close: () => {} };
		}) as unknown as typeof window.open;
	});
	return requests;
}
async function enter(p: Page) {
	await p.goto(base, { waitUntil: "domcontentloaded" });
	await p.locator("#room-name").waitFor();
	await p.waitForFunction(() => !!localStorage.getItem("curio-cove.save.v1"));
}
for (const name of args) {
	const bt: BrowserType = name === "webkit" ? webkit : chromium;
	const browser = await bt.launch({
		headless: true,
		executablePath:
			process.env["CURIO_" + name.toUpperCase() + "_BIN"] || undefined,
	});
	try {
		const opts = {
			viewport: { width: 430, height: 932 },
			isMobile: true,
			hasTouch: true,
			deviceScaleFactor: 1,
			userAgent:
				name === "webkit"
					? "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 Version/18.2 Mobile/15E148 Safari/604.1"
					: "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/134.0.0.0 Mobile Safari/537.36",
		};
		const ctx = await browser.newContext(opts);
		const req = await protect(ctx);
		const p = await ctx.newPage();
		await enter(p);
		const prompt = p.locator("#offer-sign-in"),
			install = p.locator("#offer-install");
		if (configured) {
			await prompt.waitFor({ state: "visible" });
			await install.waitFor({ state: "visible" });
			const d = await p.evaluate(() => {
				const offer = document
						.querySelector("#install-offer")!
						.getBoundingClientRect(),
					board = document.querySelector("#viewport")!.getBoundingClientRect(),
					tools = document.querySelector(".tool-row")!.getBoundingClientRect();
				return {
					bottom: offer.bottom,
					boardTop: board.top,
					tools: tools.bottom,
					h: innerHeight,
					scroll: document.documentElement.scrollWidth,
					w: innerWidth,
				};
			});
			assert(
				d.bottom <= d.boardTop && d.tools <= d.h + 1 && d.scroll <= d.w,
				"Single non-overlapping first-play offer",
			);
			assert.deepEqual(
				req,
				[],
				"Guest prompt must be an entirely local operation",
			);
			await p.screenshot({ path: join(dest, `cloud-invite-${name}.png`) });
			await prompt.click();
			await p.waitForFunction(() => (window as any).fakeGooglePopupCount === 1);
			await prompt.waitFor({ state: "hidden" });
			assert.equal(
				await p.evaluate(() =>
					localStorage.getItem("curio-cove.cloud-invite-dismissed.v1"),
				),
				"yes",
			);
			assert(
				await install.isVisible(),
				"Install remains available after cloud invitation action",
			);
			await p.reload();
			await p.locator("#room-name").waitFor();
			assert(!(await prompt.isVisible()));
			await p.locator("#settings").click();
			await p
				.getByRole("button", { name: "Sign in with Google", exact: true })
				.waitFor();
		} else {
			assert(!(await prompt.isVisible()));
			assert.deepEqual(req, []);
		}
		await ctx.close();
		if (configured) {
			const dctx = await browser.newContext(opts);
			await protect(dctx);
			const d = await dctx.newPage();
			await enter(d);
			await d.locator("#offer-sign-in").waitFor({ state: "visible" });
			await d.locator("#offer-dismiss").click();
			await d.reload();
			await d.locator("#room-name").waitFor();
			assert(!(await d.locator("#offer-sign-in").isVisible()));
			await dctx.close();
			const sctx = await browser.newContext(opts);
			await protect(sctx);
			await sctx.addInitScript(
				({ origin, db }) => {
					localStorage.setItem(
						`curio-cove.cloud.v1:${location.origin}:${origin}:${db}`,
						JSON.stringify({
							user: "fake-test-user",
							id: "",
							revision: 0,
							value: "",
							updatedAt: 0,
						}),
					);
				},
				{ origin: mockOrigin, db: mockDb },
			);
			const s = await sctx.newPage();
			await enter(s);
			assert(
				!(await s.locator("#offer-sign-in").isVisible()),
				"Already linked account never sees another first-play prompt",
			);
			await sctx.close();
		}
		console.log(
			`PASS ${name} first-play cloud invitation (${configured ? "mock configured cloud" : "no cloud configured"})`,
		);
	} finally {
		await browser.close();
	}
}
