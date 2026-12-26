// Building and mending a machine by hand, without any AI.
import { parseRecipe, MAX_STEPS, MAX_DOMINOES } from "./recipe.js";
import { run } from "./machine.js";

// What each part looks like in the tray, and the ways it can be changed with one tap.
export const TRAY = {
  ramp: { icon: "📐", name: "Ramp", ways: [["medium", { length: 4, steep: "medium" }], ["steep", { length: 4, steep: "steep" }], ["long", { length: 7, steep: "medium" }], ["short", { length: 2, steep: "medium" }], ["gentle", { length: 5, steep: "gentle" }]] },
  dominoes: { icon: "❚❚❚", name: "Dominoes", ways: [["ten", { count: 10, size: "medium" }], ["twenty small", { count: 20, size: "small" }], ["growing", { count: 11, size: "small", grow: true }], ["big", { count: 7, size: "large" }], ["heavy", { count: 8, size: "medium", weight: "heavy" }]] },
  stairs: { icon: "🪜", name: "Stairs", ways: [["five", { count: 5 }], ["nine", { count: 9 }], ["three", { count: 3 }]] },
  trampoline: { icon: "🤸", name: "Trampolines", ways: [["three", { count: 3 }], ["five", { count: 5 }], ["one", { count: 1 }]] },
  cannon: { icon: "💥", name: "Cannon", ways: [["", {}]] },
  bucket: { icon: "🪣", name: "Bucket", ways: [["", {}]] },
  windmill: { icon: "🎡", name: "Windmill", ways: [["", {}]] },
  seesaw: { icon: "⚖️", name: "Seesaw", ways: [["", {}]] },
  cradle: { icon: "🔮", name: "Swinging balls", ways: [["three", { count: 3 }], ["five", { count: 5 }], ["one", { count: 1 }]] },
};
const count = (steps) => steps.reduce((n, s) => n + (s.kind === "dominoes" ? s.count : 0), 0);
const same = (s, way) => Object.entries(way).every(([k, v]) => s[k] === v) && !!s.grow === !!way.grow;
export const wayOf = (s) => TRAY[s.kind].ways.find(([, way]) => same(s, way))?.[0] ?? "";

// Each of these returns a new recipe, or null if there is no room.
const make = (r, steps) => (steps.length && steps.length <= MAX_STEPS && count(steps) <= MAX_DOMINOES ? parseRecipe({ ...r, steps }) : null);
export const addPart = (r, kind, at = r.steps.length) => make(r, r.steps.toSpliced(at, 0, { kind, ...TRAY[kind].ways[0][1] }));
export const removePart = (r, i) => make(r, r.steps.toSpliced(i, 1));
export function movePart(r, from, to) { const steps = [...r.steps], [s] = steps.splice(from, 1); steps.splice(to, 0, s); return make(r, steps); }
// The next way this part can be. Its own colour, picture and words stay.
export function changePart(r, i) {
  const s = r.steps[i], ways = TRAY[s.kind].ways, [, way] = ways[(ways.findIndex(([, w]) => same(s, w)) + 1) % ways.length], { grow, tune, ...rest } = s;
  return make(r, r.steps.with(i, { ...rest, ...(s.kind === "dominoes" ? { weight: "normal" } : {}), ...way }));
}

// Ideas for a machine that gets stuck at a step, the smallest change first. Each one comes with what it does, in words.
export function ideas(r, stuck) {
  const i = Math.min(stuck, r.steps.length) - 1, list = [], put = (recipe, words) => recipe && list.push({ recipe, words });
  const ramp = (steep, length, at) => make(r, r.steps.toSpliced(at, 0, { kind: "ramp", steep, length }));
  const s = r.steps[i], name = s ? TRAY[s.kind].name.toLowerCase() : "finish", before = r.steps[i - 1], end = stuck > r.steps.length;
  if (end) for (const steep of ["medium", "steep"]) put(ramp(steep, 4, r.steps.length), `I put a ${steep === "steep" ? "steep " : ""}ramp before the finish.`);
  if (before?.kind === "ramp") for (const steep of ["steep", "medium", "gentle"]) if (steep !== before.steep) put(make(r, r.steps.with(i - 1, { ...before, steep })), `I made the ramp before the ${name} ${steep}.`);
  if (s?.kind === "ramp") put(make(r, r.steps.with(i, { ...s, steep: "steep", length: Math.min(s.length, 4) })), "I made that ramp steeper.");
  if (s && !end) for (const [steep, length] of [["medium", 4], ["steep", 4], ["steep", 6], ["gentle", 3]]) put(ramp(steep, length, i), `I put a ${steep === "medium" ? "" : `${steep} `}ramp before the ${name}.`);
  if (s?.kind === "dominoes") { put(make(r, r.steps.with(i, { ...s, weight: "light" })), "I made the dominoes lighter."); const { grow, ...rest } = s; put(make(r, r.steps.with(i, { ...rest, weight: "light", size: "medium", count: Math.min(s.count, 12) })), "I made the dominoes lighter and smaller."); }
  if (s?.count && s.kind !== "dominoes") put(make(r, r.steps.with(i, { ...s, count: s.kind === "trampoline" ? 2 : 3 })), `I changed how many ${name} there are.`);
  if (s && r.steps.length > 1) put(removePart(r, i), `I took the ${name} out.`);
  return list;
}
export const holds = (recipe) => [0, 1, -1].every((nudge) => run(recipe, { nudge, limit: 60 }).done);
export function mend(recipe) { const m = run(recipe); return m.done ? null : ideas(recipe, m.reached).find((x) => holds(x.recipe)) ?? null; }

const ENDS = [["🎂", "Happy birthday to whoever is watching!"], ["🍕", "The pizza is ready."], ["🐔", "The chicken approves."], ["🏆", "First prize for doing nothing useful."], ["🚀", "Next stop: the neighbour's roof."], ["🧦", "Your other sock has been found."], ["🐙", "Eight out of eight arms."], ["🛎️", "You have been served."], ["🧀", "All that work for some cheese."], ["🦆", "Quack. That is all."]];
const WALLS = ["#f7e3b5", "#cfe8e4", "#f6cfc4", "#d9d5f0", "#dcebc0", "#fbd98f"];
// Makes up a machine from a number. The same number always gives the same one.
export function surprise(seed) {
  let x = (Math.abs(Math.round(seed)) * 7919 + 17) % 2147483647 || 1; const u = () => (x = (x * 48271) % 2147483647) / 2147483647, pick = (l) => l[Math.floor(u() * l.length)]; for (let i = 0; i < 4; i++) u();
  const steps = [], kinds = Object.keys(TRAY), n = 5 + Math.floor(u() * 3), [look, message] = pick(ENDS);
  while (steps.length < n) { const kind = pick(kinds.filter((k) => k !== steps.at(-1)?.kind && steps.filter((s) => s.kind === k).length < 2)); steps.push({ kind, ...pick(TRAY[kind].ways.slice(0, 3))[1] }); }
  return parseRecipe({ name: message.replace(/[.!]$/, ""), steps, finish: { look, message }, colors: { wall: pick(WALLS) } });
}
