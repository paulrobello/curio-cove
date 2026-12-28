import {
	type Auth,
	GameSaves,
	GoogleAuth,
	ParTransport,
	type Status,
	type Transport,
} from "@paulrobello/game-saves";
import type { SaveData } from "./contracts";
import {
	canWriteLocal,
	holdSaveOwnership,
	isSaveData,
	loadSave,
	localIsDurable,
	onBeforeSaveRelease,
	replaceLocalFromCloud,
	saveProgress,
	subscribeSaveSession,
} from "./local-save";

const GAME_ID = "curio-cove";
type StorageSubset = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type CloudStatus = Status | "readonly" | "local-unavailable";

export interface CloudOptions {
	local: () => SaveData | null;
	apply: (save: SaveData) => void;
	changed: () => void;
	// Additional app-specific requirements, e.g. a theme pack still installed.
	validate?: (save: SaveData) => boolean;
}

export interface CloudController {
	readonly status: CloudStatus;
	readonly accountEmail: string | null;
	readonly pending: boolean;
	readonly connected: boolean;
	readonly updatedAt: number | null;
	readonly cloudUpdatedAt: number | null;
	readonly other: SaveData | null;
	readonly history: readonly { value: SaveData; time: number }[];
	signIn(): Promise<void>;
	signOut(): Promise<void>;
	sync(backup?: boolean): Promise<void>;
	preview(): Promise<void>;
	resolve(choice: "local" | "cloud" | number): Promise<void>;
	cancelPreview(): void;
	dispose(): void;
}

interface CloudDependencies {
	auth: Auth & { readonly accountEmail?: string | null };
	transport: Transport;
	storage: StorageSubset;
	key: string;
	writable: () => boolean;
	durable: () => boolean;
	persist: (data: SaveData) => boolean;
	read: () => SaveData | null;
	replace: (data: SaveData) => boolean;
	hold: () => () => void;
	visible: () => boolean;
	online: () => boolean;
	subscribe?: (listener: () => void) => () => void;
	beforeRelease?: (listener: () => void) => () => void;
}
const decision = (status: Status) =>
	status === "conflict" || status === "preview" || status === "changed";
const automatic = (status: Status) =>
	status === "ready" || status === "offline";

