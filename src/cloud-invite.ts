// A separate, device-local preference. Cloud linking is always opt-in and
// the invitation never changes a room, saves, or account state.
export const CLOUD_INVITE_DISMISSED_KEY =
	"curio-cove.cloud-invite-dismissed.v1";
type InviteClient = {
	readonly connected: boolean;
	readonly pending: boolean;
	readonly status: string;
	signIn(): Promise<void>;
};
type InviteEnvironment = {
	cloud: () => InviteClient | null;
	storage: Pick<Storage, "getItem" | "setItem"> | null;
	changed: () => void;
	online: () => boolean;
};
export class CloudInvite {
	private dismissed = false;
	constructor(private readonly env: InviteEnvironment) {
		this.reload();
	}
	reload() {
		try {
			this.dismissed ||=
				this.env.storage?.getItem(CLOUD_INVITE_DISMISSED_KEY) === "yes";
		} catch {}
	}
	get showOffer() {
		const c = this.env.cloud();
		return Boolean(
			!this.dismissed &&
				c &&
				!c.connected &&
				!c.pending &&
				c.status === "guest" &&
				this.env.online(),
		);
	}
	dismiss() {
		this.dismissed = true;
		try {
			this.env.storage?.setItem(CLOUD_INVITE_DISMISSED_KEY, "yes");
		} catch {}
		this.env.changed();
	}
	async signIn(): Promise<void> {
		const client = this.env.cloud();
		if (!client || !this.showOffer) return;
		try {
			// Call directly while the user's click can still open an auth popup.
			// No auto-sign-in, no background request, no delayed gesture.
			const result = client.signIn();
			this.dismiss();
			await result;
		} catch (error) {
			this.dismiss();
			throw error;
		}
	}
}
