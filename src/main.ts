import { basketPatterns } from "./basket-patterns";
import {
	basketAnchors,
	planSortFlights,
	rectOf,
	SortFlightAnimator,
	type FlightOrigin,
	type FlightRect,
} from "./sort-flights";
import "./style.css";
import { hasPwaUpdate, applyPwaUpdate } from "./pwa.ts";
import { createBrowserInstall, type InstallPlatform } from "./install";
import { CloudInvite, CLOUD_INVITE_DISMISSED_KEY } from "./cloud-invite";
import { cameraMetrics, constrainAxis } from "./camera";
import { createStats, formatPlayTime } from "./stats";
import type {
	Appearance,
	BoardItem,
	MoveResult,
	Preferences,
	SaveData,
} from "./contracts";
import {
	generateLevel,
	itemTouchesZone,
	initialState,
	tapItem,
	isExposed,
	buyHint,
	buyOverflow,
	undo,
	completionReward,
	HINT_COST,
	OVERFLOW_COST,
	MAX_CAPACITY,
} from "./engine";
import { themes } from "./themes";
import { sceneById } from "./scenes";
import { SPRITE_MASKS } from "./sprite-masks";
import {
	loadSave,
	saveProgress,
	resetLocalWithRecovery,
	localIsDurable,
	onBeforeSaveRelease,
	canWriteLocal,
	startSaveSession,
	localSaveStatus,
	reloadLocal,
} from "./local-save";
import { createCloud } from "./cloud";
import { playSfx, startMusic, setAudioPreferences } from "./audio";

const install = createBrowserInstall();
const flightAnimator = new SortFlightAnimator();
const reduceFlightMotion = matchMedia("(prefers-reduced-motion: reduce)");
reduceFlightMotion.addEventListener("change", () => flightAnimator.cancel());
window.addEventListener("resize", () => flightAnimator.cancel());
window.visualViewport?.addEventListener("resize", () =>
	flightAnimator.cancel(),
);
window.visualViewport?.addEventListener("scroll", () =>
	flightAnimator.cancel(),
);
window.addEventListener("pagehide", () => flightAnimator.cancel());
document.addEventListener("visibilitychange", () => {
	if (document.hidden) flightAnimator.cancel();
});
// The game writer lock also protects the device-local stats record. A
// secondary tab may read it, but never overwrite a newer lifetime total.
const stats = createStats({
	storage: (() => {
		try {
			const storage = window.localStorage;
			return {
				getItem: (key: string) => storage.getItem(key),
				setItem: (key: string, value: string) => {
					if (!localIsDurable()) throw Error("Stats writer lock unavailable");
					storage.setItem(key, value);
				},
			};
		} catch {
			return null;
		}
	})(),
});

const glyphs: Record<string, string> = {
	download: '<path d="M12 3v11m-4-4 4 4 4-4M5 14v5h14v-5"/>',
	share: '<path d="M12 16V3m-5 5 5-5 5 5M8 10H5v11h14V10h-3"/>',
	menu: '<path d="M4 7h16M4 17h16M8 4v6m8 4v6"/>',
	coin: '<circle cx="12" cy="12" r="9"/><path d="m12 6 1.5 4.1L17 12l-3.5 1.9L12 18l-1.5-4.1L7 12l3.5-1.9z"/>',
	hint: '<path d="M8.5 14.8c-.5-1.8-3.4-3-3.4-6a6.9 6.9 0 1 1 13.8 0c0 3-2.9 4.2-3.4 6zM9 18h6m-5 3h4"/>',
	undo: '<path d="M8 4 3 9l5 5M3 9h10a7 7 0 0 1 0 14" transform="translate(1 -2)"/>',
	plus: '<path d="M12 5v14M5 12h14"/>',
	minus: '<path d="M5 12h14"/>',
	fit: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/><circle cx="12" cy="12" r="2"/>',
	basket:
		'<path d="m3 10 2.4 9h13.2L21 10zM7 10l4.2-6m5.8 6-4.2-6M9 13v3m6-3v3"/>',
	tray: '<path d="M3 15.5 6 6h12l3 9.5V19H3zM3 15h5l2 2h4l2-2h5"/>',
	check: '<path d="m5 12 4 4L19 6"/>',
	next: '<path d="m8 4 8 8-8 8"/>',
	x: '<path d="m6 6 12 12M6 18 18 6"/>',
	shuffle:
		'<path d="M3 6h4c5 0 5 12 10 12h4m-4-4 4 4-4 4M3 18h3c2 0 3-2 4-4m4-5c1-2 2-3 4-3h3m-4-4 4 4-4 4"/>',
	restart: '<path d="M4 8a8 8 0 1 1-1 7m1-7V3m0 5h5"/>',
	sun: '<circle cx="12" cy="12" r="4"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/>',
	cloud:
		'<path d="M6 18a5 5 0 1 1 1-9.9 6 6 0 0 1 11.3-.4A5.2 5.2 0 0 1 18 18z"/>',
	hand: '<path d="M8 14V7a1.5 1.5 0 0 1 3 0v4-6a1.5 1.5 0 0 1 3 0v6-4a1.5 1.5 0 0 1 3 0v6-2a1.5 1.5 0 0 1 3 0v4c0 4-2 6-6 6h-1c-2 0-4-1-5-3l-4-5a1.6 1.6 0 0 1 2.3-2z"/>',
	flag: '<path d="M4 21V3m0 1c5-4 11 4 16 0v9c-5 4-11-4-16 0"/>',
	music:
		'<path d="M9 17V5l11-2v12M9 8l11-2"/><ellipse cx="6" cy="18" rx="3" ry="2.5"/><ellipse cx="17" cy="16" rx="3" ry="2.5"/>',
};
const ico = (id: string) =>
	`<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${glyphs[id] || ""}</svg>`;
const emblem =
	'<svg class="emblem" viewBox="0 0 64 60" aria-hidden="true"><path fill="#ffdd8a" stroke="#173e3b" stroke-width="2.3" d="M17 27 23 10l12 5-4 18z"/><path fill="#f28e79" stroke="#173e3b" stroke-width="2.3" d="m29 32 4-15 12-7 5 11-11 14z"/><path fill="#9ad6c1" stroke="#173e3b" stroke-width="2.3" d="m7 27 22 8 27-7-5 20-23 7L11 47z"/><path fill="#fff0be" stroke="#173e3b" stroke-width="2.3" d="m4 25 22 6 4 7-22-6zm25 7 29-8 2 8-28 8z"/><path d="m30 40-1 13M12 40l11 3m16-1 9-3M13 8l2 6M4 17l5 2M48 3l-3 4" fill="none" stroke="#173e3b" stroke-width="2.4" stroke-linecap="round"/></svg>';
const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
	document.getElementById(id) as T;
