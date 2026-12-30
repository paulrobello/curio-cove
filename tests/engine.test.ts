import { describe, expect, test } from "bun:test";
import type {
	BoardItem,
	GameState,
	LevelDefinition,
	SceneDefinition,
	ThemeDefinition,
} from "../src/contracts";
import {
	BASE_CAPACITY,
	buyHint,
	buyOverflow,
	completionReward,
	generateLevel as generateFromCatalog,
	HINT_COST,
	hasSilhouetteOverlap,
	hintItem,
	initialState,
	isExposed,
	itemTouchesZone,
	MAX_CAPACITY,
	MAX_HISTORY,
	OVERFLOW_COST,
	tapItem,
	undo,
} from "../src/engine";
import { isSaveData } from "../src/local-save";
import { sceneById, scenes, validateScenes } from "../src/scenes";
import { SPRITE_MASKS } from "../src/sprite-masks";
import { themes } from "../src/themes";

const generateLevel = (theme: ThemeDefinition, level: number) =>
	generateFromCatalog(theme, level, []);

function theme(id: string, count = 12): ThemeDefinition {
	return {
		id,
		name: id,
		description: "Test theme",
		background: "assets/scene.webp",
		palette: {
			bg: "white",
			ui: "white",
			text: "black",
			accent: "blue",
			scene: "ivory",
		},
		items: Array.from({ length: count }, (_, i) => ({
			typeId: `${id}-type-${i}`,
			label: `Type ${i}`,
			variants: [
				`assets/${id}/${i}-a.png`,
				`assets/${id}/${i}-b.png`,
				`assets/${id}/${i}-c.png`,
			],
		})),
	};
}

function boardItem(
	id: string,
	typeId: string,
	blockedBy: string[] = [],
	layer = 1,
): BoardItem {
	return {
		id,
		typeId,
		variant: 0,
		x: 120,
		y: 120,
		size: 110,
		angle: 0,
		layer,
		blockedBy,
	};
}

function handLevel(): LevelDefinition {
	// Three initial quota types; finishing A brings D into the first slot.
	// The first D is available but A is covered by it, exercising both
	// holding capacity and the automatic drain on the newly opened category.
	return {
		seed: "test",
		themeId: "test",
		number: 1,
		width: 960,
		height: 1440,
		items: [
			boardItem("a1", "a", ["d1"], 1),
			boardItem("b1", "b", [], 2),
			boardItem("c1", "c", [], 3),
			boardItem("d1", "d", [], 4),
			boardItem("d2", "d", [], 5),
		],
		quotas: [
			{ id: "q1", typeId: "a", target: 1 },
			{ id: "q2", typeId: "b", target: 1 },
			{ id: "q3", typeId: "c", target: 1 },
			{ id: "q4", typeId: "d", target: 2 },
		],
		solution: ["d1", "a1", "b1", "c1", "d2"],
	};
}

function tap(level: LevelDefinition, state: GameState, id: string): GameState {
	const result = tapItem(level, state, id);
	if (!result.accepted) throw new Error(`Tap ${id} rejected: ${result.reason}`);
	return result.state;
}

describe("sprite silhouette blocking", () => {
	test("separate narrow parallel sprites do not block one another; rotated intersecting sprites do", () => {
		const stripe = Array.from({ length: 16 }, () => 0x0180);
		const lower = {
			...boardItem("lower", "pencil"),
			x: 200,
			y: 200,
			size: 160,
		};
		const upper = {
			...boardItem("upper", "pencil"),
			x: 230,
			y: 200,
			size: 160,
		};
		expect(hasSilhouetteOverlap(lower, stripe, upper, stripe)).toBe(false);
		expect(
			hasSilhouetteOverlap(lower, stripe, { ...upper, angle: 90 }, stripe),
		).toBe(true);
		expect(
			hasSilhouetteOverlap(lower, stripe, { ...upper, x: 500 }, stripe),
		).toBe(false);
		expect(
			hasSilhouetteOverlap(lower, stripe, { ...upper, x: 200 }, stripe),
		).toBe(true);
	});
	test("transparent holes are not treated as opaque", () => {
		const center = Array.from({ length: 16 }, (_, i) =>
			i >= 5 && i < 11 ? 0x07e0 : 0,
		);
		const frame = Array.from({ length: 16 }, (_, i) =>
			i < 3 || i >= 13 ? 0xffff : 0xe007,
		);
		const both = { ...boardItem("lower", "ring"), x: 200, y: 200, size: 160 };
		expect(hasSilhouetteOverlap(both, center, both, frame)).toBe(false);
		expect(hasSilhouetteOverlap(both, center, both, center)).toBe(true);
	});
	test("all real art packs use silhouette blockers and retain their witness", () => {
		let blocked = 0;
		for (const theme of themes) {
			for (const type of theme.items) {
				for (const path of type.variants)
					expect(SPRITE_MASKS[path]?.length).toBe(16);
			}
			const masksByType = new Map(
				theme.items.map((type) => [
					type.typeId,
					type.variants.map((path) => SPRITE_MASKS[path]),
				]),
			);
			for (const n of [1, 9, 55, 1000]) {
				const level = generateLevel(theme, n);
				const byId = new Map(level.items.map((item) => [item.id, item]));
				for (const item of level.items) {
					for (const id of item.blockedBy) {
						const upper = byId.get(id);
						const lowerMask = masksByType.get(item.typeId)?.[item.variant];
						const upperMask =
							upper && masksByType.get(upper.typeId)?.[upper.variant];
						if (
							!upper ||
							!lowerMask ||
							!upperMask ||
							!hasSilhouetteOverlap(item, lowerMask, upper, upperMask)
						)
							throw new Error(`Non-silhouette blocker in ${level.seed}`);
						blocked++;
					}
				}
				let state = initialState(level, 0);
				for (const id of level.solution) {
					const result = tapItem(level, state, id);
					if (!result.accepted || result.state.capacity !== BASE_CAPACITY)
						throw new Error(`Witness failed in ${level.seed}`);
					state = result.state;
				}
				expect(state.completed).toBe(true);
			}
		}
		expect(blocked).toBeGreaterThan(0);
	});
});

