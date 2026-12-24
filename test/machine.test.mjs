import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { parseRecipe, KINDS } from "../src/core/recipe.js";
import { check } from "../src/core/check.js";
import { run, assemble } from "../src/core/machine.js";
import { World, circle, box, sin, cos } from "../src/core/physics.js";
import { EXAMPLE } from "../src/core/prompt.js";

const dir = new URL("../examples/", import.meta.url);
const machine = (...steps) => parseRecipe({ name: "t", steps, finish: { message: "ok" } });
const last = (m) => m.world.bodies.filter((b) => !b.still).map((b) => [b.x, b.y, b.a]);

for (const f of fs.readdirSync(dir)) test(`example ${f} works in all five test runs`, () => {
  const r = check(parseRecipe(fs.readFileSync(new URL(f, dir), "utf8")));
  assert.deepEqual([r.good, r.problems, r.tips], [5, [], []]);
});
test("the example every AI reads works", () => assert.equal(check(parseRecipe(EXAMPLE)).good, 5));
for (const kind of KINDS) test(`a ${kind} on its own works`, () => assert.ok(check(machine({ kind }), [0]).works));

test("the same recipe always runs the same way", () => {
  const r = parseRecipe(EXAMPLE);
  assert.deepEqual(last(run(r)), last(run(r)));
  assert.notDeepEqual(last(run(r)), last(run(r, { nudge: 1 })));
});
test("light dominoes can't tip a giant heavy row, but a growing row can reach giant size", () => {
  const no = check(machine({ kind: "ramp", length: 2, steep: "gentle" }, { kind: "dominoes", count: 5, size: "giant", weight: "heavy" }), [0]);
  assert.equal(no.works, false); assert.match(no.problems[0], /step 2 \(dominoes\).*grow/);
  assert.ok(check(machine({ kind: "dominoes", count: 12, size: "small", grow: true }), [0]).works);
});
test("only the last ball sets off the finish, and only after every step has done its job", () => {
  for (const f of fs.readdirSync(dir)) {
    const m = run(parseRecipe(fs.readFileSync(new URL(f, dir), "utf8")));
    assert.ok(m.done && m.stations.every((s) => s.at !== undefined), f);
    assert.ok(m.balls.every((b) => b.woke >= 0), `${f}: every ball had its turn`);
  }
});
test("a very fast ball at a turn still counts", () => {
  for (const length of [4, 7, 8]) assert.equal(check(machine({ kind: "ramp", length, steep: "steep" }, "cannon")).good, 5, `length ${length}`);
});
test("a windmill or trampoline that is flown over is reported, never counted", () => {
  for (const kind of ["windmill", "trampoline"]) for (const length of [2, 5, 8]) {
    const m = run(machine({ kind: "ramp", length, steep: "steep" }, { kind }));
    if (m.done) assert.equal(m.stations[2].touched, true); else assert.match(check(m.recipe, [0]).problems[0], /flew over/);
  }
});
test("a machine that can't finish still ends its run", () => {
  const m = run(machine({ kind: "dominoes", count: 3, size: "giant", weight: "heavy" }, { kind: "ramp" }), { limit: 90 });
  assert.equal(m.done, false); assert.ok(m.world.time < 90.1);
});
test("a long machine is folded to fit a screen", () => {
  const [x0, y0, x1, y1] = assemble(machine(...Array.from({ length: 14 }, (_, i) => ({ kind: KINDS[i % KINDS.length] })))).bounds;
  const shape = (x1 - x0) / (y1 - y0); assert.ok(shape > 0.4 && shape < 3, String(shape));
});

test("physics: sine and cosine are right without the browser's own", () => {
  for (let a = -20; a < 20; a += 0.173) { assert.ok(Math.abs(sin(a) - Math.sin(a)) < 1e-4); assert.ok(Math.abs(cos(a) - Math.cos(a)) < 1e-4); }
});
