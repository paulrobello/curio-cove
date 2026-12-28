import { describe, expect, test } from "bun:test";
import { cameraMetrics, constrainAxis } from "../src/camera";
describe("room camera", () => {
	test("wide room default covers both axes at a readable scale; Fit contains the whole room", () => {
		const w = 400,
			h = 460,
			x = 1440,
			y = 1440,
			c = cameraMetrics(w, h, x, y);
		expect(c.wide).toBe(true);
		expect(x * c.fitScale * c.initialZoom).toBeGreaterThan(w);
		expect(y * c.fitScale * c.initialZoom).toBeGreaterThan(h);
		expect(x * c.fitScale).toBeLessThanOrEqual(w + 1e-6);
		expect(y * c.fitScale).toBeLessThanOrEqual(h + 1e-6);
		expect(c.maxZoom).toBeGreaterThan(c.initialZoom);
	});
	test("wide and very tall boards still permit horizontal exploration", () => {
		const c = cameraMetrics(415, 630, 1200, 1920);
		expect(c.fitScale * c.initialZoom * 1200).toBeGreaterThan(415);
		expect(c.fitScale * c.initialZoom * 1920).toBeGreaterThan(630);
	});
	test("starter portrait room retains cover default", () => {
		const c = cameraMetrics(400, 500, 960, 1440);
		expect(c.wide).toBe(false);
		expect(c.fitScale * c.initialZoom).toBeCloseTo(
			Math.max(400 / 960, 500 / 1440),
		);
	});
	test("both panning axes are clamped, fitting boards centered", () => {
		expect(constrainAxis(25, 400, 650)).toBe(0);
		expect(constrainAxis(-999, 400, 650)).toBe(-250);
		expect(constrainAxis(-60, 400, 650)).toBe(-60);
		expect(constrainAxis(-999, 460, 400)).toBe(30);
	});
});
