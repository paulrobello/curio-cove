import { describe, expect, test } from "bun:test";
import type { SaveData, ThemeDefinition } from "../src/contracts";
import {
	buyHint,
	buyOverflow,
	generateLevel,
	initialState,
	tapItem,
	undo,
} from "../src/engine";
import {
	createLocalStore,
	isSaveData,
	MAX_SAVE_BYTES,
	RECOVERY_KEY,
	SAVE_KEY,
} from "../src/local-save";

export function fixture(number = 1, coins = 100): SaveData {
	const theme: ThemeDefinition = {
		id: "test",
		name: "Test",
		description: "test",
		background: "scene.webp",
		palette: {
			bg: "white",
			ui: "white",
			accent: "blue",
			text: "black",
			scene: "white",
		},
		items: Array.from({ length: 30 }, (_, i) => ({
			typeId: "test-" + i,
			label: "Item " + i,
			variants: ["a.webp", "b.webp"],
		})),
	};
	const level = generateLevel(theme, number);
	return {
		version: 1,
		levelNumber: number,
		themeId: theme.id,
		coins,
		level,
		state: initialState(level, coins),
		preferences: { appearance: "auto", musicVolume: 0.5, sfxVolume: 1 },
	};
}
export function memoryStorage() {
	const map = new Map<string, string>();
	let fail = false;
	return {
		map,
		setFail(value: boolean) {
			fail = value;
		},
		getItem: (key: string) => map.get(key) ?? null,
		setItem(key: string, value: string) {
			if (fail) throw new Error("full");
			map.set(key, value);
		},
		removeItem(key: string) {
			map.delete(key);
		},
	};
}

describe("bounded exact local save", () => {
	test("every generated mid-board snapshot, undo and booster state round trips, even at high levels", () => {
		for (const levelNo of [1, 30, 1000, 10000]) {
			let save = fixture(levelNo, 500);
			const check = () => {
				expect(isSaveData(save)).toBe(true);
				expect(JSON.stringify(save).length).toBeLessThan(MAX_SAVE_BYTES);
				expect(JSON.parse(JSON.stringify(save))).toEqual(save);
			};
			check();
			save.state = buyHint(save.level, save.state).state;
			save.coins = save.state.coins;
			check();
			save.state = buyOverflow(save.state).state;
			save.coins = save.state.coins;
			check();
			save.state = undo(save.state);
			save.coins = save.state.coins;
			check();
			for (const item of save.level.solution) {
				const result = tapItem(save.level, save.state, item);
				expect(result.accepted).toBe(true);
				save = { ...save, state: result.state, coins: result.state.coins };
				check();
			}
			expect(save.state.completed).toBe(true);
		}
	});
	test("reject malformed nested boards, history, preference and counters", () => {
		const good = fixture();
		for (const damage of [
			(s: SaveData) => {
				s.version = 2 as 1;
			},
			(s: SaveData) => {
				s.coins++;
			},
			(s: SaveData) => {
				s.level.items[0]!.blockedBy = [s.level.items[0]!.id];
			},
			(s: SaveData) => {
				s.level.quotas[0]!.target++;
			},
			(s: SaveData) => {
				s.state.remaining.push(s.state.remaining[0]!);
			},
			(s: SaveData) => {
				s.state.held.push(s.state.remaining[0]!);
			},
			(s: SaveData) => {
				s.state.active[0]!.filled++;
			},
			(s: SaveData) => {
				s.state.history = [{ ...s.state, coins: -1 }];
			},
			(s: SaveData) => {
				s.preferences.musicVolume = 2;
			},
			(s: SaveData) => {
				s.level.seed = "<script>";
			},
		]) {
			const bad = structuredClone(good);
			damage(bad);
			expect(isSaveData(bad)).toBe(false);
		}
	});
	test("local writer is exclusive and replacement preserves prior recovery", () => {
		const storage = memoryStorage();
		let writable = false;
		const store = createLocalStore(storage, () => writable);
		expect(store.save(fixture())).toBe(false);
		writable = true;
		expect(store.save(fixture())).toBe(true);
		expect(store.load()).toEqual(fixture());
		expect(store.replace(fixture(2))).toBe(true);
		expect(store.load()).toEqual(fixture(2));
		expect(JSON.parse(storage.getItem(RECOVERY_KEY)!)).toEqual(fixture());
		writable = false;
		expect(store.replace(fixture(3))).toBe(false);
		expect(store.load()).toEqual(fixture(2));
	});
	test("corrupt record protected even when first recovery write fails", () => {
		const storage = memoryStorage();
		storage.setItem(SAVE_KEY, "broken");
		const store = createLocalStore(storage, () => true);
		expect(store.load()).toBeNull();
		expect(store.status()).toBe("invalid");
		storage.setFail(true);
		expect(store.save(fixture())).toBe(false);
		expect(store.load()).toEqual(fixture());
		expect(storage.getItem(SAVE_KEY)).toBe("broken");
		storage.setFail(false);
		expect(store.save(fixture(2))).toBe(true);
		expect(storage.getItem(RECOVERY_KEY)).toBe("broken");
	});
});

