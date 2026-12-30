import { expect, test } from "bun:test";
import {
	Conflict,
	type Snapshot,
	type Transport,
} from "@paulrobello/game-saves";
import { createCloudController } from "../src/cloud";
import { generateLevel, initialState, tapItem } from "../src/engine";
import {
	createLocalStore,
	isSaveData,
	RESET_PENDING_KEY,
	RESET_RECOVERY_KEY,
	SAVE_KEY,
} from "../src/local-save";
import { themes } from "../src/themes";
import {
	fixture,
	memoryStorage,
	withScene,
	withSurfaces,
} from "./cloud-save.test";
import priorRoom from "./fixtures/cc7-in-progress.json";
import priorCc8 from "./fixtures/cc8-in-progress.json";
import priorCc9 from "./fixtures/cc9-in-progress.json";
import priorCc10 from "./fixtures/cc10-in-progress.json";

function server() {
	const rows = new Map<string, Snapshot>();
	let reads = 0,
		writes = 0;
	const transport: Transport = {
		async read(user) {
			reads++;
			return structuredClone(rows.get(user) ?? null);
		},
		async write(user, expected, payload) {
			if ((rows.get(user)?.revision ?? null) !== (expected?.revision ?? null))
				throw new Conflict();
			const next = {
				id: user,
				revision: (expected?.revision ?? 0) + 1,
				payload,
				updatedAt: Date.now(),
			};
			writes++;
			rows.set(user, next);
			return structuredClone(next);
		},
	};
	return {
		transport,
		rows,
		get writes() {
			return writes;
		},
		get reads() {
			return reads;
		},
	};
}
function device(
	remote: ReturnType<typeof server>,
	n = 1,
	decorated: boolean | "scene" = false,
	priorStorage?: ReturnType<typeof memoryStorage>,
) {
	const storage = priorStorage ?? memoryStorage();
	let online = !priorStorage,
		writable = true,
		user = "alice",
		authCalls = 0;
	let save =
		decorated === "scene"
			? withScene(fixture(n))
			: decorated
				? withSurfaces(fixture(n))
				: fixture(n);
	const local = createLocalStore(storage, () => writable);
	if (priorStorage) save = local.load() ?? save;
	else local.save(save);
	const cloud = createCloudController(
		{
			local: () => save,
			apply: (value) => {
				save = value;
			},
			changed: () => {},
		},
		{
			storage,
			key: "cloud-test",
			transport: remote.transport,
			auth: {
				current: async () => {
					authCalls++;
					return user;
				},
				signIn: async () => {
					authCalls++;
					return user;
				},
				signOut: async () => {
					authCalls++;
				},
				get accountEmail() {
					return user + "@example.test";
				},
			},
			writable: () => writable,
			durable: () => local.status() === null,
			persist: local.save,
			read: local.load,
			replace: local.replace,
			reset: local.reset,
			hold: () => () => {},
			visible: () => true,
			online: () => online,
		},
	);
	return {
		cloud,
		get save() {
			return save;
		},
		get authCalls() {
			return authCalls;
		},
		storage,
		edit(n: number) {
			save = fixture(n);
			local.save(save);
		},
		reset(n = 1, coins = 100) {
			const next = fixture(n, coins);
			if (!cloud.resetLocal(next)) return false;
			save = next;
			return true;
		},
		switchUser(v: string) {
			user = v;
		},
		online(v: boolean) {
			online = v;
		},
		writable(v: boolean) {
			writable = v;
		},
	};
}
test("guest never sends cloud traffic; first upload explicitly chosen", async () => {
	const remote = server(),
		d = device(remote);
	await d.cloud.sync();
	expect(remote.reads).toBe(0);
	expect(d.authCalls).toBe(0);
	await d.cloud.signIn();
	expect(d.cloud.status).toBe("conflict");
	expect(d.cloud.other).toBeNull();
	expect(remote.writes).toBe(0);
	await d.cloud.sync();
	expect(remote.writes).toBe(0);
	await d.cloud.resolve("local");
	expect(d.cloud.status).toBe("ready");
	expect(remote.writes).toBe(1);
	d.cloud.dispose();
});
test("two devices preserve local on preview/cancel and restore explicit cloud copy", async () => {
	const remote = server(),
		a = device(remote, 2),
		b = device(remote, 3);
	await a.cloud.signIn();
	await a.cloud.resolve("local");
	await b.cloud.signIn();
	expect(b.cloud.status).toBe("conflict");
	expect(b.cloud.other?.levelNumber).toBe(2);
	expect(b.save.levelNumber).toBe(3);
	expect(remote.writes).toBe(1);
	await b.cloud.resolve("cloud");
	expect(b.save).toEqual(a.save);
	expect(remote.writes).toBe(1);
	await b.cloud.preview();
	expect(b.cloud.status).toBe("preview");
	await b.cloud.sync();
	b.cloud.cancelPreview();
	expect(remote.writes).toBe(1);
	a.edit(4);
	await a.cloud.sync();
	expect(remote.writes).toBe(2);
	await b.cloud.sync();
	expect(b.save.levelNumber).toBe(4);
	a.cloud.dispose();
	b.cloud.dispose();
});
test("offline updates, conflicting remote revisions and account isolation", async () => {
	const remote = server(),
		a = device(remote),
		b = device(remote);
	await a.cloud.signIn();
	await a.cloud.resolve("local");
	await b.cloud.signIn();
	a.online(false);
	a.edit(2);
	await a.cloud.sync();
	expect(remote.writes).toBe(1);
	b.edit(3);
	await b.cloud.sync();
	expect(remote.writes).toBe(2);
	a.online(true);
	await a.cloud.sync();
	expect(a.cloud.status).toBe("conflict");
	b.edit(4);
	await b.cloud.sync();
	await a.cloud.resolve("local");
	expect(a.cloud.status).toBe("changed");
	expect(remote.writes).toBe(3);
	expect(a.save.levelNumber).toBe(2);
	await a.cloud.preview();
	expect(a.cloud.other?.levelNumber).toBe(4);
	await a.cloud.resolve("cloud");
	expect(a.save.levelNumber).toBe(4);
	await a.cloud.signOut();
	expect(a.save.levelNumber).toBe(4);
	a.switchUser("bob");
	await a.cloud.signIn();
	expect(a.cloud.status).toBe("conflict");
	expect(a.cloud.other).toBeNull();
	a.edit(5);
	await a.cloud.resolve("local");
	expect(JSON.parse(remote.rows.get("alice")!.payload).value.levelNumber).toBe(
		4,
	);
	expect(JSON.parse(remote.rows.get("bob")!.payload).value.levelNumber).toBe(5);
	a.cloud.dispose();
	b.cloud.dispose();
});
test("never sends when local writer is held by another tab or storage fails", async () => {
	const remote = server(),
		d = device(remote);
	await d.cloud.signIn();
	await d.cloud.resolve("local");
	d.writable(false);
	await d.cloud.sync();
	expect(remote.writes).toBe(1);
	expect(d.cloud.status).toBe("readonly");
	d.writable(true);
	d.storage.setFail(true);
	d.edit(6);
	await d.cloud.sync();
	expect(remote.writes).toBe(1);
	expect(d.cloud.status).toBe("local-unavailable");
	d.cloud.dispose();
});

