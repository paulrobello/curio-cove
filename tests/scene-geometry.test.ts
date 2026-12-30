import { describe, expect, test } from "bun:test";
import {
	polygonArea,
	rectangleInsidePolygon,
	simplePolygon,
} from "../src/scene-geometry";
import { scenes, validateScenes } from "../src/scenes";

describe("continuous room surface geometry", () => {
	const notch = [
		{ x: 0, y: 0 },
		{ x: 1, y: 0 },
		{ x: 1, y: 1 },
		{ x: 0.55, y: 1 },
		{ x: 0.55, y: 0.35 },
		{ x: 0.45, y: 0.35 },
		{ x: 0.45, y: 1 },
		{ x: 0, y: 1 },
	];
	test("concave furniture cutout is rejected even if four corners are inside", () => {
		expect(simplePolygon(notch)).toBe(true);
		expect(polygonArea(notch)).toBeCloseTo(0.935, 5);
		expect(
			rectangleInsidePolygon(notch, {
				minX: 0.15,
				maxX: 0.85,
				minY: 0.15,
				maxY: 0.25,
			}),
		).toBe(true);
		expect(
			rectangleInsidePolygon(notch, {
				minX: 0.15,
				maxX: 0.85,
				minY: 0.2,
				maxY: 0.8,
			}),
		).toBe(false);
		expect(
			rectangleInsidePolygon(notch, {
				minX: 0.1,
				maxX: 0.4,
				minY: 0.5,
				maxY: 0.8,
			}),
		).toBe(true);
	});
	test("all shipped rooms have one valid, substantial continuous floor", () => {
		expect(scenes.length).toBeGreaterThanOrEqual(11);
		for (const scene of scenes) {
			const floors = scene.zones.filter((zone) => zone.kind === "floor");
			expect(floors.length).toBe(1);
			expect(floors[0]!.polygon).toBeDefined();
			expect(simplePolygon(floors[0]!.polygon!)).toBe(true);
			expect(polygonArea(floors[0]!.polygon!)).toBeGreaterThan(0.15);
		}
	});
	test("malformed and non-simple outlines cannot degrade into permissive rectangles", () => {
		const scene = scenes[0]!;
		const floor = scene.zones.find((z) => z.kind === "floor")!;
		const polygon = [
			{ x: floor.x, y: floor.y },
			{ x: floor.x + floor.width, y: floor.y + floor.height },
			{ x: floor.x, y: floor.y + floor.height },
			{ x: floor.x + floor.width, y: floor.y },
		];
		expect(
			validateScenes([{ ...scene, zones: [{ ...floor, polygon }] }]),
		).toEqual([]);
		expect(
			validateScenes([
				{
					...scene,
					zones: [{ ...floor, polygon: [...floor.polygon!, { x: 2, y: 0 }] }],
				},
			]),
		).toEqual([]);
	});
});
