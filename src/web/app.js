import { parseRecipe, RecipeError } from "../core/recipe.js";
import { assemble, release, advance, over } from "../core/machine.js";
import { STEP } from "../core/physics.js";
import { diagnose } from "../core/check.js";
import { chatPrompt, changePrompt, fixPrompt } from "../core/prompt.js";
import { draw, focus } from "./scene.js";
import { listen, heard, wake, mute, isMuted, tape } from "./sound.js";
import { EXAMPLES } from "./examples.js";

const $ = (id) => document.getElementById(id), stage = $("stage"), pen = stage.getContext("2d");
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
let show = null, current = null, problems = [], failed = null, checking = 0, film = null;

function toast(message) { $("toast").textContent = message; $("toast").classList.add("on"); clearTimeout(toast.timer); toast.timer = setTimeout(() => $("toast").classList.remove("on"), 3200); }
async function copy(value, done) {
  try { await navigator.clipboard.writeText(value); } catch {
    const t = document.createElement("textarea"); t.value = value; t.style.position = "fixed"; t.style.opacity = "0";
    document.body.append(t); t.select(); const ok = document.execCommand("copy"); t.remove();
    if (!ok) { toast("Your browser didn't allow copying."); return; }
  }
  toast(done);
}
function trouble(title, list, { fixable = true, mild = false } = {}) {
  problems = list; $("fix").hidden = !fixable; $("trouble").hidden = !list.length; $("trouble").classList.toggle("mild", mild);
  $("trouble").querySelector("h3").textContent = title;
  $("trouble").querySelector("ul").replaceChildren(...list.map((p) => Object.assign(document.createElement("li"), { textContent: p })));
}

// One performance of a machine: the physics, the camera, the captions.
function perform(recipe) {
  const m = assemble(recipe);
  return { m, running: false, over: 0, ahead: 0, told: heard(), cam: null, say: "" };
}
function reset() { if (!current) return; show = perform(current); $("play").textContent = "Go!"; }
function go() { if (film) return; wake(); reset(); release(show.m); show.running = true; $("play").textContent = "Start again"; }

function tickShow(s, dt) {
  if (!s.running) return;
  s.ahead = Math.min(0.1, s.ahead + dt);
  while (s.ahead >= STEP) {
    s.ahead -= STEP; advance(s.m); listen(s.m, s.told);
    const at = s.m.stations[Math.min(s.m.reached, s.m.stations.length - 1)];
    if (at.say) s.say = at.say; else if (s.m.reached > (s.sayAt ?? 0) + 1) s.say = "";
    if (at.say) s.sayAt = s.m.reached;
    if (s.m.done) s.say = "";
    if (s.m.done || s.m.stopped) s.over += STEP;
    if (s.over > 8 || (s.m.stopped && !s.m.done)) { s.running = false; break; }
  }
  if (!s.running && s === show) {
    $("play").textContent = "Go again";
    if (!s.m.done) { trouble("It got stuck", [diagnose(s.m)]); toast("It got stuck. Your AI can fix it."); }
  }
}
// The part of the screen that is free for the machine.
function frame(canvas, { inset = {}, dpr = 1 } = {}) {
  const w = canvas.width, h = canvas.height, l = (inset.left ?? 0) * dpr, t = (inset.top ?? 0) * dpr, b = (inset.bottom ?? 0) * dpr, say = (inset.say ?? 0) * dpr; // "say": room for the caption, above the bottom
  return { w, h, dpr, mx: l + (w - l) / 2, my: t + (h - t - b - say) / 2, span: w - l, tall: h - t - b - say, top: t, bottom: b };
}
function look(s, view, dt) {
  const b = s.m.bounds, whole = { x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, zoom: Math.min((view.span * 0.94) / (b[2] - b[0]), (view.tall * 0.92) / (b[3] - b[1])) };
  let want = whole;
  if (s.running && !calm) {
    const f = focus(s.m), near = Math.max(whole.zoom, Math.min(view.span / 11.5, view.tall / 7.5));
    want = { x: f.x, y: f.y + 0.4, zoom: near };
    if (s.m.done) { want.zoom = Math.max(whole.zoom, near * 0.8); want.y = f.y + (0.2 * view.tall) / want.zoom; } // room above for the message
  }
  if (!s.cam) s.cam = { ...whole };
  const k = 1 - Math.exp(-dt * (s.running ? 3.2 : 5));
  s.cam.x += (want.x - s.cam.x) * k; s.cam.y += (want.y - s.cam.y) * k; s.cam.zoom *= (want.zoom / s.cam.zoom) ** (k * 0.7);
  return { ...view, ...s.cam };
}
let last = 0;
function tick(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (show) {
    const dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(stage.clientWidth * dpr), H = Math.round(stage.clientHeight * dpr), wide = innerWidth > 820;
    if (stage.width !== W || stage.height !== H) { stage.width = W; stage.height = H; if (!show.running) show.cam = null; }
    if (!film) tickShow(show, dt);
    const inset = wide ? { left: 382, top: 16, bottom: show.running ? 104 : 196, say: show.running ? 50 : 0 } : { top: 6, bottom: show.running ? 66 : 184, say: show.running ? 44 : 0 };
    draw(pen, show.m, look(show, frame(stage, { inset, dpr }), dt), now, { say: show.say });
  }
  document.body.classList.toggle("running", !!show?.running);
  if (film) film.tick(dt, now);
  requestAnimationFrame(tick);
}

