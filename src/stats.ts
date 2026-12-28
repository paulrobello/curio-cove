/**
 * Private, device-local play statistics. Deliberately separate from saves,
 * cloud sync and coins. No network calls or recurring timers.
 */
export const STATS_KEY = "curio-cove.stats.v1";
export const ACTIVE_IDLE_MS = 60_000;
export const SESSION_IDLE_MS = 30 * 60_000;
const WRITE_INTERVAL_MS = 5_000;

export interface PlayStats {
	playedMs: number;
	sessions: number;
	itemsSorted: number;
	roomsCompleted: number;
	hintsUsed: number;
	extraSlotsAdded: number;
	coinsEarned: number;
}

export interface MoveStats {
	beforeSorted: number;
	afterSorted: number;
	/** True only on an accepted, incomplete-to-complete transition. */
	completed?: boolean;
	reward?: number;
	hintUsed?: boolean;
	extraSlotUsed?: boolean;
}

type StatsStorage = Pick<Storage, "getItem" | "setItem">;
type RoomCredit = [sorted: number, completed: 0 | 1];
interface StatsRecord {
	version: 1;
	totals: PlayStats;
	// A per-run high-water mark prevents undo/restart/replayed saves from
	// counting the same sorting progress or completion a second time.
	rooms: Record<string, RoomCredit>;
}
interface StatsOptions {
	storage?: StatsStorage | null;
	/** A monotonic timestamp in milliseconds, injectable for tests. */
	now?: () => number;
}

const emptyTotals = (): PlayStats => ({
	playedMs: 0,
	sessions: 0,
	itemsSorted: 0,
	roomsCompleted: 0,
	hintsUsed: 0,
	extraSlotsAdded: 0,
	coinsEarned: 0,
});
const emptyRooms = (): Record<string, RoomCredit> => Object.create(null);
const count = (x: unknown): x is number =>
	typeof x === "number" && Number.isSafeInteger(x) && x >= 0;
const validRoom = (key: string) => /^[A-Za-z0-9_.:/-]{1,128}$/.test(key);
const validDuration = (x: unknown): x is number =>
	typeof x === "number" &&
	Number.isFinite(x) &&
	x >= 0 &&
	x <= Number.MAX_SAFE_INTEGER;
function defaultStorage(): StatsStorage | null {
	try {
		return typeof localStorage === "undefined" ? null : localStorage;
	} catch {
		return null;
	}
}
function parse(raw: string | null): StatsRecord {
	const record: StatsRecord = {
		version: 1,
		totals: emptyTotals(),
		rooms: emptyRooms(),
	};
	if (!raw) return record;
	try {
		const incoming = JSON.parse(raw);
		if (incoming?.version !== 1) return record;
		for (const key of Object.keys(record.totals) as (keyof PlayStats)[]) {
			const value = incoming.totals?.[key];
			if (key === "playedMs" ? validDuration(value) : count(value))
				record.totals[key] = value;
		}
		if (
			incoming.rooms &&
			typeof incoming.rooms === "object" &&
			!Array.isArray(incoming.rooms)
		) {
			for (const [key, value] of Object.entries(incoming.rooms)) {
				if (
					validRoom(key) &&
					Array.isArray(value) &&
					value.length === 2 &&
					count(value[0]) &&
					(value[1] === 0 || value[1] === 1)
				)
					record.rooms[key] = [value[0], value[1]];
			}
		}
	} catch {
		// A malformed stats record must not prevent a player from playing.
	}
	return record;
}

export interface Stats {
	/** Foreground gameplay interaction, not passive view or settings. */
	engage(): void;
	/** Pause while hidden or in a non-gameplay modal; resume on next engage. */
	setForeground(visible: boolean): void;
	/** Accepted moves only. Undo must not be reported as another move. */
	recordMove(roomKey: string, move: MoveStats): void;
	/** Keep lifetime totals; start a new set of per-run room credits. */
	newRun(): void;
	/** Reload authoritative device totals after acquiring the save writer lock. */
	refresh(): void;
	/** Settle active time and return a read-only copy of lifetime totals. */
	read(): PlayStats;
	/** Persist if possible, e.g. pagehide. */
	flush(): void;
	storageAvailable(): boolean;
}

