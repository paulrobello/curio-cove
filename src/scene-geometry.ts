/** Small, deterministic geometry helpers for authored room-surface outlines. */
export type SurfacePoint = { x: number; y: number };
export type SurfaceBounds = {
	minX: number;
	minY: number;
	maxX: number;
	maxY: number;
};

export function polygonArea(points: readonly SurfacePoint[]): number {
	let area = 0;
	for (let i = 0; i < points.length; i++) {
		const a = points[i]!;
		const b = points[(i + 1) % points.length]!;
		area += a.x * b.y - b.x * a.y;
	}
	return Math.abs(area) / 2;
}

function cross(a: SurfacePoint, b: SurfacePoint, c: SurfacePoint): number {
	return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function onSegment(a: SurfacePoint, b: SurfacePoint, p: SurfacePoint): boolean {
	return (
		Math.abs(cross(a, b, p)) < 1e-10 &&
		p.x >= Math.min(a.x, b.x) - 1e-10 &&
		p.x <= Math.max(a.x, b.x) + 1e-10 &&
		p.y >= Math.min(a.y, b.y) - 1e-10 &&
		p.y <= Math.max(a.y, b.y) + 1e-10
	);
}

function segmentsTouch(
	a: SurfacePoint,
	b: SurfacePoint,
	c: SurfacePoint,
	d: SurfacePoint,
): boolean {
	return (
		(cross(a, b, c) * cross(a, b, d) < 0 &&
			cross(c, d, a) * cross(c, d, b) < 0) ||
		onSegment(a, b, c) ||
		onSegment(a, b, d) ||
		onSegment(c, d, a) ||
		onSegment(c, d, b)
	);
}

/** Reject collapsed, self-crossing outlines, including touching nonadjacent edges. */
export function simplePolygon(points: readonly SurfacePoint[]): boolean {
	if (points.length < 3 || polygonArea(points) < 0.00001) return false;
	for (let i = 0; i < points.length; i++) {
		const a = points[i]!;
		const b = points[(i + 1) % points.length]!;
		if (a.x === b.x && a.y === b.y) return false;
		for (let j = i + 2; j < points.length; j++) {
			if (i === 0 && j === points.length - 1) continue;
			if (segmentsTouch(a, b, points[j]!, points[(j + 1) % points.length]!))
				return false;
		}
	}
	return true;
}

export function insidePolygon(
	points: readonly SurfacePoint[],
	x: number,
	y: number,
): boolean {
	let inside = false;
	for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
		const a = points[i]!;
		const b = points[j]!;
		if (
			a.y > y !== b.y > y &&
			x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x
		)
			inside = !inside;
	}
	return inside;
}

/** Rectangle/segment slab intersection; catches a concave notch even if all
 * four footprint corners are individually inside the floor polygon. */
function edgeTouchesRectangle(
	a: SurfacePoint,
	b: SurfacePoint,
	r: SurfaceBounds,
): boolean {
	let near = 0;
	let far = 1;
	for (const [start, end, min, max] of [
		[a.x, b.x, r.minX, r.maxX],
		[a.y, b.y, r.minY, r.maxY],
	] as const) {
		if ((start < min && end < min) || (start > max && end > max)) return false;
		if (start === end) continue;
		const t0 = (min - start) / (end - start);
		const t1 = (max - start) / (end - start);
		near = Math.max(near, Math.min(t0, t1));
		far = Math.min(far, Math.max(t0, t1));
		if (near > far) return false;
	}
	return true;
}

/** Conservative containment of the actual opaque footprint, not the entire
 * transparent square. Both a full sprite and a thin tabletop contact band
 * use the same predicate; no artificial seam inside the continuous floor. */
export function rectangleInsidePolygon(
	points: readonly SurfacePoint[],
	rect: SurfaceBounds,
): boolean {
	if (
		!insidePolygon(points, rect.minX, rect.minY) ||
		!insidePolygon(points, rect.minX, rect.maxY) ||
		!insidePolygon(points, rect.maxX, rect.minY) ||
		!insidePolygon(points, rect.maxX, rect.maxY)
	)
		return false;
	for (let i = 0; i < points.length; i++) {
		if (
			edgeTouchesRectangle(points[i]!, points[(i + 1) % points.length]!, rect)
		)
			return false;
	}
	return true;
}