describe("engine interactions", () => {
	test("covering object must go into holding; quota rotation auto-drains it", () => {
		const level = handLevel();
		const initial = initialState(level, 100);
		expect(isExposed(level, initial, "a1")).toBe(false);
		const rejected = tapItem(level, initial, "a1");
		expect(rejected.accepted).toBe(false);
		expect(rejected.state).toBe(initial);

		const held = tap(level, initial, "d1");
		expect(held.held).toEqual(["d1"]);
		expect(held.sorted).toBe(0);
		expect(held.remaining).not.toContain("d1");
		expect(isExposed(level, held, "a1")).toBe(true);
		expect(initial.held).toEqual([]);
		expect(initial.remaining).toContain("d1");

		const rotate = tapItem(level, held, "a1");
		expect(rotate.accepted).toBe(true);
		expect(rotate.sound).toBe("basket");
		expect(rotate.state.held).toEqual([]);
		expect(rotate.state.sorted).toBe(2);
		expect(rotate.state.active[0]).toEqual({
			id: "q4",
			typeId: "d",
			target: 2,
			filled: 1,
		});
		expect(rotate.state.nextQuota).toBe(4);

		const restored = undo(rotate.state);
		expect(restored).toEqual(held);
		const end = tap(
			level,
			tap(level, tap(level, rotate.state, "d2"), "b1"),
			"c1",
		);
		expect(end.completed).toBe(true);
		expect(end.coins).toBe(100 + completionReward(1));
		expect(end.active).toEqual([]);
		expect(end.held).toEqual([]);
		expect(end.remaining).toEqual([]);
		expect(end.sorted).toBe(5);
		expect(tapItem(level, end, "c1").state).toBe(end);
		const beforeEnd = undo(end);
		expect(beforeEnd.completed).toBe(false);
		expect(beforeEnd.coins).toBe(100);
		expect(tap(level, beforeEnd, "c1").coins).toBe(end.coins);
	});

	test("completion can rotate and drain several quotas in the same tap", () => {
		const level: LevelDefinition = {
			...handLevel(),
			items: [
				boardItem("a", "a"),
				boardItem("b", "b"),
				boardItem("c", "c"),
				boardItem("d", "d"),
				boardItem("e", "e"),
				boardItem("f", "f"),
			],
			quotas: ["a", "b", "c", "d", "e", "f"].map((typeId, i) => ({
				id: `q${i}`,
				typeId,
				target: 1,
			})),
			solution: ["d", "e", "f", "a", "b", "c"],
		};
		let state = initialState(level, 0);
		for (const id of ["d", "e", "f"]) state = tap(level, state, id);
		expect(state.held).toEqual(["d", "e", "f"]);
		state = tap(level, state, "a");
		expect(state.sorted).toBe(4);
		expect(state.held).toEqual([]);
		expect(state.active.map((q) => q.typeId)).toEqual(["b", "c"]);
		expect(state.nextQuota).toBe(level.quotas.length);
	});

	test("full holding tray rejects without consuming an item; direct sort still works", () => {
		const level: LevelDefinition = {
			...handLevel(),
			items: [
				boardItem("a", "a"),
				boardItem("b", "b"),
				boardItem("c", "c"),
				...Array.from({ length: 6 }, (_, i) => boardItem(`d${i}`, "d")),
			],
			quotas: [
				{ id: "q1", typeId: "a", target: 1 },
				{ id: "q2", typeId: "b", target: 1 },
				{ id: "q3", typeId: "c", target: 1 },
				{ id: "q4", typeId: "d", target: 6 },
			],
			solution: ["d0", "d1", "d2", "d3", "d4", "a", "d5", "b", "c"],
		};
		let state = initialState(level, 100);
		for (let i = 0; i < BASE_CAPACITY; i++) state = tap(level, state, `d${i}`);
		const snapshot = JSON.stringify(state);
		const rejected = tapItem(level, state, "d5");
		expect(rejected.accepted).toBe(false);
		expect(rejected.state).toBe(state);
		expect(JSON.stringify(state)).toBe(snapshot);
		expect(hintItem(level, state)).toBe("a");
		const after = tap(level, state, "a");
		expect(after.held).toEqual([]);
		expect(after.sorted).toBe(6);
	});

	test("hints, optional capacity purchase, rejection, and undo never mutate previous states", () => {
		const level = handLevel();
		const empty = initialState(level, 0);
		expect(buyHint(level, empty).state).toBe(empty);
		expect(buyOverflow(empty).state).toBe(empty);

		const start = initialState(level, 100);
		const hinted = buyHint(level, start);
		expect(hinted.accepted).toBe(true);
		expect(hinted.state.hint).toBe("b1");
		expect(hinted.state.coins).toBe(100 - HINT_COST);
		expect(buyHint(level, hinted.state).state).toBe(hinted.state);
		expect(undo(hinted.state)).toEqual(start);

		const bought = buyOverflow(start);
		expect(bought.accepted).toBe(true);
		expect(bought.state.capacity).toBe(BASE_CAPACITY + 1);
		expect(bought.state.coins).toBe(100 - OVERFLOW_COST);
		expect(undo(bought.state)).toEqual(start);

		let state = start;
		while (state.capacity < MAX_CAPACITY) state = buyOverflow(state).state;
		expect(buyOverflow(state).state).toBe(state);
		expect(start.capacity).toBe(BASE_CAPACITY);
	});

	test("a blocked board offers free undo rather than charging for an unsafe hint", () => {
		const level: LevelDefinition = {
			...handLevel(),
			items: [
				boardItem("a", "a", ["d6"]),
				boardItem("b", "b", ["d6"]),
				boardItem("c", "c", ["d6"]),
				...Array.from({ length: 6 }, (_, i) => boardItem(`d${i + 1}`, "d")),
			],
			quotas: [
				{ id: "q1", typeId: "a", target: 1 },
				{ id: "q2", typeId: "b", target: 1 },
				{ id: "q3", typeId: "c", target: 1 },
				{ id: "q4", typeId: "d", target: 6 },
			],
			solution: ["d6", "a", "d1", "d2", "d3", "d4", "d5", "b", "c"],
		};
		let state = initialState(level, 100);
		for (const id of ["d1", "d2", "d3", "d4", "d5"])
			state = tap(level, state, id);
		expect(hintItem(level, state)).toBeNull();
		const result = buyHint(level, state);
		expect(result.accepted).toBe(false);
		expect(result.state).toBe(state);
		expect(undo(state).held.length).toBe(4);
	});

	test("duplicate active categories use a deterministic basket order", () => {
		const level: LevelDefinition = {
			...handLevel(),
			items: [boardItem("a1", "a"), boardItem("a2", "a"), boardItem("a3", "a")],
			quotas: [
				{ id: "q1", typeId: "a", target: 1 },
				{ id: "q2", typeId: "a", target: 1 },
				{ id: "q3", typeId: "a", target: 1 },
			],
			solution: ["a1", "a2", "a3"],
		};
		const state = tap(level, initialState(level, 0), "a2");
		expect(state.active.map((q) => q.id)).toEqual(["q2", "q3"]);
		expect(state.sorted).toBe(1);
		expect(tap(level, tap(level, state, "a3"), "a1").completed).toBe(true);
	});

	test("save serialization round-trips mid-board; bounded free undo and restart", () => {
		const level = generateLevel(theme("test"), 42);
		let state = initialState(level, 100);
		for (const id of level.solution.slice(0, 28)) state = tap(level, state, id);
		expect(state.history.length).toBe(MAX_HISTORY);
		const saved = JSON.parse(JSON.stringify({ level, state })) as {
			level: LevelDefinition;
			state: GameState;
		};
		expect(saved.level).toEqual(level);
		expect(saved.state).toEqual(state);
		const next = level.solution[28];
		if (!next) throw new Error("Missing witness step.");
		expect(tapItem(saved.level, saved.state, next)).toEqual(
			tapItem(level, state, next),
		);
		for (let i = 0; i < MAX_HISTORY + 2; i++) state = undo(state);
		expect(state.history).toEqual([]);
		expect(undo(state)).toBe(state);
		expect(state.sorted + state.held.length + state.remaining.length).toBe(
			level.items.length,
		);
		expect(initialState(level, state.coins)).toEqual(
			initialState(saved.level, state.coins),
		);
	});
});