// Opens a machine from an object or a chatbot's answer.
function open(input, { key = null, shared = false, start = false } = {}) {
  let recipe;
  try { recipe = parseRecipe(input); } catch (e) {
    if (!(e instanceof RecipeError)) console.error(e);
    failed = shared ? null : input;
    trouble("This recipe needs a fix first", e instanceof RecipeError ? e.problems : ["clatterrun couldn't build this machine. Ask your AI for a simpler one."], { fixable: !shared });
    return false;
  }
  current = recipe; failed = null; trouble("", []); reset(); show.cam = null; makeLink(recipe);
  document.body.style.background = recipe.colors?.wall ?? "#f7e3b5";
  document.title = `${recipe.name}, a clatterrun machine`;
  stage.setAttribute("aria-label", `A chain-reaction machine called ${recipe.name}: ${recipe.steps.map((s) => s.kind).join(", ")}, then ${recipe.finish.message}`);
  $("facts").textContent = `${recipe.name}: ${recipe.steps.length} steps.`;
  for (const b of $("shelf").children) b.setAttribute("aria-current", String(b.dataset.key === key));
  if (start) go();
  else if (!key) {
    // Try it out quietly first, a little at a time so the page never freezes.
    const id = ++checking, tries = [0, 1, -1, 0.5, -0.5]; let good = 0, tip = null;
    $("facts").textContent = `${recipe.name}: testing it…`;
    let m = null, nudge;
    const next = () => {
      if (id !== checking) return;
      if (m) { for (const until = performance.now() + 14; !over(m) && performance.now() < until; ) advance(m); if (over(m)) done(m); else setTimeout(next); return; }
      nudge = tries.shift();
      if (nudge === undefined) { $("facts").textContent = `${recipe.name}: ${recipe.steps.length} steps. It worked in ${good} of 5 test runs.`; if (!shared && !given) toast(`${recipe.name} works. Press Go!`); if (tip) trouble("It works, but only just", [tip], { mild: true }); return; }
      m = assemble(recipe); release(m, nudge); setTimeout(next);
    };
    const done = () => {
      const works = m.done, why = works ? "" : diagnose(m); m = null;
      if (works) good++; else if (nudge === 0) { $("facts").textContent = `${recipe.name}: it doesn't work yet.`; toast("It gets stuck. Your AI can fix it."); trouble("This machine gets stuck", [why]); return; } else tip = why.replace("The machine stops", "With a slightly different push, it stops");
      setTimeout(next, 30);
    };
    setTimeout(next, 60);
  }
  return true;
}

