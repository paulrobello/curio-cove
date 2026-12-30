import { initialState, tapItem } from "../src/engine";
import type { LevelDefinition, SaveData } from "../src/contracts";

/** A compact valid cc10 save: A repeated Glue request waits, finishing the
 * Scissors basket opens Backpacks (four already held), and that complete
 * transient basket then opens Magnifiers (one already held). */
export function trayCascadeFixture(): { save: SaveData; pick: string } {
	const quotas = [
		"glue",
		"scissors",
		"ruler",
		"glue",
		"backpack",
		"magnifier",
		"glue",
		"ruler",
	].map((typeId, i) => ({ id: `q${i + 1}`, typeId, target: 4 }));
	const items = quotas.flatMap((q, i) =>
		Array.from({ length: q.target }, (_, j) => {
			const n = i * 4 + j;
			return {
				id: `${q.id}-${j}`,
				typeId: q.typeId,
				variant: 0,
				x: 100 + (n % 5) * 180,
				y: 100 + Math.floor(n / 5) * 207,
				size: 90,
				angle: 0,
				layer: n + 1,
				blockedBy: [],
			};
		}),
	);
	const level: LevelDefinition = {
		seed: "cc10:classroom:99",
		number: 99,
		themeId: "classroom",
		width: 960,
		height: 1440,
		items,
		quotas,
		solution: [
			"q2-0",
			"q2-1",
			"q2-2",
			"q5-0",
			"q5-1",
			"q5-2",
			"q5-3",
			"q6-0",
			"q2-3",
			...items
				.map((i) => i.id)
				.filter(
					(id) =>
						![
							"q2-0",
							"q2-1",
							"q2-2",
							"q5-0",
							"q5-1",
							"q5-2",
							"q5-3",
							"q6-0",
							"q2-3",
						].includes(id),
				),
		],
	};
	let state = initialState(level, 30);
	for (const id of level.solution.slice(0, 8)) {
		const r = tapItem(level, state, id);
		if (!r.accepted) throw Error(`Fixture setup ${id}: ${r.reason}`);
		state = r.state;
	}
	return {
		save: {
			version: 1,
			levelNumber: level.number,
			themeId: level.themeId,
			coins: state.coins,
			level,
			state,
			preferences: { appearance: "auto", musicVolume: 0, sfxVolume: 0 },
		},
		pick: "q2-3",
	};
}