describe("procedural construction", () => {
	test("same seed and type catalog produces same board, even reordered; another seed varies", () => {
		const t = theme("coast");
		const original = generateLevel(t, 123);
		expect(generateLevel(t, 123)).toEqual(original);
		expect(generateLevel({ ...t, items: [...t.items].reverse() }, 123)).toEqual(
			original,
		);
		expect(generateLevel(t, 124)).not.toEqual(original);
		expect(generateLevel(theme("modern"), 123)).not.toEqual(original);
		expect(() => generateLevel(t, 0)).toThrow(RangeError);
		expect(() => generateLevel(t, NaN)).toThrow(RangeError);
		expect(() => generateLevel({ ...t, items: [] }, 1)).toThrow();
	});

	test("single-category and two-category themes also remain solvable", () => {
		for (const count of [1, 2]) {
			const l = generateLevel(theme("small", count), 500);
			let state = initialState(l, 0);
			for (const id of l.solution) state = tap(l, state, id);
			expect(state.completed).toBe(true);
		}
	});

	test("generated pile surfaces contain sprites, remain on-board, and form meaningful layers", () => {
		for (const t of themes) {
			for (const n of [1, 8, 100]) {
				const level = generateLevel(t, n);
				const surfaces = level.surfaces ?? [];
				expect(surfaces.length).toBeGreaterThanOrEqual(3);
				expect(surfaces.length).toBeLessThanOrEqual(14);
				expect(
					surfaces.filter(
						(surface) => surface.type !== "mat" && surface.height >= 30,
					).length,
				).toBeGreaterThanOrEqual(2);
				if (n === 1) expect(surfaces.length).toBeLessThanOrEqual(6);
				expect(level.items.some((item) => item.blockedBy.length > 0)).toBe(
					true,
				);
				for (const surface of surfaces) {
					expect(surface.x - surface.width / 2).toBeGreaterThanOrEqual(0);
					expect(surface.y - surface.depth / 2).toBeGreaterThanOrEqual(0);
					expect(surface.x + surface.width / 2).toBeLessThanOrEqual(
						level.width,
					);
					expect(
						surface.y + surface.depth / 2 + surface.height,
					).toBeLessThanOrEqual(level.height);
					expect(
						level.items.some(
							(item) =>
								Math.abs(item.x - surface.x) <= surface.width / 2 &&
								Math.abs(item.y - surface.y) <= surface.depth / 2,
						),
					).toBe(true);
				}
				for (const item of level.items) {
					const r = item.size * Math.SQRT1_2;
					expect(Math.abs(item.angle)).toBeLessThanOrEqual(38);
					if (
						[
							"bottle",
							"cup",
							"mug",
							"teapot",
							"perfume",
							"succulent",
							"watering-can",
							"glue",
							"mister",
							"sunscreen",
							"candle",
							"robot",
							"teddy",
							"rubber-duck",
							"cupcake",
							"timer",
							"drum",
						].includes(item.typeId)
					)
						expect(Math.abs(item.angle)).toBeLessThanOrEqual(12);
					expect(
						surfaces.some(
							(surface) =>
								Math.abs(item.x - surface.x) + r <= surface.width / 2 &&
								Math.abs(item.y - surface.y) + r <= surface.depth / 2,
						),
					).toBe(true);
				}
			}
		}
	});
	test("room envelopes variety progresses without shrinking sprites or losing solvability", () => {
		const t = theme("room-envelopes");
		const first = generateLevel(t, 1);
		const second = generateLevel(t, 2);
		expect(first.width).toBe(960);
		expect(first.height).toBe(1440);
		expect(second.width).toBe(1440);
		expect(second.height).toBe(1440);
		expect(generateLevel(t, 2)).toEqual(second);
		// At a 390x450 phone viewport, the normal readable scale of width / 960
		// makes both axes scroll rather than shrinking objects to fit the board.
		const readableScale = 390 / 960;
		expect(second.width * readableScale).toBeGreaterThan(390);
		expect(second.height * readableScale).toBeGreaterThan(450);
		const shapes = new Set<string>();
		for (let i = 4; i <= 80; i++) {
			const level = generateLevel(t, i);
			shapes.add(`${level.width}x${level.height}`);
			expect(
				level.items.every((item) => item.size >= 70 && item.size <= 184),
			).toBe(true);
		}
		expect(shapes.size).toBeGreaterThanOrEqual(8);
	});

	test("1,280 boards across five themes complete via their witness, including level 100,000", () => {
		let heldBoards = 0;
		let blockedBoards = 0;
		const signatures = new Set<string>();
		const themes = [
			theme("classroom", 10),
			{
				...theme("craft", 9),
				playArea: { x: 0.1, y: 0.25, width: 0.8, height: 0.7 },
			},
			theme("bakery", 8),
			theme("antique", 12),
			{
				...theme("pool", 8),
				playArea: { x: 0.06, y: 0.16, width: 0.88, height: 0.78 },
			},
		];
		const levels = [
			...Array.from({ length: 250 }, (_, i) => i + 1),
			500,
			1000,
			2000,
			10000,
			50000,
			100000,
		];
		for (const t of themes) {
			for (const n of levels) {
				const level = generateLevel(t, n);
				const byId = new Map(level.items.map((item) => [item.id, item]));
				const index = new Map(level.solution.map((id, i) => [id, i]));
				if (
					byId.size !== level.items.length ||
					level.solution.length !== level.items.length ||
					index.size !== level.items.length
				) {
					throw new Error(`Invalid item ids: ${level.seed}`);
				}
				if (
					level.quotas.reduce((sum, q) => sum + q.target, 0) !==
					level.items.length
				) {
					throw new Error(`Quotas don't cover items: ${level.seed}`);
				}
				if (level.items.some((item) => item.blockedBy.length > 0))
					blockedBoards++;
				for (const item of level.items) {
					if (
						!t.items.some(
							(type) =>
								type.typeId === item.typeId &&
								item.variant < type.variants.length,
						)
					) {
						throw new Error(`Invalid sprite: ${level.seed} ${item.id}`);
					}
					const half = item.size * Math.SQRT1_2;
					const area = t.playArea ?? {
						x: 0.04,
						y: 0.2,
						width: 0.92,
						height: 0.76,
					};
					if (
						item.x - half < area.x * level.width ||
						item.y - half < area.y * level.height ||
						item.x + half > (area.x + area.width) * level.width ||
						item.y + half > (area.y + area.height) * level.height
					) {
						throw new Error(`Out of bounds: ${level.seed} ${item.id}`);
					}
					for (const id of item.blockedBy) {
						const blocker = byId.get(id);
						const blockerIndex = index.get(id);
						const itemIndex = index.get(item.id);
						if (
							!blocker ||
							blockerIndex === undefined ||
							itemIndex === undefined ||
							blocker.layer <= item.layer ||
							blockerIndex >= itemIndex
						) {
							throw new Error(
								`Invalid blocking relationship: ${level.seed} ${item.id}`,
							);
						}
						if (
							Math.hypot(item.x - blocker.x, item.y - blocker.y) >=
							(item.size + blocker.size) * 0.42
						) {
							throw new Error(
								`Non-geometric blocker: ${level.seed} ${item.id}`,
							);
						}
					}
				}
				signatures.add(
					level.items
						.map((item) => `${item.typeId}:${item.x},${item.y}`)
						.join(";"),
				);

				let state = initialState(level, 0);
				let usedHolding = false;
				for (const id of level.solution) {
					if (!isExposed(level, state, id))
						throw new Error(`Witness blocked: ${level.seed} ${id}`);
					const result = tapItem(level, state, id);
					if (!result.accepted)
						throw new Error(
							`Witness rejected: ${level.seed} ${id}: ${result.reason}`,
						);
					state = result.state;
					if (
						state.held.length > BASE_CAPACITY ||
						state.capacity !== BASE_CAPACITY
					) {
						throw new Error(`Witness needed booster: ${level.seed}`);
					}
					if (state.held.length > 0) usedHolding = true;
					if (
						state.sorted + state.held.length + state.remaining.length !==
						level.items.length
					) {
						throw new Error(`Item accounting failed: ${level.seed}`);
					}
					if (
						state.active.length > 3 ||
						state.active.some((q) => q.filled >= q.target || q.filled < 0)
					) {
						throw new Error(`Invalid active quota: ${level.seed}`);
					}
					if (state.history.length > MAX_HISTORY)
						throw new Error(`History not capped: ${level.seed}`);
				}
				if (usedHolding) heldBoards++;
				if (
					!state.completed ||
					state.sorted !== level.items.length ||
					state.remaining.length ||
					state.held.length ||
					state.coins !== completionReward(n)
				) {
					throw new Error(`Witness failed to complete: ${level.seed}`);
				}
			}
		}
		expect(heldBoards).toBeGreaterThan(950);
		expect(blockedBoards).toBeGreaterThan(1200);
		expect(signatures.size).toBe(1280);
	}, 35_000);

	test("every suggested move retains a certified path through 160 varied boards", () => {
		for (const t of [theme("easy", 8), theme("advanced", 12)]) {
			for (let i = 1; i <= 80; i++) {
				const level = generateLevel(t, i < 20 ? i : i * 100);
				let state = initialState(level, 0);
				for (let step = 0; step < level.items.length; step++) {
					const id = hintItem(level, state);
					if (id === null)
						throw new Error(`Certified hint path stopped: ${level.seed}`);
					state = tap(level, state, id);
				}
				if (!state.completed || state.capacity !== BASE_CAPACITY) {
					throw new Error(`Hint path did not complete: ${level.seed}`);
				}
			}
		}
	}, 40_000);
});