const given = $("machine-recipe"); // set when an AI agent saved this page with a machine inside
const mode = () => document.querySelector("[name=mode]:checked").value;
const hints = { new: "A birthday machine for Maya, who loves cats and hates mornings", change: "Add a cannon and make it about pirates" };
document.querySelectorAll("[name=mode]").forEach((r) => (r.onchange = () => { $("wish").placeholder = hints[mode()]; }));
$("wish").placeholder = hints.new;
$("copy").onclick = () => copy(mode() === "change" && current ? changePrompt($("wish").value, current) : chatPrompt($("wish").value), "Copied. Now paste it into your AI.");
$("fix").onclick = () => copy(fixPrompt(problems, failed ?? current), "Copied. Paste it into the same chat.");
let typing;
function readAnswer() {
  if (!$("answer").value.trim()) { trouble("", []); return; }
  if (open($("answer").value)) { history.replaceState(null, "", location.pathname + location.search); if (innerWidth <= 820) scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" }); toast("Testing your machine…"); }
}
$("answer").addEventListener("paste", () => setTimeout(readAnswer));
$("answer").addEventListener("input", (e) => { clearTimeout(typing); if (e.inputType !== "insertFromPaste") typing = setTimeout(readAnswer, 700); });
$("play").onclick = go;
const ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.500 8.500 0 0 1 0 12"/></svg>', OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="m17 9 5 6m0-6-5 6"/></svg>';
$("sound").innerHTML = ON;
$("sound").onclick = () => { const muted = !isMuted(); mute(muted); $("sound").innerHTML = muted ? OFF : ON; $("sound").setAttribute("aria-pressed", String(muted)); $("sound").setAttribute("aria-label", muted ? "Turn the sound on" : "Turn the sound off"); };

// Films one run in a square, with sound, right here in the browser.
const kind = typeof MediaRecorder === "undefined" ? null : ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t));
if (!kind || !stage.captureStream) $("film").hidden = true;
$("film").onclick = () => {
  if (film) { film.cancel(); return; }
  if (!current) return;
  wake();
  const canvas = document.createElement("canvas"); canvas.width = canvas.height = 1080;
  const ctx = canvas.getContext("2d"), s = perform(current), view = frame(canvas, { dpr: 1.5, inset: { bottom: 50, say: 60 } }), sound = tape(), chunks = [];
  const picture = canvas.captureStream(30), rec = new MediaRecorder(new MediaStream([...picture.getVideoTracks(), ...sound.stream.getAudioTracks()]), { mimeType: kind, videoBitsPerSecond: 8e6 });
  // Start with the name, unless that gives the ending away.
  const plain = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  if (!plain(current.finish.message).includes(plain(current.name))) s.say = current.name;
  let wait = 1.2, dropped = false, first = true;
  const name = current.name.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "machine";
  const end = () => { film = null; sound.stop(); $("film").textContent = "Save a video"; $("play").disabled = false; reset(); };
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  rec.onstop = () => {
    end(); if (dropped) return;
    const a = document.createElement("a"), url = URL.createObjectURL(new Blob(chunks, { type: kind.split(";")[0] }));
    a.href = url; a.download = `${name}.${kind.includes("mp4") ? "mp4" : "webm"}`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    toast("Your video is saved.");
  };
  film = {
    cancel() { dropped = true; rec.stop(); toast("Filming stopped."); },
    tick(dt, now) {
      if (wait > 0) { wait -= dt; if (wait <= 0) { release(s.m); s.running = true; } }
      tickShow(s, dt); draw(ctx, s.m, look(s, view, dt), now, { say: s.say });
      if (first) { rec.start(500); first = false; }
      $("film").textContent = `Stop filming (${Math.round(s.m.world.time)} s)`;
      if (wait <= 0 && (!s.running || s.over > 3.5) && rec.state === "recording") rec.stop();
    },
  };
  $("play").disabled = true; show = Object.assign(Object.create(s), { cam: null }); toast("Filming. Keep this page open.");
};

// A shared link holds the whole machine after the #, which browsers never send to a server.
const squeeze = async (stream, bytes) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
async function pack(recipe) {
  const z = await squeeze(new CompressionStream("deflate-raw"), new TextEncoder().encode(JSON.stringify(recipe)));
  return btoa(String.fromCharCode(...z)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function unpack(s) {
  const bytes = Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader(), decoder = new TextDecoder();
  let out = "";
  for (let part; !(part = await reader.read()).done;) { out += decoder.decode(part.value, { stream: true }); if (out.length > 60000) { reader.cancel(); throw new Error("too long"); } }
  return out + decoder.decode();
}
const online = location.protocol.startsWith("http");
if (!online) { $("share").textContent = "Copy the recipe"; $("film").classList.add("main"); }
// The link is made when a machine opens, because Safari only allows copying right at the click.
let link = "";
function makeLink(recipe) { link = ""; if (online) pack(recipe).then((z) => { if (recipe === current) link = `${location.origin}${location.pathname}#run=${z}`; }, () => {}); }
$("share").onclick = () => {
  if (link) copy(link, "Link copied. It opens with this machine.");
  else if (current) copy(JSON.stringify(current, null, 2), "Copied. Your friend can paste it into step 2.");
};
const brokenLink = () => trouble("This link is broken", ["Part of the link is missing. Ask for it again, or start a new machine."], { fixable: false });
async function fromLink() {
  if (!location.hash.startsWith("#run=")) return false;
  const found = location.hash.match(/^#run=([\w-]+)$/) ?? [];
  try { if (!found[1] || found[1].length > 20000) throw new Error("too long"); return open(await unpack(found[1]), { shared: true }); } catch { brokenLink(); return false; }
}
addEventListener("hashchange", fromLink);

for (const [key, r] of Object.entries(EXAMPLES)) {
  const b = document.createElement("button"); b.dataset.key = key;
  b.append(Object.assign(document.createElement("span"), { textContent: r.finish.look }), r.name);
  b.onclick = () => { if (film) return; checking++; history.replaceState(null, "", location.pathname + location.search); $("answer").value = ""; open(r, { key, start: true }); };
  $("shelf").append(b);
}
if (!location.hash.startsWith("#run=") || !(await fromLink())) {
  const [key, r] = Object.entries(EXAMPLES)[0];
  if (given) open(given.textContent); else open(r, { key });
  if (location.hash.startsWith("#run=")) brokenLink();
}
requestAnimationFrame(tick);
window.clatterrun = { open, go, get show() { return show; }, skip(t) { while (show.m.world.time < t && show.running) tickShow(show, STEP); show.cam = null; } };
