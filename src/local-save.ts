import type {
	ActiveQuota,
	BoardItem,
	LevelDefinition,
	Quota,
	SaveData,
	Snapshot,
} from "./contracts";

import { serialQuotaSeed } from "./contracts";

export const SAVE_KEY = "curio-cove.save.v1";
export const RECOVERY_KEY = `${SAVE_KEY}.recovery`;
export const RESET_RECOVERY_KEY = `${SAVE_KEY}.before-reset`;
export const RESET_PENDING_KEY = `${SAVE_KEY}.reset-pending`;
// The shared transport stores this save plus up to three previous copies in a
// 512 KiB envelope. Leave headroom for envelope/copy timestamps and encoding.
export const MAX_SAVE_BYTES = 120 * 1024;
const MAX_ITEMS = 100;
const MAX_SURFACES = 14;
const MAX_HISTORY = 20;
const MAX_CAPACITY = 9;
const LOCK_NAME = `${SAVE_KEY}.writer`;

type RecordValue = Record<string, unknown>;
const number = (value: unknown, min: number, max: number): value is number =>
	typeof value === "number" &&
	Number.isFinite(value) &&
	value >= min &&
	value <= max;
const integer = (value: unknown, min: number, max: number): value is number =>
	number(value, min, max) && Number.isSafeInteger(value);
const id = (value: unknown): value is string =>
	typeof value === "string" && /^[A-Za-z0-9_.:/-]{1,80}$/.test(value);
const plain = (value: unknown): value is RecordValue =>
	typeof value === "object" &&
	value !== null &&
	(Object.getPrototypeOf(value) === Object.prototype ||
		Object.getPrototypeOf(value) === null);
function exact(value: unknown, fields: string[]): value is RecordValue {
	return (
		plain(value) &&
		Object.keys(value).length === fields.length &&
		fields.every((key) => Object.hasOwn(value, key))
	);
}
function ids(value: unknown, max: number): value is string[] {
	return (
		Array.isArray(value) &&
		value.length <= max &&
		value.every(id) &&
		new Set(value).size === value.length
	);
}
function quota(value: unknown): value is Quota {
	return (
		exact(value, ["id", "typeId", "target"]) &&
		id(value.id) &&
		id(value.typeId) &&
		integer(value.target, 1, MAX_ITEMS)
	);
}
function activeQuota(value: unknown): value is ActiveQuota {
	return (
		exact(value, ["id", "typeId", "target", "filled"]) &&
		id(value.id) &&
		id(value.typeId) &&
		integer(value.target, 1, MAX_ITEMS) &&
		integer(value.filled, 0, value.target - 1)
	);
}
function boardItem(
	value: unknown,
	width: number,
	height: number,
): value is BoardItem {
	return (
		exact(value, [
			"id",
			"typeId",
			"variant",
			"x",
			"y",
			"size",
			"angle",
			"layer",
			"blockedBy",
		]) &&
		id(value.id) &&
		id(value.typeId) &&
		integer(value.variant, 0, 999) &&
		number(value.x, 0, width) &&
		number(value.y, 0, height) &&
		number(value.size, 0.001, Math.max(width, height)) &&
		number(value.angle, -720, 720) &&
		integer(value.layer, 0, MAX_ITEMS) &&
		ids(value.blockedBy, MAX_ITEMS)
	);
}
/** Decorative geometry is persisted with the board, not derived from a
 * newly generated layout during restoration. The original v1 format omitted it. */
