import type {
	ActiveQuota,
	BoardItem,
	GameState,
	ItemType,
	LevelDefinition,
	MoveResult,
	PileSurface,
	Quota,
	Snapshot,
	ThemeDefinition,
} from "./contracts";
import { SPRITE_MASKS } from "./sprite-masks";

export const BASE_CAPACITY = 5;
export const MAX_CAPACITY = 9;
export const HINT_COST = 10;
export const OVERFLOW_COST = 20;
export const MAX_HISTORY = 20;

const BOARD_WIDTH = 960;
const BOARD_HEIGHT = 1440;
const ENGINE_VERSION = "cc4";
const ACTIVE_BASKETS = 3;

type Random = () => number;
type Point = { x: number; y: number };
type Placement = Point & { size: number };
type PlayBounds = { minX: number; minY: number; maxX: number; maxY: number };
const DEFAULT_PLAY_AREA = { x: 0.04, y: 0.2, width: 0.92, height: 0.76 };
type MutableMove = { snapshot: Snapshot; baskets: number; sorted: number };

function integer(random: Random, min: number, max: number): number {
	return min + Math.floor(random() * (max - min + 1));
}

function requireValue<T>(value: T | undefined, message: string): T {
	if (value === undefined) throw new Error(message);
	return value;
}

function choose<T>(random: Random, values: readonly T[]): T {
	return requireValue(
		values[integer(random, 0, values.length - 1)],
		"Cannot choose from an empty collection.",
	);
}

/** FNV-1a over UTF-16 code units; reproducible across browsers and locales. */
function hash(seed: string): number {
	let result = 2166136261;
	for (let i = 0; i < seed.length; i++) {
		result ^= seed.charCodeAt(i);
		result = Math.imul(result, 16777619);
	}
	return result >>> 0;
}

