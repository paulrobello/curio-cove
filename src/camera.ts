/** Zoom is measured relative to true whole-board fit, not to the cover crop. */
export type CameraMetrics = {
	fitScale: number;
	initialZoom: number;
	maxZoom: number;
	wide: boolean;
};
export function cameraMetrics(
	w: number,
	h: number,
	boardW: number,
	boardH: number,
): CameraMetrics {
	const fitScale = Math.min(w / boardW, h / boardH),
		coverScale = Math.max(w / boardW, h / boardH);
	const wide = boardW > 960;
	// Landscape scenes should open close enough to see sprite detail, with a
	// little room to roam vertically as well as from left to right.
	const initialZoom = Math.max(
		1,
		(coverScale / fitScale) * (wide ? 1.12 : 1),
		wide ? w / (960 * fitScale) : 1,
	);
	return {
		fitScale,
		initialZoom,
		maxZoom: Math.max(3, initialZoom * 1.8),
		wide,
	};
}
export function constrainAxis(
	position: number,
	viewportExtent: number,
	boardExtent: number,
) {
	return boardExtent <= viewportExtent
		? (viewportExtent - boardExtent) / 2
		: Math.max(viewportExtent - boardExtent, Math.min(0, position));
}