const esc = (s: string) =>
	s.replace(
		/[&<>"']/g,
		(c) =>
			({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
				c
			]!,
	);
const asset = (s: string) =>
	new URL(
		import.meta.env.BASE_URL + s.replace(/^\.\//, "").replace(/^\//, ""),
		document.baseURI,
	).href;

const STARTER_COINS = 30;
const basePrefs: Preferences = {
	appearance: "auto",
	musicVolume: 0.32,
	sfxVolume: 0.72,
};
function compatible(s: SaveData) {
	const t = themes.find((t) => t.id === s.themeId);
	if (!t) return false;
	// A scene-based save must use the exact registered painted room and its
	// matching aspect. An unavailable/unknown scene is never replaced silently
	// with a tabletop; the existing recovery behavior protects that save.
	if (s.level.sceneId) {
		const registered = sceneById(s.level.sceneId);
		if (
			!registered ||
			registered.themeId !== s.themeId ||
			Math.abs(
				s.level.width /
					s.level.height /
					(registered.width / registered.height) -
					1,
			) > 0.005
		)
			return false;
	}
	const byType = new Map(t.items.map((k) => [k.typeId, k]));
	return (
		s.level.items.every((it) => {
			const cat = byType.get(it.typeId);
			return cat && it.variant >= 0 && it.variant < cat.variants.length;
		}) && s.level.quotas.every((q) => byType.has(q.typeId))
	);
}
let saved = loadSave();
const unavailablePack = !!saved && !compatible(saved);
if (unavailablePack) saved = null;
let prefs = { ...(saved?.preferences || basePrefs) },
	number = saved?.levelNumber || 1;
let theme = themes.find((t) => t.id === saved?.themeId) || themes[0];
let level = saved?.level || generateLevel(theme, number),
	state = saved?.state || initialState(level, STARTER_COINS);
let itemMap = new Map(level.items.map((i) => [i.id, i])),
	cats = new Map(theme.items.map((i) => [i.typeId, i]));
let panel:
	| "settings"
	| "restart"
	| "new-game"
	| "space"
	| "help"
	| "stats"
	| "install"
	| "backup"
	| "conflict"
	| null = null;
let resetSnapshot: string | null = null;
let backupChoice: {
	time: number;
	index: number;
	level: number;
	count: number;
} | null = null;
let cloud: ReturnType<typeof createCloud> = null,
	noticeTimer = 0,
	hintTimer = 0;
const cloudInvite = new CloudInvite({
	cloud: () => cloud,
	storage: (() => {
		try {
			return window.localStorage;
		} catch {
			return null;
		}
	})(),
	changed: () => renderInstallOffer(),
	online: () => navigator.onLine,
});
let cloudSyncTimer = 0,
	initialized = false,
	writable = false;
let cameraMode: "default" | "fit" | "custom" = "default";
let zoom = 1,
	left = 0,
	top = 0,
	fitScale = 1,
	maxZoom = 3,
	lastViewW = 0,
	lastViewH = 0,
	scale = 1;
let tileNodes = new Map<string, HTMLButtonElement>(),
	lastFocus: HTMLElement | null = null;
const image = (type: string, variant: number) => {
	const c = cats.get(type);
	return c
		? asset(c.variants[variant % c.variants.length] || c.variants[0])
		: "";
};
const encodeName = (type: string) => esc(cats.get(type)?.label || type);
const current = (): SaveData => ({
	version: 1,
	levelNumber: number,
	themeId: theme.id,
	coins: state.coins,
	state,
	level,
	preferences: prefs,
});
function save() {
	if (!initialized || !canWriteLocal() || unavailablePack) return;
	try {
		if (!saveProgress(current()))
			notify(
				"This room is available for this session only. Browser storage is unavailable.",
			);
	} catch {
		notify("This browser couldn’t save your progress. Keep this tab open.");
	}
	if (cloud?.connected && !cloud.pending) {
		clearTimeout(cloudSyncTimer);
		cloudSyncTimer = window.setTimeout(
			() =>
				void cloud
					?.sync()
					.catch(() =>
						notify("Cloud sync paused. Your room stays on this device."),
					),
			1600,
		);
	}
}
function notify(message: string) {
	const box = $("notice");
	box.textContent = message;
	box.hidden = false;
	clearTimeout(noticeTimer);
	noticeTimer = window.setTimeout(() => (box.hidden = true), 3600);
}
function engageStats() {
	if (
		canWriteLocal() &&
		!unavailablePack &&
		!panel &&
		document.visibilityState === "visible"
	)
		stats.engage();
}
function readOnly() {
	if (unavailablePack) {
		notify(
			"Your saved room needs a different game update. Your progress hasn’t been changed.",
		);
		return true;
	}
	if (canWriteLocal()) return false;
	notify(
		localSaveStatus() === "readonly"
			? "This room is open in another tab. Close it there to play here."
			: "Waiting for your saved room. Try again in a moment.",
	);
	return true;
}
function owns() {
	const active = canWriteLocal();
	const gained = initialized && !writable && active;
	writable = active;
	if (gained) {
		stats.refresh();
		const latest = reloadLocal();
		if (latest && compatible(latest)) applySave(latest);
		else if (!latest && !unavailablePack) save();
	}
	if (initialized) {
		stats.setForeground(
			active &&
				!unavailablePack &&
				!panel &&
				document.visibilityState === "visible",
		);
		renderHeader();
		renderInstallOffer();
		if (panel === "settings" || panel === "new-game") renderPanel();
	}
}
function applySave(s: SaveData) {
	const t = themes.find((x) => x.id === s.themeId);
	if (!t || !compatible(s)) {
		throw Error("This room uses assets that aren’t installed.");
	}
	prefs = { ...s.preferences };
	number = s.levelNumber;
	theme = t;
	level = s.level;
	state = s.state;
	resetBoard();
	paint();
}
let dismissedCloudChoice = "";
function choiceKey() {
	return cloud
		? [cloud.status, cloud.cloudUpdatedAt, cloud.accountEmail].join("/")
		: "";
}
function cloudChanged() {
	if (!initialized) return;
	renderInstallOffer();
	if (
		(cloud?.status === "conflict" ||
			(cloud?.status === "preview" && cloud?.other)) &&
		panel !== "conflict" &&
		dismissedCloudChoice !== choiceKey()
	)
		openPanel("conflict");
	else if (panel === "settings" || panel === "conflict") renderPanel();
}

$("app").innerHTML =
	`<main class="cabinet" aria-label="Curio Cove game"><header class="mast"><div class="wordmark">${emblem}<span>Curio <i>Cove</i></span></div><div class="room-heading"><div class="room-no"><span class="cove-label">Curio Cove · </span><span id="room-no"></span></div><h1 id="room-name"></h1></div><div class="header-tools"><div class="wallet" aria-label="Coin balance">${ico("coin")}<b id="coins"></b></div><button class="icon-button settings-btn" id="settings" aria-label="Open settings">${ico("menu")}</button></div></header>
<aside id="install-offer" class="install-offer" aria-label="Install Curio Cove" hidden><img class="install-art" src="${asset("icons/icon-192.png")}" alt=""><span class="cloud-invite-icon" hidden aria-hidden="true">${ico("cloud")}</span><div class="install-copy"><b>Take Curio Cove with you</b><small>Play from your home screen.</small></div><button id="offer-sign-in" type="button" class="install-action google-invite" aria-label="Sign in with Google for cloud saves" hidden><span class="google-g" aria-hidden="true"><svg viewBox="0 0 48 48" width="17" height="17"><path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.5 9.5 0 0 1-4.1 6.2v5.2h6.6c3.8-3.5 6.1-8.7 6.1-15.1z"/><path fill="#34A853" d="M24 44c5.4 0 9.9-1.8 13.5-4.4l-6.6-5.2c-1.8 1.2-4.1 1.9-6.9 1.9-5.2 0-9.6-3.5-11.2-8.2H6v5.4A20 20 0 0 0 24 44z"/><path fill="#FBBC05" d="M12.8 28.1a11.8 11.8 0 0 1 0-8.2v-5.4H6a20 20 0 0 0 0 19l6.8-5.4z"/><path fill="#EA4335" d="M24 11.7c2.9 0 5.6 1 7.7 3l5.8-5.8A19.3 19.3 0 0 0 24 4 20 20 0 0 0 6 14.5l6.8 5.4c1.6-4.7 6-8.2 11.2-8.2z"/></svg></span> Sign in</button><button id="offer-install" type="button" class="install-action">${ico("download")} Install</button><button id="offer-dismiss" type="button" class="install-dismiss" aria-label="Dismiss install offer">${ico("x")}</button></aside>
<div class="play-layout"><aside class="supply"><section class="orders" aria-label="Active baskets"><div class="orders-heading"><span class="find-label">${ico("basket")} Find for your baskets</span><div class="room-progress"><span class="progress-count" aria-label="Items sorted"><b id="sorted"></b> sorted</span><span class="progress-track" id="progress" role="progressbar" aria-label="Room progress"><i></i></span></div></div><div id="baskets" class="baskets"></div></section><div class="desk-note"><span>${ico("hand")}</span><div><b>Pick up and sort</b><p>Tap an uncovered item. Matches go to a basket; extras wait in your tray. Drag to explore the room.</p></div></div></aside>
<div class="workbench"><section class="stage" id="stage" aria-label="Illustrated search area"><div id="viewport" tabindex="0" role="group" aria-label="Search the room. Drag to explore, pinch to zoom. Use arrow keys to pan."><div id="world"><div id="surfaces" aria-hidden="true"></div><div id="pieces"></div></div></div><span id="notice" role="status" aria-live="polite" hidden></span><div id="win" hidden></div><span id="announcer" class="sr-only" aria-live="polite" aria-atomic="true"></span></section><section class="holding" aria-label="Holding tray"><div class="tray-label"><strong>${ico("tray")} Tray</strong><small id="holding-count"></small></div><div class="tray" id="tray"></div></section><div class="action-dock"><div class="scene-controls" role="group" aria-label="Room navigation"><span id="pan-cue" class="pan-cue" aria-hidden="true">${ico("hand")} Drag to explore</span><div class="zoom-bar"><button id="out" title="Zoom out" aria-label="Zoom out">${ico("minus")}</button><button id="fit" title="Reset zoom and center" aria-label="Reset view">${ico("fit")}</button><button id="in" title="Zoom in" aria-label="Zoom in">${ico("plus")}</button></div></div><nav class="tool-row" aria-label="Game tools"><button id="undo" aria-label="Undo">${ico("undo")}<span class="undo-label">Undo</span></button><button id="hint">${ico("hint")} Hint <small>${HINT_COST} ${ico("coin")}</small></button><button id="about" class="help-button" aria-label="How to play">?</button></nav></div></div></div></main><dialog id="sheet" aria-labelledby="sheet-title"><div class="sheet-shell"><div class="sheet-heading"><div><span class="overline">CURIO COVE</span><h2 id="sheet-title"></h2></div><button class="icon-button close-sheet" id="close" aria-label="Close dialog">${ico("x")}</button></div><div id="sheet-body"></div></div></dialog>`;

function renderHeader() {
	document.documentElement.dataset.appearance = prefs.appearance;
	document.documentElement.dataset.roomTheme = theme.id;
	document.documentElement.style.setProperty("--theme-paper", theme.palette.bg);
	document.documentElement.style.setProperty("--theme-panel", theme.palette.ui);
	document.documentElement.style.setProperty("--theme-ink", theme.palette.text);
	document.documentElement.style.setProperty(
		"--world-accent",
		theme.palette.accent,
	);
	$("coins").textContent = String(state.coins);
	$("room-no").textContent = "ROOM " + String(number).padStart(2, "0");
	$("room-name").textContent = theme.name;
	$("sorted").textContent = state.sorted + " / " + level.items.length;
	$("progress").setAttribute("aria-valuemax", String(level.items.length));
	$("progress").setAttribute("aria-valuenow", String(state.sorted));
	$("progress").setAttribute("aria-valuemin", "0");
	($("progress").firstElementChild as HTMLElement).style.width =
		(state.sorted / level.items.length) * 100 + "%";
	setAudioPreferences(prefs.musicVolume, prefs.sfxVolume);
}
function baskets() {
	const el = $("baskets"),
		patterns = basketPatterns(state.remaining, itemMap);
	el.innerHTML = state.active
		.map((q, i) => {
			const { shown, more } = patterns.get(q.typeId) ?? { shown: [], more: 0 };
			const label = encodeName(q.typeId);
			const patternLabel = `${shown.length} of ${shown.length + more} remaining designs shown`;
			const thumbs = shown
				.map(
					(variant) =>
						`<img alt="" src="${esc(image(q.typeId, variant))}" draggable="false">`,
				)
				.join("");
			return `<div role="group" class="basket basket-${i}" data-quota="${esc(q.typeId)}" data-quota-id="${esc(q.id)}" aria-label="${label}, ${q.filled} of ${q.target}. ${patternLabel}"><div class="pattern-strip" aria-hidden="true">${thumbs}${more ? `<span class="pattern-more" title="${more} additional matching designs">+${more}</span>` : ""}</div><div class="basket-caption"><strong>${label}</strong><span class="quota-count">${q.filled}<i>/</i>${q.target}</span></div></div>`;
		})
		.join("");
	if (!state.active.length)
		el.innerHTML = '<p class="all-filled">All baskets filled!</p>';
}
function tray() {
	const e = $("tray");
	$("holding-count").textContent = state.held.length + " / " + state.capacity;
	e.style.setProperty(
		"--slots",
		String(state.capacity + (state.capacity < MAX_CAPACITY ? 1 : 0)),
	);
	e.innerHTML =
		Array.from({ length: state.capacity }, (_, i) => {
			const it = itemMap.get(state.held[i]);
			return `<div class="slot${it ? " occupied" : ""}"${it ? ` data-held-item="${esc(it.id)}"` : ""} aria-label="${it ? encodeName(it.typeId) : "Empty holding slot"}">${it ? `<img src="${esc(image(it.typeId, it.variant))}" alt="${encodeName(it.typeId)}">` : '<i aria-hidden="true"></i>'}</div>`;
		}).join("") +
		(state.capacity < MAX_CAPACITY
			? `<button class="slot add-slot" id="add-slot" title="Add a holding slot" aria-label="Add an extra holding slot for ${OVERFLOW_COST} coins">${ico("plus")}</button>`
			: "");
	if ($("add-slot")) $("add-slot").onclick = () => openPanel("space");
}
// The square touch target is only a fallback. A tap on a visible sprite
// takes precedence over the transparent margins of another sprite above it.
const alphaMasks = new Map<string, Uint8ClampedArray>();
const MASK_SIZE = 48;
function rememberMask(im: HTMLImageElement) {
	if (alphaMasks.has(im.src) || !im.naturalWidth) return;
	try {
		const canvas = document.createElement("canvas");
		canvas.width = canvas.height = MASK_SIZE;
		const ctx = canvas.getContext("2d", { willReadFrequently: true });
		if (!ctx) return;
		const factor = MASK_SIZE / Math.max(im.naturalWidth, im.naturalHeight),
			w = im.naturalWidth * factor,
			h = im.naturalHeight * factor;
		ctx.drawImage(im, (MASK_SIZE - w) / 2, (MASK_SIZE - h) / 2, w, h);
		alphaMasks.set(im.src, ctx.getImageData(0, 0, MASK_SIZE, MASK_SIZE).data);
	} catch {
		/* no readable pixel data; touch targets remain usable */
	}
}
function pick(it: BoardItem) {
	if (Date.now() < ignoreUntil || panel || readOnly()) return;
	startMusic();
	accept(tapItem(level, state, it.id), it);
}
function spriteUnderPointer(clientX: number, clientY: number) {
	const r = viewport.getBoundingClientRect(),
		x = (clientX - r.left - left) / scale,
		y = (clientY - r.top - top) / scale;
	const candidates = state.remaining
		.map((id) => itemMap.get(id)!)
		.sort((a, b) => b.layer - a.layer);
	let nearest: BoardItem | null = null,
		minDistance = Infinity;
	for (const it of candidates) {
		const dx = x - it.x,
			dy = y - it.y,
			angle = (it.angle * Math.PI) / 180;
		const u = (dx * Math.cos(angle) + dy * Math.sin(angle)) / it.size + 0.5,
			v = (-dx * Math.sin(angle) + dy * Math.cos(angle)) / it.size + 0.5;
		const im = tileNodes.get(it.id)?.querySelector("img");
		if (im && u >= 0 && u < 1 && v >= 0 && v < 1) {
			const mask = alphaMasks.get(im.src);
			if (
				mask &&
				mask[
					(Math.floor(v * MASK_SIZE) * MASK_SIZE + Math.floor(u * MASK_SIZE)) *
						4 +
						3
				] >= 48
			)
				return it;
		}
		const half = Math.max(it.size / 2, 22 / scale),
			dist = Math.hypot(dx, dy);
		if (
			Math.abs(dx) <= half &&
			Math.abs(dy) <= half &&
			dist < minDistance &&
			isExposed(level, state, it.id)
		) {
			nearest = it;
			minDistance = dist;
		}
	}
	return nearest;
}
function activeRoomScene() {
	return level.sceneId ? sceneById(level.sceneId) : undefined;
}
function itemSceneZone(it: BoardItem) {
	const scene = activeRoomScene();
	if (!scene) return undefined;
	const source = cats.get(it.typeId)?.variants[it.variant];
	const rows = source ? SPRITE_MASKS[source] : undefined;
	return scene.zones
		.filter((z) => itemTouchesZone(level, it, z, rows))
		.sort(
			(a, b) =>
				a.width * a.height - b.width * b.height || a.id.localeCompare(b.id),
		)[0];
}
function makeTile(it: BoardItem) {
	const b = document.createElement("button");
	b.className = "piece";
	b.dataset.item = it.id;
	b.dataset.type = it.typeId;
	b.dataset.piled = String(it.blockedBy.length > 0);
	const zone = itemSceneZone(it);
	if (zone) {
		b.dataset.zone = zone.id;
		b.dataset.zoneKind = zone.kind;
	}
	b.style.left = it.x + "px";
	b.style.top = it.y + "px";
	b.style.setProperty("--size", String(it.size) + "px");
	b.style.setProperty("--angle", String(it.angle) + "deg");
	b.style.zIndex = String(it.layer + 2);
	const im = document.createElement("img");
	im.onload = () => rememberMask(im);
	im.src = image(it.typeId, it.variant);
	if (im.complete) rememberMask(im);
	im.alt = "";
	im.draggable = false;
	b.append(im);
	b.onclick = (e) => {
		// Zero-detail activation comes from keyboard, accessibility or script.
		if (e.detail === 0) {
			e.stopPropagation();
			pick(it);
		}
	};
	return b;
}
function pieces() {
	const remain = new Set(state.remaining);
	for (const [id, el] of tileNodes) {
		if (!remain.has(id)) {
			el.remove();
			tileNodes.delete(id);
		}
	}
	for (const id of state.remaining) {
		const it = itemMap.get(id);
		if (!it) continue;
		let el = tileNodes.get(id);
		if (!el) {
			el = makeTile(it);
			tileNodes.set(id, el);
			$("pieces").append(el);
		}
		const free = isExposed(level, state, id);
		el.dataset.exposed = String(free);
		el.classList.toggle("hinted", state.hint === id);
		el.setAttribute(
			"aria-label",
			(cats.get(it.typeId)?.label || it.typeId) + (free ? "" : ", covered"),
		);
		el.setAttribute("aria-disabled", free ? "false" : "true");
		el.tabIndex = free ? 0 : -1;
	}
}
// Decorative platform art is generated independently of the interactive pieces.
// The optional geometry catalogue describes the ACTUAL usable top face after
// cropping; native images never stretch, and a fitted illustration fills only
// the material of a procedurally sized platform when its proportions differ.
type PlatformArt = {
	path: string;
	width: number;
	height: number;
	top: [number, number][];
	themes: string[];
	kind?: "riser" | "box" | "tray" | "mat";
};
type VisualSurface = {
	id: string;
	x: number;
	y: number;
	width: number;
	depth: number;
	height: number;
	type: "riser" | "box" | "tray" | "mat";
	angle?: number;
};
const platformCatalog = Object.values(
	import.meta.glob<PlatformArt[]>("./platform-art.json", {
		eager: true,
		import: "default",
	}),
)
	.flat()
	.filter(
		(a) =>
			a.top?.length === 4 &&
			a.width > 0 &&
			a.height > 0 &&
			a.top.every((p) => p.every(Number.isFinite)),
	);
type Material = {
	top: string;
	light: string;
	edge: string;
	face: string;
	dark: string;
	kind: "wood" | "linen" | "enamel";
};
const materials: Record<string, Material[]> = {
	classroom: [
		{
			top: "#e7c99b",
			light: "#ffedc7",
			edge: "#9b7246",
			face: "#ba8c57",
			dark: "#80552d",
			kind: "wood",
		},
		{
			top: "#c6e0d4",
			light: "#f0f8dc",
			edge: "#629786",
			face: "#78b19e",
			dark: "#437f6f",
			kind: "enamel",
		},
	],
	antique: [
		{
			top: "#c0a777",
			light: "#e4c99a",
			edge: "#796040",
			face: "#927247",
			dark: "#57402b",
			kind: "wood",
		},
		{
			top: "#9eae8c",
			light: "#c6d4b0",
			edge: "#665f45",
			face: "#837f58",
			dark: "#4c5039",
			kind: "linen",
		},
	],
	craft: [
		{
			top: "#efcbdc",
			light: "#fbe6ed",
			edge: "#ba819d",
			face: "#cc93b1",
			dark: "#925a7d",
			kind: "enamel",
		},
		{
			top: "#c5d7ec",
			light: "#edf3ff",
			edge: "#8d9fc8",
			face: "#8daac9",
			dark: "#697fa9",
			kind: "enamel",
		},
	],
	poolside: [
		{
			top: "#efe1ba",
			light: "#ffefd5",
			edge: "#b39365",
			face: "#c69e69",
			dark: "#8f6a45",
			kind: "linen",
		},
		{
			top: "#a8d9d6",
			light: "#dcf6f0",
			edge: "#589ea2",
			face: "#6fb6b8",
			dark: "#4e828c",
			kind: "enamel",
		},
	],
	bakery: [
		{
			top: "#ffe6c9",
			light: "#fff8e4",
			edge: "#ccab80",
			face: "#d3ab84",
			dark: "#a57b55",
			kind: "wood",
		},
		{
			top: "#f7d3ce",
			light: "#fff1e9",
			edge: "#c88e89",
			face: "#db9a91",
			dark: "#a76968",
			kind: "enamel",
		},
	],
	"toy-shop": [
		{
			top: "#e3cc9f",
			light: "#fff0cc",
			edge: "#ae8f5f",
			face: "#c2a578",
			dark: "#87683f",
			kind: "wood",
		},
		{
			top: "#a8d9ca",
			light: "#e2f2d9",
			edge: "#74a498",
			face: "#82b8ac",
			dark: "#578b7f",
			kind: "enamel",
		},
	],
	kitchen: [
		{
			top: "#ece3c2",
			light: "#fff8e0",
			edge: "#95926e",
			face: "#b1b78c",
			dark: "#777e52",
			kind: "enamel",
		},
		{
			top: "#d9b98d",
			light: "#fee7bd",
			edge: "#9e794b",
			face: "#c29b61",
			dark: "#85653f",
			kind: "wood",
		},
	],
	"garden-shop": [
		{
			top: "#e9cfac",
			light: "#fff2d5",
			edge: "#b89971",
			face: "#bf9673",
			dark: "#977451",
			kind: "wood",
		},
		{
			top: "#c5d8b0",
			light: "#eaf0ca",
			edge: "#8eaa84",
			face: "#a3bc90",
			dark: "#758f63",
			kind: "enamel",
		},
	],
	"lost-property": [
		{
			top: "#d8c4a4",
			light: "#f6e7c3",
			edge: "#a28558",
			face: "#b59668",
			dark: "#806441",
			kind: "wood",
		},
		{
			top: "#a8bab1",
			light: "#d1dfcf",
			edge: "#778d80",
			face: "#849b8c",
			dark: "#536c61",
			kind: "linen",
		},
	],
	holiday: [
		{
			top: "#e8d2af",
			light: "#fff0c9",
			edge: "#aa8861",
			face: "#ba9367",
			dark: "#895d3a",
			kind: "wood",
		},
		{
			top: "#c7d3b5",
			light: "#edf0cf",
			edge: "#829c7b",
			face: "#98b092",
			dark: "#546d56",
			kind: "linen",
		},
	],
	"music-studio": [
		{
			top: "#d6ccdf",
			light: "#f5e9f6",
			edge: "#9b8da9",
			face: "#a499b3",
			dark: "#756783",
			kind: "linen",
		},
		{
			top: "#dfb98c",
			light: "#fce3b9",
			edge: "#a78361",
			face: "#b08a61",
			dark: "#755636",
			kind: "wood",
		},
	],
};
function platformGeometry(art: PlatformArt) {
	const points = art.top.map(([u, v]) => ({
		x: u * art.width,
		y: v * art.height,
	}));
	const x = points.reduce((n, p) => n + p.x, 0) / points.length;
	const y = points.reduce((n, p) => n + p.y, 0) / points.length;
	const width =
		Math.max(...points.map((p) => p.x)) - Math.min(...points.map((p) => p.x));
	const depth =
		Math.max(...points.map((p) => p.y)) - Math.min(...points.map((p) => p.y));
	const edges = points.map((a, i) => {
		const b = points[(i + 1) % points.length],
			dx = b.x - a.x,
			dy = b.y - a.y,
			len = Math.hypot(dx, dy);
		const nx = -dy / Math.max(1, len),
			ny = dx / Math.max(1, len);
		return {
			nx,
			ny,
			d: Math.max(1, Math.abs((x - a.x) * nx + (y - a.y) * ny)),
		};
	});
	return { x, y, width, depth, edges };
}
function choosePlatformArt(
	s: VisualSurface,
	used: Map<string, number>,
): PlatformArt[] {
	const matching = platformCatalog.filter((a) => a.themes?.includes(theme.id));
	return matching.slice().sort((a, b) => {
		const score = (art: PlatformArt) => {
			const g = platformGeometry(art);
			const themeBonus =
				theme.id === "antique" && art.path.includes("/surfaces/") ? -0.23 : 0;
			return (
				Math.abs(Math.log(g.width / g.depth / (s.width / s.depth))) +
				(art.kind && art.kind !== s.type ? 0.37 : 0) +
				themeBonus +
				(used.get(art.path) || 0) * 0.25
			);
		};
		return score(a) - score(b) || a.path.localeCompare(b.path);
	});
}
function contactFootprint(s: VisualSurface): VisualSurface {
	const assigned = level.items.filter(
		(it) =>
			Math.abs(it.x - s.x) <= s.width / 2 &&
			Math.abs(it.y - s.y) <= s.depth / 2,
	);
	// Rounded, tapered silhouettes may naturally hang over a tray rim; their
	// full hit rectangles are much larger than the area touching the surface.
	const width = Math.min(
		s.width,
		Math.max(
			s.width * 0.72,
			...assigned.map((it) => Math.abs(it.x - s.x) * 2 + it.size * 0.68 + 14),
		),
	);
	const depth = Math.min(
		s.depth,
		Math.max(
			s.depth * 0.68,
			...assigned.map((it) => Math.abs(it.y - s.y) * 2 + it.size * 0.62 + 14),
		),
	);
	return { ...s, width, depth };
}
function noNeighborTopOverlap(
	s: VisualSurface,
	topLeft: number,
	topY: number,
	topW: number,
	topD: number,
) {
	return !(level.surfaces || []).some((other) => {
		if (other.id === s.id) return false;
		const iw =
			Math.min(topLeft + topW, other.x + other.width / 2) -
			Math.max(topLeft, other.x - other.width / 2);
		const ih =
			Math.min(topY + topD, other.y + other.depth / 2) -
			Math.max(topY, other.y - other.depth / 2);
		return iw > 8 && ih > 8;
	});
}
function fittedPlatform(
	s: VisualSurface,
	art: PlatformArt,
): HTMLImageElement | null {
	const g = platformGeometry(art),
		contact = contactFootprint(s);
	const ratio = Math.max(
		...g.edges.map(
			(e) =>
				((Math.abs(e.nx) * contact.width) / 2 +
					(Math.abs(e.ny) * contact.depth) / 2) /
				e.d,
		),
	);
	if (
		!Number.isFinite(ratio) ||
		ratio <= 0 ||
		g.width * ratio > s.width * 1.4 ||
		g.depth * ratio > s.depth * 1.4
	)
		return null;
	const w = art.width * ratio,
		h = art.height * ratio,
		left = s.x - g.x * ratio,
		top = s.y - g.y * ratio;
	const topX = s.x - (g.width * ratio) / 2,
		topY = s.y - (g.depth * ratio) / 2;
	if (!noNeighborTopOverlap(s, topX, topY, g.width * ratio, g.depth * ratio))
		return null;
	if (
		left < -16 ||
		top < -16 ||
		left + w > level.width + 16 ||
		top + h > level.height + 40
	)
		return null;
	if (h > s.depth + Math.max(90, s.height * 2.1)) return null;
	const im = new Image();
	im.src = asset(art.path);
	im.className = "surface-artwork";
	im.alt = "";
	im.draggable = false;
	im.style.cssText = `left:${left}px;top:${top}px;width:${w}px;height:${h}px;`;
	return im;
}
function slicedPlatform(
	s: VisualSurface,
	art: PlatformArt,
	i: number,
): SVGSVGElement | null {
	// Empty wooden/painted display pieces can be shortened like nine-slice
	// artwork. Keep both original corner/side/front ends at uniform native
	// scale; remove only an unoccupied middle strip. No stretched text, art,
	// handles, or collectible imagery. Rounded wicker/drawers stay uncut.
	if (/(?:dresser|wicker-tray)\.webp$/.test(art.path)) return null;
	const g = platformGeometry(art),
		contact = contactFootprint(s);
	const ratio = (contact.depth + 4) / g.depth;
	const pts = art.top.map(([u, v]) => ({
		x: u * art.width * ratio,
		y: v * art.height * ratio,
	}));
	const fullTopW = g.width * ratio,
		fullTopD = g.depth * ratio;
	const flatTopW = Math.min(
		Math.abs(pts[1].x - pts[0].x),
		Math.abs(pts[2].x - pts[3].x),
	);
	const skewAllowance = Math.max(0, fullTopW - flatTopW);
	const targetW = Math.min(
		s.width + 12,
		Math.max(s.width * 0.82, contact.width + skewAllowance + 3),
	);
	const cut = fullTopW - targetW;
	if (cut < 3 || cut / fullTopW > 0.69 || targetW < contact.width) return null;
	const nativeW = art.width * ratio,
		nativeH = art.height * ratio,
		center = g.x * ratio;
	const seam = center - cut / 2,
		w = nativeW - cut,
		h = nativeH,
		left = s.x - seam,
		top = s.y - g.y * ratio;
	if (!Number.isFinite(w) || w <= 0 || seam < 20 || seam > w - 20) return null;
	if (
		left < -16 ||
		top < -16 ||
		left + w > level.width + 16 ||
		top + h > level.height + 40
	)
		return null;
	if (
		!noNeighborTopOverlap(
			s,
			s.x - targetW / 2,
			s.y - fullTopD / 2,
			targetW,
			fullTopD,
		)
	)
		return null;
	if (h > s.depth + Math.max(96, s.height * 2.1)) return null;
	const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
	svg.setAttribute("class", "surface-artwork surface-sliced");
	svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
	svg.style.cssText = `left:${left}px;top:${top}px;width:${w}px;height:${h}px;`;
	const uid = `slicedPile${i}`,
		href = esc(asset(art.path));
	svg.innerHTML = `<defs><clipPath id="${uid}l"><rect width="${seam + 0.45}" height="${h}"/></clipPath><clipPath id="${uid}r"><rect x="${seam}" width="${w - seam}" height="${h}"/></clipPath></defs><image href="${href}" width="${nativeW}" height="${nativeH}" clip-path="url(#${uid}l)"/><image href="${href}" x="-${cut}" width="${nativeW}" height="${nativeH}" clip-path="url(#${uid}r)"/>`;
	return svg;
}
function drawnPlatform(
	s: VisualSurface,
	i: number,
	m: Material,
	art: PlatformArt | null,
): SVGSVGElement {
	const w = s.width,
		d = s.depth,
		h = Math.max(s.type === "mat" ? 4 : 10, s.height),
		slant = Math.min(15, w * 0.035, d * 0.065),
		rim = Math.min(5, h * 0.14);
	// Rounded shallow 3/4 projection. The top is almost rectangular so the
	// engine's physical sprite footprints sit on it; both visible sides carry
	// their own shading rather than a flat card or a uniform drop shadow.
	const topFace = `${slant},0 ${w},0 ${w - slant},${d} 0,${d}`;
	const front = `0,${d} ${w - slant},${d} ${w - slant},${d + h} 0,${d + h}`;
	const side = `${w},0 ${w - slant},${d} ${w - slant},${d + h} ${w},${h}`;
	const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
	svg.setAttribute("viewBox", `0 0 ${w} ${d + h}`);
	svg.setAttribute("width", String(w));
	svg.setAttribute("height", String(d + h));
	svg.setAttribute("class", "surface-drawn");
	svg.style.cssText = `left:${s.x - w / 2}px;top:${s.y - d / 2}px;width:${w}px;height:${d + h}px;`;
	const uid = `pile${i}`;
	const weave =
		m.kind === "linen"
			? '<path d="M0 0V12M6 0V12M0 2H12M0 8H12" stroke="#fff" stroke-opacity=".14" stroke-width=".8"/><path d="M3 0V12M9 0V12" stroke="#47372a" stroke-opacity=".09" stroke-width=".8"/>'
			: m.kind === "wood"
				? '<path d="M-18 5Q14 0 49 4T110 7M-10 15Q20 20 58 15T115 16M-8 27Q21 22 56 26T111 27" fill="none" stroke="#634927" stroke-width=".8" stroke-opacity=".15"/><path d="M-3 9Q37 7 80 9M-2 21Q33 22 96 20" stroke="#fff9da" stroke-opacity=".26" fill="none" stroke-width="1.2"/>'
				: '<path d="M0 11H12M6 0V12" stroke="#fff" stroke-opacity=".08" stroke-width=".65"/>';
	let texture = "";
	if (art) {
		const g = platformGeometry(art),
			hw = g.width * 0.24,
			hd = g.depth * 0.24;
		const factor = Math.min(
			1,
			...g.edges.map((e) => e.d / (Math.abs(e.nx) * hw + Math.abs(e.ny) * hd)),
		);
		const cw = hw * 2 * factor,
			ch = hd * 2 * factor;
		if (cw >= 8 && ch >= 8)
			texture = `<pattern id="${uid}art" patternUnits="userSpaceOnUse" width="${w}" height="${d}" viewBox="${g.x - cw / 2} ${g.y - ch / 2} ${cw} ${ch}" preserveAspectRatio="xMidYMid slice"><image href="${esc(asset(art.path))}" width="${art.width}" height="${art.height}"/></pattern>`;
	}
	const rimPath = `M${slant + 7} 6 L${w - 8} 6 L${w - slant - 6} ${d - 6} L8 ${d - 6} Z`;
	svg.innerHTML = `<defs>
		<linearGradient id="${uid}top" x1="0.06" y1="0" x2=".92" y2="1"><stop stop-color="${m.light}"/><stop offset="1" stop-color="${m.top}"/></linearGradient>
		<linearGradient id="${uid}front" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${m.face}"/><stop offset=".18" stop-color="${m.face}"/><stop offset="1" stop-color="${m.dark}"/></linearGradient>
		<linearGradient id="${uid}side" x1="0" y1="0" x2="1" y2=".4"><stop stop-color="${m.face}"/><stop offset="1" stop-color="${m.edge}"/></linearGradient>
		<pattern id="${uid}grain" patternUnits="userSpaceOnUse" width="${m.kind === "wood" ? 105 : 12}" height="${m.kind === "wood" ? 32 : 12}">${weave}</pattern>
		${texture}
	</defs>
	<polygon points="${side}" fill="url(#${uid}side)" stroke="${m.dark}" stroke-opacity=".8" stroke-width="1.3" stroke-linejoin="round"/>
	<polygon points="${front}" fill="url(#${uid}front)" stroke="${m.dark}" stroke-opacity=".8" stroke-width="1.3" stroke-linejoin="round"/>
	<polygon points="${topFace}" fill="url(#${uid}top)" stroke="${m.edge}" stroke-opacity=".88" stroke-width="1.7" stroke-linejoin="round"/>
	${texture ? `<polygon points="${topFace}" fill="url(#${uid}art)" opacity=".87"/>` : `<polygon points="${topFace}" fill="url(#${uid}grain)"/>`}
	<path d="M${slant + 2} 1.5H${w - 3} M1.5 ${d - 1} H${w - slant - 2}" fill="none" stroke="${m.light}" stroke-width="${Math.max(1.4, rim * 0.7)}" stroke-opacity=".83" stroke-linecap="round"/>
	<path d="M2 ${d + Math.min(h * 0.23, 8)} H${w - slant - 2}" stroke="${m.edge}" stroke-opacity=".55" stroke-width="1.3"/>
	${s.type === "tray" || s.type === "mat" ? `<path d="${rimPath}" fill="none" stroke="${m.edge}" stroke-opacity=".36" stroke-width="${Math.max(1.5, rim * 0.65)}" stroke-linejoin="round"/>` : ""}
	${s.type === "box" && d > 80 && h > 25 ? `<path d="M${w * 0.42} ${d + h * 0.32}h${w * 0.1}l-1 ${h * 0.22}h-${w * 0.1 - 2}z" fill="${m.dark}" opacity=".5"/><path d="M${w * 0.432} ${d + h * 0.35}h${w * 0.076}" stroke="${m.light}" stroke-opacity=".65" stroke-width="1.3" stroke-linecap="round"/>` : ""}
	`;
	return svg;
}
function renderSurfaces() {
	const host = $("surfaces");
	host.replaceChildren();
	// Old saved boards remain exactly unchanged, and the surface placements use
	// only immutable engine level geometry, never what's currently left to sort.
	const surfaces = (
		(level as typeof level & { surfaces?: VisualSurface[] }).surfaces || []
	)
		.slice()
		.sort(
			(a, b) => a.y + a.depth / 2 + a.height - (b.y + b.depth / 2 + b.height),
		);
	const palette = materials[theme.id] || materials.classroom;
	const used = new Map<string, number>(),
		occupied: { x: number; y: number; w: number; h: number }[] = [];
	const bounds = (visual: SVGSVGElement | HTMLImageElement) => ({
		x: parseFloat(visual.style.left),
		y: parseFloat(visual.style.top),
		w: parseFloat(visual.style.width),
		h: parseFloat(visual.style.height),
	});
	function free(s: VisualSurface, visual: SVGSVGElement | HTMLImageElement) {
		const r = bounds(visual),
			pad = 8;
		// Transparent source padding may touch. The visible front/side faces
		// should not intersect a neighbor's actual usable top or other props.
		if (
			!noNeighborTopOverlap(
				s,
				r.x + pad,
				r.y + pad,
				r.w - pad * 2,
				r.h - pad * 2,
			)
		)
			return false;
		return !occupied.some(
			(b) =>
				Math.min(r.x + r.w, b.x + b.w) - Math.max(r.x, b.x) > 18 &&
				Math.min(r.y + r.h, b.y + b.h) - Math.max(r.y, b.y) > 18,
		);
	}
	surfaces.forEach((s, i) => {
		if (
			![s.x, s.y, s.width, s.depth, s.height].every(Number.isFinite) ||
			s.width <= 0 ||
			s.depth <= 0
		)
			return;
		const candidates = choosePlatformArt(s, used);
		let shape: HTMLImageElement | SVGSVGElement | null = null,
			mode = "geometry",
			selected: PlatformArt | null = null;
		// Keep mats genuinely low; every other pile tries its full native art
		// followed by an undistorted horizontal center slice of empty furniture.
		if (s.type !== "mat") {
			for (const candidate of candidates) {
				const result = fittedPlatform(s, candidate);
				if (result && free(s, result)) {
					shape = result;
					selected = candidate;
					mode = "raster";
					break;
				}
			}
			if (!shape)
				for (const candidate of candidates) {
					const result = slicedPlatform(s, candidate, i);
					if (result && free(s, result)) {
						shape = result;
						selected = candidate;
						mode = "raster-sliced";
						break;
					}
				}
		}
		const art =
			selected ||
			(s.type === "mat"
				? candidates.find((a) => /linen|cloth|felt/.test(a.path))
				: undefined) ||
			candidates[0] ||
			null;
		if (art) used.set(art.path, (used.get(art.path) || 0) + 1);
		const group = document.createElement("div");
		group.className = "pile-surface";
		group.dataset.surface = s.id;
		group.dataset.kind = s.type;
		group.dataset.renderer = mode;
		group.setAttribute("aria-hidden", "true");
		const visual =
			shape || drawnPlatform(s, i, palette[i % palette.length], art);
		occupied.push(bounds(visual));
		group.append(visual);
		host.append(group);
	});
}

function resetBoard() {
	itemMap = new Map(level.items.map((i) => [i.id, i]));
	cats = new Map(theme.items.map((i) => [i.typeId, i]));
	tileNodes.clear();
	$("pieces").replaceChildren();
	$("world").style.width = level.width + "px";
	$("world").style.height = level.height + "px";
	$("world").classList.toggle(
		"expanded-board",
		level.width !== 960 || level.height !== 1440,
	);
	const scene = activeRoomScene(),
		worldEl = $("world");
	worldEl.classList.toggle("room-scene", Boolean(scene));
	if (scene) worldEl.dataset.sceneId = scene.id;
	else delete worldEl.dataset.sceneId;
	worldEl.style.backgroundImage = `url("${asset(scene?.path || theme.background)}")`;
	worldEl.style.backgroundColor = theme.palette.scene;
	// The authored room already contains its walls, flooring and furniture:
	// old decorative platform geometry belongs only to old saved boards.
	if (scene) $("surfaces").replaceChildren();
	else renderSurfaces();
	cameraMode = "default";
	zoom = 0;
	updateViewport(true);
}
function paint() {
	// A new move, Undo, restart or synchronized save invalidates old visual
	// destinations. Never let a delayed tray sprite land in a different room.
	flightAnimator.cancel();
	renderHeader();
	baskets();
	pieces();
	tray();
	$<HTMLButtonElement>("undo").disabled = !state.history.length;
	$<HTMLButtonElement>("hint").disabled =
		state.completed || !state.remaining.length;
	const win = $("win");
	win.hidden = !state.completed;
	if (state.completed) {
		win.innerHTML = `<div class="win-card"><span class="win-icon">${ico("check")}</span><div><small>ROOM ${number} COMPLETE</small><strong>All sorted!</strong><span class="earned">${ico("coin")} +${completionReward(number)} coins</span></div><button id="next-room">Next room ${ico("next")}</button></div>`;
		$("next-room").onclick = nextRoom;
	}
}
function nextRoom() {
	if (!state.completed || readOnly()) return;
	engageStats();
	number++;
	theme = themes[(number - 1) % themes.length];
	level = generateLevel(theme, number);
	state = initialState(level, state.coins);
	resetBoard();
	paint();
	save();
	if (cloud?.connected && !cloud.pending) void cloud.sync(true).catch(() => {});
	$("viewport").focus({ preventScroll: true });
}
function accept(r: MoveResult, it?: BoardItem) {
	engageStats();
	playSfx(r.sound);
	if (!r.accepted) {
		notify(r.reason || "Pick up the item on top first.");
		if (it && !matchMedia("(prefers-reduced-motion: reduce)").matches)
			tileNodes
				.get(it.id)
				?.animate([{ filter: "brightness(1.25)" }, { filter: "none" }], {
					duration: 220,
				});
		return;
	}
	const before = state;
	const keyPick = !!it && tileNodes.get(it.id)?.matches(":focus-visible");
	const transfers = r.transfers || [];
	const drained = transfers.filter(
		(transfer) => transfer.source === "tray",
	).length;
	const animate =
		transfers.length > 0 && !reduceFlightMotion.matches && !document.hidden;
	// Capture live tray sprite and board centers BEFORE paint() removes their
	// elements. The engine trace includes even replacement baskets that are
	// completed in this same transaction and absent from the final DOM.
	const origins = new Map<string, FlightOrigin>();
	const previousBaskets = animate ? basketAnchors($("baskets")) : null;
	if (animate) {
		const heldNodes = new Map<string, HTMLElement>();
		for (const node of $("tray").querySelectorAll<HTMLElement>(
			"[data-held-item]",
		)) {
			if (node.dataset.heldItem) heldNodes.set(node.dataset.heldItem, node);
		}
		for (const transfer of transfers) {
			const item = itemMap.get(transfer.itemId);
			if (!item) continue;
			const node =
				transfer.source === "tray"
					? heldNodes.get(item.id)?.querySelector("img")
					: tileNodes.get(item.id);
			const rect = rectOf(node);
			if (rect)
				origins.set(item.id, {
					rect,
					src: image(item.typeId, item.variant),
					label: cats.get(item.typeId)?.label || item.typeId,
				});
		}
	}
	state = r.state;
	if (canWriteLocal() && !unavailablePack)
		stats.recordMove(level.seed, {
			beforeSorted: before.sorted,
			afterSorted: state.sorted,
			completed: state.completed && !before.completed,
			reward: completionReward(number),
			hintUsed: r.sound === "hint",
			extraSlotUsed: state.capacity > before.capacity,
		});
	paint();
	save();
	if (state.completed && !before.completed) {
		$("next-room").focus({ preventScroll: true });
		$("announcer").textContent =
			"Room complete. " + completionReward(number) + " coins earned.";
	} else if (it) {
		$("announcer").textContent =
			(cats.get(it.typeId)?.label || it.typeId) +
			(state.held.includes(it.id) ? " moved to holding tray." : " sorted.") +
			" " +
			state.sorted +
			" of " +
			level.items.length +
			" sorted." +
			(drained
				? ` ${drained} tray item${drained === 1 ? "" : "s"} sorted automatically.`
				: "");
		if (keyPick) {
			const nearest = state.remaining
				.map((id) => itemMap.get(id)!)
				.filter((i) => tileNodes.get(i.id)?.dataset.exposed === "true")
				.sort(
					(a, b) =>
						Math.hypot(a.x - it.x, a.y - it.y) -
						Math.hypot(b.x - it.x, b.y - it.y),
				)[0];
			if (nearest) tileNodes.get(nearest.id)?.focus({ preventScroll: true });
		}
	}
	if (previousBaskets) {
		const trayTargets = new Map<string, FlightRect>();
		for (const node of $("tray").querySelectorAll<HTMLElement>(
			"[data-held-item]",
		)) {
			const rect = rectOf(node.querySelector("img") || node);
			if (rect && node.dataset.heldItem)
				trayTargets.set(node.dataset.heldItem, rect);
		}
		flightAnimator.play(
			planSortFlights(
				transfers,
				origins,
				previousBaskets,
				basketAnchors($("baskets")),
				trayTargets,
			),
		);
	}
	if (r.sound === "basket") notify("Basket filled!");
	else if (before.held.length > 0 && state.held.length < before.held.length)
		notify("Items sorted from your holding tray.");
	else if (state.held.length === state.capacity && !state.completed)
		notify("Tray full. Match an open basket, or undo.");
}

const viewport = $("viewport"),
	world = $("world");
viewport.addEventListener("click", (e) => {
	if (e.detail === 0 || Date.now() < ignoreUntil || panel || state.completed)
		return;
	const item = spriteUnderPointer(e.clientX, e.clientY);
	if (item) pick(item);
	else engageStats();
});
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
function moveView() {
	const w = viewport.clientWidth,
		h = viewport.clientHeight,
		areaW = level.width * scale,
		areaH = level.height * scale;
	left = constrainAxis(left, w, areaW);
	top = constrainAxis(top, h, areaH);
	world.style.transform = `translate(${left}px,${top}px) scale(${scale})`;
	world.style.setProperty("--hit", 44 / scale + "px");
	const canPan = Math.max(areaW - w, areaH - h) >= 28;
	const cue = $("pan-cue"),
		value = String(canPan);
	if (cue.dataset.pan !== value) {
		cue.dataset.pan = value;
		cue.innerHTML = canPan
			? ico("hand") + " Drag to explore"
			: ico("fit") + " Pinch or tap to zoom";
	}
	$<HTMLButtonElement>("out").disabled = zoom <= 1.001;
	$<HTMLButtonElement>("in").disabled = zoom >= maxZoom - 0.001;
}
function updateViewport(reset = false) {
	const w = viewport.clientWidth,
		h = viewport.clientHeight;
	if (!w || !h) return;
	const fresh = zoom === 0 || cameraMode === "default";
	const logicalX = lastViewW ? (lastViewW / 2 - left) / scale : level.width / 2;
	const logicalY = lastViewH ? (lastViewH / 2 - top) / scale : level.height / 2;
	const metrics = cameraMetrics(w, h, level.width, level.height);
	fitScale = metrics.fitScale;
	maxZoom = metrics.maxZoom;
	zoom = fresh
		? metrics.initialZoom
		: cameraMode === "fit"
			? 1
			: clamp(zoom, 1, maxZoom);
	scale = fitScale * zoom;
	if (reset || fresh || cameraMode === "fit") {
		left = (w - level.width * scale) / 2;
		top =
			metrics.wide || Boolean(activeRoomScene())
				? (h - level.height * scale) / 2
				: Math.min(0, (h - level.height * scale) * 0.18);
	} else {
		left = w / 2 - logicalX * scale;
		top = h / 2 - logicalY * scale;
	}
	lastViewW = w;
	lastViewH = h;
	moveView();
}
function zoomTo(newZ: number, x: number, y: number) {
	engageStats();
	cameraMode = "custom";
	let nx = (x - left) / scale,
		ny = (y - top) / scale;
	zoom = clamp(newZ, 1, maxZoom);
	scale = zoom * fitScale;
	left = x - nx * scale;
	top = y - ny * scale;
	moveView();
}
function frameHint(id: string) {
	const it = itemMap.get(id);
	if (!it) return;
	const h = viewport.clientHeight,
		w = viewport.clientWidth;
	const oldCenterInView =
		it.x * scale + left >= 35 &&
		it.x * scale + left <= w - 35 &&
		it.y * scale + top >= 35 &&
		it.y * scale + top <= h - 35;
	if (!oldCenterInView) {
		cameraMode = "custom";
		left = w / 2 - it.x * scale;
		top = h / 2 - it.y * scale;
		moveView();
	}
	const el = tileNodes.get(id);
	el?.classList.add("hint-pulse");
	clearTimeout(hintTimer);
	hintTimer = window.setTimeout(() => el?.classList.remove("hint-pulse"), 2500);
}
const pointers = new Map<number, { x: number; y: number }>();
let ignoreUntil = 0,
	dragged = false,
	startX = 0,
	startY = 0,
	prevX = 0,
	prevY = 0,
	prevSep = 0;
const getPair = () => {
	let [a, b] = Array.from(pointers.values());
	return {
		x: (a.x + b.x) / 2,
		y: (a.y + b.y) / 2,
		sep: Math.hypot(a.x - b.x, a.y - b.y),
	};
};
viewport.addEventListener("pointerdown", (e) => {
	if (e.pointerType !== "touch" && e.button !== 0) return;
	pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
	if (pointers.size === 1) {
		dragged = false;
		startX = prevX = e.clientX;
		startY = prevY = e.clientY;
	} else if (pointers.size === 2) {
		const p = getPair();
		prevSep = p.sep;
		prevX = p.x;
		prevY = p.y;
		dragged = true;
		for (const id of pointers.keys())
			try {
				viewport.setPointerCapture(id);
			} catch {
				/* released */
			}
	}
});
window.addEventListener("pointermove", (e) => {
	if (!pointers.has(e.pointerId)) return;
	pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
	if (pointers.size === 2) {
		const p = getPair(),
			r = viewport.getBoundingClientRect();
		left += p.x - prevX;
		top += p.y - prevY;
		zoomTo(zoom * (p.sep / Math.max(1, prevSep)), p.x - r.x, p.y - r.y);
		prevSep = p.sep;
		prevX = p.x;
		prevY = p.y;
	} else if (pointers.size === 1) {
		if (!dragged && Math.hypot(e.clientX - startX, e.clientY - startY) < 6)
			return;
		if (!dragged) {
			dragged = true;
			try {
				viewport.setPointerCapture(e.pointerId);
			} catch {
				/* released */
			}
		}
		engageStats();
		cameraMode = "custom";
		left += e.clientX - prevX;
		top += e.clientY - prevY;
		prevX = e.clientX;
		prevY = e.clientY;
		moveView();
	}
});
function endPointer(e: PointerEvent) {
	if (!pointers.has(e.pointerId)) return;
	pointers.delete(e.pointerId);
	if (dragged) ignoreUntil = Date.now() + 180;
	if (pointers.size === 1) {
		let p = Array.from(pointers.values())[0];
		prevX = p.x;
		prevY = p.y;
	}
}
window.addEventListener("pointerup", endPointer);
window.addEventListener("pointercancel", endPointer);
viewport.addEventListener(
	"wheel",
	(e) => {
		e.preventDefault();
		const r = viewport.getBoundingClientRect();
		if (
			e.ctrlKey ||
			e.metaKey ||
			(!e.shiftKey && Math.abs(e.deltaY) > Math.abs(e.deltaX) * 2)
		) {
			zoomTo(
				zoom * Math.exp(-e.deltaY * 0.004),
				e.clientX - r.x,
				e.clientY - r.y,
			);
		} else {
			engageStats();
			cameraMode = "custom";
			left -= e.shiftKey ? e.deltaY : e.deltaX;
			top -= e.shiftKey ? 0 : e.deltaY;
			moveView();
		}
	},
	{ passive: false },
);
viewport.addEventListener("keydown", (e) => {
	const offsets: Record<string, [number, number]> = {
		ArrowLeft: [55, 0],
		ArrowRight: [-55, 0],
		ArrowUp: [0, 55],
		ArrowDown: [0, -55],
	};
	if (offsets[e.key]) {
		engageStats();
		cameraMode = "custom";
		e.preventDefault();
		left += offsets[e.key][0];
		top += offsets[e.key][1];
		moveView();
	}
});
viewport.addEventListener("focusin", (e) => {
	const tile = (e.target as HTMLElement)?.closest<HTMLButtonElement>(".piece");
	if (tile?.matches(":focus-visible") && tile.dataset.item) {
		const v = itemMap.get(tile.dataset.item);
		if (!v) return;
		const w = viewport.clientWidth,
			h = viewport.clientHeight;
		if (
			v.x * scale + left < 30 ||
			v.x * scale + left > w - 30 ||
			v.y * scale + top < 30 ||
			v.y * scale + top > h - 45
		) {
			cameraMode = "custom";
			left = w / 2 - v.x * scale;
			top = h / 2 - v.y * scale;
			moveView();
		}
	}
});
new ResizeObserver(() => {
	updateViewport();
}).observe(viewport);
$("in").onclick = () =>
	zoomTo(zoom * 1.25, viewport.clientWidth / 2, viewport.clientHeight / 2);
$("out").onclick = () =>
	zoomTo(zoom / 1.25, viewport.clientWidth / 2, viewport.clientHeight / 2);
$("fit").onclick = () => {
	engageStats();
	cameraMode = "fit";
	zoom = 1;
	updateViewport(true);
};
$("undo").onclick = () => {
	if (readOnly()) return;
	engageStats();
	startMusic();
	state = undo(state);
	paint();
	save();
	notify("Last move undone.");
};
$("hint").onclick = () => {
	if (readOnly()) return;
	startMusic();
	const r = buyHint(level, state);
	accept(r);
	if (r.accepted && state.hint) {
		frameHint(state.hint);
		notify("Look for the outlined item.");
	}
};
$("settings").onclick = () => openPanel("settings");
$("about").onclick = () => openPanel("help");
const sheet = $<HTMLDialogElement>("sheet");
function openPanel(which: NonNullable<typeof panel>) {
	flightAnimator.cancel();
	if (!sheet.open) lastFocus = document.activeElement as HTMLElement;
	panel = which;
	stats.setForeground(false);
	renderPanel();
	if (!sheet.open) sheet.showModal();
	$("close").focus({ preventScroll: true });
}
function closePanel() {
	if (panel === "new-game") resetSnapshot = null;
	if (panel === "conflict") dismissedCloudChoice = choiceKey();
	if (panel === "conflict" && cloud?.status === "preview")
		cloud.cancelPreview();
	panel = null;
	stats.setForeground(
		canWriteLocal() &&
			!unavailablePack &&
			document.visibilityState === "visible",
	);
	if (sheet.open) sheet.close();
	lastFocus?.focus({ preventScroll: true });
}
$("close").onclick = closePanel;
sheet.addEventListener("cancel", (e) => {
	e.preventDefault();
	closePanel();
});
sheet.addEventListener("click", (e) => {
	if (e.target === sheet) closePanel();
});
function act(id: string, fn: () => void) {
	const el = $(id);
	if (el) el.onclick = fn;
}
const balances = (s: SaveData) =>
	`Room ${s.levelNumber} · ${s.state.sorted} sorted · ${s.coins} coins`;
const cloudWords: Record<string, string> = {
	guest: "Your progress is saved on this device.",
	ready: "Your cloud save is connected.",
	"local-unavailable":
		"Cloud sync is paused because device storage is unavailable.",
	offline: "Offline. Play continues on this device.",
	busy: "Checking your saved room…",
	readonly: "Another tab is using this save.",
	expired: "Sign in again to use your cloud save.",
	denied: "Your account couldn’t access its save.",
	conflict: "Two versions of your room need a choice.",
	preview: "Compare your saved rooms.",
	changed: "Something changed. Check the versions again.",
	invalid: "This save couldn’t be verified; it hasn’t been applied.",
	logoutFailed: "Couldn’t sign out yet. Please try again.",
};
function cloudCall(f: (() => Promise<void>) | undefined) {
	if (!f) return;
	void f()
		.then(cloudChanged)
		.catch(() => {
			notify(
				"Couldn’t complete that cloud action. Your local room is unchanged.",
			);
			cloudChanged();
		});
}
const installGuidance: Record<
	InstallPlatform,
	{ title: string; steps: string[]; note: string }
> = {
	ios: {
		title: "Add to Home Screen",
		steps: [
			"In Safari, tap the Share button (the square with the upward arrow), or open the page menu and choose Share.",
			"Choose Add to Home Screen. You might need to scroll down.",
			"If shown, enable Open as Web App. Tap Add, then open Curio Cove from its new icon.",
		],
		note: "If Add to Home Screen is missing, open this page in Safari; scroll down to Edit Actions to enable it.",
	},
	android: {
		title: "Add to Home screen",
		steps: [
			"Open your browser’s menu (usually the three dots).",
			"Choose Install app or Add to Home screen.",
			"Confirm, then open Curio Cove from its new icon.",
		],
		note: "The exact wording depends on your browser.",
	},
	mac: {
		title: "Add to Dock",
		steps: [
			"Open this page in Safari.",
			"Choose File → Add to Dock.",
			"Select Add. Curio Cove will appear in the Dock and Applications.",
		],
		note: "Available on macOS Sonoma and newer.",
	},
	desktop: {
		title: "Install Curio Cove",
		steps: [
			"Look for the Install icon near the end of the address bar.",
			"Or open the browser menu and look for Install app, Install this site as an app, or Cast, save and share.",
			"Confirm to add Curio Cove to your apps.",
		],
		note: "If your browser doesn’t offer installation, you can still play here.",
	},
	unsupported: {
		title: "Play in your browser",
		steps: [],
		note: "This browser doesn’t currently offer app installation. You can play without installing or open Curio Cove in a supported browser.",
	},
};
function renderInstallOffer() {
	const offer = $("install-offer"),
		showCloud = cloudInvite.showOffer,
		showInstall = install.showOffer;
	offer.hidden = !showCloud && !showInstall;
	offer.dataset.cloud = String(showCloud);
	offer.dataset.dual = String(showInstall && showCloud);
	offer.setAttribute(
		"aria-label",
		showCloud && showInstall
			? "Optional cloud saves and app installation"
			: showCloud
				? "Optional Google cloud saves"
				: "Install Curio Cove",
	);
	offer.querySelector<HTMLElement>(".install-art")!.hidden = showCloud;
	offer.querySelector<HTMLElement>(".cloud-invite-icon")!.hidden = !showCloud;
	const cloudButton = $<HTMLButtonElement>("offer-sign-in"),
		installButton = $<HTMLButtonElement>("offer-install");
	cloudButton.hidden = !showCloud;
	installButton.hidden = !showInstall;
	installButton.disabled = install.busy;
	cloudButton.disabled = Boolean(cloud?.pending);
	offer.querySelector("b")!.textContent = showCloud
		? "Google cloud saves"
		: "Take Curio Cove with you";
	offer.querySelector("small")!.textContent = showCloud
		? "Optional · play on any device."
		: install.platform === "mac"
			? "Play from your Dock."
			: install.platform === "desktop"
				? "Launch directly from your apps."
				: "Play right from your home screen.";
	$("offer-dismiss").setAttribute(
		"aria-label",
		showCloud && showInstall
			? "Dismiss first-play suggestions"
			: showCloud
				? "Dismiss cloud save invitation"
				: "Dismiss install offer",
	);
}
async function requestInstall() {
	const beganInSettings = panel === "settings";
	const result = await install.request();
	if (result === "guidance") {
		openPanel("install");
		if (!beganInSettings) lastFocus = $("settings");
	} else if (result === "accepted" && panel === "settings") closePanel();
}
$("offer-dismiss").onclick = () => {
	if (cloudInvite.showOffer) cloudInvite.dismiss();
	if (install.showOffer) install.dismiss();
	$("settings").focus({ preventScroll: true });
};
$("offer-sign-in").onclick = () => cloudCall(() => cloudInvite.signIn());
window.addEventListener("online", renderInstallOffer);
window.addEventListener("offline", renderInstallOffer);
window.addEventListener("storage", (e) => {
	if (e.key === CLOUD_INVITE_DISMISSED_KEY) {
		cloudInvite.reload();
		renderInstallOffer();
	}
});

$("offer-install").onclick = () => void requestInstall();
window.addEventListener("curio-install-changed", () => {
	renderInstallOffer();
	if (panel === "settings") renderPanel();
	else if (panel === "install" && !install.available) closePanel();
});
renderInstallOffer();

function newGameBlocked(): string | null {
	if (unavailablePack)
		return "Your existing saved room needs a compatible game update.";
	if (!canWriteLocal() || !localIsDurable())
		return "A writable device save is required to keep a recovery copy before restarting.";
	if (cloud?.pending)
		return "Finish the current cloud save operation or comparison before starting a new game.";
	return null;
}
function openNewGame() {
	const blocked = newGameBlocked();
	if (blocked) {
		notify(blocked);
		return;
	}
	resetSnapshot = JSON.stringify(current());
	openPanel("new-game");
}
function confirmNewGame() {
	const error = $("reset-error");
	const blocked = newGameBlocked();
	if (blocked) {
		error.textContent = blocked;
		return;
	}
	if (!resetSnapshot || JSON.stringify(current()) !== resetSnapshot) {
		error.textContent =
			"Your saved room changed. Cancel and open New game again to review the current progress.";
		$<HTMLButtonElement>("confirm-new-game").disabled = true;
		return;
	}
	let persisted = false;
	try {
		const firstTheme = themes[0],
			first = generateLevel(firstTheme, 1);
		const next: SaveData = {
			version: 1,
			levelNumber: 1,
			themeId: firstTheme.id,
			coins: STARTER_COINS,
			level: first,
			state: initialState(first, STARTER_COINS),
			preferences: { ...prefs },
		};
		// Save the original checkpoint and new room atomically before replacing
		// the visible board. Account linkage and invite preferences are untouched.
		persisted = cloud ? cloud.resetLocal(next) : resetLocalWithRecovery(next);
		if (!persisted) {
			error.textContent =
				"Could not save a recovery copy. Your current game has not been reset.";
			return;
		}
		clearTimeout(cloudSyncTimer);
		applySave(next);
		stats.newRun();
		resetSnapshot = null;
		closePanel();
		notify("New game started. Room 1 awaits!");
		if (cloud?.connected) cloudCall(() => cloud!.sync(true));
	} catch {
		error.textContent = persisted
			? "The new game was saved. Refresh this page to open it."
			: "Could not start a new game. Your current progress has not been changed.";
	}
}
function renderPanel() {
	const title = $("sheet-title"),
		body = $("sheet-body");
	if (!panel) return;
	if (panel === "stats") {
		title.textContent = "Play stats";
		if (!canWriteLocal()) stats.refresh();
		const s = stats.read(),
			fmt = (n: number) => n.toLocaleString();
		const origin = stats.storageAvailable()
			? "On this device · lifetime"
			: "This visit · storage unavailable";
		body.innerHTML = `<div class="stats-kicker">${origin}</div><section class="stats-hero"><span>Active play time</span><strong data-stat="playedMs">${esc(formatPlayTime(s.playedMs))}</strong><small>Only time spent actively playing</small></section><dl class="stats-grid">${[
			["sessions", "Play sessions", s.sessions],
			["itemsSorted", "Items sorted", s.itemsSorted],
			["roomsCompleted", "Rooms finished", s.roomsCompleted],
			["hintsUsed", "Hints used", s.hintsUsed],
			["extraSlotsAdded", "Extra tray slots", s.extraSlotsAdded],
			["coinsEarned", "Coins earned", s.coinsEarned],
		]
			.map(
				([key, label, value]) =>
					`<div><dt>${label}</dt><dd data-stat="${key}">${fmt(Number(value))}</dd></div>`,
			)
			.join(
				"",
			)}</dl><p>Just for you. There’s no countdown or leaderboard. Starting a new game keeps these stats.</p><button class="primary" id="stats-done">Back to settings</button>`;
		act("stats-done", () => openPanel("settings"));
		return;
	}
	if (panel === "install") {
		const guide = installGuidance[install.platform];
		title.textContent = guide.title;
		body.innerHTML = `<div class="install-guide-head"><img src="${asset("icons/icon-192.png")}" alt=""><div><strong>Curio Cove</strong><small>Find a little treasure at your own pace.</small></div></div><ol class="install-steps">${guide.steps.map((step) => `<li>${esc(step)}</li>`).join("")}</ol><p>${esc(guide.note)}</p><button id="done-panel" class="primary">Back to my room</button>`;
		act("done-panel", closePanel);
		return;
	}
	if (panel === "help") {
		title.textContent = "How to play";
		body.innerHTML = `<div class="how"><p><b>1. Find a match.</b> Each basket shows up to three designs still in this room. Tap any uncovered item in that category; a +number means other designs count too.</p><p><b>2. Fill a basket.</b> Reach its quota to bring in a new category. Other finds wait in your holding tray and sort automatically when they match.</p><p><b>3. Take your time.</b> Drag the room or pinch to zoom. Undo is free. Hints and extra tray slots are optional.</p></div><button class="primary" id="done-panel">Back to my room</button>`;
		act("done-panel", closePanel);
		return;
	}
	if (panel === "space") {
		title.textContent = "Room for one more?";
		body.innerHTML = `<p>Add one holding slot for this room. Your other slots and items stay just as they are.</p><div class="price-line"><span>Wallet</span><b>${ico("coin")} ${state.coins}</b></div><button class="primary" id="buy-space" ${state.coins < OVERFLOW_COST || state.capacity >= MAX_CAPACITY ? "disabled" : ""}>Add slot · ${OVERFLOW_COST} coins</button><button class="ghost" id="done-panel">Keep my tray</button>`;
		act("buy-space", () => {
			if (readOnly()) return;
			const r = buyOverflow(state);
			closePanel();
			accept(r);
			if (r.accepted) notify("Added one holding slot for this room.");
		});
		act("done-panel", closePanel);
		return;
	}
	if (panel === "new-game") {
		title.textContent = "Start over with a new game?";
		const blocked = newGameBlocked();
		body.innerHTML = `<div class="reset-summary"><span>Current game</span><strong>Room ${number} · ${state.coins} coins</strong><span class="reset-arrow">${ico("next")}</span><span>New game</span><strong>Room 1 · ${STARTER_COINS} coins</strong></div><p>All room progress, coins and purchased tray slots will reset. Your appearance, sound preferences and Google sign-in will stay as they are.</p><p>${cloud?.connected ? "The new game will sync to your account when safe. If another device changed its cloud save, you’ll choose which version to keep. " : ""}Your current device save is kept as a recovery copy before reset.</p><p id="reset-error" class="reset-error" role="alert">${esc(blocked || "")}</p><button class="primary" id="cancel-new-game">Keep playing</button><button class="danger-button" id="confirm-new-game" ${blocked ? "disabled" : ""}>Yes, start a new game</button>`;
		act("cancel-new-game", () => {
			resetSnapshot = null;
			openPanel("settings");
		});
		act("confirm-new-game", confirmNewGame);
		return;
	}
	if (panel === "restart") {
		title.textContent = "Restart this room?";
		body.innerHTML =
			'<p>Return the pieces and baskets to their starting positions. Keep your coins and any extra tray slots.</p><button class="primary" id="restart-now">Restart room</button><button class="ghost" id="done-panel">Keep playing</button>';
		act("done-panel", closePanel);
		act("restart-now", () => {
			if (readOnly()) return;
			if (state.completed) return;
			state = { ...initialState(level, state.coins), capacity: state.capacity };
			resetBoard();
			paint();
			save();
			closePanel();
			engageStats();
			notify("Fresh start. Same room.");
		});
		return;
	}
	if (panel === "backup") {
		const selection = backupChoice,
			candidate = selection ? cloud?.history[selection.index] : null;
		const valid =
			selection &&
			candidate &&
			candidate.time === selection.time &&
			candidate.value.levelNumber === selection.level &&
			candidate.value.state.sorted === selection.count &&
			cloud?.status === "ready";
		if (!valid) {
			panel = "settings";
			renderPanel();
			notify("The cloud versions changed. Review the latest list.");
			return;
		}
		title.textContent = "Restore this backup?";
		body.innerHTML = `<p>This will replace your current room on this device and in your cloud save with the selected backup.</p><div class="price-line"><span>Backup</span><b>${esc(balances(candidate.value))}</b></div><button id="restore-backup" class="primary">Restore this backup</button><button id="back-settings" class="ghost">Keep my current room</button>`;
		act("restore-backup", () => {
			const check = cloud?.history[selection.index];
			if (
				!check ||
				check.time !== selection.time ||
				cloud?.status !== "ready"
			) {
				openPanel("settings");
				return;
			}
			panel = "settings";
			cloudCall(() => cloud!.resolve(selection.index));
		});
		act("back-settings", () => openPanel("settings"));
		return;
	}
	if (panel === "conflict") {
		const other = cloud?.other;
		if (!other && cloud?.status === "conflict") {
			title.textContent = "Start a cloud save?";
			body.innerHTML = `<p>Your account has no cloud room yet. Save this device’s room to your account, or keep playing locally.</p><div class="price-line"><b>${esc(balances(current()))}</b></div><button class="primary" id="keep-local">Save this device to cloud</button><button class="ghost" id="done-panel">Decide later</button>`;
			act("keep-local", () => cloudCall(() => cloud!.resolve("local")));
			act("done-panel", closePanel);
			return;
		}
		if (cloud?.status === "changed") {
			title.textContent = "Cloud room changed";
			body.innerHTML =
				'<p>A newer version arrived while you were comparing. Refresh the preview before choosing.</p><button id="review-cloud" class="primary">Compare again</button><button id="done-panel" class="ghost">Decide later</button>';
			act("review-cloud", () => cloudCall(() => cloud!.preview()));
			act("done-panel", closePanel);
			return;
		}
		if (!other) {
			panel = "settings";
			renderPanel();
			return;
		}
		if (cloud?.status === "preview") {
			title.textContent = "Cloud room preview";
			body.innerHTML = `<p>Compare before restoring. Keeping your device unchanged will not replace the cloud room.</p><div class="price-line"><span>This device</span><b>${esc(balances(current()))}</b></div><button class="choice" id="restore-cloud"><strong>Restore cloud room</strong><small>${esc(balances(other))}</small></button><button class="ghost" id="done-panel">Keep this device unchanged</button>`;
			act("restore-cloud", () => cloudCall(() => cloud!.resolve("cloud")));
			act("done-panel", closePanel);
			return;
		}
		title.textContent = "Choose your room";
		body.innerHTML = `<p>These are two different saves. Choose the one you want to keep on this device and in the cloud.</p><button class="choice" id="keep-local"><strong>Keep this device</strong><small>${esc(balances(current()))}</small></button><button class="choice" id="restore-cloud"><strong>Use cloud room</strong><small>${esc(balances(other))}</small></button><button class="ghost" id="done-panel">Decide later</button>`;
		act("keep-local", () => cloudCall(() => cloud!.resolve("local")));
		act("restore-cloud", () => cloudCall(() => cloud!.resolve("cloud")));
		act("done-panel", closePanel);
		return;
	}
	title.textContent = "Settings";
	const status = cloud?.status || "guest",
		user = cloud?.accountEmail,
		local = localSaveStatus();
	body.innerHTML = `<section class="setting-section"><h3>Appearance</h3><div class="segments" role="group" aria-label="Appearance">${(["auto", "light", "dark"] as Appearance[]).map((x) => `<button data-look="${x}" aria-pressed="${prefs.appearance === x}">${x === "auto" ? "System" : x === "light" ? "Light" : "Dark"}</button>`).join("")}</div></section><section class="setting-section"><h3>Sound</h3>${(["musicVolume", "sfxVolume"] as const).map((k, i) => `<label class="slider-row" for="${k}"><span>${i ? "Sound effects" : "Music"}</span><input id="${k}" type="range" min="0" max="100" value="${Math.round(prefs[k] * 100)}"><output id="${k}-v">${Math.round(prefs[k] * 100)}%</output></label>`).join("")}</section><section class="setting-section"><h3>${ico("cloud")} Saved game</h3><p>${user ? esc(user) + "<br>" : ""}${local === "unavailable" ? "Storage unavailable: progress lasts only in this session. " : local === "invalid" ? "Your previous save couldn’t be read. " : local === "readonly" ? "Read-only: another tab is open. " : ""}${esc(cloudWords[status] || status)}${!cloud ? " Cloud sync isn’t connected in this build." : cloud.connected ? "" : " Sign in with Google to save across devices, or keep playing as a guest."}</p><div class="settings-actions">${cloud ? (cloud.connected && status !== "expired" && status !== "denied" ? `<button id="preview-cloud">Compare saves</button><button id="sync-cloud">Sync now</button><button id="sign-out">Sign out</button>` : '<button id="sign-in">Sign in with Google</button>') : ""}</div></section><div class="settings-actions"><button id="help-settings">How to play</button><button id="view-stats">Play stats</button><button id="restart" ${state.completed ? "disabled" : ""}>${ico("restart")} Restart room</button></div>`;
	body.querySelectorAll<HTMLButtonElement>("[data-look]").forEach(
		(b) =>
			(b.onclick = () => {
				prefs.appearance = b.dataset.look as Appearance;
				document.documentElement.dataset.appearance = prefs.appearance;
				save();
				body
					.querySelectorAll<HTMLButtonElement>("[data-look]")
					.forEach((el) => el.setAttribute("aria-pressed", String(el === b)));
			}),
	);
	for (const k of ["musicVolume", "sfxVolume"] as const) {
		$<HTMLInputElement>(k).oninput = (e) => {
			const v = Number((e.currentTarget as HTMLInputElement).value);
			prefs[k] = v / 100;
			$(k + "-v").textContent = v + "%";
			setAudioPreferences(prefs.musicVolume, prefs.sfxVolume);
			if (k === "musicVolume") startMusic();
			save();
		};
	}
	if (cloud?.connected && status === "ready") {
		const history = cloud.history;
		if (history.length) {
			const section = document.createElement("details");
			section.className = "backup-list";
			section.innerHTML = "<summary>Previous cloud saves</summary>";
			history.forEach((entry, i) => {
				const btn = document.createElement("button");
				btn.className = "choice";
				const label = new Date(entry.time).toLocaleString(undefined, {
					dateStyle: "medium",
					timeStyle: "short",
				});
				btn.innerHTML = `<strong>${esc(label)}</strong><small>${esc(balances(entry.value))}</small>`;
				btn.onclick = () => {
					backupChoice = {
						index: i,
						time: entry.time,
						level: entry.value.levelNumber,
						count: entry.value.state.sorted,
					};
					openPanel("backup");
				};
				section.append(btn);
			});
			body.querySelector(".setting-section .settings-actions")?.after(section);
		}
	}
	if (cloud?.connected && !$("sign-out")) {
		const btn = document.createElement("button");
		btn.id = "sign-out";
		btn.textContent = "Sign out";
		body.querySelector(".setting-section .settings-actions")?.append(btn);
	}
	const resetSection = document.createElement("section");
	resetSection.className = "setting-section reset-setting";
	const resetBlocked = newGameBlocked();
	resetSection.innerHTML = `<h3>Game progress</h3><p>${esc(resetBlocked || "Start again from Room 1 and reset your coins. Separate from restarting the current room.")}</p><button id="new-game" class="danger-outline" ${resetBlocked ? "disabled" : ""}>New game</button>`;
	body.append(resetSection);
	act("new-game", openNewGame);
	act("restart", () => openPanel("restart"));
	act("view-stats", () => openPanel("stats"));
	act("help-settings", () => openPanel("help"));
	act("sign-in", () => cloudCall(() => cloud!.signIn()));
	act("sign-out", () => cloudCall(() => cloud!.signOut()));
	act("preview-cloud", () => {
		dismissedCloudChoice = "";
		if (cloud?.status === "conflict") openPanel("conflict");
		else cloudCall(() => cloud!.preview());
	});
	act("sync-cloud", () => cloudCall(() => cloud!.sync()));
	if (install.available) {
		const section = document.createElement("section");
		section.className = "setting-section";
		section.innerHTML = `<h3>${ico("download")} Play as an app</h3><p>Open Curio Cove directly from your device. Installation is optional.</p><button class="primary install-settings-action" id="settings-install" ${install.busy ? "disabled" : ""}>Install Curio Cove</button>`;
		body.append(section);
		act("settings-install", () => void requestInstall());
	}
	if (hasPwaUpdate()) {
		const b = document.createElement("button");
		b.id = "update-app";
		b.className = "primary";
		b.textContent = "Install game update";
		b.onclick = () => {
			b.disabled = true;
			b.textContent = "Updating…";
			applyPwaUpdate();
		};
		body.append(b);
	}
}
window.addEventListener("curio-update-ready", () => {
	if (panel === "settings") renderPanel();
});
const syncStatsVisibility = () =>
	stats.setForeground(
		canWriteLocal() &&
			!unavailablePack &&
			document.visibilityState === "visible" &&
			!panel,
	);
document.addEventListener("visibilitychange", syncStatsVisibility);
window.addEventListener("pageshow", syncStatsVisibility);
window.addEventListener("pagehide", () => {
	if (canWriteLocal()) {
		stats.setForeground(false);
		stats.flush();
	}
});
onBeforeSaveRelease(() => {
	stats.setForeground(false);
	stats.flush();
});
startSaveSession(owns);
resetBoard();
paint();
initialized = true;
syncStatsVisibility();
owns();
cloud = unavailablePack
	? null
	: createCloud({
			local: () => current(),
			apply: applySave,
			changed: cloudChanged,
			validate: compatible,
		});

renderInstallOffer();
