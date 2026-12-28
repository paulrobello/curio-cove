export type SfxName = "tap" | "sort" | "basket" | "complete" | "blocked" | "hint";

const names: readonly SfxName[] = ["tap", "sort", "basket", "complete", "blocked", "hint"];
const base = import.meta.env.BASE_URL;
type AudioGraph = { ctx: AudioContext; music: GainNode; sfx: GainNode };
let graph: AudioGraph | null = null;
let musicVolume = 0.45;
let sfxVolume = 0.8;
let musicWanted = false;
let musicPending = false;
let musicSource: AudioBufferSourceNode | null = null;
const buffers = new Map<string, Promise<AudioBuffer | null>>();
const activeSfx = new Set<AudioBufferSourceNode>();
const playedAt = new Map<SfxName, number>();
let preloading = false;

function clamp(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
}

function getGraph(): AudioGraph | null {
  if (graph) return graph;
  if (typeof window === "undefined") return null;
  try {
    const Constructor = window.AudioContext ?? (window as Window & {
      webkitAudioContext?: typeof AudioContext;
    }).webkitAudioContext;
    if (!Constructor) return null;
    const ctx = new Constructor();
    const music = ctx.createGain();
    const sfx = ctx.createGain();
    music.gain.value = musicVolume;
    sfx.gain.value = sfxVolume;
    music.connect(ctx.destination);
    sfx.connect(ctx.destination);
    graph = { ctx, music, sfx };
    return graph;
  } catch {
    return null;
  }
}

function load(file: string, ctx: AudioContext): Promise<AudioBuffer | null> {
  const cached = buffers.get(file);
  if (cached) return cached;
  const pending = fetch(`${base}audio/${file}`)
    .then(response => {
      if (!response.ok) throw new Error("Audio unavailable");
      return response.arrayBuffer();
    })
    .then(bytes => ctx.decodeAudioData(bytes))
    .catch(() => {
      buffers.delete(file); // Allow retry after an offline/missing asset failure.
      return null;
    });
  buffers.set(file, pending);
  return pending;
}

function unlock(g: AudioGraph): Promise<void> {
  // Invoke resume immediately while still in the trusted user gesture.
  return g.ctx.state === "running" ? Promise.resolve() : g.ctx.resume().catch(() => {});
}

function preload(g: AudioGraph): void {
  if (preloading) return;
  preloading = true;
  void Promise.all(names.map(name => load(`${name}.wav`, g.ctx)))
    .then(() => { preloading = false; });
}

function ramp(node: GainNode, target: number, ctx: AudioContext): void {
  node.gain.cancelScheduledValues(ctx.currentTime);
  node.gain.setTargetAtTime(target, ctx.currentTime, 0.025);
}

export function setAudioPreferences(music: number, sfx: number): void {
  musicVolume = clamp(music);
  sfxVolume = clamp(sfx);
  if (!graph) return;
  ramp(graph.music, musicVolume, graph.ctx);
  ramp(graph.sfx, sfxVolume, graph.ctx);
}

export function startMusic(): void {
  musicWanted = true;
  const g = getGraph();
  if (!g) return;
  const resumed = unlock(g);
  preload(g);
  if (musicSource || musicPending) return;
  musicPending = true;
  void resumed.then(() => load("music.mp3", g.ctx)).then(buffer => {
    if (!buffer || !musicWanted || musicSource) return;
    const source = g.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(g.music);
    source.onended = () => {
      source.disconnect();
      if (musicSource === source) musicSource = null;
    };
    source.start();
    musicSource = source;
  }).catch(() => {}).finally(() => { musicPending = false; });
}

export function stopMusic(): void {
  musicWanted = false;
  const source = musicSource;
  musicSource = null;
  if (!source) return;
  try { source.stop(); } catch { /* already finished */ }
  source.disconnect();
}

export function playSfx(name: SfxName): void {
  if (sfxVolume === 0) return;
  const g = getGraph();
  if (!g) return;
  const resumed = unlock(g);
  const now = performance.now();
  if (now - (playedAt.get(name) ?? -Infinity) < 70) return;
  playedAt.set(name, now);
  void resumed.then(() => load(`${name}.wav`, g.ctx)).then(buffer => {
    // Do not replay stale tap sounds after a slow network response.
    if (!buffer || sfxVolume === 0 || performance.now() - now > 450) return;
    if (g.ctx.state !== "running" || activeSfx.size >= 5) return;
    const source = g.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(g.sfx);
    activeSfx.add(source);
    source.onended = () => { activeSfx.delete(source); source.disconnect(); };
    source.start();
  }).catch(() => {});
}