function validSurface(
	value: unknown,
	boardWidth: number,
	boardHeight: number,
): value is RecordValue {
	if (!plain(value)) return false;
	const fields = ["id", "x", "y", "width", "depth", "height", "type"];
	if (Object.hasOwn(value, "angle")) fields.push("angle");
	if (
		!exact(value, fields) ||
		!id(value.id) ||
		!integer(value.x, 0, boardWidth) ||
		!integer(value.y, 0, boardHeight) ||
		!integer(value.width, 1, boardWidth) ||
		!integer(value.depth, 1, boardHeight) ||
		!integer(value.height, 0, boardHeight) ||
		!(
			value.type === "tray" ||
			value.type === "box" ||
			value.type === "riser" ||
			value.type === "mat"
		) ||
		(Object.hasOwn(value, "angle") && value.angle !== 0)
	)
		return false;
	// x/y is the center of the top face. Height extends downward in
	// screen-space, so include the visible front face in the bounds.
	return (
		value.x - value.width / 2 >= 0 &&
		value.x + value.width / 2 <= boardWidth &&
		value.y - value.depth / 2 >= 0 &&
		value.y + value.depth / 2 + value.height <= boardHeight
	);
}

function counts(values: string[]): Map<string, number> {
	const result = new Map<string, number>();
	for (const value of values) result.set(value, (result.get(value) ?? 0) + 1);
	return result;
}
function add(map: Map<string, number>, key: string, value: number): void {
	map.set(key, (map.get(key) ?? 0) + value);
}
function equalCounts(a: Map<string, number>, b: Map<string, number>): boolean {
	for (const [key, value] of a) if (value !== (b.get(key) ?? 0)) return false;
	for (const [key, value] of b) if (value !== (a.get(key) ?? 0)) return false;
	return true;
}

export function isLevelDefinition(value: unknown): value is LevelDefinition {
	if (!plain(value)) return false;
	const fields = [
		"seed",
		"themeId",
		"number",
		"width",
		"height",
		"items",
		"quotas",
		"solution",
	];
	if (Object.hasOwn(value, "surfaces")) fields.push("surfaces");
	if (Object.hasOwn(value, "sceneId")) {
		if (Object.hasOwn(value, "surfaces")) return false;
		fields.push("sceneId");
	}
	if (
		!exact(value, fields) ||
		typeof value.seed !== "string" ||
		value.seed.length < 1 ||
		value.seed.length > 128 ||
		!/^[A-Za-z0-9_.:/-]+$/.test(value.seed) ||
		!id(value.themeId) ||
		!integer(value.number, 1, Number.MAX_SAFE_INTEGER) ||
		!number(value.width, 0.01, 16384) ||
		!number(value.height, 0.01, 16384) ||
		!Array.isArray(value.items) ||
		value.items.length < 1 ||
		value.items.length > MAX_ITEMS ||
		!Array.isArray(value.quotas) ||
		value.quotas.length < 1 ||
		value.quotas.length > MAX_ITEMS ||
		!ids(value.solution, MAX_ITEMS)
	)
		return false;
	// Scene IDs name a registered illustrated background, not a file path or URL.
	// Keeping the field optional preserves old v1 save files and legacy assets.
	if (
		Object.hasOwn(value, "sceneId") &&
		(typeof value.sceneId !== "string" ||
			!/^[A-Za-z0-9_-]{1,128}$/.test(value.sceneId))
	)
		return false;
	const width = value.width,
		height = value.height;
	if (Object.hasOwn(value, "surfaces")) {
		if (
			!Array.isArray(value.surfaces) ||
			value.surfaces.length > MAX_SURFACES ||
			!value.surfaces.every((surface) =>
				validSurface(surface, width, height),
			) ||
			!ids(
				value.surfaces.map((surface) => surface.id),
				MAX_SURFACES,
			)
		)
			return false;
	}
	if (
		!value.items.every((item) => boardItem(item, width, height)) ||
		!value.quotas.every(quota)
	)
		return false;
	if (
		serialQuotaSeed(value.seed) &&
		value.quotas.some((q) => q.target < 4 || q.target > 5)
	)
		return false;
	const items = value.items as BoardItem[],
		quotas = value.quotas as Quota[];
	if (
		!ids(
			items.map((item) => item.id),
			MAX_ITEMS,
		) ||
		!ids(
			quotas.map((q) => q.id),
			MAX_ITEMS,
		)
	)
		return false;
	const solution = new Map(
		value.solution.map((itemId, index) => [itemId, index]),
	);
	if (solution.size !== items.length) return false;
	for (const item of items) {
		const order = solution.get(item.id);
		if (
			order === undefined ||
			item.blockedBy.some((blocker) => {
				const before = solution.get(blocker);
				return before === undefined || before >= order;
			})
		)
			return false;
	}
	const wanted = new Map<string, number>();
	for (const q of quotas) add(wanted, q.typeId, q.target);
	return equalCounts(counts(items.map((item) => item.typeId)), wanted);
}

