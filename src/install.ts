// The game remains playable independently of this optional browser capability.
// Installation is never requested without a direct user gesture.
export type InstallPlatform =
	"ios" | "android" | "mac" | "desktop" | "unsupported";
export type InstallChoice = {
	outcome: "accepted" | "dismissed";
	platform?: string;
};
export type InstallPrompt = Event & {
	prompt(): Promise<void | InstallChoice>;
	userChoice?: Promise<InstallChoice>;
};
export type InstallRequestResult =
	"guidance" | "accepted" | "dismissed" | "unavailable";
export const INSTALL_DISMISSED_KEY = "curio-cove.install-dismissed.v1";
export const INSTALL_COMPLETE_KEY = "curio-cove.installed.v1";

export function detectInstallPlatform(
	ua: string,
	platform = "",
	touchPoints = 0,
): InstallPlatform {
	if (
		/iPhone|iPad|iPod/i.test(ua) ||
		(/Mac/i.test(platform) && touchPoints > 1)
	)
		return "ios";
	if (/Android/i.test(ua)) return "android";
	if (/Chrome|Chromium|Edg\/|OPR\/|Vivaldi/i.test(ua)) return "desktop";
	// macOS Safari added File → Add to Dock in version 17.
	if (
		/Mac/i.test(ua) &&
		/Safari\//i.test(ua) &&
		Number(/Version\/(\d+)/i.exec(ua)?.[1] || 0) >= 17
	)
		return "mac";
	return "unsupported";
}
type Store = Pick<Storage, "getItem" | "setItem">;
export type InstallEnvironment = {
	platform: InstallPlatform;
	standalone: () => boolean;
	storage: Store | null;
	changed: () => void;
};
export class InstallController {
	private promptEvent: InstallPrompt | null = null;
	private dismissed = false;
	private installed = false;
	private prompting = false;
	constructor(private readonly env: InstallEnvironment) {
		this.reloadFlags();
	}
	reloadFlags() {
		try {
			this.dismissed ||=
				this.env.storage?.getItem(INSTALL_DISMISSED_KEY) === "yes";
			this.installed ||=
				this.env.storage?.getItem(INSTALL_COMPLETE_KEY) === "yes";
		} catch {
			/* Private/restricted browser storage: remember for this tab. */
		}
	}
	get available(): boolean {
		return (
			!this.installed &&
			!this.env.standalone() &&
			(!!this.promptEvent || this.env.platform !== "unsupported")
		);
	}
	get showOffer(): boolean {
		return this.available && !this.dismissed;
	}
	get platform(): InstallPlatform {
		return this.env.platform;
	}
	get nativeReady(): boolean {
		return !!this.promptEvent;
	}
	get busy(): boolean {
		return this.prompting;
	}
	capture(event: InstallPrompt): void {
		event.preventDefault(); // The app supplies its own optional install button.
		if (
			typeof event.prompt !== "function" ||
			this.installed ||
			this.env.standalone()
		)
			return;
		this.promptEvent = event;
		this.env.changed();
	}
	dismiss(): void {
		this.dismissed = true;
		try {
			this.env.storage?.setItem(INSTALL_DISMISSED_KEY, "yes");
		} catch {}
		this.env.changed();
	}
	markInstalled(): void {
		this.installed = true;
		this.promptEvent = null;
		try {
			this.env.storage?.setItem(INSTALL_COMPLETE_KEY, "yes");
		} catch {}
		this.env.changed();
	}
	async request(): Promise<InstallRequestResult> {
		if (!this.available || this.prompting) return "unavailable";
		const event = this.promptEvent;
		this.promptEvent = null; // A deferred event is one-shot.
		if (!event) {
			this.dismiss();
			return "guidance";
		}
		this.prompting = true;
		try {
			// Invoke synchronously in the button's click handler, before awaiting
			// any asynchronous work or performing DOM updates.
			const choice = await event.prompt();
			const outcome = choice?.outcome ?? (await event.userChoice)?.outcome;
			return outcome === "accepted" ? "accepted" : "dismissed";
		} catch {
			return this.env.platform !== "unsupported" ? "guidance" : "unavailable";
		} finally {
			this.prompting = false;
			this.dismiss();
		}
	}
}
export function createBrowserInstall(): InstallController {
	const nav = navigator as Navigator & { standalone?: boolean };
	const modes = [
		"standalone",
		"fullscreen",
		"window-controls-overlay",
		"minimal-ui",
	].map((mode) => window.matchMedia(`(display-mode: ${mode})`));
	let storage: Storage | null = null;
	try {
		storage = window.localStorage;
	} catch {}
	const changed = () =>
		window.dispatchEvent(new Event("curio-install-changed"));
	const install = new InstallController({
		platform: detectInstallPlatform(
			nav.userAgent,
			nav.platform,
			nav.maxTouchPoints,
		),
		standalone: () => nav.standalone === true || modes.some((m) => m.matches),
		storage,
		changed,
	});
	// Install-event capture happens as soon as the module loads, before creating
	// the room or handling authentication, rather than when Settings opens.
	window.addEventListener("beforeinstallprompt", (e) =>
		install.capture(e as InstallPrompt),
	);
	window.addEventListener("appinstalled", () => install.markInstalled());
	window.addEventListener("storage", (e) => {
		if (e.key === INSTALL_DISMISSED_KEY || e.key === INSTALL_COMPLETE_KEY) {
			install.reloadFlags();
			changed();
		}
	});
	for (const query of modes) {
		if (typeof query.addEventListener === "function")
			query.addEventListener("change", changed);
		else query.addListener(changed);
	}
	return install;
}
