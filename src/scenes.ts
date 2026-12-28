import type { SceneDefinition, SceneZone } from "./contracts";
import registry from "./scenes.json";

const ID = /^[A-Za-z0-9_-]{1,128}$/;
const KINDS = new Set(["floor", "desk", "shelf", "counter"]);
const PATH = /^assets\/[A-Za-z0-9_/-]+\.(?:webp|png|jpg|jpeg)$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
	return !!value && typeof value === "object" && !Array.isArray(value);
}

function normalizedZone(value: unknown): SceneZone | undefined {
	if (!isRecord(value)) return;
	const { id, x, y, width, height, kind, contact } = value;
	if (
		typeof id !== "string" ||
		!ID.test(id) ||
		typeof kind !== "string" ||
		!KINDS.has(kind) ||
		(contact !== undefined &&
			(contact !== true || (kind !== "desk" && kind !== "counter"))) ||
		typeof x !== "number" ||
		typeof y !== "number" ||
		typeof width !== "number" ||
		typeof height !== "number" ||
		![x, y, width, height].every(Number.isFinite) ||
		x < 0 ||
		y < 0 ||
		width <= 0 ||
		height <= 0 ||
		x + width > 1 + 1e-9 ||
		y + height > 1 + 1e-9
	)
		return;
	return {
		id,
		x,
		y,
		width,
		height,
		kind: kind as SceneZone["kind"],
		...(contact === true ? { contact: true as const } : {}),
	};
}

/** Discard malformed or duplicate entries rather than loading unusable scenes. */
export function validateScenes(value: unknown): SceneDefinition[] {
	if (!Array.isArray(value)) return [];
	const seen = new Set<string>();
	const result: SceneDefinition[] = [];
	for (const entry of value) {
		if (!isRecord(entry)) continue;
		const { id, themeId, path, width, height, zones } = entry;
		if (
			typeof id !== "string" ||
			!ID.test(id) ||
			seen.has(id) ||
			typeof themeId !== "string" ||
			!ID.test(themeId) ||
			typeof path !== "string" ||
			!PATH.test(path) ||
			typeof width !== "number" ||
			!Number.isSafeInteger(width) ||
			width < 1 ||
			typeof height !== "number" ||
			!Number.isSafeInteger(height) ||
			height < 1 ||
			Math.max(width, height) / Math.min(width, height) > 4 ||
			!Array.isArray(zones)
		)
			continue;
		const zoneIds = new Set<string>();
		const validZones = zones.flatMap((raw) => {
			const zone = normalizedZone(raw);
			if (!zone || zoneIds.has(zone.id)) return [];
			zoneIds.add(zone.id);
			return [zone];
		});
		if (!validZones.length) continue;
		seen.add(id);
		result.push({ id, themeId, path, width, height, zones: validZones });
	}
	return result.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export const scenes = validateScenes(registry);
const byId = new Map(scenes.map((scene) => [scene.id, scene]));
export function sceneById(id: string | undefined): SceneDefinition | undefined {
	return id === undefined ? undefined : byId.get(id);
}
