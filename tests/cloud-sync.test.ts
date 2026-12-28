import { expect, test } from "bun:test";
import {
	Conflict,
	type Snapshot,
	type Transport,
} from "@paulrobello/game-saves";
import { createCloudController } from "../src/cloud";
import { createLocalStore } from "../src/local-save";
import { fixture, memoryStorage, withSurfaces } from "./cloud-save.test";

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
function device(remote: ReturnType<typeof server>, n = 1, decorated = false) {
	const storage = memoryStorage();
	let online = true,
		writable = true,
		user = "alice",
		authCalls = 0;
	let save = decorated ? withSurfaces(fixture(n)) : fixture(n);
	const local = createLocalStore(storage, () => writable);
	local.save(save);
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
