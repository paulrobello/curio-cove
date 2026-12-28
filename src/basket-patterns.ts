type Piece = { typeId: string; variant: number };
type Examples = { shown: number[]; more: number };

/** Actual patterns the player can still find, not the first entry in an art pack.
 * Include covered items (they are still in the room), never held or sorted ones.
 * Pick by frequency, then keep the surviving thumbnails in stable catalogue order. */
export function basketPatterns(
	remaining: readonly string[],
	items: ReadonlyMap<string, Piece>,
) {
	const counts = new Map<string, Map<number, number>>();
	for (const id of remaining) {
		const item = items.get(id);
		if (!item) continue;
		const byVariant = counts.get(item.typeId) ?? new Map<number, number>();
		byVariant.set(item.variant, (byVariant.get(item.variant) ?? 0) + 1);
		counts.set(item.typeId, byVariant);
	}
	const out = new Map<string, Examples>();
	for (const [type, variants] of counts) {
		const top = [...variants].sort(
			([a, countA], [b, countB]) => countB - countA || a - b,
		);
		const shown = top
			.slice(0, 3)
			.map(([variant]) => variant)
			.sort((a, b) => a - b);
		out.set(type, { shown, more: variants.size - shown.length });
	}
	return out;
}