test("cloud preserves optional decorative surfaces and restores legacy saves", async () => {
	const remote = server(),
		a = device(remote, 3, true),
		b = device(remote, 1);
	await a.cloud.signIn();
	await a.cloud.resolve("local");
	await b.cloud.signIn();
	await b.cloud.resolve("cloud");
	expect(b.save).toEqual(a.save);
	// Force an old serialization without the optional decorative field.
	delete (b.save.level as unknown as Record<string, unknown>).surfaces;
	await b.cloud.sync();
	await a.cloud.sync();
	expect(a.save).toEqual(b.save);
	expect(Object.hasOwn(a.save.level, "surfaces")).toBe(false);
	a.cloud.dispose();
	b.cloud.dispose();
});

test("cloud transfers illustrated scene identity exactly and rejects unsafe scene payload", async () => {
	const remote = server(),
		a = device(remote, 6, "scene"),
		b = device(remote, 2, true);
	await a.cloud.signIn();
	await a.cloud.resolve("local");
	await b.cloud.signIn();
	await b.cloud.resolve("cloud");
	expect(b.save).toEqual(a.save);
	const row = remote.rows.get("alice");
	if (!row) throw new Error("Missing mock cloud row");
	const payload = JSON.parse(row.payload);
	payload.value.level.sceneId = "../unsafe";
	remote.rows.set("alice", {
		...row,
		revision: row.revision + 1,
		payload: JSON.stringify(payload),
	});
	await b.cloud.preview();
	expect(b.cloud.status).toBe("invalid");
	expect(b.save).toEqual(a.save);
	a.cloud.dispose();
	b.cloud.dispose();
});

