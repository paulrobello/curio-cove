import { describe, expect, test } from "bun:test";
import { basketPatterns } from "../src/basket-patterns";

describe("basket pattern evidence", () => {
	const pieces = new Map<string, { typeId: string; variant: number }>(
		[0, 0, 1, 3, 2, 3, 3, 4].map(
			(variant, i) => [String(i), { typeId: "mug", variant }] as const,
		),
	);
	pieces.set("spoon", { typeId: "spoon", variant: 2 });
	test("uses up to the three most numerous distinct patterns still in this room and stable shelf order", () => {
		expect(basketPatterns([...pieces.keys()], pieces).get("mug")).toEqual({
			shown: [0, 1, 3],
			more: 2,
		});
	});
	test("removed pieces and unrelated categories never appear as examples", () => {
		const previews = basketPatterns(["2", "4", "7", "spoon"], pieces);
		expect(previews.get("mug")).toEqual({ shown: [1, 2, 4], more: 0 });
		expect(previews.get("spoon")).toEqual({ shown: [2], more: 0 });
		expect(basketPatterns(["spoon"], pieces).has("mug")).toBe(false);
	});
});