function verifySceneBoard(
	level: LevelDefinition,
	scene: SceneDefinition,
	theme?: ThemeDefinition,
): void {
	expect(level.seed.startsWith("cc11:")).toBe(true);
	expect(level.sceneId).toBe(scene.id);
	expect(level.surfaces).toBeUndefined();
	expect(
		Math.abs(level.width / level.height - scene.width / scene.height),
	).toBeLessThan(0.003);
	expect(Math.min(level.width, level.height)).toBeGreaterThanOrEqual(960);
	expect(Math.max(level.width, level.height)).toBeLessThanOrEqual(16384);
	for (const item of level.items) {
		const path = theme?.items.find((type) => type.typeId === item.typeId)
			?.variants[item.variant];
		const rows = path ? SPRITE_MASKS[path] : undefined;
		expect(item.size).toBeGreaterThanOrEqual(80);
		if (!scene.zones.some((zone) => itemTouchesZone(level, item, zone, rows)))
			throw new Error(`Item outside declared zones: ${level.seed} ${item.id}`);
	}
	if (level.number === 1) expect(level.items.length).toBe(80);

	let state = initialState(level, 0);
	for (const id of level.solution) {
		const move = tapItem(level, state, id);
		if (!move.accepted || move.state.capacity !== BASE_CAPACITY)
			throw new Error(`Scene witness failed: ${level.seed}`);
		state = move.state;
	}
	expect(state.completed).toBe(true);
}

