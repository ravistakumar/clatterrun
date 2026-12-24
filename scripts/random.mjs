// How often does a machine made of random parts work? The README quotes this number.
import { parseRecipe, KINDS } from "../src/core/recipe.js";
import { check } from "../src/core/check.js";

let seed = 5;
const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = (list) => list[Math.floor(chance() * list.length)], whole = (a, b) => a + Math.floor(chance() * (b - a + 1));
const part = () => {
  const kind = pick(KINDS);
  if (kind === "ramp") return { kind, length: whole(2, 8), steep: pick(["gentle", "medium", "steep"]) };
  if (kind === "stairs") return { kind, count: whole(2, 9) };
  if (kind === "dominoes") return { kind, count: whole(3, 12), size: pick(["small", "medium", "large", "giant"]), weight: pick(["light", "normal"]) };
  if (kind === "cradle" || kind === "trampoline") return { kind, count: whole(1, 5) };
  return { kind };
};
const N = 300, why = {};
let works = 0;
for (let i = 0; i < N; i++) {
  const r = check(parseRecipe({ steps: Array.from({ length: 8 }, part) }), [0]);
  if (r.works) works++; else { const p = r.problems[0].replace(/step \d+/, "step"); why[p] = (why[p] ?? 0) + 1; }
}
console.log(`${works} of ${N} machines ran every step to the end.`);
for (const [p, n] of Object.entries(why).sort((a, b) => b[1] - a[1])) console.log(`${n}  ${p}`);
