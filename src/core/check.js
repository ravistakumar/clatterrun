// Runs a machine a few times and says in plain words whether it works.
import { run } from "./machine.js";

const NUDGES = [0, 1, -1, 0.5, -0.5];
const WHY = {
  ramp: () => "the ball rolled to a stop. Make the ramp steeper or shorter.",
  stairs: () => "the ball got stuck on the way down. Try fewer stairs, or a ramp first.",
  dominoes: (s, m) => {
    const all = m.world.bodies.filter((b) => b.station === s.index && b.role === "domino"), down = all.filter((b) => Math.abs(b.a) > 0.4).length;
    if (!down) return `the ball was too weak to tip the first domino. Put a longer or steeper ramp before it, or use lighter or smaller dominoes. A row that starts small and grows can bring down very big ones.`;
    if (down < all.length) return `only ${down} of ${all.length} dominoes fell. Use smaller or lighter ones, or change the count.`;
    return "all the dominoes fell, but the last one didn't push the next ball away. Change the count or the size.";
  },
  cradle: () => "the swing was too weak to knock the next ball away. Use fewer swinging balls, or a longer or steeper ramp before it.",
  trampoline: (s) => s.touched === false ? "the ball flew over the trampolines. Use a shorter or gentler part before them." : "the ball stopped bouncing before the end. Use fewer trampolines.",
  seesaw: () => "the ball didn't get past the middle of the seesaw. Put a longer or steeper ramp before it.",
  windmill: (s) => s.touched === false ? "the ball flew over the windmill. Use a shorter or gentler part before it." : "the ball got stuck in the windmill. Change the part before it.",
  bucket: () => "the ball missed the bucket or was too slow to reach it. Change the part before it.",
  cannon: () => "the ball missed the cannon's button, or the shot missed the shelf. Change the part before it.",
  start: () => "the first ball never got going.",
  finish: () => "the last ball stopped just before the finish. Put a longer or steeper ramp at the end.",
};
export function diagnose(m) {
  const s = m.stations[m.reached], where = s.kind === "finish" ? "at the finish" : s.kind === "start" ? "at the start" : `at step ${s.index} (${s.kind})`;
  return `The machine stops ${where}: ${WHY[s.kind](s, m)}`;
}
// Just the reason, in one short sentence for the screen.
export function reason(m) { const s = m.stations[m.reached], w = WHY[s.kind](s, m).split(/\. /)[0].replace(/\.$/, ""); return `${w[0].toUpperCase()}${w.slice(1)}.`; }
export function check(recipe, nudges = NUDGES) {
  const runs = nudges.map((nudge) => run(recipe, { nudge })), first = runs[0], good = runs.filter((m) => m.done).length;
  const tips = [];
  if (first.done && good < runs.length) tips.push(`It works, but only just: ${good} of ${runs.length} test runs made it, each with a slightly different push at the start. ${diagnose(runs.find((m) => !m.done)).replace("The machine stops", "The weak spot is")}`);
  return { works: first.done, seconds: Math.round(first.world.time), good, runs: runs.length, problems: first.done ? [] : [diagnose(first)], tips, steps: recipe.steps.length };
}