// Separate controller so deterministic test transports can exercise all
// account and sync flows without touching a real service or Google account.
export function createCloudController(
	options: CloudOptions,
	dep: CloudDependencies,
): CloudController {
	let disposed = false;
	let inOperation = false;
	let pendingBackup = false;
	let timer: ReturnType<typeof setInterval> | undefined;
	let removeSession: (() => void) | undefined;
	let removeRelease: (() => void) | undefined;
	const validate = (value: unknown): value is SaveData =>
		isSaveData(value) && (options.validate?.(value) ?? true);
	// Every synchronization reads the durable device snapshot, never a transient
	// in-memory UI state. When storage is full, stop syncing to avoid data loss.
	function local(): SaveData {
		const saved = dep.read();
		if (!validate(saved)) throw new Error("No valid saved room");
		return saved;
	}
	const saves = new GameSaves<SaveData>({
		auth: dep.auth,
		transport: dep.transport,
		storage: dep.storage,
		key: dep.key,
		version: 1,
		local,
		validate,
		active: () =>
			!disposed &&
			dep.writable() &&
			dep.durable() &&
			(inOperation || dep.visible()),
		apply(value) {
			if (!validate(value))
				throw new Error("Cloud save cannot be used with this game");
			const prior = dep.read();
			if (!dep.replace(value))
				throw new Error("Could not store cloud save on this device");
			try {
				options.apply(value);
			} catch (error) {
				if (prior) dep.persist(prior);
				throw error;
			}
		},
		changed: () => {
			if (!disposed) options.changed();
		},
	});
	async function run(
		action: () => Promise<void>,
		persist = true,
		requireOnline = true,
	): Promise<void> {
		if (
			disposed ||
			inOperation ||
			!dep.writable() ||
			!dep.durable() ||
			(requireOnline && !dep.online())
		)
			return;
		if (persist) {
			const current = options.local();
			if (!validate(current) || !dep.persist(current)) {
				options.changed();
				return;
			}
		}
		inOperation = true;
		const release = dep.hold();
		try {
			await action();
		} finally {
			inOperation = false;
			release();
			if (!disposed) options.changed();
		}
	}
	async function sync(backup = false): Promise<void> {
		// Do not dismiss a comparison, nor silently retry an unresolved conflict.
		pendingBackup ||= backup && saves.connected;
		if (!saves.connected || !dep.visible() || !automatic(saves.status)) return;
		await run(async () => {
			const checkpoint = pendingBackup;
			pendingBackup = false;
			await saves.sync(checkpoint);
		});
	}
	async function flush() {
		if (!saves.connected || saves.status !== "ready") return;
		await run(() => saves.flush(), false);
	}
	function resume() {
		if (!disposed) void sync();
	}
	removeSession = dep.subscribe?.(resume);
	removeRelease = dep.beforeRelease?.(() => {
		void flush();
	});
	if (typeof window !== "undefined") {
		window.addEventListener("online", resume);
		window.addEventListener("focus", resume);
		window.addEventListener("blur", flush);
		document.addEventListener("visibilitychange", resume);
		timer = setInterval(resume, 30_000);
	}
	// Existing linked accounts resume after the current tab owns the writer;
	// never request an auth session just because a guest visits the game.
	queueMicrotask(resume);
	return {
		get status() {
			if (!dep.writable()) return "readonly";
			if (!dep.durable()) return "local-unavailable";
			return saves.status;
		},
		get accountEmail() {
			return saves.connected ? (dep.auth.accountEmail ?? null) : null;
		},
		get pending() {
			return inOperation || saves.status === "busy" || decision(saves.status);
		},
		get connected() {
			return saves.connected;
		},
		get updatedAt() {
			return saves.updatedAt ?? null;
		},
		get cloudUpdatedAt() {
			return saves.cloudUpdatedAt ?? null;
		},
		get other() {
			return saves.other ? structuredClone(saves.other) : null;
		},
		get history() {
			return structuredClone(saves.history);
		},
		signIn: () => run(() => saves.signIn()),
		// Disconnect only, preserving local and cloud progress.
		signOut: () =>
			saves.connected || saves.status === "logoutFailed"
				? run(() => saves.signOut(), false, false)
				: Promise.resolve(),
		sync,
		preview: () =>
			saves.connected ? run(() => saves.preview()) : Promise.resolve(),
		resolve: (choice) => {
			// Caller must show the current remote copy and ask for the explicit
			// overwrite/restore choice. A changed revision must be previewed again.
			if (choice === "local" && saves.status !== "conflict")
				return Promise.resolve();
			if (choice === "cloud" && (!saves.other || !decision(saves.status)))
				return Promise.resolve();
			if (
				typeof choice === "number" &&
				(saves.status !== "ready" ||
					!Number.isInteger(choice) ||
					!saves.history[choice])
			)
				return Promise.resolve();
			return run(async () => {
				await saves.resolve(choice);
			});
		},
		cancelPreview() {
			saves.cancelPreview();
		},
		dispose() {
			disposed = true;
			removeSession?.();
			removeRelease?.();
			if (timer !== undefined) clearInterval(timer);
			if (typeof window !== "undefined") {
				window.removeEventListener("online", resume);
				window.removeEventListener("focus", resume);
				window.removeEventListener("blur", flush);
				document.removeEventListener("visibilitychange", resume);
			}
		},
	};
}

export function createCloud(options: CloudOptions): CloudController | null {
	const origin = import.meta.env.VITE_GAME_SAVES_ORIGIN as string | undefined;
	const database = import.meta.env.VITE_GAME_SAVES_DB as string | undefined;
	if (!origin || !database || typeof window === "undefined" || !navigator.locks)
		return null;
	let storage: Storage;
	let url: URL;
	try {
		url = new URL(origin);
		if (
			url.protocol !== "https:" ||
			url.username ||
			url.password ||
			url.pathname !== "/" ||
			url.search ||
			url.hash ||
			!/^[A-Za-z0-9_-]{1,80}$/.test(database)
		)
			return null;
		storage = window.localStorage;
		// Test access without storing credentials or a marker.
		storage.getItem("curio-cove.save.v1");
	} catch {
		return null;
	}
	return createCloudController(options, {
		auth: new GoogleAuth(url.origin, { selectAccount: true }),
		transport: new ParTransport(url.origin, database, GAME_ID),
		storage,
		key: `curio-cove.cloud.v1:${location.origin}:${url.origin}:${database}`,
		writable: canWriteLocal,
		durable: localIsDurable,
		persist: saveProgress,
		read: loadSave,
		replace: replaceLocalFromCloud,
		hold: holdSaveOwnership,
		visible: () => document.visibilityState === "visible",
		online: () => navigator.onLine,
		subscribe: subscribeSaveSession,
		beforeRelease: onBeforeSaveRelease,
	});
}
