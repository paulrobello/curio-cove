import type {
	ActiveQuota,
	BoardItem,
	GameState,
	ItemTransfer,
	ItemType,
	LevelDefinition,
	MoveResult,
	PileSurface,
	Quota,
	SceneDefinition,
	SceneZone,
	Snapshot,
	ThemeDefinition,
} from "./contracts";
import { serialQuotaSeed } from "./contracts";
import { polygonArea, rectangleInsidePolygon } from "./scene-geometry";
import { scenes, validateScenes } from "./scenes";
import { SPRITE_MASKS } from "./sprite-masks";

export const BASE_CAPACITY = 5;
export const MAX_CAPACITY = 9;
export const HINT_COST = 10;
export const OVERFLOW_COST = 20;
export const MAX_HISTORY = 20;

const BOARD_WIDTH = 960;
const BOARD_HEIGHT = 1440;
const ENGINE_VERSION = "cc4";
const SCENE_ENGINE_VERSION = "cc11";
const ACTIVE_BASKETS = 3;

type Random = () => number;
type Point = { x: number; y: number };
type Placement = Point & { size: number };
type PlayBounds = { minX: number; minY: number; maxX: number; maxY: number };
const DEFAULT_PLAY_AREA = { x: 0.04, y: 0.2, width: 0.92, height: 0.76 };
type MutableMove = {
	snapshot: Snapshot;
	baskets: number;
	sorted: number;
	transfers?: ItemTransfer[];
};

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
		...(state.pendingQuotas ? { pendingQuotas: [...state.pendingQuotas] } : {}),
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

export function usesSerialQuotas(level: LevelDefinition): boolean {
	return serialQuotaSeed(level.seed);
}

function pendingBaskets(level: LevelDefinition, state: Snapshot): Quota[] {
	if (!state.pendingQuotas) return level.quotas.slice(state.nextQuota);
	const pending = new Set(state.pendingQuotas);
	return level.quotas.filter((q) => pending.has(q.id));
}

// Refill every vacant basket with the earliest eligible request. If a
// category is already open, leave that request in the queue instead of
// duplicating it, even if the player finishes other baskets out of order.
function refillBaskets(
	level: LevelDefinition,
	state: Snapshot,
	preferredSlot = state.active.length,
) {
	const pending = state.pendingQuotas;
	if (!pending) return;
	const byId = new Map(level.quotas.map((q) => [q.id, q]));
	while (state.active.length < ACTIVE_BASKETS && pending.length) {
		const index = pending.findIndex((id) => {
			const q = requireValue(byId.get(id), "Missing pending request");
			return !categoryMatches(state, q.typeId);
		});
		if (index < 0) return;
		const id = requireValue(pending.splice(index, 1)[0], "Missing basket ID");
		state.active.splice(
			Math.min(preferredSlot, state.active.length),
			0,
			activeQuota(requireValue(byId.get(id), "Missing basket quota")),
		);
		preferredSlot = state.active.length;
		state.nextQuota++;
	}
}

