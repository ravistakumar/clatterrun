// Reads what a chatbot wrote and turns it into a clean recipe, or a list of things to fix.
import { PARTS, WORDS } from "./parts.js";

export class RecipeError extends Error { constructor(problems) { super(problems.join("\n")); this.problems = problems; } }
export const MAX_STEPS = 14;
export const MAX_DOMINOES = 80;
export const KINDS = Object.keys(PARTS);
// name: [smallest, largest, default]
const NUMBERS = { ramp: { length: [2, 8, 4] }, stairs: { count: [2, 9, 5] }, dominoes: { count: [2, 30, 10] }, cradle: { count: [1, 5, 3] }, trampoline: { count: [1, 5, 3] } };
const CHOICES = { ramp: { steep: "medium" }, dominoes: { size: "medium", weight: "normal" } };
const ALIAS = { domino: "dominoes", stair: "stairs", staircase: "stairs", slope: "ramp", slide: "ramp", newtonscradle: "cradle", pendulum: "cradle", trampolines: "trampoline", "see-saw": "seesaw", mill: "windmill", pulley: "bucket", lift: "bucket" };
const COLOR = { test: (v) => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) }, NOTE = /^([A-G])([#b]?)([2-7])$/;

// Every whole { ... } in the text, newest first: a copied chat starts with the request, and the example in it is not the answer.
// Small ones are left out, because an AI may quote a piece of its recipe afterwards. An object that never ends means the answer was cut off.
function objects(text) {
  const all = []; let start = -1, depth = 0, quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === "\\") i++; else if (c === '"') quoted = false; continue; }
    if (depth && c === '"') quoted = true;
    else if (c === "{") { if (depth || /^\{\s*["\u201c\u201d]/.test(text.slice(i, i + 80))) { if (!depth++) start = i; } }
    else if (c === "}" && depth && !--depth) all.push(text.slice(start, i + 1));
  }
  const keys = (t) => { try { return Object.keys(JSON.parse(t)); } catch { return []; } }, most = all.reduce((a, t) => (t.length > a.length ? t : a), ""), like = keys(most);
  return { whole: all.filter((t) => t.length > most.length * 0.3 || keys(t).filter((k) => like.includes(k)).length > 2).reverse(), cut: depth > 0 && all.length > 0 && text.length - start > 40 };
}
function readJson(input) {
  if (input && typeof input === "object") return input;
  const text = String(input ?? "");
  if (text.length > 200000) throw new RecipeError(["That is far too long to be a machine."]);
  const { whole, cut } = objects(text), tries = [text, ...(cut ? [] : [...whole, ...[...text.matchAll(/```[a-z]*\s*([\s\S]*?)```/gi)].map((m) => m[1]).reverse(), text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)])];
  for (const t of tries) for (const fix of [(x) => x, (x) => x.replace(/[\u201c\u201d]/g, '"').replace(/,(\s*[}\]])/g, "$1")]) {
    try { const v = JSON.parse(fix(t.trim())); if (v && typeof v === "object") return v; } catch { /* try the next one */ }
  }
  throw new RecipeError([text.includes("{") ? "The answer is cut off or has a typing mistake in it. Ask your AI to send the whole recipe again as one JSON code block." : "There is no machine in this text. Copy your AI's whole answer, with the part between { and }."]);
}
const text = (v, max) => (typeof v === "string" || typeof v === "number" ? String(v).replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, " ").trim().slice(0, max) : "");
// One emoji, or up to two letters.
function look(v) {
  const t = text(v, 40); if (!t) return "";
  const parts = typeof Intl !== "undefined" && Intl.Segmenter ? [...new Intl.Segmenter("en", { granularity: "grapheme" }).segment(t)].map((s) => s.segment) : [...t];
  return /^[\w\s]*$/.test(t) ? parts.slice(0, 2).join("") : parts[0];
}

