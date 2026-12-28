// Updates stay in Settings so they can never cover a game control or item.
let registration: ServiceWorkerRegistration | null = null;
let reloadApproved = false;

export function hasPwaUpdate(): boolean {
  return Boolean(registration?.waiting && registration.active?.state === "activated" &&
    navigator.serviceWorker.controller && registration.waiting.state === "installed");
}

export function applyPwaUpdate(): void {
  if (!hasPwaUpdate()) return;
  reloadApproved = true;
  registration?.waiting?.postMessage({ type: "SKIP_WAITING" });
}

export function registerPwa(): void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  const url = new URL(import.meta.env.BASE_URL + "sw.js", document.baseURI);
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloadApproved) location.reload();
  });
  function offerUpdate() {
    if (hasPwaUpdate()) window.dispatchEvent(new Event("curio-update-ready"));
  }
  navigator.serviceWorker.register(url).then(reg => {
    registration = reg;
    offerUpdate();
    reg.addEventListener("updatefound", () => {
      reg.installing?.addEventListener("statechange", offerUpdate);
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") void reg.update().catch(() => {});
    });
  }).catch(() => { /* Guest play and local saves still work. */ });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", registerPwa, { once: true });
} else registerPwa();
