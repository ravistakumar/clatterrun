import { parseRecipe, RecipeError } from "../core/recipe.js";
import { assemble, release, advance, over } from "../core/machine.js";
import { STEP } from "../core/physics.js";
import { diagnose, reason } from "../core/check.js";
import { TRAY, addPart, removePart, movePart, changePart, wayOf, ideas, holds, surprise } from "../core/build.js";
import { chatPrompt, changePrompt, fixPrompt } from "../core/prompt.js";
import { draw, focus } from "./scene.js";
import { listen, heard, clack, wake, mute, isMuted, tape } from "./sound.js";
import { copyNow, send, shelfOf, chatTrip } from "./trip.js";
import { EXAMPLES } from "./examples.js";

const $ = (id) => document.getElementById(id), stage = $("stage"), pen = stage.getContext("2d");
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
let show = null, current = null, problems = [], failed = null, checking = 0, film = null;

function toast(message) { $("toast").textContent = message; $("toast").classList.add("on"); clearTimeout(toast.timer); toast.timer = setTimeout(() => $("toast").classList.remove("on"), 3200); }
const copy = async (value, done) => toast((await copyNow(value)) ? done : "Your browser didn't allow copying."), kept = shelfOf("clatterrun");
function trouble(title, list, { fixable = true, mild = false } = {}) { const again = /^That isn/.test(title); if (again) list = ["This looks like ordinary chat. If your AI asked you something, answer it there first. Then copy its whole answer and paste it here. If it only chatted, send my request again."]; $("fix").textContent = again ? "Copy my request again" : "Copy a fix request for my AI"; $("fix").dataset.again = again ? "1" : "";
  problems = list; $("fix").hidden = !fixable; $("trouble").hidden = !list.length; $("trouble").classList.toggle("mild", mild);
  $("trouble").querySelector("h3").textContent = title;
  $("trouble").querySelector("ul").replaceChildren(...list.map((p) => Object.assign(document.createElement("li"), { textContent: p })));
}

// One performance of a machine: the physics, the camera, the captions.
function perform(recipe) {
  const m = assemble(recipe);
  return { m, running: false, over: 0, ahead: 0, told: heard(), cam: null, say: "" };
}
function reset() { if (!current) return; $("mend").hidden = $("sendit").hidden = $("why").hidden = true; show = perform(current); $("play").textContent = "Go!"; }
function go() { if (film) return; wake(); reset(); release(show.m); show.running = true; $("play").textContent = "Start again"; pick(null); }

// The last step runs in slow motion for a moment, and so does the replay of a crash.
function pace(s, dt) {
  if (calm) return 1; if (s.replay) return 0.5; const last = s.m.stations.at(-1); if (s.m.done || s.m.reached !== last.index || (s.slow ?? 0) > 1.5) return 1;
  const b = s.m.balls.findLast((o) => o.woke >= 0); if (!b || Math.abs(b.y - last.target.y) > 1.4 || Math.abs(b.x - last.target.x) > 2) return 1; s.slow = (s.slow ?? 0) + dt; return 0.3;
}
function stuck(m) { $("why").textContent = reason(m); $("why").hidden = $("mend").hidden = false; }
// Shows the last moments before a machine got stuck once more, slowly and close up.
function replay(s) {
  const r = perform(current), stop = Math.max(0.5, s.m.world.time - 3); release(r.m); while (r.m.world.time < stop - 1.7) advance(r.m);
  r.told.events = r.m.events.length; for (const b of r.m.world.bodies) if (b.woke >= 0) r.told.add(b); r.running = true; r.replay = true; r.until = stop + 0.3; r.cam = s.cam; r.say = "Here is where it went wrong"; show = r;
}

