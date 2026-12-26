import test from "node:test";
import assert from "node:assert/strict";
import { parseRecipe, KINDS, MAX_STEPS } from "../src/core/recipe.js";
import { run } from "../src/core/machine.js";
import { TRAY, addPart, removePart, movePart, changePart, wayOf, ideas, mend, holds, surprise } from "../src/core/build.js";

const base = parseRecipe({ name: "Test", steps: ["ramp", { kind: "dominoes", look: "🐱", color: "#112233" }, "cannon"] }), kinds = (r) => r.steps.map((s) => s.kind).join(" ");
test("the tray holds every part, and any two parts work together", () => {
  assert.deepEqual(Object.keys(TRAY).sort(), [...KINDS].sort());
  for (const a of KINDS) for (const b of KINDS) assert.ok(run(addPart(parseRecipe({ steps: [a] }), b)).done, `${a} then ${b}`);
});
test("parts can be added, moved and taken out, and the recipe before stays as it was", () => {
  assert.equal(kinds(addPart(base, "bucket", 1)), "ramp bucket dominoes cannon"); assert.equal(kinds(movePart(base, 0, 2)), "dominoes cannon ramp"); assert.equal(kinds(removePart(base, 1)), "ramp cannon"); assert.equal(kinds(base), "ramp dominoes cannon");
  assert.equal(removePart(parseRecipe({ steps: ["ramp"] }), 0), null); let r = base; while (r.steps.length < MAX_STEPS) r = addPart(r, "ramp"); assert.equal(addPart(r, "ramp"), null);
});
test("changing a part goes through all its ways and back, and keeps its picture and colour", () => {
  for (const [kind, { ways }] of Object.entries(TRAY)) { let r = parseRecipe({ steps: [{ kind, ...ways[0][1] }] }); const seen = []; for (let i = 0; i < ways.length; i++) { seen.push(wayOf(r.steps[0])); r = changePart(r, 0); } assert.deepEqual(seen, ways.map((w) => w[0])); assert.equal(wayOf(r.steps[0]), ways[0][0]); }
  const s = changePart(base, 1).steps[1]; assert.equal(s.look, "🐱"); assert.equal(s.color, "#112233");
});
test("a machine that gets stuck can be mended, and the mended one holds", () => {
  for (const steps of [[{ kind: "ramp", length: 8, steep: "gentle" }, { kind: "dominoes", size: "giant", weight: "heavy", count: 4 }], [{ kind: "dominoes", size: "giant", weight: "heavy", count: 5 }, "bucket"]]) {
    const r = parseRecipe({ steps }), m = run(r); assert.equal(m.done, false, JSON.stringify(steps)); assert.ok(ideas(r, m.reached).length > 3); const x = mend(r); assert.ok(x, "no idea worked"); assert.ok(holds(x.recipe)); assert.match(x.words, /^I /);
  }
  assert.equal(mend(base), null);
});
test("most surprises work at once, and the rest can be mended", () => {
  let good = 0; for (let i = 0; i < 24; i++) { const r = surprise(i); if (run(r).done) good++; else assert.ok(mend(r), `surprise ${i}: ${kinds(r)}`); } assert.ok(good >= 18, `${good} of 24`); assert.deepEqual(surprise(5), surprise(5));
});
