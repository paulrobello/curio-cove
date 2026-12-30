import { describe, expect, test } from "bun:test";
import { initialState, tapItem, undo, buyHint } from "../src/engine";
import { isSaveData } from "../src/local-save";
import type {
	BoardItem,
	ItemTransfer,
	LevelDefinition,
} from "../src/contracts";
import {
	planSortFlights,
	type FlightOrigin,
	type FlightRect,
} from "../src/sort-flights";
import { trayCascadeFixture } from "./tray-flight-fixture";

const box = (x: number, y: number, width = 100, height = 50): FlightRect => ({
	x,
	y,
	width,
	height,
});

function collectTransfers() {
	const { save, pick } = trayCascadeFixture();
	const before = structuredClone(save.state);
	const result = tapItem(save.level, save.state, pick);
	if (!result.transfers) throw Error("Expected transfer trace");
	return { save, before, pick, result, transfers: result.transfers };
}

describe("ephemeral exact transfer trace", () => {
	test("multiple held items target an immediately completed quota then its successor, in real engine order", () => {
		const { save, before, pick, result, transfers } = collectTransfers();
		expect(isSaveData(save)).toBe(true);
		expect(result.accepted).toBe(true);
		expect(
			transfers.map((t) => [
				t.source,
				t.itemId,
				t.basket?.quota.id,
				t.basket?.index,
				t.basket?.quota.filled,
			]),
		).toEqual([
			["board", pick, "q2", 1, 3],
			["tray", "q5-0", "q5", 1, 0],
			["tray", "q5-1", "q5", 1, 1],
			["tray", "q5-2", "q5", 1, 2],
			["tray", "q5-3", "q5", 1, 3],
			["tray", "q6-0", "q6", 1, 0],
		]);
		expect(result.state.active.map((q) => q.id)).toEqual(["q1", "q6", "q3"]);
		expect(result.state.sorted - before.sorted).toBe(6);
		expect(result.state.held).toEqual([]);
		expect(result.state.history.length).toBe(before.history.length + 1);
		expect(save.state).toEqual(before);
		expect(undo(result.state)).toEqual(before);
		expect(
			isSaveData({ ...save, state: result.state, coins: result.state.coins }),
		).toBe(true);
		expect(JSON.stringify(result.state)).not.toContain('"transfers"');
		expect(tapItem(save.level, result.state, pick).transfers).toBeUndefined();
		expect(buyHint(save.level, before).transfers).toBeUndefined();
	});

	test("ordinary board-to-tray and same-type distinct quota completion stay unambiguous", () => {
		const make = (id: string, typeId: string): BoardItem => ({
			id,
			typeId,
			variant: 0,
			x: 120,
			y: 120,
			size: 100,
			angle: 0,
			layer: 1,
			blockedBy: [],
		});
		const items = [
			make("a1", "a"),
			make("b1", "b"),
			make("c1", "c"),
			make("a2", "a"),
			make("d1", "d"),
		];
		const level: LevelDefinition = {
			seed: "flight-legacy",
			number: 1,
			themeId: "test",
			width: 960,
			height: 1440,
			items,
			solution: items.map((i) => i.id),
			quotas: items.map((i, n) => ({
				id: `quota${n}`,
				typeId: i.typeId,
				target: 1,
			})),
		};
		const start = initialState(level, 30);
		const parked = tapItem(level, start, "d1");
		expect(parked.transfers).toEqual([{ itemId: "d1", source: "board" }]);
		const rotated = tapItem(level, parked.state, "a1");
		expect(rotated.transfers?.[0].basket?.quota.id).toBe("quota0");
		expect(rotated.state.active[0].id).toBe("quota3");
		const drained = tapItem(level, rotated.state, "a2");
		expect(drained.transfers?.map((t) => t.basket?.quota.id)).toEqual([
			"quota3",
			"quota4",
		]);
		expect(drained.state.held).toEqual([]);
	});
});

describe("snapshot-based flight planning", () => {
	test("flies each item exactly once to its captured old slot or real final quota, in bounded cascade order", () => {
		const { transfers } = collectTransfers();
		const origins = new Map<string, FlightOrigin>(
			transfers.map((t, i) => [
				t.itemId,
				{
					rect: box(i * 40, t.source === "tray" ? 740 : 430, 37, 37),
					src: `/sprite-${i}.png`,
					label: t.itemId,
				},
			]),
		);
		const slots = [box(10, 70), box(117, 70), box(224, 70)];
		const before = {
			slots,
			byId: new Map([
				["q1", slots[0]],
				["q2", slots[1]],
				["q3", slots[2]],
			]),
		};
		// The eventual q6 layout is deliberately different (responsive wrapping).
		const finalTarget = box(120, 71, 97, 63);
		const after = {
			slots,
			byId: new Map([
				["q1", slots[0]],
				["q6", finalTarget],
				["q3", slots[2]],
			]),
		};
		const groups = planSortFlights(
			transfers,
			origins,
			before,
			after,
			new Map(),
		);
		expect(
			groups.map((g) => [
				g.basket?.quota.id,
				g.transient,
				g.flights.length,
				g.to,
			]),
		).toEqual([
			["q2", true, 1, slots[1]],
			["q5", true, 4, slots[1]],
			["q6", false, 1, finalTarget],
		]);
		expect(
			groups.flatMap((g) => g.flights.map((f) => f.transfer.itemId)),
		).toEqual(transfers.map((t) => t.itemId));
		expect(groups[1].delay).toBeGreaterThanOrEqual(groups[0].end);
		expect(groups[2].delay).toBeGreaterThanOrEqual(groups[1].end);
		expect(groups[1].flights[3].delay).toBeGreaterThan(
			groups[1].flights[0].delay,
		);
		expect(groups[2].end).toBeLessThanOrEqual(1500);
	});

	test("uses the actual new tray slot and skips only unavailable visual anchors", () => {
		const t: ItemTransfer = { itemId: "parked", source: "board" };
		const origin = { rect: box(50, 400), src: "/sprite.png", label: "Parked" };
		const a = { slots: [], byId: new Map() };
		const target = box(140, 750, 35, 35);
		const groups = planSortFlights(
			[t, { itemId: "missing", source: "board" }],
			new Map([[t.itemId, origin]]),
			a,
			a,
			new Map([[t.itemId, target]]),
		);
		expect(groups.length).toBe(1);
		expect(groups[0].to).toEqual(target);
		expect(groups[0].duration).toBe(280);
		expect(groups[0].delay).toBe(0);
	});
});
