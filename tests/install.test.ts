import { describe, test, expect } from "bun:test";
import {
	detectInstallPlatform,
	InstallController,
	INSTALL_COMPLETE_KEY,
	INSTALL_DISMISSED_KEY,
	type InstallPrompt,
} from "../src/install";
const iphone =
	"Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 Version/18.2 Mobile/15E148 Safari/604.1";
function fixture(
	platform: ReturnType<typeof detectInstallPlatform> = "desktop",
) {
	const values = new Map<string, string>();
	let standalone = false,
		changes = 0;
	const env = {
		platform,
		standalone: () => standalone,
		storage: {
			getItem: (k: string) => values.get(k) ?? null,
			setItem: (k: string, v: string) => {
				values.set(k, v);
			},
		},
		changed: () => changes++,
	};
	return {
		env,
		values,
		setStandalone: (value: boolean) => {
			standalone = value;
		},
		changes: () => changes,
	};
}
describe("optional install offer", () => {
	test("recognizes Safari iPhone and desktop-mode iPad, Android, Safari on supported Macs", () => {
		expect(detectInstallPlatform(iphone)).toBe("ios");
		expect(
			detectInstallPlatform(
				"Macintosh AppleWebKit Version/18.2 Safari/604.1",
				"MacIntel",
				5,
			),
		).toBe("ios");
		expect(detectInstallPlatform("Android 15 Chrome/135")).toBe("android");
		expect(
			detectInstallPlatform("Macintosh Version/17.0 Safari/605.1", "MacIntel"),
		).toBe("mac");
		expect(
			detectInstallPlatform("Macintosh Version/16.3 Safari/605.1", "MacIntel"),
		).toBe("unsupported");
		expect(detectInstallPlatform("Mozilla X11 Firefox/136")).toBe(
			"unsupported",
		);
		expect(detectInstallPlatform("Windows Chrome/134 Safari/537.36")).toBe(
			"desktop",
		);
	});
	test("dismissal survives reload while settings can still offer install", async () => {
		const { env, values } = fixture("ios");
		const first = new InstallController(env);
		expect(first.showOffer).toBe(true);
		first.dismiss();
		expect(values.get(INSTALL_DISMISSED_KEY)).toBe("yes");
		const later = new InstallController(env);
		expect(later.showOffer).toBe(false);
		expect(later.available).toBe(true);
		expect(await later.request()).toBe("guidance");
	});
	test("captures a deferred native event without invoking it; invokes once on request", async () => {
		const { env, values } = fixture();
		const controller = new InstallController(env);
		let count = 0;
		const event = Object.assign(
			new Event("beforeinstallprompt", { cancelable: true }),
			{
				prompt: async () => {
					count++;
				},
				userChoice: Promise.resolve({ outcome: "dismissed" as const }),
			},
		) as InstallPrompt;
		controller.capture(event);
		expect(event.defaultPrevented).toBe(true);
		expect(count).toBe(0);
		expect(controller.nativeReady).toBe(true);
		expect(await controller.request()).toBe("dismissed");
		expect(await controller.request()).toBe("guidance");
		expect(count).toBe(1);
		expect(values.get(INSTALL_DISMISSED_KEY)).toBe("yes");
	});
	test("standalone and successful appinstalled suppress both offers", () => {
		const { env, setStandalone, values } = fixture("ios");
		const c = new InstallController(env);
		setStandalone(true);
		expect(c.available).toBe(false);
		expect(c.showOffer).toBe(false);
		setStandalone(false);
		c.markInstalled();
		expect(values.get(INSTALL_COMPLETE_KEY)).toBe("yes");
		expect(new InstallController(env).available).toBe(false);
	});
	test("unknown browsers do not nag unless they actually emit native install event", () => {
		const { env } = fixture("unsupported");
		const c = new InstallController(env);
		expect(c.available).toBe(false);
		c.capture(
			Object.assign(new Event("beforeinstallprompt"), {
				prompt: () => Promise.resolve(),
			}),
		);
		expect(c.showOffer).toBe(true);
	});
	test("private browsing still allows a tab-local dismiss; rejected prompt falls back to guidance", async () => {
		const env = {
			platform: "android" as const,
			standalone: () => false,
			storage: {
				getItem: () => {
					throw Error("blocked");
				},
				setItem: () => {
					throw Error("blocked");
				},
			},
			changed: () => {},
		};
		const c = new InstallController(env);
		c.capture(
			Object.assign(new Event("beforeinstallprompt"), {
				prompt: () => Promise.reject(Error("no native prompt")),
			}),
		);
		expect(await c.request()).toBe("guidance");
		expect(c.showOffer).toBe(false);
		expect(c.available).toBe(true);
	});
});