function tickShow(s, dt) {
  if (!s.running) return;
  s.ahead = Math.min(0.1, s.ahead + dt * pace(s, dt));
  while (s.ahead >= STEP) {
    s.ahead -= STEP; advance(s.m); listen(s.m, s.told);
    const at = s.m.stations[Math.min(s.m.reached, s.m.stations.length - 1)];
    if (at.say) s.say = at.say; else if (s.m.reached > (s.sayAt ?? 0) + 1) s.say = "";
    if (at.say) s.sayAt = s.m.reached;
    if (s.replay) { s.say = "Here is where it went wrong"; if (s.m.world.time >= s.until) { s.running = false; break; } }
    if (s.m.done) s.say = "";
    if (s.m.done || s.m.stopped) s.over += STEP;
    if (s.m.done && s === show && built && !s.saved) { s.saved = true; kept.keep({ name: current.name, text: JSON.stringify(current) }); showMine("mine0"); }
    if (s.over > 8 || (s.m.stopped && !s.m.done)) { s.running = false; break; }
  }
  if (!s.running && s === show) {
    $("play").textContent = "Go again";
    if (s.replay) { s.view = null; s.say = ""; stuck(s.m); }
    else if (!s.m.done) { trouble("It got stuck", [diagnose(s.m)]); toast("It got stuck."); if (calm) stuck(s.m); else replay(s); }
    else if (!film) $("sendit").hidden = false;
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
  if ((s.running || s.replay) && !calm) {
    const f = focus(s.m), near = Math.max(whole.zoom, Math.min(view.span / 11.5, view.tall / 7.5)) * (s.replay ? 1.25 : innerWidth > 820 ? 0.78 : 1);
    want = { x: f.x, y: f.y + 0.4, zoom: near };
    if (s.m.done) { want.zoom = Math.max(whole.zoom, near * 0.8); want.y = f.y + (0.2 * view.tall) / want.zoom; } // room above for the message
  }
  if (!s.cam) s.cam = { ...whole };
  const k = 1 - Math.exp(-dt * (s.running ? 3.2 : 5));
  s.cam.x += (want.x - s.cam.x) * k; s.cam.y += (want.y - s.cam.y) * k; s.cam.zoom *= (want.zoom / s.cam.zoom) ** (k * 0.7);
  return { ...view, ...s.cam };
}
let last = 0;
function tick(now) { requestAnimationFrame(tick);
  const dt = Math.min(0.1, (now - last) / 1000); last = now; if (!film && (stage.clientWidth < 170 || stage.clientHeight < 230)) return; // no room to draw, such as while it prints
  if (show) {
    const dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(stage.clientWidth * dpr), H = Math.round(stage.clientHeight * dpr), wide = innerWidth > 820;
    if (stage.width !== W || stage.height !== H) { stage.width = W; stage.height = H; if (!show.running) show.cam = null; }
    if (!film) tickShow(show, dt);
    const inset = wide ? { left: 382, top: 16, bottom: show.running ? 104 : building ? 256 : 196, say: show.running ? 50 : 0 } : { top: show.running ? 6 : 32, bottom: show.running ? 66 : building ? 222 : $("why").hidden ? 184 : 262, say: show.running ? 44 : 0 };
    const view = (show.seen = look(show, frame(stage, { inset, dpr }), dt)); draw(pen, show.m, view, now, { say: show.say }); if (!film) mark(view, dpr, now);
  }
  document.body.classList.toggle("running", !!show?.running);
  if (film) film.tick(dt, now);
}

// Opens a machine from an object or a chatbot's answer.
function open(input, { key = null, shared = false, start = false, quiet = false } = {}) {
  let recipe;
  try { recipe = parseRecipe(input); } catch (e) {
    if (!(e instanceof RecipeError)) console.error(e);
    failed = shared ? null : input;
    trouble(typeof input === "string" && !/\{\s*["\u201c\u201d]/.test(input) ? "That isn't a machine yet" : "Your AI slipped up. Send it this:", e instanceof RecipeError ? e.problems : ["clatterrun couldn't build this machine. Ask your AI for a simpler one."], { fixable: !shared });
    return false;
  }
  current = recipe; built = key === "dice"; if (building) leaveBench(); failed = null; trouble("", []); reset(); show.cam = null; makeLink(recipe);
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

// BUILDING BY HAND. A row of the machine's parts, and under it the tray, or what can be done with the part you picked.
let building = false, built = false, picked = null, after = null, drag = null, fresh = { i: 0, until: 0 };
const bench = $("bench"), chips = $("chips"), tools = $("tools");
const bodiesOf = (m, i) => m.world.bodies.filter((b) => b.station === i && !b.turn && b.role !== "ball");
// Draws a dashed frame around the part you picked, and a ring where a machine got stuck.
function mark(v, dpr, now) {
  const X = (x) => v.mx + (x - v.x) * v.zoom, Y = (y) => v.my - (y - v.y) * v.zoom; pen.save(); pen.lineWidth = 3 * dpr; pen.lineCap = "round";
  const what = picked ?? (now < fresh.until ? fresh.i : null); if (building && what !== null && !show.running) {
    const all = bodiesOf(show.m, what === "end" ? show.m.stations.length - 1 : what + 1).map((b) => b.box); if (all.length) { const l = Math.min(...all.map((b) => b[0])) - 0.25, r = Math.max(...all.map((b) => b[2])) + 0.25, t = Math.max(...all.map((b) => b[3])) + (what === "end" ? 1.3 : 0.25), u = Math.min(...all.map((b) => b[1])) - 0.25; pen.strokeStyle = "#1f6fb2"; pen.setLineDash([9 * dpr, 8 * dpr]); pen.lineDashOffset = calm ? 0 : -now / 40; pen.beginPath(); pen.roundRect(X(l), Y(t), (r - l) * v.zoom, (t - u) * v.zoom, 10 * dpr); pen.stroke(); }
  }
  if (show.replay && show.m.world.time > show.until - 1.1) { const f = focus(show.m); pen.strokeStyle = "#d3202a"; pen.lineWidth = 5 * dpr; pen.beginPath(); pen.arc(X(f.x), Y(f.y), v.zoom * (0.75 + (calm ? 0 : 0.08 * Math.sin(now / 130))), 0, 7); pen.stroke(); }
  pen.restore();
}
function el(name, text, props = {}) { return Object.assign(document.createElement(name), { textContent: text }, props); }
function pick(what) { picked = what; if (what !== null) after = null; if (building) drawBench(); }
// Puts a changed machine on the stage.
function rebuild(recipe) {
  if (!recipe) { toast("There is no room for that."); return false; }
  checking++; const cam = show?.cam; current = recipe; built = true; failed = null; trouble("", []); reset(); show.cam = cam; makeLink(recipe); document.body.style.background = recipe.colors?.wall ?? "#f7e3b5"; document.title = `${recipe.name}, a clatterrun machine`;
  stage.setAttribute("aria-label", `A chain-reaction machine: ${recipe.steps.map((s) => s.kind).join(", ")}, then ${recipe.finish.message}`); $("facts").textContent = `${recipe.name}: ${recipe.steps.length} steps.`; for (const b of $("shelf").children) b.setAttribute("aria-current", "false"); drawBench(); return true;
}
function openBench() { if (building || film) return; building = true; bench.hidden = false; document.body.classList.add("building"); drawBench(); if (innerWidth <= 820) scrollTo({ top: 0 }); }
function leaveBench() { building = false; picked = after = null; bench.hidden = true; document.body.classList.remove("building"); $("what").textContent = "Press Go. Tap any part to change it."; }
function drawBench() {
  if (!building || !current) return; const from = chips.scrollLeft;
  const chip = (what, icon, name, label) => { const b = el("button", "", { className: "chip" }); b.append(el("span", icon), name); b.dataset.at = what; b.setAttribute("aria-label", label); b.setAttribute("aria-pressed", String(picked === what)); b.onclick = () => { if (!drag?.moved) pick(picked === what ? null : what); }; return b; };
  const back = el("button", "", { className: "chip back", onclick: () => { leaveBench(); } }); back.append(el("span", "‹"), "Back");
  const list = [back, ...current.steps.map((s, i) => { const b = chip(i, s.look || TRAY[s.kind].icon, TRAY[s.kind].name, `Part ${i + 1}: ${TRAY[s.kind].name}`); b.classList.toggle("before", after === i + 1); b.classList.toggle("fresh", performance.now() < fresh.until && fresh.i === i); return b; }), chip("end", current.finish.look, "The end", "The end: what it says")];
  chips.replaceChildren(...list); chips.scrollLeft = from; const mode = picked === "end" ? "end" : picked === null ? "tray" : "part"; $("what").textContent = { end: "Type your message, then press Go.", part: "Move it, change it or throw it away.", tray: "Tap a part below to add it. Drag the cards to reorder." }[mode]; if (tools.dataset.mode !== mode) { tools.dataset.mode = mode; setTimeout(() => (tools.scrollLeft = 0)); }
  const tool = (text, label, fn, off = false) => { const b = el("button", text, { onclick: fn, disabled: off }); b.setAttribute("aria-label", label); return b; };
  if (picked === "end") {
    const say = el("input", "", { value: current.finish.message, maxLength: 90, id: "ending", placeholder: "Happy birthday, Maya!" }); say.setAttribute("aria-label", "What it says at the end"); say.oninput = () => { const p = parseRecipe({ ...current, name: say.value.replace(/[.!]+$/, "") || "My machine", finish: { ...current.finish, message: say.value || "It worked!" } }); current = p; built = true; reset(); makeLink(p); }; say.onkeydown = (e) => { if (e.key === "Enter") { say.blur(); pick(null); } };
    const looks = ["🎉", "🎂", "🏆", "🍕", "🐔", "🚀", "❤️", "🛎️", "🦆", "💩"]; tools.replaceChildren(tool(current.finish.look, "Change the picture at the end", () => rebuild(parseRecipe({ ...current, finish: { ...current.finish, look: looks[(looks.indexOf(current.finish.look) + 1) % looks.length] } }))), say, tool("Done", "Done", () => pick(null)));
  } else if (picked !== null && current.steps[picked]) {
    const i = picked, s = current.steps[i], ways = TRAY[s.kind].ways.length > 1, go = (to) => { if (rebuild(movePart(current, i, to))) pick(to); };
    tools.replaceChildren(tool("←", "Move it earlier", () => go(i - 1), i === 0), tool("→", "Move it later", () => go(i + 1), i === current.steps.length - 1), ...(ways ? [tool(`${s.kind === "ramp" ? "Shape" : "Size"}: ${wayOf(s) || "custom"}`, `Change it. Now: ${wayOf(s) || "its own way"}`, () => rebuild(changePart(current, i)))] : []), tool("+ Add", "Add a part after this one", () => { picked = null; after = i + 1; drawBench(); }), tool("🗑", "Take it out", () => { const r = removePart(current, i); if (r) { picked = null; rebuild(r); } else toast("A machine needs at least one part."); }));
  } else tools.replaceChildren(...Object.entries(TRAY).map(([kind, t]) => { const b = tool("", `Add: ${t.name}`, () => { const at = after ?? current.steps.length; const more = addPart(current, kind, at); if (more) fresh = { i: at, until: performance.now() + 1600 }; if (rebuild(more)) { if (after !== null) { after = at + 1; drawBench(); } wake(); clack(at); chips.querySelector(`[data-at="${at}"]`)?.scrollIntoView({ inline: "center", block: "nearest", behavior: calm ? "auto" : "smooth" }); } }); b.append(el("span", t.icon), `+ ${t.name}`); b.className = "part"; return b; }));
}
// Drag a part along the row to move it. A mouse can start at once. A finger holds for a moment first, so the row can still be scrolled.
chips.addEventListener("pointerdown", (e) => { const b = e.target.closest("[data-at]"), at = Number(b?.dataset.at); drag = null; if (!b || !Number.isInteger(at)) return; drag = { b, at, x: e.clientX, id: e.pointerId, on: false, moved: false, to: at }; if (e.pointerType !== "mouse") { const d = drag; d.timer = setTimeout(() => { if (drag === d) { d.on = true; d.b.classList.add("held"); navigator.vibrate?.(12); } }, 230); } });
addEventListener("pointermove", (e) => {
  if (!drag || drag.done || e.pointerId !== drag.id) return; const dx = e.clientX - drag.x; if (!drag.on) { if (Math.abs(dx) < 7) return; if (e.pointerType !== "mouse") { clearTimeout(drag.timer); drag = null; return; } drag.on = true; drag.b.classList.add("held"); }
  drag.moved = drag.moved || Math.abs(dx) > 5; drag.b.style.transform = `translate(${dx}px, -6px) rotate(-2deg)`;
  const mid = drag.b.getBoundingClientRect(), x = mid.left + mid.width / 2, others = [...chips.querySelectorAll("[data-at]")].filter((o) => o !== drag.b && Number.isInteger(Number(o.dataset.at))); drag.to = others.filter((o) => { const r = o.getBoundingClientRect(); return r.left + r.width / 2 < x; }).length;
});
chips.addEventListener("touchmove", (e) => { if (drag?.on) e.preventDefault(); }, { passive: false }); chips.addEventListener("contextmenu", (e) => e.preventDefault());
const drop = () => { if (!drag || drag.done) return; clearTimeout(drag.timer); const d = drag; d.done = true; d.b.classList.remove("held"); d.b.style.transform = ""; if (d.on && d.to !== d.at) { picked = null; rebuild(movePart(current, d.at, d.to)); wake(); clack(d.to); } setTimeout(() => { if (drag === d) drag = null; }); };
addEventListener("pointerup", drop); addEventListener("pointercancel", drop);
// Tap a part of the machine itself to pick it.
stage.addEventListener("click", (e) => {
  if (film || !show?.seen || show.running) return; const v = show.seen, k = stage.width / stage.clientWidth, box = stage.getBoundingClientRect(), x = ((e.clientX - box.left) * k - v.mx) / v.zoom + v.x, y = v.y - ((e.clientY - box.top) * k - v.my) / v.zoom; let best = null, far = 0.7;
  for (const b of show.m.world.bodies) { if (b.station === undefined || b.station < 1 || b.turn) continue; const d = Math.hypot(Math.max(b.box[0] - x, 0, x - b.box[2]), Math.max(b.box[1] - y, 0, y - b.box[3])); if (d < far) { far = d; best = b.station; } }
  if (best === null) { if (building) pick(null); return; } if (show.replay || show.m.world.time > 0) reset(); openBench(); pick(best > current.steps.length ? "end" : best - 1); chips.querySelector("[aria-pressed=true]")?.scrollIntoView({ inline: "center", block: "nearest" });
});
// Tries the smallest changes first, one at a time, so the page never freezes.
$("mend").onclick = () => {
  const m = show.m, list = ideas(current, m.reached), was = current; $("mend").hidden = $("sendit").hidden = $("why").hidden = true; toast("Trying things…"); checking++; const id = checking;
  const next = () => { if (id !== checking || was !== current) return; const x = list.shift(); if (!x) { toast("I couldn't fix this one. Your AI can."); return; } if (!holds(x.recipe)) { setTimeout(next); return; } rebuild(x.recipe); toast(x.words); setTimeout(() => { if (current === x.recipe && !show.running) go(); }, 1100); }; setTimeout(next, 60);
};
function roll() { if (film) return; wake(); let r; for (let i = 0; i < 6; i++) { r = surprise(Math.floor(Math.random() * 1e6)); if (holds(r)) break; } checking++; history.replaceState(null, "", location.pathname + location.search); $("answer").value = ""; open(r, { key: "dice", start: true }); }

// On a phone the first screen starts with a way to make your own.
{ const b = document.createElement("button"); b.id = "begin"; b.setAttribute("aria-label", "Ask an AI"); b.append(Object.assign(document.createElement("span"), { textContent: "+" }), "Ask an AI"); b.onclick = () => { $("wish").scrollIntoView({ block: "center" }); $("wish").focus({ preventScroll: true }); }; $("shelf").prepend(b);
  const own = el("button", ""); own.id = own.dataset.key = "hand"; own.append(el("span", "🔧"), "Build it by hand"); own.onclick = () => { if (film) return; checking++; history.replaceState(null, "", location.pathname + location.search); $("answer").value = ""; open({ name: "My machine", steps: [{ kind: "ramp" }, { kind: "dominoes" }], finish: { look: "🎉", message: "I built this!" } }, { key: "hand", quiet: true }); built = true; openBench(); };
  const dice = el("button", ""); dice.id = dice.dataset.key = "dice"; dice.append(el("span", "🎲"), "Surprise me"); dice.onclick = roll; b.after(own, dice); }
showMine();
const given = $("machine-recipe"); // set when an AI agent saved this page with a machine inside
const mode = () => document.querySelector("[name=mode]:checked").value;
const hints = { new: "A birthday machine for Maya, who loves cats and hates mornings", change: "Add a cannon and make it about pirates" };
document.querySelectorAll("[name=mode]").forEach((r) => (r.onchange = () => { $("wish").placeholder = hints[mode()]; }));
$("wish").placeholder = hints.new;
const travel = chatTrip({ shelf: kept, say: toast, request: () => mode() === "change" && current ? changePrompt($("wish").value, current) : chatPrompt($("wish").value), answer: async (t) => { $("answer").value = t; await readAnswer(); if (!$("trouble").hidden) $("trouble").scrollIntoView({ block: "center" }); } });
$("fix").onclick = () => travel.leave($("fix").dataset.again ? chatPrompt($("wish").value) : fixPrompt(problems, failed ?? current));
let typing;
function readAnswer() {
  if (!$("answer").value.trim()) { trouble("", []); return; }
  if (travel.own($("answer").value)) return;
  if (open($("answer").value)) { travel.home(!problems.length); if (!problems.length) { kept.keep({ name: String(current?.name ?? current?.recipe?.name ?? document.title), text: $("answer").value }); showMine("mine0"); } history.replaceState(null, "", location.pathname + location.search); if (innerWidth <= 820) scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" }); toast("Testing your machine…"); }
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
  if (link) send({ title: document.title, url: link, copied: "Link copied. It opens with this machine.", say: toast });
  else if (current) send({ title: document.title, text: JSON.stringify(current, null, 2), copied: "Copied. Your friend can paste it into step 2.", say: toast });
};
$("sendit").onclick = () => $("share").onclick();
const brokenLink = () => trouble("This link is broken", ["Part of the link is missing. Ask for it again, or start a new machine."], { fixable: false });
async function fromLink() {
  if (!location.hash.startsWith("#run=")) return false;
  const found = location.hash.match(/^#run=([\w-]+)$/) ?? [];
  try { if (!found[1] || found[1].length > 20000) throw new Error("too long"); return open(await unpack(found[1]), { shared: true }); } catch { brokenLink(); return false; }
}
addEventListener("hashchange", fromLink);

// Your own come first. They are kept in this browser only.
function showMine(now = "") {
  $("shelf").querySelectorAll("[data-mine]").forEach((b) => b.remove()); $("forget").hidden = !kept.list().length && !kept.wish;
  const at = $("shelf").querySelector("button:not(#begin, #hand, #dice)"); if (now) for (const b of $("shelf").querySelectorAll("button")) b.setAttribute("aria-current", "false");
  kept.list().filter((o) => typeof o.text === "string" && typeof o.name === "string").forEach((o, i) => {
    const b = document.createElement("button"); b.dataset.key = b.dataset.mine = `mine${i}`; b.title = o.name; b.setAttribute("aria-label", o.name); b.append(Object.assign(document.createElement("span"), { textContent: "⭐" })); b.append(true ? o.name : Object.assign(document.createElement("small"), { textContent: o.name }));
    b.setAttribute("aria-current", String(b.dataset.key === now)); b.onclick = () => { if (film) return; history.replaceState(null, "", location.pathname + location.search); $("answer").value = ""; open(o.text, { key: b.dataset.key }); scrollTo({ top: 0 }); }; $("shelf").insertBefore(b, at);
  });
}
$("forget").onclick = () => { kept.clear(); $("wish").value = ""; travel.home(); showMine(); travel.clean(); toast("Forgotten. Nothing of yours is kept here now."); };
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
drawBench();
requestAnimationFrame(tick);
window.clatterrun = { open, go, get show() { return show; }, skip(t) { while (show.m.world.time < t && show.running) tickShow(show, STEP); show.cam = null; } };