describe("natural room distribution", () => {
	test("items fill whole surfaces instead of tiny clumps, with repeated categories spread apart", () => {
		for (const number of [1, 2, 15, 1000, 100000]) {
			let crowded = 0,
				matchingNeighbors = 0,
				count = 0;
			let totalNearest = 0,
				totalNearestMatch = 0,
				partiallyBlocked = 0;
			let identicalNeighbors = 0;
			let categories = 0,
				categoryZones = 0;
			for (const theme of themes) {
				const board = generateFromCatalog(theme, number);
				// Measure spatial spread independent of authored surface count:
				// one continuous floor should not be penalized for losing
				// artificial rectangular zone boundaries.
				const zoneFor = (item: BoardItem) =>
					Math.floor((item.x / board.width) * 4) +
					":" +
					Math.floor((item.y / board.height) * 4);
				for (const typeId of new Set(board.items.map((item) => item.typeId))) {
					categoryZones += new Set(
						board.items.filter((item) => item.typeId === typeId).map(zoneFor),
					).size;
					categories++;
				}
				for (const item of board.items) {
					const nearest = (matches: (other: BoardItem) => boolean) =>
						Math.min(
							...board.items
								.filter((other) => item !== other && matches(other))
								.map(
									(other) =>
										Math.hypot(item.x - other.x, item.y - other.y) /
										((item.size + other.size) / 2),
								),
						);
					const neighborDistance = nearest(() => true);
					const matchDistance = nearest(
						(other) => other.typeId === item.typeId,
					);
					crowded += Number(neighborDistance < 0.75);
					matchingNeighbors += Number(matchDistance < 1.5);
					identicalNeighbors += Number(
						nearest(
							(other) =>
								other.typeId === item.typeId && other.variant === item.variant,
						) < 2.0,
					);
					partiallyBlocked += Number(item.blockedBy.length > 0);
					totalNearest += neighborDistance;
					totalNearestMatch += matchDistance;
					count++;
				}
			}
			// Clutter is intentionally denser. Big objects may have a small
			// center-to-center ratio while still showing most of both shapes.
			// Keep a meaningful spread of matching types and variants.
			expect(crowded / count).toBeLessThan(0.95);
			expect(totalNearest / count).toBeGreaterThan(0.51);
			expect(matchingNeighbors / count).toBeLessThan(0.23);
			expect(totalNearestMatch / count).toBeGreaterThan(2.6);
			expect(identicalNeighbors / count).toBeLessThan(0.16);
			expect(categoryZones / categories).toBeGreaterThan(3.3);
			expect(partiallyBlocked / count).toBeGreaterThan(0.54);
			expect(partiallyBlocked / count).toBeLessThan(0.73);
		}
	}, 40_000);
	test("continuous furniture-free floor never introduces the old horizontal strip seams", () => {
		for (const theme of themes.filter((t) =>
			["antique", "garden-shop", "kitchen"].includes(t.id),
		)) {
			for (const number of [1, 2, 3, 4, 5, 8, 15, 100, 1000, 100000]) {
				const board = generateFromCatalog(theme, number);
				const floor = sceneById(board.sceneId)!.zones.find(
					(z) => z.kind === "floor",
				)!;
				const rows = Array<boolean>(240).fill(false);
				for (const item of board.items) {
					const path = theme.items.find((t) => t.typeId === item.typeId)!
						.variants[item.variant]!;
					const mask = SPRITE_MASKS[path]!;
					if (!itemTouchesZone(board, item, floor, mask)) continue;
					const radians = (item.angle * Math.PI) / 180;
					const cos = Math.cos(radians),
						sin = Math.sin(radians);
					const half = item.size / 32;
					const projectedHalf = half * (Math.abs(sin) + Math.abs(cos));
					// Measure the rotated opaque mask projection, not the
					// transparent square. Empty lanes are never forced by
					// rectangular placement boundaries across this floor.
					for (let y = 0; y < 16; y++)
						for (let x = 0; x < 16; x++) {
							if (!((mask[y] ?? 0) & (0x8000 >>> x))) continue;
							const center =
								item.y +
								((x + 0.5) / 16 - 0.5) * item.size * sin +
								((y + 0.5) / 16 - 0.5) * item.size * cos;
							const min = Math.max(
								0,
								Math.floor(((center - projectedHalf) / board.height) * 240),
							);
							const max = Math.min(
								239,
								Math.ceil(((center + projectedHalf) / board.height) * 240),
							);
							for (let row = min; row <= max; row++) rows[row] = true;
						}
				}
				let gap = 0,
					longest = 0;
				for (
					let row = rows.indexOf(true);
					row <= rows.lastIndexOf(true);
					row++
				) {
					gap = rows[row] ? 0 : gap + 1;
					longest = Math.max(longest, gap);
				}
				expect(rows.includes(true)).toBe(true);
				expect(longest / rows.length).toBeLessThan(0.025);
			}
		}
	}, 40_000);

	test("larger rooms progress in difficulty and can never activate duplicate category buckets", () => {
		for (const theme of themes) {
			for (const number of [1, 2, 15, 1000, 100000]) {
				const board = generateFromCatalog(theme, number);
				expect(board.items.length).toBeGreaterThanOrEqual(
					number === 1 ? 80 : number <= 2 ? 82 : number <= 15 ? 86 : 96,
				);
				expect(board.items.length).toBeLessThanOrEqual(100);
				expect(board.quotas.length).toBeGreaterThanOrEqual(16);
				expect(board.quotas.every((q) => q.target >= 4 && q.target <= 5)).toBe(
					true,
				);
				const categoryCount = new Set(board.quotas.map((q) => q.typeId)).size;
				expect(categoryCount).toBeGreaterThanOrEqual(
					Math.min(12, theme.items.length),
				);
				expect(categoryCount).toBeLessThanOrEqual(
					Math.min(15, theme.items.length),
				);
				expect(board.quotas.length).toBeGreaterThan(categoryCount);
				const verifyUnique = (state: GameState) => {
					expect(new Set(state.active.map((q) => q.typeId)).size).toBe(
						state.active.length,
					);
				};
				for (const alternate of [false, true]) {
					let state = initialState(board, 30);
					verifyUnique(state);
					for (let step = 0; step < board.items.length; step++) {
						const id = alternate
							? state.remaining
									.filter((id) => {
										const item = board.items.find((i) => i.id === id)!;
										return (
											isExposed(board, state, id) &&
											(state.held.length < state.capacity ||
												state.active.some((q) => q.typeId === item.typeId))
										);
									})
									.at(-1)
							: board.solution[step];
						if (!id) break;
						const move = tapItem(board, state, id);
						expect(move.accepted).toBe(true);
						state = move.state;
						verifyUnique(state);
						if (step % 9 === 0) {
							const save = {
								version: 1,
								levelNumber: number,
								themeId: theme.id,
								coins: state.coins,
								level: board,
								state,
								preferences: {
									appearance: "auto",
									musicVolume: 0,
									sfxVolume: 0,
								},
							};
							expect(isSaveData(save)).toBe(true);
							const prior = undo(state);
							verifyUnique(prior);
							const redo = tapItem(board, prior, id);
							expect(redo.accepted).toBe(true);
							expect(redo.state).toEqual(state);
						}
					}
					if (!alternate) expect(state.completed).toBe(true);
				}
			}
		}
	}, 40_000);
	test("repeated requests wait behind active categories, even when one basket is ignored and held items cascade", () => {
		const order = ["a", "b", "c", "a", "d", "a", "c"];
		const quotas = order.map((typeId, i) => ({
			id: `q${i + 1}`,
			typeId,
			target: 4,
		}));
		const items = quotas.flatMap((q) =>
			Array.from({ length: 4 }, (_, i) => boardItem(`${q.id}-${i}`, q.typeId)),
		);
		const level: LevelDefinition = {
			...handLevel(),
			seed: "cc9:serial:1",
			items,
			quotas,
			solution: items.map((i) => i.id),
		};
		let state = initialState(level, 77);
		const save = () => ({
			version: 1 as const,
			levelNumber: level.number,
			themeId: level.themeId,
			coins: state.coins,
			level,
			state,
			preferences: {
				appearance: "auto" as const,
				musicVolume: 0,
				sfxVolume: 0,
			},
		});
		const take = (typeId: string, n: number) => {
			for (let i = 0; i < n; i++) {
				const it = level.items.find(
					(x) => x.typeId === typeId && state.remaining.includes(x.id),
				);
				if (!it) throw Error("Missing test item");
				const prior = state;
				const result = tapItem(level, state, it.id);
				expect(result.accepted).toBe(true);
				state = result.state;
				expect(new Set(state.active.map((q) => q.typeId)).size).toBe(
					state.active.length,
				);
				expect(isSaveData(save())).toBe(true);
				expect(undo(state)).toEqual({
					...prior,
					history: prior.history.slice(-(MAX_HISTORY - 1)),
				});
				const restored: unknown = JSON.parse(JSON.stringify(save()));
				if (!isSaveData(restored)) throw Error("Save rejected");
				state = restored.state;
			}
		};
		const tampered = structuredClone(save());
		tampered.state.pendingQuotas?.push("q4");
		expect(isSaveData(tampered)).toBe(false);
		const outOfOrder = structuredClone(save());
		outOfOrder.state.pendingQuotas?.reverse();
		expect(isSaveData(outOfOrder)).toBe(false);

		take("d", 4); // Park four items for the next distinct request.
		expect(state.held.length).toBe(4);
		take("b", 4); // q4 is another A; skip it and open D, which cascades.
		expect(state.held).toEqual([]);
		expect(state.active.map((q) => q.id)).toEqual(["q1", "q3"]);
		expect(state.pendingQuotas).toEqual(["q4", "q6", "q7"]);
		take("c", 8); // C can rotate into its own request while A is still open.
		expect(state.active.map((q) => q.id)).toEqual(["q1"]);
		expect(state.pendingQuotas).toEqual(["q4", "q6"]);
		take("a", 12);
		expect(state.completed).toBe(true);
		expect(state.pendingQuotas).toEqual([]);
		expect(state.coins).toBe(77 + completionReward(1));
	});
	test("real category assortments rotate by seed, not merely colour variants", () => {
		for (const t of themes) {
			const encountered = new Set<string>(),
				signatures = new Set<string>();
			for (let n = 1; n <= 24; n++) {
				const room = generateFromCatalog(t, n);
				const types = new Set(room.items.map((i) => i.typeId));
				expect(types.size).toBeGreaterThanOrEqual(14);
				expect(room.items.length).toBeGreaterThanOrEqual(80);
				for (const type of types) encountered.add(type);
				signatures.add([...types].sort().join(","));
			}
			expect(encountered.size).toBe(t.items.length);
			if (t.items.length > 14) expect(signatures.size).toBeGreaterThan(1);
		}
	}, 90_000);
	test("opening search has 80 objects, varied quotas and cross-category layers", () => {
		for (const theme of themes) {
			const board = generateFromCatalog(theme, 1);
			const starting = new Set(board.quotas.slice(0, 3).map((q) => q.typeId));
			const byId = new Map(board.items.map((i) => [i.id, i]));
			const gated = new Set(
				board.items
					.filter(
						(i) =>
							starting.has(i.typeId) &&
							i.blockedBy.some((id) => !starting.has(byId.get(id)!.typeId)),
					)
					.map((i) => i.typeId),
			);
			expect(board.items.length).toBe(80);
			expect(new Set(board.quotas.map((q) => q.target)).size).toBeGreaterThan(
				1,
			);
			expect(gated.size).toBe(3);
			const sizes = board.items.map((i) => i.size).sort((a, b) => a - b);
			expect(sizes.at(-1)! / sizes[0]!).toBeGreaterThan(2.25);
			expect(sizes[60]! / sizes[20]!).toBeGreaterThan(1.35);
			expect(
				board.items.filter((i) => i.blockedBy.length > 1).length,
			).toBeGreaterThan(1);
		}
	});
	test("available patterns cycle fairly instead of repeating accidentally", () => {
		for (const theme of themes) {
			for (const number of [1, 2, 15, 1000]) {
				const board = generateFromCatalog(theme, number);
				for (const type of theme.items) {
					const tally = type.variants.map(
						(_, index) =>
							board.items.filter(
								(item) => item.typeId === type.typeId && item.variant === index,
							).length,
					);
					expect(Math.max(...tally) - Math.min(...tally)).toBeLessThanOrEqual(
						1,
					);
				}
			}
		}
	}, 40_000);
});

