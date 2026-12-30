/** Independent release audit: sample 182 seeds per installed room theme.
 * Run via bun scripts/audit-scenes.ts [theme-index...] (partition across cores).
 */
import assert from "node:assert/strict";
import type { BoardItem } from "../src/contracts";
import {
	BASE_CAPACITY,
	generateLevel,
	initialState,
	tapItem,
	itemTouchesZone,
	isExposed,
	undo,
	completionReward,
} from "../src/engine";
import { sceneById } from "../src/scenes";
import { SPRITE_MASKS } from "../src/sprite-masks";
import { themes } from "../src/themes";
import { isSaveData, MAX_SAVE_BYTES } from "../src/local-save";

const selected = process.argv.slice(2).map(Number);
const numbers = [
	...Array.from({ length: 100 }, (_, i) => i + 1),
	...Array.from({ length: 77 }, (_, i) => 101 + i * 997),
	1000,
	10000,
	100000,
	1_000_000,
	Number.MAX_SAFE_INTEGER,
];
const geometry = (item: BoardItem, rows: readonly number[]) => {
	const theta = (item.angle * Math.PI) / 180,
		cos = Math.cos(theta),
		sin = Math.sin(theta);
	const points: Array<{ x: number; y: number }> = [];
	for (let y = 0; y < 16; y++)
		for (let x = 0; x < 16; x++) {
			if (!((rows[y] ?? 0) & (0x8000 >>> x))) continue;
			const dx = ((x + 0.5) / 16 - 0.5) * item.size,
				dy = ((y + 0.5) / 16 - 0.5) * item.size;
			points.push({
				x: item.x + dx * cos - dy * sin,
				y: item.y + dx * sin + dy * cos,
			});
		}
	const hit = (p: { x: number; y: number }) => {
		const dx = p.x - item.x,
			dy = p.y - item.y;
		const x = Math.floor(((dx * cos + dy * sin) / item.size + 0.5) * 16);
		const y = Math.floor(((-dx * sin + dy * cos) / item.size + 0.5) * 16);
		return (
			x >= 0 &&
			x < 16 &&
			y >= 0 &&
			y < 16 &&
			!!((rows[y] ?? 0) & (0x8000 >>> x))
		);
	};
	return { item, points, hit };
};
for (const [index, t] of themes.entries()) {
	if (selected.length && !selected.includes(index)) continue;
	let boards = 0,
		objects = 0,
		saves = 0,
		blocked = 0,
		deep = 0,
		maxHold = 0,
		minVisible = 1,
		maxBytes = 0,
		maxGen = 0,
		altMoves = 0,
		altWins = 0,
		maxScale = 0,
		minScale = 10,
		categoryNear = 0,
		identicalNear = 0;
	for (const number of numbers) {
		const start = performance.now(),
			l = generateLevel(t, number),
			scene = sceneById(l.sceneId);
		maxGen = Math.max(maxGen, performance.now() - start);
		const fail = (msg: string) => `${l.seed}: ${msg}`;
		assert(scene, fail("missing authored scene"));
		assert(l.items.length >= 80 && l.items.length <= 100, fail("count"));
		assert(
			new Set(l.items.map((i) => i.typeId)).size >= 14,
			fail("too few genuine categories"),
		);
		assert(
			l.quotas.every((q) => q.target === 4 || q.target === 5),
			fail("quota >5"),
		);
		assert.equal(
			l.quotas.reduce((n, q) => n + q.target, 0),
			l.items.length,
			fail("quota totals"),
		);
		const cats = new Map(t.items.map((c) => [c.typeId, c]));
		const rows = (i: BoardItem) => {
			const r = SPRITE_MASKS[cats.get(i.typeId)?.variants[i.variant] ?? ""];
			assert(r, fail("missing mask"));
			return r;
		};
		const shapes = l.items.map((i) => geometry(i, rows(i)));
		const zones = new Set<string>();
		const short = Math.min(l.width, l.height);
		for (const shape of shapes) {
			const i = shape.item,
				z = scene.zones.find((z) => itemTouchesZone(l, i, z, rows(i)));
			assert(z, fail(`${i.id} off surface`));
			zones.add(z.id);
			assert(i.size >= 80, fail("tiny collectible"));
			const above = shapes.filter(
				(s) =>
					s.item.layer > i.layer &&
					Math.hypot(s.item.x - i.x, s.item.y - i.y) <
						(s.item.size + i.size) * Math.SQRT1_2,
			);
			let visible = 0;
			for (const p of shape.points) if (!above.some((s) => s.hit(p))) visible++;
			const frac = visible / shape.points.length;
			assert(frac >= 0.6 - 1e-12, fail(`opaque visibility ${i.id} ${frac}`));
			minVisible = Math.min(minVisible, frac);
			blocked += Number(i.blockedBy.length > 0);
			deep += Number(i.blockedBy.length >= 2);
			categoryNear += Number(
				l.items.some(
					(j) =>
						i !== j &&
						i.typeId === j.typeId &&
						Math.hypot(i.x - j.x, i.y - j.y) < short * 0.08,
				),
			);
			identicalNear += Number(
				l.items.some(
					(j) =>
						i !== j &&
						i.typeId === j.typeId &&
						i.variant === j.variant &&
						Math.hypot(i.x - j.x, i.y - j.y) < short * 0.1,
				),
			);
		}
		assert(zones.size >= 3, fail("too few occupied surfaces"));
		const sizes = l.items.map((i) => i.size),
			scale = Math.max(...sizes) / Math.min(...sizes);
		minScale = Math.min(minScale, scale);
		maxScale = Math.max(maxScale, scale);
		let state = initialState(l, 0);
		const check = (force = false) => {
			assert.equal(
				new Set(state.active.map((q) => q.typeId)).size,
				state.active.length,
				fail("duplicate active types"),
			);
			assert(state.held.length <= BASE_CAPACITY, fail("tray capacity"));
			maxHold = Math.max(maxHold, state.held.length);
			if (force) {
				const save = {
					version: 1,
					levelNumber: number,
					themeId: t.id,
					coins: state.coins,
					level: l,
					state,
					preferences: { appearance: "auto", musicVolume: 0, sfxVolume: 0 },
				};
				const json = JSON.stringify(save);
				assert(isSaveData(JSON.parse(json)), fail("invalid save"));
				const bytes = new TextEncoder().encode(json).byteLength;
				assert(bytes <= MAX_SAVE_BYTES, fail("too-large save"));
				maxBytes = Math.max(maxBytes, bytes);
				saves++;
			}
		};
		check(true);
		for (let step = 0; step < l.solution.length; step++) {
			const m = tapItem(l, state, l.solution[step]!);
			assert(m.accepted, fail("witness rejected"));
			state = m.state;
			check(step % 17 === 0 || state.completed);
		}
		assert(
			state.completed && state.coins === completionReward(number),
			fail("witness did not finish exactly once"),
		);
		// Prefer the last active category to starve the first active basket and
		// exercise skipping already-open repeats beyond the witness order.
		state = initialState(l, 0);
		const byId = new Map(l.items.map((i) => [i.id, i]));
		for (let step = 0; step < l.items.length; step++) {
			let id: string | undefined;
			for (const q of [...state.active].reverse()) {
				id = state.remaining.find(
					(id) => byId.get(id)?.typeId === q.typeId && isExposed(l, state, id),
				);
				if (id) break;
			}
			if (!id && state.held.length < BASE_CAPACITY)
				id = state.remaining.find((id) => isExposed(l, state, id));
			if (!id) {
				assert(state.history.length > 0, fail("no free undo"));
				break;
			}
			const m = tapItem(l, state, id);
			assert(m.accepted, fail("alternate move rejected"));
			if (step % 13 === 0)
				assert.deepEqual(
					undo(m.state).pendingQuotas,
					state.pendingQuotas,
					fail("undo queue changed"),
				);
			state = m.state;
			check(step % 29 === 0);
			altMoves++;
			if (state.completed) {
				altWins++;
				break;
			}
		}
		boards++;
		objects += l.items.length;
	}
	console.log(
		JSON.stringify({
			theme: t.id,
			boards,
			objects,
			saves,
			blocked,
			deep,
			maxHold,
			minVisible,
			maxBytes,
			maxGen,
			altMoves,
			altWins,
			minScale,
			maxScale,
			categoryNear,
			identicalNear,
		}),
	);
}
