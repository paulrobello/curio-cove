import { describe, expect, test } from "bun:test";
import {
	ACTIVE_IDLE_MS,
	SESSION_IDLE_MS,
	STATS_KEY,
	createStats,
	formatPlayTime,
} from "../src/stats";

function fixture() {
	let t = 0,
		writes = 0;
	const data = new Map<string, string>();
	const storage = {
		getItem: (k: string) => data.get(k) ?? null,
		setItem: (k: string, v: string) => {
			data.set(k, v);
			writes++;
		},
	};
	const options = { storage, now: () => t };
	return {
		options,
		data,
		stats: createStats(options),
		advance: (ms: number) => {
			t += ms;
		},
		writes: () => writes,
	};
}

describe("device-local play stats", () => {
	test("viewing/passive startup never starts a session", () => {
		const f = fixture();
		f.advance(60_000);
		expect(f.stats.read()).toMatchObject({ playedMs: 0, sessions: 0 });
		f.stats.engage();
		f.advance(15_000);
		expect(f.stats.read()).toMatchObject({ playedMs: 15_000, sessions: 1 });
	});

	test("settles at idle cutoff instead of counting an entire gap", () => {
		const f = fixture();
		f.stats.engage();
		f.advance(ACTIVE_IDLE_MS + 30_000);
		expect(f.stats.read().playedMs).toBe(ACTIVE_IDLE_MS);
		f.advance(SESSION_IDLE_MS);
		f.stats.engage();
		f.advance(5_000);
		expect(f.stats.read()).toMatchObject({
			playedMs: ACTIVE_IDLE_MS + 5_000,
			sessions: 2,
		});
	});

	test("background and modal pauses do not accumulate until gameplay resumes", () => {
		const f = fixture();
		f.stats.engage();
		f.advance(12_000);
		f.stats.setForeground(false);
		f.advance(120_000);
		f.stats.engage(); // hidden interactions cannot count
		expect(f.stats.read().playedMs).toBe(12_000);
		f.stats.setForeground(true);
		f.advance(45_000);
		expect(f.stats.read().playedMs).toBe(12_000);
		f.stats.engage();
		f.advance(8_000);
		expect(f.stats.read()).toMatchObject({ playedMs: 20_000, sessions: 1 });
	});

	test("high-frequency movement extends active time but throttles storage writes", () => {
		const f = fixture();
		f.stats.engage();
		for (let i = 0; i < 500; i++) {
			f.advance(16);
			f.stats.engage();
		}
		expect(f.writes()).toBe(2);
		f.stats.flush();
		expect(f.stats.read()).toMatchObject({ playedMs: 8_000, sessions: 1 });
		expect(f.writes()).toBe(3);
	});

	test("sort progress includes auto-drain deltas and ignores replay after undo", () => {
		const f = fixture();
		f.stats.recordMove("room:1", { beforeSorted: 0, afterSorted: 1 });
		f.stats.recordMove("room:1", { beforeSorted: 1, afterSorted: 4 });
		// Undo isn't an accepted sorting event. Re-sorting old progress isn't new.
		f.stats.recordMove("room:1", { beforeSorted: 1, afterSorted: 3 });
		f.stats.recordMove("room:1", { beforeSorted: 3, afterSorted: 5 });
		expect(f.stats.read().itemsSorted).toBe(5);
	});

	test("counts only new progress on an imported/resumed save", () => {
		const f = fixture();
		f.stats.recordMove("room:2", { beforeSorted: 17, afterSorted: 20 });
		expect(f.stats.read().itemsSorted).toBe(3);
		f.stats.recordMove("room:2", { beforeSorted: 20, afterSorted: 21 });
		expect(f.stats.read().itemsSorted).toBe(4);
	});

	test("completion and reward are counted once per room and per run", () => {
		const f = fixture();
		const complete = {
			beforeSorted: 14,
			afterSorted: 15,
			completed: true,
			reward: 60,
		};
		f.stats.recordMove("room:1", complete);
		f.stats.recordMove("room:1", complete);
		f.stats.recordMove("room:2", {
			beforeSorted: 14,
			afterSorted: 15,
			completed: true,
			reward: 65,
		});
		expect(f.stats.read()).toMatchObject({
			itemsSorted: 2,
			roomsCompleted: 2,
			coinsEarned: 125,
		});
		f.stats.newRun();
		f.stats.recordMove("room:1", complete);
		expect(f.stats.read()).toMatchObject({
			itemsSorted: 3,
			roomsCompleted: 3,
			coinsEarned: 185,
		});
	});

	test("New Game retains lifetime counts and resets only room credits", () => {
		const f = fixture();
		f.stats.recordMove("room:1", {
			beforeSorted: 0,
			afterSorted: 2,
			hintUsed: true,
		});
		f.stats.recordMove("room:1", {
			beforeSorted: 2,
			afterSorted: 3,
			extraSlotUsed: true,
		});
		f.advance(10_000);
		f.stats.newRun();
		f.stats.recordMove("room:1", { beforeSorted: 0, afterSorted: 2 });
		expect(f.stats.read()).toMatchObject({
			itemsSorted: 5,
			hintsUsed: 1,
			extraSlotsAdded: 1,
			playedMs: 10_000,
			sessions: 1,
		});
	});

	test("separate record survives reload without bringing old time window across", () => {
		const f = fixture();
		f.stats.recordMove("room:3", { beforeSorted: 0, afterSorted: 3 });
		f.advance(20_000);
		f.stats.flush();
		f.advance(100_000);
		const restored = createStats(f.options);
		expect(restored.read()).toMatchObject({
			playedMs: 20_000,
			sessions: 1,
			itemsSorted: 3,
		});
		restored.engage();
		restored.recordMove("room:3", { beforeSorted: 1, afterSorted: 3 });
		expect(restored.read()).toMatchObject({ sessions: 2, itemsSorted: 3 });
		expect(f.data.has(STATS_KEY)).toBe(true);
		expect(f.data.has("curio-cove.save.v1")).toBe(false);
	});

	test("malformed or blocked storage never breaks play", () => {
		const broken = createStats({
			storage: {
				getItem: () => {
					throw Error("blocked");
				},
				setItem: () => {
					throw Error("blocked");
				},
			},
			now: () => 0,
		});
		broken.engage();
		broken.recordMove("room:1", { beforeSorted: 0, afterSorted: 1 });
		broken.flush();
		expect(broken.storageAvailable()).toBe(false);
		expect(broken.read()).toMatchObject({ itemsSorted: 1, sessions: 1 });
		const f = fixture();
		f.data.set(
			STATS_KEY,
			'{"version":1,"totals":{"itemsSorted":"bad","sessions":-9},"rooms":null}',
		);
		expect(createStats(f.options).read()).toMatchObject({
			itemsSorted: 0,
			sessions: 0,
		});
	});

	test("new save writer refreshes old tab's totals and current room credits", () => {
		const f = fixture();
		const secondary = createStats(f.options);
		secondary.setForeground(false);
		f.stats.recordMove("room:1", {
			beforeSorted: 0,
			afterSorted: 15,
			completed: true,
			reward: 60,
		});
		f.advance(10_000);
		f.stats.setForeground(false);
		expect(secondary.read().itemsSorted).toBe(0);
		const writes = f.writes();
		secondary.refresh();
		expect(f.writes()).toBe(writes);
		expect(secondary.read()).toMatchObject({
			playedMs: 10_000,
			sessions: 1,
			itemsSorted: 15,
			roomsCompleted: 1,
			coinsEarned: 60,
		});
		secondary.setForeground(true);
		secondary.recordMove("room:1", {
			beforeSorted: 14,
			afterSorted: 15,
			completed: true,
			reward: 60,
		});
		secondary.recordMove("room:2", { beforeSorted: 0, afterSorted: 2 });
		expect(secondary.read()).toMatchObject({
			sessions: 2,
			itemsSorted: 17,
			roomsCompleted: 1,
			coinsEarned: 60,
		});
		expect(createStats(f.options).read().itemsSorted).toBe(17);
	});

	test("failed ownership refresh cannot overwrite the prior writer's record", () => {
		const f = fixture();
		let blockReads = false;
		const secondary = createStats({
			...f.options,
			storage: {
				getItem(k) {
					if (blockReads) throw Error("unavailable");
					return f.options.storage.getItem(k);
				},
				setItem: f.options.storage.setItem,
			},
		});
		f.stats.recordMove("room:1", { beforeSorted: 0, afterSorted: 5 });
		const original = f.data.get(STATS_KEY);
		blockReads = true;
		secondary.refresh();
		secondary.recordMove("room:1", { beforeSorted: 5, afterSorted: 6 });
		secondary.flush();
		expect(secondary.storageAvailable()).toBe(false);
		expect(f.data.get(STATS_KEY)).toBe(original);
		blockReads = false;
		secondary.refresh();
		expect(secondary.read().itemsSorted).toBe(5);
	});

	test("display is relaxed and human-readable, not a live timer", () => {
		expect(formatPlayTime(0)).toBe("0 min");
		expect(formatPlayTime(10_000)).toBe("<1 min");
		expect(formatPlayTime(19 * 60_000)).toBe("19 min");
		expect(formatPlayTime(88 * 60_000)).toBe("1h 28m");
	});
});