export function initialState(level: LevelDefinition, coins: number): GameState {
	const serial = usesSerialQuotas(level);
	const active = serial
		? []
		: level.quotas.slice(0, ACTIVE_BASKETS).map(activeQuota);
	const state: GameState = {
		remaining: level.items.map((item) => item.id),
		held: [],
		active,
		nextQuota: active.length,
		...(serial ? { pendingQuotas: level.quotas.map((q) => q.id) } : {}),
		sorted: 0,
		coins: Number.isFinite(coins) ? Math.max(0, Math.floor(coins)) : 0,
		capacity: BASE_CAPACITY,
		completed: false,
		hint: null,
		history: [],
	};
	refillBaskets(level, state);
	return state;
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
		if (state.pendingQuotas) {
			state.active.splice(slot, 1);
			refillBaskets(level, state, slot);
			return true;
		}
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

// Keep the presentation trace with the engine's exact, chronological choice of
// basket. A final snapshot alone cannot distinguish a completed transient quota.
function recordTransfer(
	move: MutableMove,
	item: BoardItem,
	source: ItemTransfer["source"],
) {
	if (!move.transfers) return;
	const index = move.snapshot.active.findIndex(
		(q) => q.typeId === item.typeId && q.filled < q.target,
	);
	const quota = move.snapshot.active[index];
	move.transfers.push({
		itemId: item.id,
		source,
		...(quota ? { basket: { index, quota: { ...quota } } } : {}),
	});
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
		const item = requireValue(byId.get(id), "Unknown held item.");
		recordTransfer(move, item, "tray");
		fillBasket(level, move, item.typeId);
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
	recordTransfers = false,
): MutableMove {
	const next = copySnapshot(state);
	const index = next.remaining.indexOf(item.id);
	if (index < 0) throw new Error("Attempted to tap an absent item");

	next.remaining.splice(index, 1);
	next.hint = null;
	const move: MutableMove = {
		snapshot: next,
		baskets: 0,
		sorted: 0,
		...(recordTransfers ? { transfers: [] } : {}),
	};
	recordTransfer(move, item, "board");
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

	const result = performTap(level, state, item, byId, true);
	const sound = result.snapshot.completed
		? "complete"
		: result.baskets > 0
			? "basket"
			: result.sorted > 0
				? "sort"
				: "tap";
	return {
		...accept(state, result.snapshot, sound),
		transfers: result.transfers,
	};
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
		const rank = pendingBaskets(level, state).findIndex(
			(quota) => quota.typeId === typeId,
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
	sceneMode = false,
): Quota[] {
	// Difficulty grows gently, then continues varying in cycles rather than
	// getting infinitely crowded. The upper bound keeps phone play readable.
	const progression = Math.floor(Math.log2(levelNumber));
	const cycle = (levelNumber - 1) % 12;
	if (sceneMode) {
		const total = 80 + Math.min(20, progression * 2);
		// Use exclusively 4- and 5-item requests. Every total in 80..100
		// can be composed exactly without a tiny tail request.
		const quotaCount = clamp(
			Math.ceil(total / 5),
			Math.floor(total / 4),
			Math.round(total / 4.5),
		);
		const sizes = Array.from({ length: quotaCount }, (_, i) =>
			i < total - 4 * quotaCount ? 5 : 4,
		);
		// Vary the assortment, not just the colours. Large catalogs rotate
		// a seeded selection of at least 12 genuine categories, so later rooms
		// do not keep presenting exactly the same collection of objects.
		const roomCount = Math.min(
			types.length,
			quotaCount,
			14 + Number(random() < 0.5),
		);
		const candidates = [...types];
		const roomTypes: ItemType[] = [];
		while (roomTypes.length < roomCount) {
			roomTypes.push(
				requireValue(
					candidates.splice(integer(random, 0, candidates.length - 1), 1)[0],
					"Missing room category",
				),
			);
		}
		const availableTypes = [...roomTypes];
		const quotas: Quota[] = [];
		for (let i = 0; i < quotaCount; i++) {
			if (!availableTypes.length) availableTypes.push(...roomTypes);
			// Shuffle each full round of categories; defer consecutive repeats
			// where an alternative exists. Refilling additionally forbids
			// duplicate active categories regardless of player order.
			const recent = new Set(
				quotas.slice(-Math.min(roomTypes.length - 1, 3)).map((q) => q.typeId),
			);
			const eligible = availableTypes.filter((t) => !recent.has(t.typeId));
			const type = choose(random, eligible.length ? eligible : availableTypes);
			availableTypes.splice(availableTypes.indexOf(type), 1);
			quotas.push({
				id: `q${i + 1}`,
				typeId: type.typeId,
				target: requireValue(
					sizes.splice(integer(random, 0, sizes.length - 1), 1)[0],
					"Missing basket size",
				),
			});
		}
		return quotas;
	}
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
	balancedVariants = false,
): BoardItem[] {
	const typeMap = new Map(types.map((type) => [type.typeId, type]));
	const items: BoardItem[] = [];
	const variantBags = new Map<string, number[]>();
	for (const quota of quotas) {
		const type = requireValue(typeMap.get(quota.typeId), "Unknown item type.");
		for (let i = 0; i < quota.target; i++) {
			// A shuffled bag per category ensures every pattern gets a turn
			// before any repeats. Old cc4 boards still use their exact RNG.
			let variant: number;
			if (balancedVariants) {
				let bag = variantBags.get(type.typeId);
				if (!bag?.length) {
					bag = type.variants.map((_, index) => index);
					variantBags.set(type.typeId, bag);
				}
				variant = requireValue(
					bag.splice(integer(random, 0, bag.length - 1), 1)[0],
					"Missing pattern in variant bag.",
				);
			} else variant = integer(random, 0, type.variants.length - 1);
			items.push({
				id: `i${items.length + 1}`,
				typeId: quota.typeId,
				variant,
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

// Pair a later-category piece with an opening basket piece. The first
// three pairs become real, visibly overlapping layers spread across the
// room, not arbitrary locks. Parking their tops leaves two free tray slots.
function openingPair(level: LevelDefinition, step: number): Quota | undefined {
	if (
		!level.sceneId ||
		step >= ACTIVE_BASKETS * 2 ||
		level.quotas.length < ACTIVE_BASKETS * 2 ||
		new Set(level.quotas.slice(0, ACTIVE_BASKETS * 2).map((q) => q.typeId))
			.size <
			ACTIVE_BASKETS * 2
	)
		return;
	return level.quotas[
		Math.floor(step / 2) + (step % 2 === 0 ? ACTIVE_BASKETS : 0)
	];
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

	const maxPlannedHeld = level.sceneId
		? BASE_CAPACITY - 1
		: level.number === 1
			? 1
			: Math.min(
					BASE_CAPACITY - 1,
					1 + (Math.floor(Math.log2(level.number)) % 4),
				);
	const overflowChance = level.sceneId
		? 0.38
		: level.number === 1
			? 0.12
			: Math.min(0.46, 0.16 + Math.log2(level.number) * 0.032);

	while (state.remaining.length > 0) {
		const direct: BoardItem[] = [];
		const nearFuture: BoardItem[] = [];
		const upcoming = new Set(
			(state.pendingQuotas
				? pendingBaskets(level, state).filter(
						(q) => !categoryMatches(state, q.typeId),
					)
				: level.quotas.slice(state.nextQuota)
			)
				.slice(0, 3)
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
		const pair = openingPair(level, solution.length);
		const pool = pair
			? [...direct, ...nearFuture].filter((item) => item.typeId === pair.typeId)
			: useHolding
				? nearFuture
				: direct;
		const chosen = choose(random, pool);
		if (!categoryMatches(state, chosen.typeId)) parked.add(chosen.id);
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

type ScenePlan = {
	scene: SceneDefinition;
	dimensions: Dimensions;
	zones: PlacementZone[];
	sizeBase: number;
};

function logicalSceneDimensions(
	scene: SceneDefinition,
	short: number,
): Dimensions {
	const factor = short / Math.min(scene.width, scene.height);
	return {
		width: Math.round(scene.width * factor),
		height: Math.round(scene.height * factor),
	};
}

function scenePlan(
	scene: SceneDefinition,
	total: number,
	level: number,
	expansion = 1,
): ScenePlan | undefined {
	const sizeBase = clamp(104, 154, 172 - total * 0.55);
	const fraction = scene.zones.reduce(
		(sum, zone) =>
			sum +
			(zone.polygon ? polygonArea(zone.polygon) : zone.width * zone.height),
		0,
	);
	const ratio =
		Math.max(scene.width, scene.height) / Math.min(scene.width, scene.height);
	// Scale the illustration, never distort its aspect. Keep the item
	// logical size independently readable as busier rooms gain scroll area.
	const densityShort = Math.sqrt(
		(total * sizeBase ** 2 * 1.27) / (Math.max(0.035, fraction) * ratio),
	);
	const hasContact = scene.zones.some((zone) => zone.contact);
	const progressShort =
		(hasContact ? 1488 : 960) + Math.min(420, Math.log2(level) * 44);
	const short =
		Math.ceil(
			(clamp(960, 2600, Math.max(densityShort, progressShort)) * expansion) /
				16,
		) * 16;
	const dimensions = logicalSceneDimensions(scene, short);
	const zones = scene.zones.flatMap((zone): PlacementZone[] => {
		const bounds = {
			minX: Math.ceil(zone.x * dimensions.width),
			minY: Math.ceil(zone.y * dimensions.height),
			maxX: Math.floor((zone.x + zone.width) * dimensions.width),
			maxY: Math.floor((zone.y + zone.height) * dimensions.height),
		};
		const w = bounds.maxX - bounds.minX;
		const h = bounds.maxY - bounds.minY;
		// Keep enough space for an 80px rotating sprite and a safe edge gap.
		if (zone.contact) {
			if (
				w < 132 ||
				h < 20 ||
				bounds.minY < sizeBase * 0.75 ||
				bounds.maxY < 80 * Math.SQRT2 + 12 ||
				bounds.minY > dimensions.height - spriteRadius(80) - 11
			)
				return [];
		} else if (Math.min(w, h) < (zone.polygon ? 86 : 132)) return [];
		const polygon = zone.polygon?.map(({ x, y }) => ({
			x: x * dimensions.width,
			y: y * dimensions.height,
		}));
		const surfaceArea = polygon ? polygonArea(polygon) : w * h;
		// Use the outlined area's real extent: the floor is allocated once,
		// not repeatedly for overlapping rectangles. Shallow top surfaces
		// have extra room because upright objects sit on a contact line.
		const area = zone.contact
			? Math.max(surfaceArea, w * sizeBase * 0.95)
			: surfaceArea;
		return [
			{
				bounds,
				polygon,
				contact: zone.contact === true,
				area,
				items: [],
				target: 0,
				kind: zone.kind,
			},
		];
	});
	if (!zones.length) return;
	// Give small tables a presence, then apportion the rest of the objects
	// to wider surfaces. Every candidate gets at least one object if possible.
	for (let i = 0; i < total; i++) {
		let best = zones[0]!;
		for (const zone of zones) {
			if (
				(best.target > 0 && zone.target === 0) ||
				((best.target === 0) === (zone.target === 0) &&
					zone.area ** 0.9 / (zone.target + 0.8) >
						best.area ** 0.9 / (best.target + 0.8))
			)
				best = zone;
		}
		best.target++;
	}
	return { scene, dimensions, zones, sizeBase };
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

type Pile = {
	bounds: PlayBounds;
	center: Point;
	items: BoardItem[];
	contact?: Dimensions;
};

function makePiles(
	bounds: PlayBounds,
	total: number,
	size: number,
	random: Random,
	requestedCount?: number,
): Pile[] {
	const w = bounds.maxX - bounds.minX;
	const h = bounds.maxY - bounds.minY;
	const count = requestedCount ?? clamp(3, 13, Math.round(3 + total / 10));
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

/** Relative opaque bounds of the rotated sprite, with conservative mask-cell padding. */
export function contactGeometry(
	item: BoardItem,
	rows?: readonly number[],
): PlayBounds {
	const radius = spriteRadius(item.size);
	if (rows?.length === 16) {
		const shape = silhouette({ ...item, x: 0, y: 0 }, rows);
		if (shape.points.length) {
			const pad = (Math.SQRT1_2 * item.size) / 16;
			return {
				minX: Math.max(
					-radius,
					Math.min(...shape.points.map((p) => p.x)) - pad,
				),
				maxX: Math.min(radius, Math.max(...shape.points.map((p) => p.x)) + pad),
				minY: Math.max(
					-radius,
					Math.min(...shape.points.map((p) => p.y)) - pad,
				),
				maxY: Math.min(radius, Math.max(...shape.points.map((p) => p.y)) + pad),
			};
		}
	}
	return { minX: -radius, minY: -radius, maxX: radius, maxY: radius };
}

/** Test an item's actual permitted placement, including tabletop contact zones. */
export function itemTouchesZone(
	level: Dimensions,
	item: BoardItem,
	zone: SceneZone,
	rows?: readonly number[],
): boolean {
	const radius = spriteRadius(item.size);
	if (zone.polygon) {
		return (
			item.x - radius >= 0 &&
			item.x + radius <= level.width &&
			item.y - radius >= 0 &&
			item.y + radius <= level.height &&
			itemFitsPolygon(
				item,
				contactGeometry(item, rows),
				zone.polygon.map(({ x, y }) => ({
					x: x * level.width,
					y: y * level.height,
				})),
				zone.contact === true,
				0,
			)
		);
	}
	if (!zone.contact) {
		return (
			item.x - radius >= zone.x * level.width &&
			item.x + radius <= (zone.x + zone.width) * level.width &&
			item.y - radius >= zone.y * level.height &&
			item.y + radius <= (zone.y + zone.height) * level.height
		);
	}
	const shape = contactGeometry(item, rows);
	const bottom = item.y + shape.maxY;
	return (
		item.x + shape.minX >= zone.x * level.width &&
		item.x + shape.maxX <= (zone.x + zone.width) * level.width &&
		bottom >= zone.y * level.height &&
		bottom <= (zone.y + zone.height) * level.height &&
		item.x - radius >= 0 &&
		item.x + radius <= level.width &&
		item.y - radius >= 0 &&
		item.y + radius <= level.height
	);
}

function clampToPile(
	point: Point,
	size: number,
	pile: Pile,
	footprint?: PlayBounds,
): Point {
	const pad = Math.ceil(spriteRadius(size) + 8);
	if (pile.contact && footprint) {
		const minX = Math.max(
			pad,
			Math.ceil(pile.bounds.minX - footprint.minX + 3),
		);
		const maxX = Math.min(
			pile.contact.width - pad,
			Math.floor(pile.bounds.maxX - footprint.maxX - 3),
		);
		const minY = Math.max(
			pad,
			Math.ceil(pile.bounds.minY - footprint.maxY + 3),
		);
		const maxY = Math.min(
			pile.contact.height - pad,
			Math.floor(pile.bounds.maxY - footprint.maxY - 3),
		);
		return roundPoint({
			x: clamp(minX, maxX, point.x),
			y: clamp(minY, maxY, point.y),
		});
	}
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
	otherPlaced?: readonly BoardItem[],
): Point {
	const footprint = pile.contact ? contactGeometry(item, rows) : undefined;
	const center = { ...pile.center, y: pile.center.y - (footprint?.maxY ?? 0) };
	if (!pile.items.length)
		return clampToPile(
			{
				x: center.x + (random() - 0.5) * item.size * 0.65,
				y: center.y + (random() - 0.5) * item.size * 0.45,
			},
			item.size,
			pile,
			footprint,
		);
	const preferred = pile.items.filter((other) => parked.has(other.id));
	const anchors = preferred.length && random() < 0.38 ? preferred : pile.items;
	// Most items intentionally overlap neighbors; a minority form loose
	// edges of the same pile. Keep substantial visible area to stay readable.
	const overlap = random() < 0.84;
	const target = overlap
		? 0.19 + Math.min(0.11, Math.log2(level) * 0.014)
		: 0.045;
	let best = clampToPile(center, item.size, pile, footprint);
	let bestScore = -Infinity;
	// Stagger back/middle/front runs rather than placing every sprite on
	// one flat line. The painter's order stays tied to the witness.
	const stratumY = center.y + ((pile.items.length % 3) - 1) * item.size * 0.38;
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
							random() * (pile.bounds.maxY - pile.bounds.minY) -
							(footprint?.maxY ?? 0),
					},
			item.size,
			pile,
			footprint,
		);
		const probe = { ...item, ...candidate };
		const coverage = coveredFraction(
			probe,
			rows,
			otherPlaced ?? pile.items,
			silhouettes,
		);
		const centerDistance = distance(candidate, center) / Math.max(item.size, 1);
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

/** Category scales are art-direction proportions, not physical dimensions.
 * A notebook, dress-like towel, instrument or suitcase can dominate the
 * room; a button, key or eraser remains a readable small collectible.
 * Variation inside the category keeps different designs from reading as
 * repeated stamps. The 80px floor and no-booster witness still apply. */
const OBJECT_SCALE: Readonly<Record<string, number>> = {
	crayon: 1.12,
	glue: 1.05,
	scissors: 1.48,
	ruler: 1.8,
	notebook: 2.02,
	eraser: 0.76,
	apple: 1.3,
	bell: 0.95,
	key: 0.86,
	shell: 0.99,
	cup: 1.36,
	watch: 0.86,
	spool: 0.92,
	button: 0.72,
	perfume: 1.06,
	spectacles: 1.55,
	yarn: 1.56,
	palette: 1.82,
	brush: 1.39,
	tape: 1.28,
	bow: 1.25,
	pin: 0.74,
	sunglasses: 1.35,
	hat: 2.0,
	sandal: 1.85,
	sunscreen: 1.2,
	bottle: 1.35,
	towel: 2.18,
	ball: 1.72,
	melon: 1.64,
	croissant: 1.27,
	cupcake: 1.1,
	macaron: 0.75,
	pretzel: 1.33,
	whisk: 1.72,
	"rolling-pin": 2.05,
	mitt: 1.91,
	strawberry: 0.86,
	"toy-car": 1.47,
	"spinning-top": 0.94,
	"toy-plane": 1.91,
	teddy: 2.1,
	"rubber-duck": 1.35,
	dice: 0.75,
	robot: 1.8,
	jigsaw: 0.92,
	mug: 1.36,
	teapot: 1.91,
	tomato: 0.94,
	pasta: 1.25,
	timer: 1.0,
	colander: 2.0,
	ladle: 1.8,
	"cutting-board": 2.1,
	succulent: 1.35,
	trowel: 1.48,
	"watering-can": 2.1,
	"garden-glove": 1.69,
	daisy: 1.18,
	mister: 1.33,
	secateurs: 1.4,
	"seed-packet": 1.1,
	suitcase: 2.42,
	umbrella: 2.18,
	passport: 1.1,
	camera: 1.28,
	headphones: 1.64,
	pillow: 2.06,
	magnet: 0.76,
	map: 1.9,
	gift: 1.95,
	bauble: 1.01,
	cane: 1.44,
	candle: 1.24,
	cookie: 0.92,
	mitten: 1.54,
	star: 1.15,
	guitar: 2.35,
	mic: 1.12,
	keys: 1.7,
	pedal: 1.29,
	drum: 2.22,
	record: 1.88,
	cassette: 0.95,
};

function authoredSize(
	item: BoardItem,
	base: number,
	random: Random,
	type?: ItemType,
): number {
	const factor = type?.sizeScale ?? OBJECT_SCALE[item.typeId] ?? 1.25;
	// Independent within-category size variance, with occasional oversized
	// versions like a thick notebook or particularly large gift.
	const variation = 0.76 + random() * 0.52;
	return clamp(86, 380, Math.round(base * factor * variation));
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

type PlacementZone = {
	polygon?: Point[];
	kind: SceneDefinition["zones"][number]["kind"];
	bounds: PlayBounds;
	contact: boolean;
	area: number;
	items: BoardItem[];
	target: number;
};

type SceneCandidate = {
	zone: PlacementZone;
	x: number;
	y: number;
	size: number;
	score: number;
	coverage: number;
};

/** A real contact band or full opaque footprint inside one irregular domain. */
function itemFitsPolygon(
	item: Placement,
	footprint: PlayBounds,
	polygon: readonly Point[],
	contact: boolean,
	pad: number,
): boolean {
	return rectangleInsidePolygon(polygon, {
		minX: item.x + footprint.minX - pad,
		maxX: item.x + footprint.maxX + pad,
		minY: item.y + (contact ? footprint.maxY : footprint.minY) - pad,
		maxY: item.y + footprint.maxY + pad,
	});
}

/** Sample the full legal centre range (rather than clamp anchor-relative
 * offsets to the edge of a little pile). The contact rule also keeps a mug
 * or bottle standing on the actual pictured tabletop instead of the wall. */
function sceneCenterBounds(
	dimensions: Dimensions,
	zone: PlacementZone,
	item: BoardItem,
	rows?: readonly number[],
): PlayBounds | undefined {
	const pad = Math.ceil(spriteRadius(item.size) + 8);
	const b = zone.bounds;
	const shape =
		zone.contact || zone.polygon ? contactGeometry(item, rows) : undefined;
	const result = shape
		? {
				minX: Math.max(pad, Math.ceil(b.minX - shape.minX + 3)),
				maxX: Math.min(
					dimensions.width - pad,
					Math.floor(b.maxX - shape.maxX - 3),
				),
				minY: Math.max(
					pad,
					Math.ceil(b.minY - (zone.contact ? shape.maxY : shape.minY) + 3),
				),
				maxY: Math.min(
					dimensions.height - pad,
					Math.floor(b.maxY - shape.maxY - 3),
				),
			}
		: {
				minX: b.minX + pad,
				maxX: b.maxX - pad,
				minY: b.minY + pad,
				maxY: b.maxY - pad,
			};
	if (result.minX > result.maxX || result.minY > result.maxY) return;
	return result;
}

class ScenePlacementError extends Error {}

function sampleScenePlacement(
	plan: ScenePlan,
	item: BoardItem,
	desiredSize: number,
	rows: readonly number[] | undefined,
	placed: readonly BoardItem[],
	silhouettes: ReadonlyMap<string, Silhouette>,
	random: Random,
	preferredCovers: readonly BoardItem[] = [],
	openingTop = false,
	fallback = false,
): SceneCandidate {
	// Deliberately permit more readable physical overlap with unlike items.
	// All objects still compete over whole surfaces rather than piles.
	const looseOverlap =
		preferredCovers.length > 0 || (!openingTop && random() < 0.55);
	const desiredSpacing = looseOverlap
		? 0.65 + random() * 0.32
		: 1.1 + random() * 0.5;
	let best: SceneCandidate | undefined;
	// A target is a soft quota, not a reason to bury an item on a busy
	// shelf. Revisit otherwise-full zones when all allocated candidates
	// would be more than 40% covered. This keeps rare crowded rooms legible.
	for (let pass = 0; pass < 2 && (!best || best.coverage > 0.4); pass++) {
		for (const zone of plan.zones) {
			const full = zone.items.length >= zone.target;
			const localCovers = preferredCovers.filter((cover) =>
				zone.items.includes(cover),
			);
			const pairZone = localCovers.length > 0;
			if (pass === 0 ? full && !pairZone : !full) continue;
			const width = zone.bounds.maxX - zone.bounds.minX;
			const height = zone.bounds.maxY - zone.bounds.minY;
			const maxSize = Math.floor(
				zone.polygon
					? Math.min(width, zone.contact ? Infinity : height) * 1.4
					: (Math.min(width, zone.contact ? Infinity : height) / 2 - 9) /
							Math.SQRT1_2,
			);
			// Perspective and furniture capacity affect apparent scale, but
			// never flatten large objects into the size of tiny trinkets.
			const depth =
				(zone.bounds.minY + zone.bounds.maxY) / (2 * plan.dimensions.height);
			const targetSize = Math.max(
				80,
				Math.round(desiredSize * (0.88 + depth * 0.19)),
			);
			const size = Math.min(targetSize, maxSize);
			if (size < 80) continue;
			let probe = { ...item, size };
			let b = sceneCenterBounds(plan.dimensions, zone, probe, rows);
			if (!b && size > 80) {
				probe = { ...probe, size: 80 };
				b = sceneCenterBounds(plan.dimensions, zone, probe, rows);
			}
			if (!b) continue;
			const footprint = zone.polygon ? contactGeometry(probe, rows) : undefined;
			const sameZone = zone.items.filter(
				(other) => other.typeId === item.typeId,
			).length;
			const exactZone = zone.items.filter(
				(other) =>
					other.typeId === item.typeId && other.variant === item.variant,
			).length;
			const anchors = pairZone
				? localCovers
				: looseOverlap
					? zone.items.filter((other) => other.typeId !== item.typeId)
					: [];
			for (
				let attempt = 0;
				attempt < (pairZone ? 160 : fallback ? 136 : zone.polygon ? 52 : 34);
				attempt++
			) {
				// Uniform random sampling without a grid or centre bias:
				// most probes are uniformly scattered over the whole zone.
				// A few check an unlike neighbor for a readable loose overlap.
				let x = integer(random, b.minX, b.maxX);
				let y = integer(random, b.minY, b.maxY);
				if (anchors.length && attempt >= (zone.polygon ? 36 : 15)) {
					const anchor = choose(random, anchors);
					const angle = random() * Math.PI * 2;
					const radius =
						((anchor.size + probe.size) / 2) *
						(pairZone ? 0.22 + random() * 0.61 : 0.54 + random() * 0.38);
					x = Math.round(anchor.x + Math.cos(angle) * radius);
					y = Math.round(anchor.y + Math.sin(angle) * radius);
					if (pairZone) {
						x = clamp(b.minX, b.maxX, x);
						y = clamp(b.minY, b.maxY, y);
					}
					if (x < b.minX || x > b.maxX || y < b.minY || y > b.maxY) continue;
				}
				const point = { ...probe, x, y };
				if (
					zone.polygon &&
					footprint &&
					!itemFitsPolygon(point, footprint, zone.polygon, zone.contact, 3)
				)
					continue;
				let nearest = Infinity;
				let neighborhood = 0;
				let broaderDensity = 0;
				let nearestWorld = Infinity;
				let matching = Infinity;
				let identical = Infinity;
				let categoryWorld = Infinity,
					identicalWorld = Infinity;
				const sceneShort = Math.min(
					plan.dimensions.width,
					plan.dimensions.height,
				);
				for (const other of placed) {
					const separation = distance(point, other);
					const d = separation / ((point.size + other.size) / 2);
					nearest = Math.min(nearest, d);
					// Repel from already dense local patches using the absolute
					// scene scale rather than the object's tiny/huge square.
					const local = separation / (plan.sizeBase * 2.8);
					neighborhood += Math.max(0, 1 - local);
					// A second, wider density field fills vacant patches between
					// the small overlapping groups, rather than forming islands.
					const broad = separation / (plan.sizeBase * 4.3);
					broaderDensity += Math.max(0, 1 - broad) ** 2;
					nearestWorld = Math.min(nearestWorld, separation / plan.sizeBase);
					if (other.typeId === point.typeId) {
						// Spread like categories by world distance even if they
						// happen to be small. Relative spacing alone clusters buttons.
						const categoryDistance =
							separation /
							Math.max(plan.sizeBase * 1.12, (point.size + other.size) / 2);
						matching = Math.min(matching, categoryDistance);
						const absolute = separation / sceneShort;
						categoryWorld = Math.min(categoryWorld, absolute);
						if (other.variant === point.variant) {
							identical = Math.min(identical, categoryDistance);
							identicalWorld = Math.min(identicalWorld, absolute);
						}
					}
				}
				const coverage =
					nearest < 1.42
						? coveredFraction(point, rows, placed, silhouettes)
						: 0;
				const naturalOverlap =
					looseOverlap && coverage > 0.08 && coverage < 0.34 ? 2.6 : 0;
				// A small preference for multi-layered, genuinely intersecting
				// unlike shapes keeps the clutter from becoming only side-by-side
				// pairs. Visibility remains the hard priority.
				let deepBonus = 0;
				if (
					looseOverlap &&
					!openingTop &&
					rows &&
					coverage > 0.15 &&
					coverage < 0.36
				) {
					const lower = silhouette(point, rows);
					let covers = 0;
					for (const upperItem of placed) {
						if (
							upperItem.typeId === point.typeId ||
							distance(point, upperItem) >=
								spriteRadius(point.size) + spriteRadius(upperItem.size)
						)
							continue;
						const upper = silhouettes.get(upperItem.id);
						if (upper && silhouetteOverlap(lower, upper) && ++covers >= 2) {
							deepBonus = 0.78;
							break;
						}
					}
				}
				const pairBonus =
					pairZone &&
					coverage <= 0.4 &&
					localCovers.some((cover) => {
						const upper = silhouettes.get(cover.id);
						return rows && upper
							? silhouetteOverlap(silhouette(point, rows), upper)
							: overlaps(point, cover);
					})
						? 24
						: 0;
				// Strong nearest-neighbor repulsion, especially for matching
				// types/patterns, but saturating scores permit uneven spacing.
				// Avoid obscured items even near the maximum room population.
				const score =
					Math.min(nearest, desiredSpacing) * 2.6 -
					Math.max(0, 0.6 - nearest) * 5.5 +
					Math.min(matching, 3.8) * 0.6 -
					Math.max(0, 1.9 - matching) * 9.0 +
					Math.min(identical, 4.6) * 0.22 -
					Math.max(0, 2.3 - identical) * 6.0 -
					Math.max(0, 0.115 - categoryWorld) * 105 -
					Math.max(0, 0.135 - identicalWorld) * 120 -
					Math.max(0, coverage - 0.3) * 16 -
					coverage * (looseOverlap ? 0.4 : 2.3) +
					naturalOverlap +
					deepBonus +
					pairBonus +
					(openingTop
						? Math.min(nearest, 3.0) * 3.5 + (zone.items.length === 0 ? 2.8 : 0)
						: 0) -
					sameZone * 0.9 -
					exactZone * 0.74 -
					(1 - probe.size / targetSize) * 10 -
					neighborhood * 0.92 -
					(zone.kind === "floor" && zone.polygon ? broaderDensity * 1.5 : 0) +
					(zone.kind === "floor" && zone.polygon
						? Math.min(nearestWorld, 2.5) * 0.65
						: 0) -
					(zone.contact ? Math.max(0, desiredSize / plan.sizeBase - 1.45) : 0) *
						1.8 +
					(1 - zone.items.length / Math.max(1, zone.target)) * 0.4 +
					(zone.items.length === 0 ? 0.26 : 0) +
					random() * 0.34;
				// A legible placement always wins over a hidden one,
				// regardless of otherwise desirable category spacing.
				if (
					!best ||
					(coverage <= 0.4 && best.coverage > 0.4) ||
					(coverage <= 0.4 === best.coverage <= 0.4 && score > best.score)
				)
					best = { zone, x, y, size: probe.size, score, coverage };
			}
		}
	}
	if (!best || best.coverage > 0.4) {
		if (!fallback)
			return sampleScenePlacement(
				plan,
				item,
				Math.max(80, Math.round(desiredSize * 0.8)),
				rows,
				placed,
				silhouettes,
				random,
				preferredCovers,
				openingTop,
				true,
			);
		throw new ScenePlacementError(
			"No readable sprite position on an authored surface.",
		);
	}
	return best;
}

function layOutScene(
	level: LevelDefinition,
	solution: readonly string[],
	random: Random,
	types: readonly ItemType[],
	plan: ScenePlan,
): void {
	const byId = itemMap(level);
	const typeMap = new Map(types.map((type) => [type.typeId, type]));
	const silhouettes = new Map<string, Silhouette>();
	const placed: BoardItem[] = [];
	const openingTypes = new Set(
		level.quotas.slice(0, ACTIVE_BASKETS).map((q) => q.typeId),
	);
	for (let index = 0; index < solution.length; index++) {
		const item = requireValue(
			byId.get(solution[index]!),
			"Unknown witness item.",
		);
		const type = typeMap.get(item.typeId);
		const desiredSize = authoredSize(item, plan.sizeBase, random, type);
		const tilt = (type?.upright ?? UPRIGHT_TYPES.has(item.typeId)) ? 12 : 38;
		item.angle = integer(random, -tilt, tilt);
		const path = typeMap.get(item.typeId)?.variants[item.variant];
		const rows = path ? SPRITE_MASKS[path] : undefined;
		const { zone, x, y, size } = sampleScenePlacement(
			plan,
			item,
			desiredSize,
			rows,
			placed,
			silhouettes,
			random,
			index % 2 === 1 && openingPair(level, index)
				? placed.filter((other) => !openingTypes.has(other.typeId))
				: [],
			index % 2 === 0 && !!openingPair(level, index),
		);
		Object.assign(item, { x, y, size, layer: level.items.length - index });
		const shape = rows?.length === 16 ? silhouette(item, rows) : undefined;
		if (shape) silhouettes.set(item.id, shape);
		// Witness order is still painter order: all blockers precede the
		// lower object in the same guaranteed no-booster completion path.
		item.blockedBy = placed
			.filter((blocker) => {
				const upper = silhouettes.get(blocker.id);
				return shape && upper
					? silhouetteOverlap(shape, upper)
					: overlaps(item, blocker);
			})
			.map((blocker) => blocker.id);
		zone.items.push(item);
		placed.push(item);
	}
	level.items.sort((a, b) => a.layer - b.layer);
}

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
					pile.contact ? Infinity : pile.bounds.maxY - pile.bounds.minY,
				) /
					2 -
					9) /
					Math.SQRT1_2,
			),
		);
		item.size = Math.min(
			pile.contact ? Math.max(80, Math.round(size * 0.86)) : size,
			pileMaxSize,
		);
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
	catalog: readonly SceneDefinition[] = scenes,
): LevelDefinition {
	if (!Number.isSafeInteger(level) || level < 1)
		throw new RangeError("Level must be a positive safe integer.");
	const types = canonicalTypes(theme);
	const sceneCandidates = (
		catalog === scenes ? scenes : validateScenes(catalog)
	).filter((scene) => scene.themeId === theme.id);
	let plan: ScenePlan | undefined;
	if (sceneCandidates.length) {
		const selection = seededRandom(
			`${SCENE_ENGINE_VERSION}:${theme.id}:${level}:scene`,
		);
		const first = integer(selection, 0, sceneCandidates.length - 1);
		const quotas = makeQuotas(
			types,
			level,
			seededRandom(`${SCENE_ENGINE_VERSION}:${theme.id}:${level}:quotas`),
			true,
		);
		for (let i = 0; i < sceneCandidates.length; i++) {
			const scene = requireValue(
				sceneCandidates[(first + i) % sceneCandidates.length],
				"Missing scene.",
			);
			plan = scenePlan(
				scene,
				quotas.reduce((sum, q) => sum + q.target, 0),
				level,
			);
			if (plan) break;
		}
	}
	const seed = `${plan ? SCENE_ENGINE_VERSION : ENGINE_VERSION}:${theme.id}:${level}`;
	const quotaRandom = seededRandom(`${seed}:quotas`);
	const itemRandom = seededRandom(`${seed}:sprites`);
	const solutionRandom = seededRandom(`${seed}:witness`);
	const layoutRandom = seededRandom(`${seed}:layout`);
	const dimensions =
		plan?.dimensions ??
		boardDimensions(level, seededRandom(`${seed}:envelope`));
	const quotas = makeQuotas(types, level, quotaRandom, !!plan);
	const definition: LevelDefinition = {
		seed,
		themeId: theme.id,
		number: level,
		...dimensions,
		items: makeItemPool(quotas, types, itemRandom, !!plan),
		quotas,
		solution: [],
		...(plan ? { sceneId: plan.scene.id } : {}),
	};
	const { solution, parked } = planSolution(definition, solutionRandom);
	definition.solution = solution;
	const bounds = plan
		? { minX: 0, minY: 0, maxX: dimensions.width, maxY: dimensions.height }
		: playBounds(theme, dimensions);
	if (plan) {
		const scene = plan.scene;
		// Never return a buried sprite to force density. On an unusually
		// crowded authored surface, retry deterministically with more room.
		for (const expansion of [1, 1.18, 1.4, 1.68]) {
			if (expansion !== 1)
				plan = scenePlan(scene, definition.items.length, level, expansion);
			if (!plan) throw new Error("Missing readable scene.");
			Object.assign(definition, plan.dimensions);
			try {
				layOutScene(
					definition,
					solution,
					seededRandom(`${seed}:layout`),
					types,
					plan,
				);
				return definition;
			} catch (error) {
				if (!(error instanceof ScenePlacementError) || expansion === 1.68)
					throw error;
			}
		}
	} else layOut(definition, solution, parked, layoutRandom, bounds, types);
	return definition;
}