export function withSurfaces(save = fixture()): SaveData {
	Object.assign(save.level, {
		surfaces: [
			{
				id: "s1",
				x: 220,
				y: 300,
				width: 180,
				depth: 100,
				height: 25,
				type: "tray",
			},
			{
				id: "s2",
				x: 620,
				y: 720,
				width: 180,
				depth: 160,
				height: 0,
				type: "mat",
				angle: 0,
			},
		],
	});
	return save;
}

test("legacy missing surfaces and richer room metadata preserve exact mid-board save", () => {
	const legacy = fixture(3);
	delete (legacy.level as unknown as Record<string, unknown>).surfaces;
	expect(isSaveData(legacy)).toBe(true);
	const decorated = withSurfaces(fixture(3));
	const first = decorated.level.solution[0];
	if (!first) throw new Error("Missing solved item");
	decorated.state = tapItem(decorated.level, decorated.state, first).state;
	decorated.coins = decorated.state.coins;
	const storage = memoryStorage();
	const store = createLocalStore(storage, () => true);
	expect(store.save(legacy)).toBe(true);
	expect(store.replace(decorated)).toBe(true);
	expect(store.load()).toEqual(decorated);
	expect(JSON.parse(storage.getItem(RECOVERY_KEY) ?? "null")).toEqual(legacy);
	expect(
		isSaveData({
			...decorated,
			state: undo(decorated.state),
			coins: undo(decorated.state).coins,
		}),
	).toBe(true);
});

test("reject malformed or unsafe surface metadata while permitting unchanged old saves", () => {
	const valid = withSurfaces();
	expect(isSaveData(valid)).toBe(true);
	const candidates: unknown[] = [
		null,
		{},
		undefined,
		"tray",
		Array.from({ length: 15 }, (_, i) => ({
			id: `s${i}`,
			x: 220,
			y: 300,
			width: 180,
			depth: 100,
			height: 25,
			type: "tray",
		})),
	];
	const good = {
		id: "s1",
		x: 220,
		y: 300,
		width: 180,
		depth: 100,
		height: 25,
		type: "tray",
	};
	for (const changed of [
		{ id: "<script>" },
		{ x: NaN },
		{ x: Infinity },
		{ x: 2 },
		{ x: 10.5 },
		{ y: 1420 },
		{ x: 950 },
		{ width: 0 },
		{ width: -1 },
		{ width: 961 },
		{ depth: -4 },
		{ height: -1 },
		{ height: 1300 },
		{ angle: 30 },
		{ angle: NaN },
		{ angle: undefined },
		{ angle: "0" },
		{ type: "untrusted" },
		{ html: "<img>" },
	])
		candidates.push([{ ...good, ...changed }]);
	candidates.push([good, good]);
	for (const surfaces of candidates) {
		const bad = fixture();
		Object.assign(bad.level, { surfaces });
		expect(isSaveData(bad)).toBe(false);
	}
});