export function createStats(options: StatsOptions = {}): Stats {
	const storage =
		options.storage === undefined ? defaultStorage() : options.storage;
	const now = options.now ?? (() => performance.now());
	let available = Boolean(storage);
	let storageReadable = true;
	let raw: string | null = null;
	try {
		raw = storage?.getItem(STATS_KEY) ?? null;
	} catch {
		available = false;
		storageReadable = false;
	}
	let record = parse(raw);
	let lastTime = now();
	let lastInteraction: number | null = null;
	let activeSinceInteraction: number | null = null;
	let foreground = true;
	let dirty = false;
	let lastWrite = -Infinity;

	// Use a monotonic clock during this page's life. Lifetime counters do not
	// rely on calendar time or inherit a prior visit's active-window timestamp.
	function time(): number {
		const next = now();
		return Number.isFinite(next) ? Math.max(lastTime, next) : lastTime;
	}
	function add(key: keyof PlayStats, increment: number) {
		if (increment <= 0) return;
		record.totals[key] = Math.min(
			Number.MAX_SAFE_INTEGER,
			record.totals[key] + increment,
		);
		dirty = true;
	}
	function settle(t: number) {
		if (foreground && activeSinceInteraction !== null) {
			const end = Math.min(t, activeSinceInteraction + ACTIVE_IDLE_MS);
			add("playedMs", Math.max(0, end - lastTime));
		}
		lastTime = t;
	}
	function persist(t: number, force = false) {
		if (
			!dirty ||
			!storage ||
			!storageReadable ||
			(!force && t - lastWrite < WRITE_INTERVAL_MS)
		)
			return;
		lastWrite = t;
		try {
			storage.setItem(STATS_KEY, JSON.stringify(record));
			dirty = false;
			available = true;
		} catch {
			// Session still works even when local storage is blocked or full.
			available = false;
		}
	}
	function engage() {
		const t = time();
		settle(t);
		if (!foreground) return;
		const session =
			lastInteraction === null || t - lastInteraction >= SESSION_IDLE_MS;
		if (session) add("sessions", 1);
		lastInteraction = t;
		activeSinceInteraction = t;
		persist(t, session);
	}
	return {
		engage,
		setForeground(visible) {
			const t = time();
			settle(t);
			if (foreground !== visible) {
				foreground = visible;
				activeSinceInteraction = null;
			}
			persist(t, !visible);
		},
		recordMove(roomKey, move) {
			engage();
			const t = time();
			settle(t);
			if (
				validRoom(roomKey) &&
				count(move.beforeSorted) &&
				count(move.afterSorted)
			) {
				const previous = record.rooms[roomKey] ?? [0, 0];
				// Resuming imported or local progress must not retroactively count
				// work from before stats existed / from another device.
				const before = Math.max(previous[0], move.beforeSorted);
				const after = Math.max(before, move.afterSorted);
				add("itemsSorted", after - before);
				let completed = previous[1];
				if (move.completed && !completed) {
					add("roomsCompleted", 1);
					if (count(move.reward)) add("coinsEarned", move.reward);
					completed = 1;
				}
				if (after !== previous[0] || completed !== previous[1]) {
					record.rooms[roomKey] = [after, completed];
					dirty = true;
				}
			}
			// These describe actions taken, not achievement rewards or a balance.
			if (move.hintUsed) add("hintsUsed", 1);
			if (move.extraSlotUsed) add("extraSlotsAdded", 1);
			persist(t, true);
		},
		newRun() {
			const t = time();
			settle(t);
			record.rooms = emptyRooms();
			dirty = true;
			persist(t, true);
		},
		refresh() {
			// Called on acquisition only, after the previous owner has flushed.
			// Discard the stale pre-acquisition active interval; never flush stale
			// counters over the preceding writer's more recent durable record.
			lastTime = time();
			activeSinceInteraction = null;
			if (!storage) return;
			try {
				record = parse(storage.getItem(STATS_KEY));
				dirty = false;
				available = true;
				storageReadable = true;
				lastWrite = -Infinity;
			} catch {
				// A failed read cannot safely authorize overwriting another tab's
				// durable data, even if localStorage.setItem later succeeds.
				available = false;
				storageReadable = false;
			}
		},
		read() {
			const t = time();
			settle(t);
			persist(t);
			return { ...record.totals };
		},
		flush() {
			const t = time();
			settle(t);
			persist(t, true);
		},
		storageAvailable() {
			return available;
		},
	};
}

/** Completed minutes only, not a running timer or time-limit display. */
export function formatPlayTime(ms: number): string {
	if (!validDuration(ms) || ms === 0) return "0 min";
	const minutes = Math.floor(ms / 60_000);
	if (!minutes) return "<1 min";
	const hours = Math.floor(minutes / 60);
	return hours ? `${hours}h ${minutes % 60}m` : `${minutes} min`;
}