test("confirmed linked reset retains cloud history, previous local recovery and account", async () => {
	const remote = server(),
		d = device(remote, 12);
	await d.cloud.signIn();
	await d.cloud.resolve("local");
	const prior = structuredClone(d.save);
	expect(d.reset(1, 30)).toBe(true);
	expect(d.storage.getItem(RESET_PENDING_KEY)).toBe("1");
	await d.cloud.sync(true);
	expect(d.cloud.status).toBe("ready");
	expect(d.cloud.connected).toBe(true);
	expect(d.cloud.history[0]?.value).toEqual(prior);
	expect(JSON.parse(d.storage.getItem(RESET_RECOVERY_KEY) ?? "null")).toEqual(
		prior,
	);
	expect(d.storage.getItem(RESET_PENDING_KEY)).toBeNull();
	const row = remote.rows.get("alice");
	expect(JSON.parse(row?.payload ?? "null").value).toEqual(d.save);
	d.cloud.dispose();
});
test("offline reset matching linked baseline cannot silently restore newer cloud progress", async () => {
	const remote = server(),
		a = device(remote),
		b = device(remote);
	await a.cloud.signIn();
	await a.cloud.resolve("local");
	await b.cloud.signIn();
	a.online(false);
	a.edit(12);
	b.edit(5);
	await b.cloud.sync();
	expect(a.reset()).toBe(true);
	await a.cloud.sync(true);
	expect(a.storage.getItem(RESET_PENDING_KEY)).toBe("1");
	a.online(true);
	await a.cloud.sync();
	expect(a.cloud.status).toBe("conflict");
	expect(a.save.levelNumber).toBe(1);
	expect(a.cloud.other?.levelNumber).toBe(5);
	expect(remote.writes).toBe(2);
	await a.cloud.resolve("local");
	expect(a.cloud.status).toBe("ready");
	expect(a.cloud.history[0]?.value.levelNumber).toBe(5);
	expect(a.storage.getItem(RESET_PENDING_KEY)).toBeNull();
	expect(
		JSON.parse(a.storage.getItem(RESET_RECOVERY_KEY) ?? "null").levelNumber,
	).toBe(12);
	a.cloud.dispose();
	b.cloud.dispose();
});

test("pending reset survives controller reload and reauthentication; explicit cloud restore keeps old local backup", async () => {
	const remote = server(),
		a = device(remote),
		b = device(remote);
	await a.cloud.signIn();
	await a.cloud.resolve("local");
	await b.cloud.signIn();
	a.online(false);
	a.edit(11);
	b.edit(7);
	await b.cloud.sync();
	expect(a.reset()).toBe(true);
	const storage = a.storage;
	a.cloud.dispose();
	const reopened = device(remote, 1, false, storage);
	expect(reopened.save.levelNumber).toBe(1);
	expect(storage.getItem(RESET_PENDING_KEY)).toBe("1");
	reopened.online(true);
	await reopened.cloud.signIn();
	expect(reopened.cloud.status).toBe("conflict");
	expect(reopened.save.levelNumber).toBe(1);
	expect(reopened.cloud.other?.levelNumber).toBe(7);
	await reopened.cloud.resolve("cloud");
	expect(reopened.save.levelNumber).toBe(7);
	expect(storage.getItem(RESET_PENDING_KEY)).toBeNull();
	expect(
		JSON.parse(storage.getItem(RESET_RECOVERY_KEY) ?? "null").levelNumber,
	).toBe(11);
	reopened.cloud.dispose();
	b.cloud.dispose();
});

test("actual prior rooms and a partially filled serial request queue restore exactly across devices", async () => {
	const level = generateLevel(themes[0], 1);
	let state = initialState(level, 200);
	for (const id of level.solution.slice(0, 35))
		state = tapItem(level, state, id).state;
	const serialSave = {
		version: 1,
		levelNumber: 1,
		themeId: level.themeId,
		coins: state.coins,
		level,
		state,
		preferences: { appearance: "dark", musicVolume: 0.22, sfxVolume: 0.8 },
	};
	for (const candidate of [
		priorRoom,
		priorCc8,
		priorCc9,
		priorCc10,
		serialSave,
	]) {
		const remote = server();
		const storage = memoryStorage();
		if (!isSaveData(candidate)) throw new Error("Invalid save fixture");
		storage.setItem(SAVE_KEY, JSON.stringify(candidate));
		const source = device(remote, 1, false, storage);
		const recipient = device(remote, 1);
		try {
			source.online(true);
			await source.cloud.signIn();
			await source.cloud.resolve("local");
			await recipient.cloud.signIn();
			await recipient.cloud.resolve("cloud");
			expect(recipient.save).toEqual(candidate);
			expect(JSON.parse(recipient.storage.getItem(SAVE_KEY) || "null")).toEqual(
				candidate,
			);
			expect(remote.writes).toBe(1);
		} finally {
			source.cloud.dispose();
			recipient.cloud.dispose();
		}
	}
});
