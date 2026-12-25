import test from "node:test";
import assert from "node:assert/strict";
import { parseRecipe, RecipeError, pitch, KINDS } from "../src/core/recipe.js";
import { chatPrompt, fixPrompt, GUIDE } from "../src/core/prompt.js";

const fails = (input, pattern) => assert.throws(() => parseRecipe(input), (e) => e instanceof RecipeError && pattern.test(e.message));
const one = (step) => ({ steps: [step] });

test("reads a chatbot's whole answer, with talk around it and small slips", () => {
  const r = parseRecipe('Here you go!\n```json\n{ “name”: "Hi", "steps": ["ramp", {"kind": "Domino", "count": 5},], }\n```\nEnjoy {it}!');
  assert.deepEqual([r.name, r.steps.map((s) => s.kind), r.finish], ["Hi", ["ramp", "dominoes"], { look: "🔔", message: "It worked!" }]);
});
test("says what is wrong, in plain words and all at once", () => {
  fails("sorry, I can't", /no machine in this text/);
  fails('{"steps": [{"kind": "ramp"', /cut off/);
  fails({ name: "x" }, /needs "steps"/);
  fails({ steps: [] }, /empty/);
  fails({ steps: Array(15).fill("ramp") }, /at most 14/);
  fails({ steps: ["rocket", null, { kind: "ramp", length: 99 }, { kind: "ramp", steep: "very" }, { kind: "ramp", color: "red" }] }, /"rocket"[^]*no "kind"[^]*2 to 8[^]*gentle, medium, steep[^]*#e4572e/);
  fails(one({ kind: "dominoes", grow: true, count: 20 }), /1?4 when the dominoes grow/);
  fails(one({ kind: "dominoes", tune: "C4 H9" }), /"H9"/);
  fails(one("constructor"), /doesn't exist/);
  fails(one({ kind: "ramp", color: ["#ffffff"] }), /color/);
});
test("keeps only what it knows, and shortens long text", () => {
  const r = parseRecipe({ name: "n".repeat(500), evil: 1, steps: [{ kind: "ramp", say: "s".repeat(500), x: 5 }], finish: { message: "m\u202e".repeat(300) } });
  assert.deepEqual(Object.keys(r), ["name", "ball", "steps", "finish"].filter((k) => k in r));
  assert.ok(r.name.length === 60 && r.steps[0].say.length === 60 && r.finish.message.length <= 90 && !/\u202e/.test(r.finish.message) && !("x" in r.steps[0]));
});
test("one emoji per look, even when it is made of several characters", () => {
  assert.equal(parseRecipe(one({ kind: "dominoes", look: "👩‍🚀🚀" })).steps[0].look, "👩‍🚀");
});
test("notes have the right pitch", () => {
  assert.ok(Math.abs(pitch("A4") - 440) < 0.01); assert.ok(Math.abs(pitch("C4") - 261.63) < 0.01); assert.ok(Math.abs(pitch("Bb3") - pitch("A#3")) < 0.01);
});
test("the guide covers every part, and the prompts carry the wish and the problems", () => {
  for (const k of KINDS) assert.ok(GUIDE.includes(`"${k}"`), k);
  assert.match(chatPrompt("for my cat"), /for my cat/);
  assert.match(fixPrompt(["it stops"], { name: "z" }), /- it stops[^]*"name": "z"/);
});

test("too many dominoes in the whole machine are refused, so that a link can't freeze the page", () => {
  const rows = (n) => ({ steps: Array.from({ length: n }, () => ({ kind: "dominoes", count: 20 })) });
  assert.equal(parseRecipe(rows(4)).steps.length, 4);
  fails(rows(5), /100 dominoes in all. Use at most 80/);
});