function seededRandom(seed: string): Random {
	let state = hash(seed);
	return () => {
		state = (state + 0x6d2b79f5) | 0;
		let t = Math.imul(state ^ (state >>> 15), 1 | state);
		t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

function itemMap(level: LevelDefinition): Map<string, BoardItem> {
	return new Map(level.items.map((item) => [item.id, item]));
}

function copySnapshot(state: Snapshot): Snapshot {
	return {
		remaining: [...state.remaining],
		held: [...state.held],
		active: state.active.map((quota) => ({ ...quota })),
		nextQuota: state.nextQuota,
		sorted: state.sorted,
		coins: state.coins,
		capacity: state.capacity,
		completed: state.completed,
		hint: state.hint,
	};
}

function accept(
	previous: GameState,
	next: Snapshot,
	sound: MoveResult["sound"],
): MoveResult {
	return {
		state: {
			...next,
			history: [
				...previous.history.slice(-(MAX_HISTORY - 1)),
				copySnapshot(previous),
			],
		},
		accepted: true,
		sound,
	};
}

function reject(state: GameState, reason: string): MoveResult {
	return { state, accepted: false, sound: "blocked", reason };
}

function activeQuota(quota: Quota): ActiveQuota {
	return { ...quota, filled: 0 };
}

/** Increasing rewards taper, so ordinary play can easily fund optional boosters. */
export function completionReward(levelNumber: number): number {
	return 60 + Math.min(60, Math.floor(Math.log2(Math.max(1, levelNumber))) * 5);
}

export function initialState(level: LevelDefinition, coins: number): GameState {
	const active = level.quotas.slice(0, ACTIVE_BASKETS).map(activeQuota);
	return {
		remaining: level.items.map((item) => item.id),
		held: [],
		active,
		nextQuota: active.length,
		sorted: 0,
		coins: Number.isFinite(coins) ? Math.max(0, Math.floor(coins)) : 0,
		capacity: BASE_CAPACITY,
		completed: false,
		hint: null,
		history: [],
	};
}

function categoryMatches(state: Snapshot, typeId: string): boolean {
	return state.active.some(
		(quota) => quota.typeId === typeId && quota.filled < quota.target,
	);
}

/**
 * Move one item into an active quota. Completing a basket fills the same slot
 * with the next quota; after the queue is exhausted that slot disappears.
 * This is shared by generation, direct sorting, and holding-tray auto-drain.
 */
function fillBasket(
	level: LevelDefinition,
	move: MutableMove,
	typeId: string,
): boolean {
	const state = move.snapshot;
	const slot = state.active.findIndex(
		(quota) => quota.typeId === typeId && quota.filled < quota.target,
	);
	if (slot < 0) return false;

	const matched = requireValue(state.active[slot], "Missing active basket.");
	matched.filled++;
	state.sorted++;
	move.sorted++;

	if (matched.filled === matched.target) {
		move.baskets++;
		const next = level.quotas[state.nextQuota];
		if (next) {
			state.active[slot] = activeQuota(next);
			state.nextQuota++;
		} else {
			state.active.splice(slot, 1);
		}
	}
	return true;
}

/** Newly unlocked quotas absorb held items, including multi-basket cascades. */
function drainHolding(
	level: LevelDefinition,
	move: MutableMove,
	byId: Map<string, BoardItem>,
): void {
	const state = move.snapshot;
	while (true) {
		const index = state.held.findIndex((id) => {
			const item = byId.get(id);
			return item !== undefined && categoryMatches(state, item.typeId);
		});
		if (index < 0) return;

		const id = requireValue(
			state.held.splice(index, 1)[0],
			"Missing held item.",
		);
		fillBasket(
			level,
			move,
			requireValue(byId.get(id), "Unknown held item.").typeId,
		);
	}
}

function finishIfComplete(level: LevelDefinition, state: Snapshot): void {
	if (
		!state.completed &&
		state.remaining.length === 0 &&
		state.held.length === 0 &&
		state.active.length === 0 &&
		state.nextQuota === level.quotas.length &&
		state.sorted === level.items.length
	) {
		state.completed = true;
		state.coins += completionReward(level.number);
	}
}

/**
 * Apply one accepted tap to an independent snapshot. The caller must first
 * confirm that the item is exposed and can be sorted or held.
 */
function performTap(
	level: LevelDefinition,
	state: Snapshot,
	item: BoardItem,
	byId: Map<string, BoardItem>,
): MutableMove {
	const next = copySnapshot(state);
	const index = next.remaining.indexOf(item.id);
	if (index < 0) throw new Error("Attempted to tap an absent item");

	next.remaining.splice(index, 1);
	next.hint = null;
	const move: MutableMove = { snapshot: next, baskets: 0, sorted: 0 };

	if (!fillBasket(level, move, item.typeId)) {
		next.held.push(item.id);
	}
	drainHolding(level, move, byId);
	finishIfComplete(level, next);
	return move;
}

export function isExposed(
	level: LevelDefinition,
	state: GameState,
	itemId: string,
): boolean {
	const item = level.items.find((candidate) => candidate.id === itemId);
	return (
		item !== undefined &&
		state.remaining.includes(itemId) &&
		item.blockedBy.every((id) => !state.remaining.includes(id))
	);
}

export function tapItem(
	level: LevelDefinition,
	state: GameState,
	itemId: string,
): MoveResult {
	if (state.completed) return reject(state, "This board is already complete.");
	const byId = itemMap(level);
	const item = byId.get(itemId);

	if (!item || !state.remaining.includes(itemId)) {
		return reject(state, "That item is no longer on the board.");
	}
	if (item.blockedBy.some((id) => state.remaining.includes(id))) {
		return reject(state, "Move the item on top first.");
	}
	if (
		!categoryMatches(state, item.typeId) &&
		state.held.length >= state.capacity
	) {
		return reject(
			state,
			"The holding tray is full. Sort a basket item or undo a move.",
		);
	}

	const result = performTap(level, state, item, byId);
	const sound = result.snapshot.completed
		? "complete"
		: result.baskets > 0
			? "basket"
			: result.sorted > 0
				? "sort"
				: "tap";
	return accept(state, result.snapshot, sound);
}

function canTap(
	state: Snapshot,
	item: BoardItem,
	remaining: ReadonlySet<string>,
): boolean {
	return (
		remaining.has(item.id) &&
		item.blockedBy.every((blocker) => !remaining.has(blocker)) &&
		(categoryMatches(state, item.typeId) || state.held.length < state.capacity)
	);
}

/** Replaying a suffix proves the resulting board still has a valid completion. */
function replayWitness(
	level: LevelDefinition,
	state: Snapshot,
	byId: Map<string, BoardItem>,
	order: readonly string[],
): boolean {
	let current = state;
	const remaining = new Set(state.remaining);
	for (const id of order) {
		if (!remaining.has(id)) continue;
		const item = byId.get(id);
		if (!item || !canTap(current, item, remaining)) return false;
		current = performTap(level, current, item, byId).snapshot;
		remaining.delete(id);
	}
	return current.completed;
}

/**
 * Hints must never sell a move that our own solver knows will strand the
 * player. A direct match is preferred when its residual witness still works;
 * otherwise replay the constructed witness. A small bounded alternative
 * search also helps after a player deviates from that original order.
 */
export function hintItem(
	level: LevelDefinition,
	state: GameState,
): string | null {
	if (state.completed) return null;
	const byId = itemMap(level);
	const witness = new Set(level.solution);
	const order = [
		...level.solution,
		...state.remaining.filter((id) => !witness.has(id)),
	];
	const remaining = new Set(state.remaining);
	const legal = order.flatMap((id) => {
		const item = byId.get(id);
		return item && canTap(state, item, remaining) ? [item] : [];
	});
	if (legal.length === 0) return null;
	const direct = legal.filter((item) => categoryMatches(state, item.typeId));
	const checked = new Set<string>();

	function safeAfter(item: BoardItem): boolean {
		checked.add(item.id);
		return replayWitness(
			level,
			performTap(level, state, item, byId).snapshot,
			byId,
			order,
		);
	}

	// If the player has been following hints, at least one of these paths
	// (direct then original suffix, or the original suffix itself) is certified.
	for (const item of direct.slice(0, 8)) {
		if (safeAfter(item)) return item.id;
	}
	if (replayWitness(level, state, byId, order)) {
		return order.find((id) => remaining.has(id)) ?? null;
	}

	// Further alternatives are bounded for phone responsiveness. Rank tray
	// moves by the nearest queue category; a full proof is still required.
	const upcomingRank = (typeId: string): number => {
		const rank = level.quotas.findIndex(
			(quota, i) => i >= state.nextQuota && quota.typeId === typeId,
		);
		return rank < 0 ? Infinity : rank;
	};
	const deferred = legal.filter((item) => !categoryMatches(state, item.typeId));
	deferred.sort((a, b) => upcomingRank(a.typeId) - upcomingRank(b.typeId));
	const alternatives = [...direct, ...deferred]
		.filter((item) => !checked.has(item.id))
		.slice(0, 24);
	for (const item of alternatives) {
		if (safeAfter(item)) return item.id;
	}
	return null;
}

export function buyHint(level: LevelDefinition, state: GameState): MoveResult {
	if (state.completed) return reject(state, "This board is already complete.");
	if (state.hint && isExposed(level, state, state.hint)) {
		return reject(state, "A hint is already showing.");
	}
	const item = hintItem(level, state);
	if (!item)
		return reject(
			state,
			"No safe hint found. Try a different item or undo a move for free.",
		);
	if (state.coins < HINT_COST)
		return reject(state, "Not enough coins for a hint.");

	const next = copySnapshot(state);
	next.hint = item;
	next.coins -= HINT_COST;
	return accept(state, next, "hint");
}

export function buyOverflow(state: GameState): MoveResult {
	if (state.completed) return reject(state, "This board is already complete.");
	if (state.capacity >= MAX_CAPACITY)
		return reject(state, "Your holding tray is already at maximum capacity.");
	if (state.coins < OVERFLOW_COST)
		return reject(state, "Not enough coins for another holding slot.");

	const next = copySnapshot(state);
	next.capacity++;
	next.coins -= OVERFLOW_COST;
	return accept(state, next, "tap");
}

export function undo(state: GameState): GameState {
	const previous = state.history.at(-1);
	if (!previous) return state;
	return { ...copySnapshot(previous), history: state.history.slice(0, -1) };
}

function canonicalTypes(theme: ThemeDefinition): ItemType[] {
	const types = [...theme.items].sort((a, b) =>
		a.typeId < b.typeId ? -1 : a.typeId > b.typeId ? 1 : 0,
	);
	if (
		types.length === 0 ||
		types.some((type) => !type.typeId || type.variants.length === 0)
	) {
		throw new Error(
			"A theme must define at least one item type with a sprite variant.",
		);
	}
	if (new Set(types.map((type) => type.typeId)).size !== types.length) {
		throw new Error("Item type IDs must be unique within a theme.");
	}
	return types;
}

function makeQuotas(
	types: ItemType[],
	levelNumber: number,
	random: Random,
): Quota[] {
	// Difficulty grows gently, then continues varying in cycles rather than
	// getting infinitely crowded. The upper bound keeps phone play readable.
	const progression = Math.floor(Math.log2(levelNumber));
	const cycle = (levelNumber - 1) % 12;
	const quotaCount = Math.min(
		20,
		6 + progression * 2 + (levelNumber > 3 ? cycle % 4 : 0),
	);
	const quotas: Quota[] = [];
	for (let i = 0; i < quotaCount; i++) {
		const recent = new Set(
			quotas.slice(-Math.min(3, types.length - 1)).map((quota) => quota.typeId),
		);
		const candidates = types.filter((type) => !recent.has(type.typeId));
		const type = choose(random, candidates.length ? candidates : types);
		const min = levelNumber <= 2 ? 2 : 3;
		const max = levelNumber <= 2 ? 3 : progression < 4 ? 4 : 5;
		quotas.push({
			id: `q${i + 1}`,
			typeId: type.typeId,
			target: integer(random, min, max),
		});
	}
	return quotas;
}

function makeItemPool(
	quotas: Quota[],
	types: ItemType[],
	random: Random,
): BoardItem[] {
	const typeMap = new Map(types.map((type) => [type.typeId, type]));
	const items: BoardItem[] = [];
	for (const quota of quotas) {
		const type = requireValue(typeMap.get(quota.typeId), "Unknown item type.");
		for (let i = 0; i < quota.target; i++) {
			items.push({
				id: `i${items.length + 1}`,
				typeId: quota.typeId,
				variant: integer(random, 0, type.variants.length - 1),
				x: 0,
				y: 0,
				size: 0,
				angle: 0,
				layer: 0,
				blockedBy: [],
			});
		}
	}
	return items;
}

/**
 * Construct a witness with exactly the same sorting/rotating/auto-drain
 * implementation the player uses. At selected points choose an upcoming
 * category to exercise overflow. Its capacity is at most BASE_CAPACITY - 1,
 * leaving a cushion; no purchased booster can ever be required.
 */
function planSolution(
	level: LevelDefinition,
	random: Random,
): { solution: string[]; parked: Set<string> } {
	let state: Snapshot = initialState(level, 0);
	const byId = itemMap(level);
	const solution: string[] = [];
	const parked = new Set<string>();

	const maxPlannedHeld =
		level.number === 1
			? 1
			: Math.min(
					BASE_CAPACITY - 1,
					1 + (Math.floor(Math.log2(level.number)) % 4),
				);
	const overflowChance =
		level.number === 1
			? 0.12
			: Math.min(0.46, 0.16 + Math.log2(level.number) * 0.032);

	while (state.remaining.length > 0) {
		const direct: BoardItem[] = [];
		const nearFuture: BoardItem[] = [];
		const upcoming = new Set(
			level.quotas
				.slice(state.nextQuota, state.nextQuota + 3)
				.map((quota) => quota.typeId),
		);

		for (const id of state.remaining) {
			const item = requireValue(byId.get(id), "Unknown item in witness.");
			if (categoryMatches(state, item.typeId)) direct.push(item);
			else if (upcoming.has(item.typeId)) nearFuture.push(item);
		}

		if (direct.length === 0) {
			throw new Error("Invalid board: remaining quota has no eligible item.");
		}

		const useHolding =
			nearFuture.length > 0 &&
			state.held.length < maxPlannedHeld &&
			random() < overflowChance;
		const chosen = choose(random, useHolding ? nearFuture : direct);
		if (useHolding) parked.add(chosen.id);
		solution.push(chosen.id);
		state = performTap(level, state, chosen, byId).snapshot;
	}

	if (!state.completed || state.held.length !== 0) {
		throw new Error("Generated board has no base-capacity completion witness.");
	}
	return { solution, parked };
}

function distance(a: Point, b: Point): number {
	return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Sprites fit logical squares and can have transparent padding. Approximate
 * an effective circular footprint. An offset about half an item's width
 * creates a readable partial overlap rather than an invisible buried sprite.
 */
function overlaps(a: Placement, b: Placement): boolean {
	return distance(a, b) < (a.size + b.size) * 0.42;
}

type Silhouette = {
	rows: readonly number[];
	x: number;
	y: number;
	size: number;
	cos: number;
	sin: number;
	opaque: number;
	points: Point[];
};

function silhouette(item: BoardItem, rows: readonly number[]): Silhouette {
	const angle = (item.angle * Math.PI) / 180;
	const cos = Math.cos(angle);
	const sin = Math.sin(angle);
	const points: Point[] = [];
	for (let y = 0; y < 16; y++) {
		for (let x = 0; x < 16; x++) {
			if (!((rows[y] ?? 0) & (0x8000 >>> x))) continue;
			const dx = ((x + 0.5) / 16 - 0.5) * item.size;
			const dy = ((y + 0.5) / 16 - 0.5) * item.size;
			points.push({
				x: item.x + dx * cos - dy * sin,
				y: item.y + dx * sin + dy * cos,
			});
		}
	}
	return {
		rows,
		x: item.x,
		y: item.y,
		size: item.size,
		cos,
		sin,
		opaque: points.length,
		points,
	};
}

function opaqueAt(shape: Silhouette, point: Point): boolean {
	const dx = point.x - shape.x;
	const dy = point.y - shape.y;
	const x = Math.floor(
		((dx * shape.cos + dy * shape.sin) / shape.size + 0.5) * 16,
	);
	const y = Math.floor(
		((-dx * shape.sin + dy * shape.cos) / shape.size + 0.5) * 16,
	);
	return (
		x >= 0 &&
		x < 16 &&
		y >= 0 &&
		y < 16 &&
		Boolean((shape.rows[y] ?? 0) & (0x8000 >>> x))
	);
}

/**
 * Real alpha silhouettes, not the transparent square or a radius, determine
 * blockers. Two directional samples mitigate grid aliasing; the intersection
 * must cover a meaningful portion of the lower object's opaque footprint.
 * We compute these only when generating a board, never in a gameplay frame.
 */
function silhouetteOverlap(lower: Silhouette, upper: Silhouette): boolean {
	if (!lower.opaque || !upper.opaque) return false;
	if (
		distance(lower, upper) >=
		spriteRadius(lower.size) + spriteRadius(upper.size)
	)
		return false;
	const threshold = Math.max(3, Math.ceil(lower.opaque * 0.07));
	let hits = 0;
	for (const point of lower.points) {
		if (opaqueAt(upper, point) && ++hits >= threshold) return true;
	}
	// Reverse sampling catches narrow and differently-sized silhouettes.
	// Convert upper-grid cell coverage into lower-grid area.
	const reverseThreshold = Math.max(
		3,
		Math.ceil(threshold * (lower.size / upper.size) ** 2),
	);
	hits = 0;
	for (const point of upper.points) {
		if (opaqueAt(lower, point) && ++hits >= reverseThreshold) return true;
	}
	return false;
}

/** Pure helper for focused geometry tests and tooling. */
export function hasSilhouetteOverlap(
	lower: BoardItem,
	lowerRows: readonly number[],
	upper: BoardItem,
	upperRows: readonly number[],
): boolean {
	return silhouetteOverlap(
		silhouette(lower, lowerRows),
		silhouette(upper, upperRows),
	);
}

type Dimensions = { width: number; height: number };

function boardDimensions(level: number, random: Random): Dimensions {
	if (level === 1) return { width: BOARD_WIDTH, height: BOARD_HEIGHT };
	// Teach horizontal exploration immediately after the first approachable
	// room. Later, deterministic room envelopes vary independently of item,
	// quota and witness streams rather than simply growing without bound.
	if (level === 2) return { width: 1440, height: 1440 };
	if (level === 3) return { width: 960, height: 1680 };
	const standard: Dimensions[] = [
		{ width: 960, height: 1440 },
		{ width: 1200, height: 1440 },
		{ width: 960, height: 1680 },
		{ width: 1440, height: 1440 },
		{ width: 1200, height: 1680 },
	];
	const expanded: Dimensions[] = [
		{ width: 1440, height: 1440 },
		{ width: 1200, height: 1920 },
		{ width: 1440, height: 1800 },
		{ width: 1680, height: 1800 },
		{ width: 1440, height: 1920 },
		{ width: 1680, height: 1920 },
	];
	return choose(random, level < 12 ? standard : [...standard, ...expanded]);
}

function playBounds(
	theme: ThemeDefinition,
	dimensions: Dimensions,
): PlayBounds {
	const { width, height } = dimensions;
	const area = theme.playArea ?? DEFAULT_PLAY_AREA;
	if (
		![area.x, area.y, area.width, area.height].every(Number.isFinite) ||
		area.x < 0 ||
		area.y < 0 ||
		area.width <= 0 ||
		area.height <= 0 ||
		area.x + area.width > 1 + 1e-9 ||
		area.y + area.height > 1 + 1e-9 ||
		area.width * width < 160 ||
		area.height * height < 160
	)
		throw new RangeError("Invalid theme play area.");
	return {
		minX: Math.ceil(area.x * width),
		minY: Math.ceil(area.y * height),
		maxX: Math.floor((area.x + area.width) * width),
		maxY: Math.floor((area.y + area.height) * height),
	};
}

/** Circumscribed radius guarantees even a rotated sprite stays on the surface. */
function spriteRadius(size: number): number {
	return size * Math.SQRT1_2;
}

function clamp(min: number, max: number, value: number): number {
	return Math.max(min, Math.min(max, value));
}

function roundPoint(point: Point): Point {
	return { x: Math.round(point.x), y: Math.round(point.y) };
}

type Pile = { bounds: PlayBounds; center: Point; items: BoardItem[] };

function makePiles(
	bounds: PlayBounds,
	total: number,
	size: number,
	random: Random,
): Pile[] {
	const w = bounds.maxX - bounds.minX;
	const h = bounds.maxY - bounds.minY;
	const count = clamp(3, 13, Math.round(3 + total / 10));
	const aspect = w / h;
	const cols = Math.max(1, Math.round(Math.sqrt(count * aspect)));
	const rows = Math.ceil(count / cols);
	const feasible = Math.min(w / cols, h / rows) >= size * 1.6;
	if (!feasible)
		return [
			{
				bounds,
				center: {
					x: (bounds.minX + bounds.maxX) / 2,
					y: (bounds.minY + bounds.maxY) / 2,
				},
				items: [],
			},
		];
	const piles: Pile[] = [];
	for (let row = 0; row < rows; row++) {
		const n = Math.min(cols, count - row * cols);
		for (let col = 0; col < n; col++) {
			const cellWidth = w / n;
			const cellHeight = h / rows;
			const cell: PlayBounds = {
				minX: Math.ceil(bounds.minX + col * cellWidth + 5),
				maxX: Math.floor(bounds.minX + (col + 1) * cellWidth - 5),
				minY: Math.ceil(bounds.minY + row * cellHeight + 5),
				maxY: Math.floor(bounds.minY + (row + 1) * cellHeight - 5),
			};
			piles.push({
				bounds: cell,
				center: {
					x: (cell.minX + cell.maxX) / 2 + (random() - 0.5) * cellWidth * 0.16,
					y: (cell.minY + cell.maxY) / 2 + (random() - 0.5) * cellHeight * 0.16,
				},
				items: [],
			});
		}
	}
	return piles;
}

function clampToPile(point: Point, size: number, pile: Pile): Point {
	const pad = Math.ceil(spriteRadius(size) + 8);
	return roundPoint({
		x: clamp(pile.bounds.minX + pad, pile.bounds.maxX - pad, point.x),
		y: clamp(pile.bounds.minY + pad, pile.bounds.maxY - pad, point.y),
	});
}

function coveredFraction(
	item: BoardItem,
	rows: readonly number[] | undefined,
	prior: readonly BoardItem[],
	silhouettes: ReadonlyMap<string, Silhouette>,
): number {
	const near = prior.filter(
		(other) =>
			distance(item, other) <
			spriteRadius(item.size) + spriteRadius(other.size),
	);
	if (near.length === 0) return 0;
	if (rows?.length === 16) {
		const lower = silhouette(item, rows);
		if (lower.opaque) {
			const shapes = near
				.map((other) => silhouettes.get(other.id))
				.filter((s): s is Silhouette => !!s);
			if (shapes.length === near.length) {
				let covered = 0;
				for (const p of lower.points)
					if (shapes.some((upper) => opaqueAt(upper, p))) covered++;
				return covered / lower.opaque;
			}
		}
	}
	// Synthetic/test art without alpha masks: conservative circular overlap.
	return Math.min(
		1,
		near.reduce(
			(sum, other) =>
				sum +
				Math.max(
					0,
					1 - distance(item, other) / ((item.size + other.size) * 0.42),
				) **
					1.6,
			0,
		),
	);
}

function choosePilePlacement(
	random: Random,
	item: BoardItem,
	rows: readonly number[] | undefined,
	pile: Pile,
	parked: ReadonlySet<string>,
	silhouettes: ReadonlyMap<string, Silhouette>,
	level: number,
): Point {
	if (!pile.items.length)
		return clampToPile(
			{
				x: pile.center.x + (random() - 0.5) * item.size * 0.65,
				y: pile.center.y + (random() - 0.5) * item.size * 0.45,
			},
			item.size,
			pile,
		);
	const preferred = pile.items.filter((other) => parked.has(other.id));
	const anchors = preferred.length && random() < 0.38 ? preferred : pile.items;
	// Most items intentionally overlap neighbors; a minority form loose
	// edges of the same pile. Keep substantial visible area to stay readable.
	const overlap = random() < 0.84;
	const target = overlap
		? 0.19 + Math.min(0.11, Math.log2(level) * 0.014)
		: 0.045;
	let best = clampToPile(pile.center, item.size, pile);
	let bestScore = -Infinity;
	// Stagger back/middle/front runs rather than placing every sprite on
	// one flat line. The painter's order stays tied to the witness.
	const stratumY =
		pile.center.y + ((pile.items.length % 3) - 1) * item.size * 0.38;
	for (let attempt = 0; attempt < 32; attempt++) {
		const anchor = choose(random, anchors);
		const angle = random() * Math.PI * 2;
		const magnitude =
			(anchor.size + item.size) *
			(0.2 + random() * 0.19 + (overlap ? 0 : 0.15));
		const candidate = clampToPile(
			attempt < 24
				? {
						x: anchor.x + Math.cos(angle) * magnitude,
						y: anchor.y + Math.sin(angle) * magnitude * 0.86,
					}
				: {
						x:
							pile.bounds.minX +
							random() * (pile.bounds.maxX - pile.bounds.minX),
						y:
							pile.bounds.minY +
							random() * (pile.bounds.maxY - pile.bounds.minY),
					},
			item.size,
			pile,
		);
		const probe = { ...item, ...candidate };
		const coverage = coveredFraction(probe, rows, pile.items, silhouettes);
		const centerDistance =
			distance(candidate, pile.center) / Math.max(item.size, 1);
		const closePenalty =
			Math.max(
				0,
				0.16 -
					Math.min(
						...pile.items.map(
							(other) => distance(candidate, other) / (item.size + other.size),
						),
					),
			) * 4;
		const score =
			-Math.abs(target - coverage) * 3 -
			Math.max(0, coverage - 0.57) * 10 -
			centerDistance * 0.065 -
			(Math.abs(candidate.y - stratumY) / Math.max(item.size, 1)) * 0.06 -
			closePenalty;
		if (score > bestScore) {
			best = candidate;
			bestScore = score;
		}
	}
	return best;
}

function surfacesForPiles(
	piles: readonly Pile[],
	bounds: PlayBounds,
	random: Random,
	boardHeight: number,
): PileSurface[] {
	const surfaces: PileSurface[] = [];
	const kinds: PileSurface["type"][] = ["tray", "box", "riser", "mat"];
	for (const pile of piles) {
		if (!pile.items.length) continue;
		// At least two unmistakably raised, different surfaces in every
		// multi-pile room. Remaining props vary without becoming all mats.
		const drawn = choose(random, kinds);
		const type =
			surfaces.length === 0 ? "box" : surfaces.length === 1 ? "riser" : drawn;
		const height =
			type === "mat" ? 5 : type === "tray" ? 30 : type === "box" ? 52 : 44;
		const minX = Math.max(
			bounds.minX,
			Math.floor(
				Math.min(...pile.items.map((i) => i.x - spriteRadius(i.size))) - 12,
			),
		);
		const maxX = Math.min(
			bounds.maxX,
			Math.ceil(
				Math.max(...pile.items.map((i) => i.x + spriteRadius(i.size))) + 12,
			),
		);
		const minY = Math.max(
			bounds.minY,
			Math.floor(
				Math.min(...pile.items.map((i) => i.y - spriteRadius(i.size))) - 10,
			),
		);
		const maxY = Math.min(
			bounds.maxY,
			Math.ceil(
				Math.max(...pile.items.map((i) => i.y + spriteRadius(i.size))) + 10,
			),
		);
		const x = Math.floor((minX + maxX) / 2);
		const y = Math.floor((minY + maxY) / 2);
		const width = Math.min(
			2 * Math.min(x - bounds.minX, bounds.maxX - x),
			2 * Math.max(x - minX, maxX - x),
		);
		const depth = Math.min(
			2 * Math.min(y - bounds.minY, bounds.maxY - y),
			2 * Math.max(y - minY, maxY - y),
		);
		const surfaceHeight = Math.max(
			0,
			Math.min(height, Math.floor(boardHeight - y - depth / 2)),
		);
		surfaces.push({
			id: `p${surfaces.length + 1}`,
			x,
			y,
			width,
			depth,
			height: surfaceHeight,
			type,
		});
	}
	return surfaces;
}

// Upright objects look suspended when tilted like loose stationery.
const UPRIGHT_TYPES = new Set([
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
]);

function layOut(
	level: LevelDefinition,
	solution: readonly string[],
	parked: ReadonlySet<string>,
	random: Random,
	bounds: PlayBounds,
	types: readonly ItemType[],
): void {
	const byId = itemMap(level);
	const typeMap = new Map(types.map((type) => [type.typeId, type]));
	const silhouettes = new Map<string, Silhouette>();
	const placed: BoardItem[] = [];
	const total = level.items.length;
	const areaScale = Math.sqrt(
		((bounds.maxX - bounds.minX) * (bounds.maxY - bounds.minY)) /
			(level.width * level.height),
	);
	const sizeBase = clamp(104, 174, 218 - total * 1.47) * areaScale;
	const maxSize = Math.floor(
		(Math.min(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY) / 2 - 10) /
			Math.SQRT1_2,
	);
	const piles = makePiles(
		bounds,
		total,
		Math.min(sizeBase * 1.12, maxSize),
		random,
	);

	for (let index = 0; index < solution.length; index++) {
		const id = requireValue(solution[index], "Missing witness step.");
		const item = requireValue(byId.get(id), "Unknown witness item.");
		const size = Math.round(
			Math.min(maxSize, Math.max(1, sizeBase * (0.88 + random() * 0.24))),
		);
		const pile = requireValue(piles[index % piles.length], "Missing pile.");
		const pileMaxSize = Math.max(
			1,
			Math.floor(
				(Math.min(
					pile.bounds.maxX - pile.bounds.minX,
					pile.bounds.maxY - pile.bounds.minY,
				) /
					2 -
					9) /
					Math.SQRT1_2,
			),
		);
		item.size = Math.min(size, pileMaxSize);
		const tilt = UPRIGHT_TYPES.has(item.typeId) ? 12 : 38;
		item.angle = integer(random, -tilt, tilt);
		const path = typeMap.get(item.typeId)?.variants[item.variant];
		const rows = path ? SPRITE_MASKS[path] : undefined;
		const point = choosePilePlacement(
			random,
			item,
			rows,
			pile,
			parked,
			silhouettes,
			level.number,
		);
		item.x = point.x;
		item.y = point.y;
		pile.items.push(item);

		item.layer = total - index;
		// Every blocker was placed earlier in the witness and is visually above
		// the blocked item. Therefore removing the witness can never deadlock,
		// even though many other orders may temporarily fill the tray.

		const shape = rows?.length === 16 ? silhouette(item, rows) : undefined;
		if (shape) silhouettes.set(item.id, shape);
		item.blockedBy = placed
			.filter((blocker) => {
				const upper = silhouettes.get(blocker.id);
				return shape && upper
					? silhouetteOverlap(shape, upper)
					: overlaps(item, blocker);
			})
			.map((blocker) => blocker.id);
		placed.push(item);
	}
	level.items.sort((a, b) => a.layer - b.layer);
	level.surfaces = surfacesForPiles(piles, bounds, random, level.height);
}

/**
 * Stable seed and IDs make a mid-board save reproducible without storing all
 * art or layout coordinates. A released theme ID's type catalog should stay
 * stable; a substantially revised pack gets a new theme ID.
 */
export function generateLevel(
	theme: ThemeDefinition,
	level: number,
): LevelDefinition {
	if (!Number.isSafeInteger(level) || level < 1)
		throw new RangeError("Level must be a positive safe integer.");
	const types = canonicalTypes(theme);
	const seed = `${ENGINE_VERSION}:${theme.id}:${level}`;
	const quotaRandom = seededRandom(`${seed}:quotas`);
	const itemRandom = seededRandom(`${seed}:sprites`);
	const solutionRandom = seededRandom(`${seed}:witness`);
	const layoutRandom = seededRandom(`${seed}:layout`);
	const dimensions = boardDimensions(level, seededRandom(`${seed}:envelope`));
	const quotas = makeQuotas(types, level, quotaRandom);
	const definition: LevelDefinition = {
		seed,
		themeId: theme.id,
		number: level,
		...dimensions,
		items: makeItemPool(quotas, types, itemRandom),
		quotas,
		solution: [],
	};
	const { solution, parked } = planSolution(definition, solutionRandom);
	definition.solution = solution;
	layOut(
		definition,
		solution,
		parked,
		layoutRandom,
		playBounds(theme, dimensions),
		types,
	);
	return definition;
}