describe("illustrated room scenes", () => {
	const t = theme("room-scene-fixture");
	const scene: SceneDefinition = {
		id: "wide-room",
		themeId: t.id,
		path: "assets/scenes/wide-room.webp",
		width: 1536,
		height: 1024,
		zones: [
			{ id: "table", kind: "desk", x: 0.08, y: 0.4, width: 0.4, height: 0.22 },
			{
				id: "shelf",
				kind: "shelf",
				x: 0.53,
				y: 0.28,
				width: 0.39,
				height: 0.16,
			},
			{
				id: "floor",
				kind: "floor",
				x: 0.12,
				y: 0.7,
				width: 0.76,
				height: 0.26,
			},
			{
				id: "tiny",
				kind: "counter",
				x: 0.01,
				y: 0.01,
				width: 0.005,
				height: 0.005,
			},
		],
	};
	const portrait = { ...scene, id: "portrait-room", width: 1024, height: 1536 };
	test("wide and portrait scenes use native aspect, legal zones, deterministic witnesses, and preserve early readable objects", () => {
		for (const entry of [scene, portrait]) {
			for (const number of [1, 2, 12, 100, 10000]) {
				const board = generateFromCatalog(t, number, [entry]);
				verifySceneBoard(board, entry);
				expect(generateFromCatalog(t, number, [entry])).toEqual(board);
				const validZones = entry.zones.slice(0, 3);
				expect(
					validZones.every((zone) =>
						board.items.some(
							(item) =>
								item.x >= zone.x * board.width &&
								item.x <= (zone.x + zone.width) * board.width &&
								item.y >= zone.y * board.height &&
								item.y <= (zone.y + zone.height) * board.height,
						),
					),
				).toBe(true);
			}
		}
	});
	test("shallow tabletop contact allows naturally upright sprites and fills all three desks plus floor", () => {
		const classroom = themes.find((t) => t.id === "classroom");
		if (!classroom) throw new Error("Missing classroom theme.");
		const tableScene: SceneDefinition = {
			id: "classroom-contact-fixture",
			themeId: classroom.id,
			path: "assets/scenes/classroom.webp",
			width: 1086,
			height: 1448,
			zones: [
				{
					id: "desk1",
					x: 0.08,
					y: 0.42,
					width: 0.36,
					height: 0.037,
					kind: "desk",
					contact: true,
				},
				{
					id: "desk2",
					x: 0.56,
					y: 0.42,
					width: 0.35,
					height: 0.052,
					kind: "desk",
					contact: true,
				},
				{
					id: "desk3",
					x: 0.25,
					y: 0.6,
					width: 0.5,
					height: 0.066,
					kind: "desk",
					contact: true,
				},
				{
					id: "floor",
					x: 0.08,
					y: 0.76,
					width: 0.84,
					height: 0.2,
					kind: "floor",
				},
			],
		};
		for (const number of [1, 2, 3, 15, 100, 1000, 100000]) {
			const board = generateFromCatalog(classroom, number, [tableScene]);
			verifySceneBoard(board, tableScene, classroom);
			for (const zone of tableScene.zones) {
				const count = board.items.filter((item) => {
					const path = classroom.items.find(
						(type) => type.typeId === item.typeId,
					)?.variants[item.variant];
					return itemTouchesZone(
						board,
						item,
						zone,
						path ? SPRITE_MASKS[path] : undefined,
					);
				}).length;
				expect(count).toBeGreaterThan(0);
			}
			expect(board.items.every((item) => item.size >= 80)).toBe(true);
		}
	});
	test("invalid zones are filtered and missing/unusable scene catalog falls back to exact cc4", () => {
		const invalid = {
			...scene,
			zones: scene.zones.slice(0, 1).map((zone) => ({ ...zone, x: -0.2 })),
		};
		expect(validateScenes([invalid])).toEqual([]);
		const tiny = { ...scene, zones: scene.zones.slice(3, 4) };
		expect(generateFromCatalog(t, 1, [tiny])).toEqual(generateLevel(t, 1));
		expect(generateFromCatalog(t, 1, [])).toEqual(generateLevel(t, 1));
		expect(
			generateFromCatalog({ ...t, id: "other-theme" }, 1, [
				scene,
			]).seed.startsWith("cc4:"),
		).toBe(true);
	});
	test("each registered art scene contains all pieces and retains its solution witness", () => {
		for (const entry of scenes) {
			const theme = themes.find((t) => t.id === entry.themeId);
			if (!theme) throw new Error(`Unknown theme: ${entry.themeId}`);
			expect(sceneById(entry.id)).toBe(entry);
			for (const number of [1, 2, 3, 15, 100, 1000, 100000]) {
				const board = generateFromCatalog(theme, number, [entry]);
				verifySceneBoard(board, entry, theme);
				if (number <= 2) {
					const occupied = entry.zones.filter((zone) =>
						board.items.some((item) => {
							const path = theme.items.find(
								(type) => type.typeId === item.typeId,
							)?.variants[item.variant];
							return itemTouchesZone(
								board,
								item,
								zone,
								path ? SPRITE_MASKS[path] : undefined,
							);
						}),
					);
					expect(occupied.some((zone) => zone.kind === "floor")).toBe(true);
					expect(
						occupied.filter((zone) => zone.kind !== "floor").length,
					).toBeGreaterThanOrEqual(2);
					if (entry.themeId === "classroom")
						expect(
							occupied.filter((zone) => zone.kind === "desk").length,
						).toBeGreaterThanOrEqual(3);
				}
			}
		}
	}, 40_000);
});
