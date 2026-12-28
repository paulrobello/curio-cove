import { defineConfig } from "vite";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// Precache the core and the first release's themed assets. Runtime requests for
// newly installed packs use a same-origin cache; cloud requests are never cached.
function pwaBuild() {
  return {
    name: "curio-offline",
    closeBundle() {
      const out = "dist";
      function walk(dir: string, prefix = ""): string[] {
        return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
          const path = prefix + entry.name;
          return entry.isDirectory() ? walk(join(dir, entry.name), path + "/") : [path];
        });
      }
      const files = walk(out).filter(x => !["sw.js", "version.json", "CNAME"].includes(x)).sort();
      const hash = createHash("sha256");
      for (const file of files) {
        hash.update(file); hash.update(readFileSync(join(out, file)));
      }
      const version = hash.digest("hex").slice(0, 16);
      writeFileSync(join(out,"version.json"), JSON.stringify({ version }, null,2));
      // Never cache API requests, or non-GET / cross-origin traffic.
      const sw = `const CACHE="curio-${version}";
const ASSETS=${JSON.stringify(["./", ...files.map(x => "./"+x)])};
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith("curio-") && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("message", event => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});
self.addEventListener("fetch", event => {
  const url=new URL(event.request.url), scope=new URL(self.registration.scope);
  if(event.request.method !== "GET" || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  if(url.pathname.includes("/api/") || url.pathname.includes("/auth/") || url.pathname.endsWith("/version.json")) return;
  if(event.request.mode === "navigate"){
    event.respondWith(fetch(event.request).catch(() => caches.open(CACHE).then(cache => cache.match("./index.html", {ignoreVary:true})).then(response => response || Response.error())));
    return;
  }
  event.respondWith(caches.open(CACHE).then(async cache => {
    // Static assets are same-origin and content-versioned; preview servers may Vary: Origin.
    const cached=await cache.match(event.request, {ignoreVary:true});
    if(cached) return cached;
    const response=await fetch(event.request);
    if(response.ok && response.type === "basic" && !event.request.headers.has("range")) await cache.put(event.request,response.clone()).catch(() => {});
    return response;
  }));
});`;
      writeFileSync(join(out,"sw.js"), sw);
    }
  };
}
export default defineConfig({base:"./",server:{host:"127.0.0.1",port:4337,strictPort:true},plugins:[pwaBuild()]});