export function parseRecipe(input) {
  const raw = readJson(input), problems = [];
  if (!Array.isArray(raw.steps)) throw new RecipeError(['The recipe needs "steps": a list of the machine\'s parts, in order.']);
  if (!raw.steps.length) problems.push('"steps" is empty. Add at least one part.');
  if (raw.steps.length > MAX_STEPS) problems.push(`There are ${raw.steps.length} steps. Use at most ${MAX_STEPS}.`);
  const steps = raw.steps.slice(0, MAX_STEPS).map((r, i) => {
    if (typeof r === "string") r = { kind: r };
    const n = i + 1, given = text(r?.kind, 40).toLowerCase(), word = given.replace(/['\s_]/g, ""), kind = Object.hasOwn(ALIAS, word) ? ALIAS[word] : word;
    if (!KINDS.includes(kind)) { problems.push(`Step ${n} has ${given ? `the kind "${given}", which doesn't exist` : 'no "kind"'}. Use one of: ${KINDS.join(", ")}.`); return null; }
    const s = { kind };
    for (const [key, [low, high, usual]] of Object.entries(NUMBERS[kind] ?? {})) {
      const v = r[key] === undefined ? usual : Number(r[key]), top = kind === "dominoes" && r.grow === true ? 14 : high;
      if (!Number.isFinite(v) || v < low || v > top) problems.push(`Step ${n} (${kind}): "${key}" should be a number from ${low} to ${top}${top !== high ? " when the dominoes grow" : ""}.`);
      s[key] = key === "count" ? Math.round(v) : v;
    }
    for (const [key, usual] of Object.entries(CHOICES[kind] ?? {})) {
      const v = r[key] === undefined ? usual : text(r[key], 20).toLowerCase();
      if (!WORDS[key].includes(v)) problems.push(`Step ${n} (${kind}): "${key}" should be one of ${WORDS[key].join(", ")}.`);
      s[key] = v;
    }
    if (kind === "dominoes" && r.grow === true) {
      s.grow = true;
      if (["large", "giant"].includes(s.size)) problems.push(`Step ${n} (dominoes): growing dominoes should start "small" or "medium".`);
    }
    if (kind === "dominoes" && r.tune !== undefined) {
      const notes = (Array.isArray(r.tune) ? r.tune : text(r.tune, 400).split(/[\s,]+/)).map((x) => text(x, 4)).filter(Boolean), bad = notes.find((x) => !NOTE.test(x));
      if (bad !== undefined) problems.push(`Step ${n} (dominoes): "${bad}" in "tune" isn't a note. Write notes like C4, F#4 or Bb3, from octave 2 to 7.`);
      else if (notes.length) s.tune = notes.slice(0, 30).join(" ");
    }
    if (r.color !== undefined) { if (COLOR.test(r.color)) s.color = r.color; else problems.push(`Step ${n} (${kind}): "color" should look like "#e4572e".`); }
    const l = look(r.look), say = text(r.say, 60);
    if (l) s.look = l;
    if (say) s.say = say;
    return s;
  });
  const row = steps.reduce((a, s) => a + (s?.kind === "dominoes" ? s.count : 0), 0);
  if (row > MAX_DOMINOES) problems.push(`There are ${row} dominoes in all. Use at most ${MAX_DOMINOES} in the whole machine.`);
  const colors = {};
  for (const key of ["wall", "wood"]) if (raw.colors?.[key] !== undefined) { if (COLOR.test(raw.colors[key])) colors[key] = raw.colors[key]; else problems.push(`"${key}" in "colors" should look like "#f4e3c1".`); }
  if (problems.length) throw new RecipeError(problems);
  const recipe = { name: text(raw.name, 60) || "A machine with no name", ball: look(raw.ball), steps, finish: { look: look(raw.finish?.look) || "🔔", message: text(raw.finish?.message, 90) || "It worked!" } };
  if (!recipe.ball) delete recipe.ball;
  if (Object.keys(colors).length) recipe.colors = colors;
  return recipe;
}
export function pitch(note) {
  const [, letter, sign, octave] = note.match(NOTE);
  return 440 * 2 ** (({ C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 }[letter] + (sign === "#" ? 1 : sign === "b" ? -1 : 0)) / 12 + Number(octave) - 4);
}
