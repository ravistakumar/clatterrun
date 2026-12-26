// Every sound is made here from plain waves. There are no audio files.
import { pitch } from "../core/recipe.js";

const SCALE = ["C4", "D4", "E4", "G4", "A4", "C5", "D5", "E5", "G5", "A5", "C6"].map(pitch);
let ctx = null, out = null, noise = null;
export function tape() {
  wake();
  // A hum far too quiet to hear, because some recorders cut off a silent ending.
  const d = ctx.createMediaStreamDestination(), hum = ctx.createOscillator(), g = ctx.createGain();
  g.gain.value = 0.0001; hum.connect(g).connect(d); hum.start(); out.connect(d);
  return { stream: d.stream, stop: () => { hum.stop(); out.disconnect(d); } };
}
let muted = false;
export const isMuted = () => muted;
export function mute(v) { muted = v; if (out) out.gain.value = v ? 0 : 0.5; }
export function wake() {
  if (!ctx) {
    ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = muted ? 0 : 0.5; out.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === "suspended") ctx.resume();
}
function tone(f, loud, long, { type = "sine", to = f, wait = 0 } = {}) {
  const t = ctx.currentTime + wait, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + long * 0.7);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + long);
  o.connect(g).connect(out); o.start(t); o.stop(t + long);
}
function hiss(loud, long, f) {
  const s = ctx.createBufferSource(), g = ctx.createGain(), q = ctx.createBiquadFilter(), t = ctx.currentTime;
  s.buffer = noise; q.type = "lowpass"; q.frequency.value = f; g.gain.setValueAtTime(loud, t); g.gain.exponentialRampToValueAtTime(0.0001, t + long);
  s.connect(q).connect(g).connect(out); s.start(t, Math.random() * 0.5, long);
}
const marimba = (f) => { tone(f, 0.5, 0.7); tone(f * 4, 0.12, 0.18); };

// The soft rumble of rolling balls. It follows the fastest one and fades out by itself.
let rumble = null;
function roll(m) {
  if (!rumble) {
    const s = ctx.createBufferSource(), q = ctx.createBiquadFilter(); rumble = ctx.createGain(); rumble.gain.value = 0;
    s.buffer = noise; s.loop = true; q.type = "lowpass"; q.frequency.value = 260; s.connect(q).connect(rumble).connect(out); s.start();
  }
  if (Math.round(m.world.time * 120) % 6) return;
  const v = Math.max(0, ...m.balls.filter((b) => !b.asleep).map((b) => Math.min(8, Math.abs(b.w)))), t = ctx.currentTime;
  rumble.gain.cancelScheduledValues(t); rumble.gain.setTargetAtTime(v * 0.05, t, 0.06); rumble.gain.setTargetAtTime(0, t + 0.15, 0.1);
}

// Call after every step of the machine.
export function listen(m, told) {
  if (!ctx) return;
  roll(m);
  for (const s of m.stations) if (s.kind === "dominoes") {
    const notes = s.tune?.split(" ");
    for (const b of s.bodies) if (b.role === "domino" && b.woke >= 0 && !told.has(b)) { told.add(b); marimba(notes ? pitch(notes[b.index % notes.length]) : SCALE[Math.abs(((b.index + 10) % 20) - 10)]); }
  }
  let thuds = 0;
  for (const h of m.world.hits) {
    const roles = [h.p.role, h.q.role], loud = Math.min(1, h.speed / 7);
    if (roles.includes("pad")) tone(170, 0.5 * loud, 0.4, { to: 420 });
    else if (roles.includes("bob")) tone(1900, 0.16 * loud + 0.03, 0.25);
    else if (roles.includes("ball") && ++thuds < 3) { tone(150 + 90 * (h.p.id % 3), 0.4 * loud, 0.13, { to: 90 }); hiss(0.08 * loud, 0.05, 1800); }
  }
  while (told.events < m.events.length) {
    const e = m.events[told.events++];
    if (e.kind === "fuse") hiss(0.12, 0.85, 6000);
    if (e.kind === "bang") { hiss(0.9, 0.5, 500); tone(110, 0.9, 0.45, { to: 38 }); }
    if (e.kind === "finish") ["C5", "E5", "G5", "C6", "E6"].forEach((n, i) => { tone(pitch(n), 0.4, 3.6, { wait: i * 0.09 }); tone(pitch(n) * 2.76, 0.08, 0.6, { wait: i * 0.09 }); });
  }
}
// A part snaps into place.
export function clack(i = 0) { if (!ctx) return; marimba(SCALE[Math.abs(i) % SCALE.length]); hiss(0.18, 0.05, 2600); }
export function heard() { const s = new Set(); s.events = 0; return s; }
