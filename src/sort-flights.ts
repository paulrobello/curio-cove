import type { ItemTransfer } from "./contracts";

/** A viewport-space copy, detached from the DOM that paint() will replace. */
export interface FlightRect {
	x: number;
	y: number;
	width: number;
	height: number;
}
export interface FlightOrigin {
	rect: FlightRect;
	src: string;
	label: string;
}
export interface BasketAnchors {
	byId: ReadonlyMap<string, FlightRect>;
	slots: readonly FlightRect[];
}
export interface FlightGroup {
	basket?: ItemTransfer["basket"];
	transient: boolean;
	to: FlightRect;
	flights: { transfer: ItemTransfer; origin: FlightOrigin; delay: number }[];
	delay: number;
	duration: number;
	end: number;
}

export function rectOf(el: Element | null | undefined): FlightRect | undefined {
	if (!el) return;
	const { x, y, width, height } = el.getBoundingClientRect();
	if (width > 0 && height > 0 && [x, y, width, height].every(Number.isFinite))
		return { x, y, width, height };
}

// Capture both actual mini-cards and the vacant tracks of their observed CSS
// grid. This supports a deferred queue opening multiple slots in a single tap,
// as well as the stacked desktop and three-across mobile layouts.
export function basketAnchors(host: HTMLElement): BasketAnchors {
	const cards = [
		...host.querySelectorAll<HTMLElement>(".basket[data-quota-id]"),
	];
	const byId = new Map<string, FlightRect>();
	const slots: FlightRect[] = [];
	for (const card of cards) {
		const rect = rectOf(card),
			id = card.dataset.quotaId;
		if (!rect || !id) continue;
		byId.set(id, rect);
		slots.push(rect);
	}
	if (slots.length && slots.length < 3) {
		const style = getComputedStyle(host);
		const columns =
			style.gridTemplateColumns
				.match(/\d+(?:\.\d+)?px/g)
				?.map(Number.parseFloat) ?? [];
		const columnGap = Number.parseFloat(style.columnGap) || 0;
		const rowGap = Number.parseFloat(style.rowGap) || 0;
		const first = slots[0];
		const widths = columns.length ? columns : [first.width];
		while (slots.length < 3) {
			const index = slots.length;
			const col = index % widths.length,
				row = Math.floor(index / widths.length);
			slots.push({
				x:
					first.x +
					widths.slice(0, col).reduce((sum, w) => sum + w + columnGap, 0),
				y: first.y + row * (first.height + rowGap),
				width: widths[col],
				height: first.height,
			});
		}
	}
	return { byId, slots };
}

/** Plan completed and still-open targets by actual quota ID, never by type or
 * position alone. Consecutive transfers to one quota get a short stagger; a
 * different quota (including a transient replacement) gets its own receiver.
 * Rendering the final state and saving never waits for this presentation plan. */
export function planSortFlights(
	transfers: readonly ItemTransfer[],
	origins: ReadonlyMap<string, FlightOrigin>,
	before: BasketAnchors,
	after: BasketAnchors,
	trayTargets: ReadonlyMap<string, FlightRect>,
): FlightGroup[] {
	const groups: FlightGroup[] = [];
	for (const transfer of transfers) {
		const origin = origins.get(transfer.itemId);
		if (!origin) continue;
		const basket = transfer.basket;
		const activeTarget = basket && after.byId.get(basket.quota.id);
		const to = basket
			? activeTarget ||
				before.byId.get(basket.quota.id) ||
				before.slots[basket.index] ||
				after.slots[basket.index]
			: trayTargets.get(transfer.itemId);
		if (!to) continue;
		const transient = !!basket && !activeTarget;
		const last = groups.at(-1);
		if (
			last &&
			basket &&
			last.basket?.quota.id === basket.quota.id &&
			last.basket.index === basket.index
		) {
			last.flights.push({ transfer, origin, delay: 0 });
		} else {
			groups.push({
				basket,
				transient,
				to,
				flights: [{ transfer, origin, delay: 0 }],
				delay: 0,
				duration: 0,
				end: 0,
			});
		}
	}
	// Retain the familiar 280ms flight for ordinary moves. A very long cascade
	// shortens proportionally rather than lingering through several seconds.
	const stagger = 38;
	const extra = groups.reduce(
		(sum, g) => sum + (g.flights.length - 1) * stagger,
		0,
	);
	const duration = Math.min(
		280,
		Math.max(135, Math.floor((1500 - extra) / Math.max(1, groups.length))),
	);
	let at = 0;
	for (const group of groups) {
		group.delay = at;
		group.duration = duration;
		group.flights.forEach((flight, i) => {
			flight.delay = at + i * stagger;
		});
		at += duration + (group.flights.length - 1) * stagger;
		group.end = at;
	}
	return groups;
}

