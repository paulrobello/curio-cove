import { describe, expect, test } from "bun:test";
import { CloudInvite, CLOUD_INVITE_DISMISSED_KEY } from "../src/cloud-invite";
function fixture() {
	let calls = 0,
		changed = 0,
		online = true;
	const client = {
		connected: false,
		pending: false,
		status: "guest",
		signIn: async () => {
			calls++;
		},
	};
	let cloud: typeof client | null = client;
	const data = new Map<string, string>();
	const env = {
		cloud: () => cloud,
		storage: {
			getItem: (k: string) => data.get(k) ?? null,
			setItem: (k: string, v: string) => {
				data.set(k, v);
			},
		},
		changed: () => changed++,
		online: () => online,
	};
	return {
		client,
		env,
		data,
		calls: () => calls,
		changed: () => changed,
		setCloud: (v: typeof client | null) => (cloud = v),
		setOnline: (v: boolean) => (online = v),
	};
}
describe("optional first-play cloud invitation", () => {
	test("guest invite is discoverable without any automatic sign-in", () => {
		const f = fixture();
		const c = new CloudInvite(f.env);
		expect(c.showOffer).toBe(true);
		expect(f.calls()).toBe(0);
	});
	test("no configured cloud, offline, readonly or busy never offers sign-in", () => {
		const f = fixture();
		const c = new CloudInvite(f.env);
		f.setCloud(null);
		expect(c.showOffer).toBe(false);
		f.setCloud(f.client);
		f.setOnline(false);
		expect(c.showOffer).toBe(false);
		f.setOnline(true);
		f.client.status = "readonly";
		expect(c.showOffer).toBe(false);
		f.client.status = "local-unavailable";
		expect(c.showOffer).toBe(false);
		f.client.status = "guest";
		f.client.pending = true;
		expect(c.showOffer).toBe(false);
	});
	test("dismissal persists across page/controller instances", () => {
		const f = fixture();
		const c = new CloudInvite(f.env);
		c.dismiss();
		expect(f.data.get(CLOUD_INVITE_DISMISSED_KEY)).toBe("yes");
		expect(new CloudInvite(f.env).showOffer).toBe(false);
	});
	test("signed-in player never receives guest prompt", () => {
		const f = fixture();
		const c = new CloudInvite(f.env);
		f.client.connected = true;
		expect(c.showOffer).toBe(false);
		expect(f.calls()).toBe(0);
	});
	test("explicit sign in invokes existing action immediately, once", async () => {
		const f = fixture();
		const c = new CloudInvite(f.env);
		const promise = c.signIn();
		expect(f.calls()).toBe(1);
		await promise;
		expect(c.showOffer).toBe(false);
		expect(new CloudInvite(f.env).showOffer).toBe(false);
		await c.signIn();
		expect(f.calls()).toBe(1);
	});
	test("blocked storage does not prevent guest gameplay or session-only dismissal", () => {
		const f = fixture();
		const c = new CloudInvite({
			...f.env,
			storage: {
				getItem: () => {
					throw Error("blocked");
				},
				setItem: () => {
					throw Error("blocked");
				},
			},
		});
		expect(c.showOffer).toBe(true);
		c.dismiss();
		expect(c.showOffer).toBe(false);
	});
});