function validSnapshot(
	value: unknown,
	level: LevelDefinition,
	current: boolean,
): value is Snapshot {
	const fields = [
		"remaining",
		"held",
		"active",
		"nextQuota",
		"sorted",
		"coins",
		"capacity",
		"completed",
		"hint",
	];
	const serial = serialQuotaSeed(level.seed);
	if (serial) fields.push("pendingQuotas");
	if (current) fields.push("history");
	if (
		!exact(value, fields) ||
		!ids(value.remaining, MAX_ITEMS) ||
		!ids(value.held, MAX_CAPACITY) ||
		!Array.isArray(value.active) ||
		value.active.length > 3 ||
		!value.active.every(activeQuota) ||
		!integer(value.nextQuota, 1, level.quotas.length) ||
		!integer(value.sorted, 0, level.items.length) ||
		!integer(value.coins, 0, Number.MAX_SAFE_INTEGER) ||
		!integer(value.capacity, 5, MAX_CAPACITY) ||
		value.held.length > value.capacity ||
		typeof value.completed !== "boolean" ||
		!(value.hint === null || id(value.hint))
	)
		return false;
	const all = new Map(level.items.map((item) => [item.id, item.typeId]));
	if (value.remaining.length + value.held.length + value.sorted !== all.size)
		return false;
	const outstanding = new Set([...value.remaining, ...value.held]);
	if (
		outstanding.size !== value.remaining.length + value.held.length ||
		[...outstanding].some((itemId) => !all.has(itemId)) ||
		(value.hint !== null && !all.has(value.hint))
	)
		return false;
	if (value.completed !== (value.sorted === all.size)) return false;
	let opened = level.quotas.slice(0, value.nextQuota);
	if (serial) {
		if (
			!ids(value.pendingQuotas, MAX_ITEMS) ||
			value.pendingQuotas.length !== level.quotas.length - value.nextQuota
		)
			return false;
		const pending = new Set(value.pendingQuotas);
		const queued = level.quotas.filter((q) => pending.has(q.id));
		if (
			queued.length !== value.pendingQuotas.length ||
			queued.some((q, i) => q.id !== (value.pendingQuotas as string[])[i])
		)
			return false;
		opened = level.quotas.filter((q) => !pending.has(q.id));
		const activeTypes = new Set(value.active.map((q) => q.typeId));
		if (
			activeTypes.size !== value.active.length ||
			(value.active.length < 3 &&
				queued.some((q) => !activeTypes.has(q.typeId))) ||
			value.held.some((id) => activeTypes.has(all.get(id) || ""))
		)
			return false;
		// Requests of one category must open serially in their original order.
		const waitingTypes = new Set<string>();
		for (const q of level.quotas) {
			if (pending.has(q.id)) waitingTypes.add(q.typeId);
			else if (waitingTypes.has(q.typeId)) return false;
		}
	}
	const usedQuotas = new Map(opened.map((q) => [q.id, q]));
	const active = new Map<string, ActiveQuota>();
	for (const q of value.active) {
		const original = usedQuotas.get(q.id);
		if (
			!original ||
			original.typeId !== q.typeId ||
			original.target !== q.target ||
			active.has(q.id)
		)
			return false;
		active.set(q.id, q);
	}
	if (serial) {
		const stillOpenTypes = new Set<string>();
		for (const q of opened) {
			if (stillOpenTypes.has(q.typeId)) return false;
			if (active.has(q.id)) stillOpenTypes.add(q.typeId);
		}
	}

	// Fulfilled quota counts must account for each removed (sorted) item exactly,
	// rather than trusting a client-provided score or quota index independently.
	const sorted = new Map<string, number>();
	for (const q of usedQuotas.values())
		add(sorted, q.typeId, active.get(q.id)?.filled ?? q.target);
	const actuallySorted = counts(
		[...all]
			.filter(([itemId]) => !outstanding.has(itemId))
			.map(([, type]) => type),
	);
	return equalCounts(sorted, actuallySorted);
}
function validPreferences(value: unknown): boolean {
	return (
		exact(value, ["appearance", "musicVolume", "sfxVolume"]) &&
		(value.appearance === "auto" ||
			value.appearance === "light" ||
			value.appearance === "dark") &&
		number(value.musicVolume, 0, 1) &&
		number(value.sfxVolume, 0, 1)
	);
}
export function isSaveData(value: unknown): value is SaveData {
	if (
		!exact(value, [
			"version",
			"levelNumber",
			"themeId",
			"coins",
			"level",
			"state",
			"preferences",
		]) ||
		value.version !== 1 ||
		!id(value.themeId) ||
		!integer(value.levelNumber, 1, Number.MAX_SAFE_INTEGER) ||
		!integer(value.coins, 0, Number.MAX_SAFE_INTEGER) ||
		!isLevelDefinition(value.level) ||
		value.level.themeId !== value.themeId ||
		value.level.number !== value.levelNumber ||
		!validPreferences(value.preferences) ||
		!plain(value.state) ||
		!validSnapshot(value.state, value.level, true) ||
		!Array.isArray(value.state.history) ||
		value.state.history.length > MAX_HISTORY ||
		value.state.coins !== value.coins
	)
		return false;
	const level = value.level;
	if (
		!value.state.history.every((snapshot) =>
			validSnapshot(snapshot, level, false),
		)
	)
		return false;
	try {
		return (
			new TextEncoder().encode(JSON.stringify(value)).byteLength <=
			MAX_SAVE_BYTES
		);
	} catch {
		return false;
	}
}