const center = (r: FlightRect) => ({
	x: r.x + r.width / 2,
	y: r.y + r.height / 2,
});

/** Presentation-only overlays. No state, timers, blocked inputs or awaits in
 * the move path. The next paint or viewport change discards the whole batch. */
export class SortFlightAnimator {
	private readonly active = new Map<HTMLElement, Animation>();

	cancel() {
		for (const [node, animation] of this.active) {
			animation.onfinish = null;
			animation.oncancel = null;
			animation.cancel();
			node.remove();
		}
		this.active.clear();
	}

	private animate(
		node: HTMLElement,
		frames: Keyframe[],
		options: KeyframeAnimationOptions,
		onArrival?: () => void,
	) {
		document.body.append(node);
		try {
			const animation = node.animate(frames, options);
			const clean = () => {
				this.active.delete(node);
				node.remove();
			};
			this.active.set(node, animation);
			animation.onfinish = () => {
				onArrival?.();
				clean();
			};
			animation.oncancel = clean;
		} catch {
			// Older engines without the Web Animations API still sort instantly.
			node.remove();
		}
	}

	private receiver(group: FlightGroup) {
		if (!group.transient || !group.basket) return;
		const { index, quota } = group.basket;
		const card = document.createElement("div");
		card.className = `flight-receiver basket-${index}`;
		card.setAttribute("aria-hidden", "true");
		card.dataset.flightQuota = quota.id;
		card.dataset.flightSlot = String(index);
		card.style.cssText = `left:${group.to.x}px;top:${group.to.y}px;width:${group.to.width}px;height:${group.to.height}px;`;
		const patterns = document.createElement("div");
		patterns.className = "pattern-strip";
		for (const src of [
			...new Set(group.flights.map((f) => f.origin.src)),
		].slice(0, 3)) {
			const sample = new Image();
			sample.alt = "";
			sample.src = src;
			sample.draggable = false;
			patterns.append(sample);
		}
		const caption = document.createElement("div");
		caption.className = "basket-caption";
		const label = document.createElement("strong");
		label.textContent = group.flights[0].origin.label;
		const count = document.createElement("span");
		count.className = "quota-count";
		let filled = quota.filled;
		count.textContent = `${filled}/${quota.target}`;
		caption.append(label, count);
		card.append(patterns, caption);
		this.animate(
			card,
			[
				{ opacity: 0, offset: 0 },
				{ opacity: 1, offset: 0.08 },
				{ opacity: 1, offset: 0.92 },
				{ opacity: 0, offset: 1 },
			],
			{
				delay: group.delay,
				duration: group.end - group.delay,
				easing: "linear",
				fill: "both",
			},
		);
		return () => {
			count.textContent = `${Math.min(++filled, quota.target)}/${quota.target}`;
		};
	}

	play(groups: readonly FlightGroup[]) {
		this.cancel();
		if (
			document.hidden ||
			matchMedia("(prefers-reduced-motion: reduce)").matches
		)
			return;
		for (const group of groups) {
			const onArrival = this.receiver(group);
			for (const { transfer, origin, delay } of group.flights) {
				const im = new Image();
				im.className = "flying";
				im.src = origin.src;
				im.alt = "";
				im.setAttribute("aria-hidden", "true");
				im.draggable = false;
				im.dataset.flightItem = transfer.itemId;
				im.dataset.flightSource = transfer.source;
				if (transfer.basket) {
					im.dataset.flightQuota = transfer.basket.quota.id;
					im.dataset.flightSlot = String(transfer.basket.index);
				}
				const from = center(origin.rect),
					to = center(group.to);
				const size =
					transfer.source === "tray"
						? Math.min(
								40,
								Math.max(24, Math.min(origin.rect.width, origin.rect.height)),
							)
						: 40;
				im.style.cssText = `width:${size}px;height:${size}px;left:${from.x - size / 2}px;top:${from.y - size / 2}px;`;
				this.animate(
					im,
					[
						{ transform: "translate(0,0) scale(1)", opacity: 0.94 },
						{
							transform: `translate(${to.x - from.x}px,${to.y - from.y}px) scale(.35)`,
							opacity: 0,
						},
					],
					{
						delay,
						duration: group.duration,
						easing: "cubic-bezier(.16,.65,.33,1)",
						fill: "both",
					},
					onArrival,
				);
			}
		}
	}
}