export type LocalSaveStatus =
	"ready" | "busy" | "readonly" | "unavailable" | "invalid";
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
// Store and its memory fallback can be tested without browser globals.
export function createLocalStore(
	storage: Store | null,
	writable: () => boolean,
	changed: () => void = () => {},
) {
	let memory: SaveData | null = null;
	let failure: "unavailable" | "invalid" | null = storage
		? null
		: "unavailable";
	let protectExisting = false;
	const status = () => failure;
	function mark(next: typeof failure) {
		if (next !== failure) {
			failure = next;
			changed();
		}
	}
	function load(): SaveData | null {
		if (!storage || failure === "unavailable")
			return memory ? structuredClone(memory) : null;
		try {
			const raw = storage.getItem(SAVE_KEY);
			if (raw === null) return null;
			if (raw.length > MAX_SAVE_BYTES) {
				protectExisting = true;
				mark("invalid");
				return null;
			}
			const parsed: unknown = JSON.parse(raw);
			if (!isSaveData(parsed)) {
				protectExisting = true;
				mark("invalid");
				return null;
			}
			memory = parsed;
			mark(null);
			return structuredClone(parsed);
		} catch (error) {
			protectExisting = true;
			if (error instanceof SyntaxError) mark("invalid");
			else mark("unavailable");
			return memory ? structuredClone(memory) : null;
		}
	}
	function save(value: SaveData): boolean {
		if (!writable() || !isSaveData(value)) return false;
		memory = structuredClone(value);
		if (!storage) {
			mark("unavailable");
			return false;
		}
		try {
			// First preserve an incompatible raw record, if present. Never silently
			// destroy it by replacing it with a first-launch board.
			if (protectExisting) {
				const prior = storage.getItem(SAVE_KEY);
				if (prior !== null) storage.setItem(RECOVERY_KEY, prior);
			}
			storage.setItem(SAVE_KEY, JSON.stringify(value));
			protectExisting = false;
			mark(null);
			return true;
		} catch {
			mark("unavailable");
			return false;
		}
	}
	function replace(value: SaveData): boolean {
		if (!storage || failure || !writable() || !isSaveData(value)) return false;
		try {
			const prior = storage.getItem(SAVE_KEY);
			if (prior !== null) storage.setItem(RECOVERY_KEY, prior);
			storage.setItem(SAVE_KEY, JSON.stringify(value));
			memory = structuredClone(value);
			return true;
		} catch {
			mark("unavailable");
			return false;
		}
	}
	// A confirmed reset is more destructive than ordinary progress. Retain its
	// own recovery copy (not overwritten by a later cloud restore) and set
	// a durable cloud intent marker BEFORE changing the active save.
	function reset(value: SaveData): boolean {
		if (!storage || failure || !writable() || !isSaveData(value)) return false;
		let oldRecovery: string | null = null;
		let oldPending: string | null = null;
		let recoveryWritten = false;
		let pendingWritten = false;
		try {
			const prior = storage.getItem(SAVE_KEY);
			if (prior === null) return false;
			const parsed: unknown = JSON.parse(prior);
			if (!isSaveData(parsed)) return false;
			memory = structuredClone(parsed);
			const next = JSON.stringify(value);
			const nextMemory = structuredClone(value);
			oldRecovery = storage.getItem(RESET_RECOVERY_KEY);
			oldPending = storage.getItem(RESET_PENDING_KEY);
			storage.setItem(RESET_RECOVERY_KEY, prior);
			recoveryWritten = true;
			storage.setItem(RESET_PENDING_KEY, "1");
			pendingWritten = true;
			storage.setItem(SAVE_KEY, next);
			memory = nextMemory;
			return true;
		} catch {
			// If committing the active save failed, restore prior backup slots
			// when possible. Even if rollback storage is unavailable, the
			// active save was never removed or replaced.
			try {
				if (recoveryWritten) {
					if (oldRecovery === null) storage.removeItem(RESET_RECOVERY_KEY);
					else storage.setItem(RESET_RECOVERY_KEY, oldRecovery);
				}
				if (pendingWritten) {
					if (oldPending === null) storage.removeItem(RESET_PENDING_KEY);
					else storage.setItem(RESET_PENDING_KEY, oldPending);
				}
			} catch {
				/* Do not replace the active copy on recovery failure. */
			}
			mark("unavailable");
			return false;
		}
	}
	return { load, save, replace, reset, status };
}

let localStore: ReturnType<typeof createLocalStore> | undefined;
let sessionStarted = false;
let ownsLock = false;
let status: LocalSaveStatus = "readonly";
let temporaryOnly = false;
let wait: AbortController | undefined;
let release: (() => void) | undefined;
let holds = 0;
let sessionEnd: (() => void) | undefined;
const listeners = new Set<() => void>();
const beforeRelease = new Set<() => void>();
let releaseAttempted = false;
function notify() {
	for (const listener of listeners) listener();
}
function browserStorage(): Store | null {
	try {
		return typeof window !== "undefined" ? window.localStorage : null;
	} catch {
		return null;
	}
}
function store() {
	localStore ??= createLocalStore(browserStorage(), canWriteLocal, notify);
	return localStore;
}
export function canWriteLocal(): boolean {
	return sessionStarted && (ownsLock || temporaryOnly);
}
export function localSaveStatus(): LocalSaveStatus {
	if (temporaryOnly) return "unavailable";
	if (!ownsLock) return status;
	return store().status() ?? "ready";
}
export function loadSave(): SaveData | null {
	return store().load();
}
export function reloadLocal(): SaveData | null {
	return loadSave();
}
export function saveProgress(data: SaveData): boolean {
	return store().save(data);
}
export function resetLocalWithRecovery(data: SaveData): boolean {
	return store().reset(data);
}
export function replaceLocalFromCloud(data: SaveData): boolean {
	return store().replace(data);
}
export function localIsDurable(): boolean {
	return ownsLock && store().status() === null;
}
export function subscribeSaveSession(listener: () => void): () => void {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}
export function onBeforeSaveRelease(listener: () => void): () => void {
	beforeRelease.add(listener);
	return () => {
		beforeRelease.delete(listener);
	};
}
export function holdSaveOwnership(): () => void {
	holds++;
	let released = false;
	return () => {
		if (released) return;
		released = true;
		holds--;
		if (
			holds === 0 &&
			typeof document !== "undefined" &&
			document.visibilityState === "hidden"
		)
			relinquish();
	};
}
function relinquish(force = false) {
	// A hidden tab with unsaved memory-only progress must not surrender its
	// writer to a second tab and later overwrite that tab with stale progress.
	// Closing/pagehide still releases the lock.
	if (!force && ownsLock && store().status() === "unavailable") return;
	if (!force && ownsLock && !releaseAttempted) {
		releaseAttempted = true;
		for (const listener of beforeRelease) listener();
	}
	if (!force && holds > 0) return;
	wait?.abort();
	wait = undefined;
	if (ownsLock) {
		ownsLock = false;
		release?.();
		release = undefined;
	}
	status = "readonly";
	notify();
}
function acquire() {
	if (document.visibilityState === "visible") releaseAttempted = false;
	if (
		!sessionStarted ||
		ownsLock ||
		wait ||
		temporaryOnly ||
		document.visibilityState !== "visible"
	)
		return;
	const locks = navigator.locks;
	if (!locks) {
		// No safe cross-tab writer primitive. Keep a session playable but do not
		// write shared persistent state or enable cloud synchronization.
		temporaryOnly = true;
		localStore = createLocalStore(null, canWriteLocal, notify);
		notify();
		return;
	}
	const request = new AbortController();
	wait = request;
	status = "busy";
	notify();
	void locks
		.request(
			LOCK_NAME,
			{ mode: "exclusive", signal: request.signal },
			async () => {
				if (!sessionStarted || wait !== request) return;
				wait = undefined;
				ownsLock = true;
				status = "ready";
				// A previous tab may have saved after this tab originally loaded.
				store().load();
				const held = new Promise<void>((resolve) => {
					release = resolve;
				});
				notify();
				await held;
			},
		)
		.catch((error: unknown) => {
			if (wait !== request) return;
			wait = undefined;
			if (error instanceof DOMException && error.name === "AbortError") return;
			temporaryOnly = true;
			localStore = createLocalStore(null, canWriteLocal, notify);
			notify();
		});
}
export function startSaveSession(changed: () => void): () => void {
	const unsubscribe = subscribeSaveSession(changed);
	if (!sessionStarted) {
		sessionStarted = true;
		const visibility = () => {
			if (document.visibilityState === "hidden") relinquish();
			else acquire();
		};
		document.addEventListener("visibilitychange", visibility);
		window.addEventListener("focus", acquire);
		window.addEventListener("pageshow", acquire);
		// Release on pagehide even if a cloud operation was underway; local state was
		// written first and the next focus will reconcile its shared baseline.
		const hide = () => {
			relinquish(true);
		};
		window.addEventListener("pagehide", hide);
		sessionEnd = () => {
			sessionStarted = false;
			document.removeEventListener("visibilitychange", visibility);
			window.removeEventListener("focus", acquire);
			window.removeEventListener("pageshow", acquire);
			window.removeEventListener("pagehide", hide);
			hide();
		};
		acquire();
	}
	return () => {
		unsubscribe();
		sessionEnd?.();
		sessionEnd = undefined;
	};
}
