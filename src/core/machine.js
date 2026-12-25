// Puts the parts together into one machine, runs it, and works out what happened.
import { World, circle, box, sin, cos, asin, STEP } from "./physics.js";
import { PARTS, BALL } from "./parts.js";

const WIDTHS = [16, 20, 25, 31], GAP = 0.9;

// Collects what a part adds, so the part can be measured before it gets its place.
class Kit {
  constructor() { this.things = []; }
  add(o) { this.things.push(["add", o]); return Object.assign(o, { m: mass(o) }); }
  hinge(b, x, y, drag) { this.things.push(["hinge", b, x, y, drag]); }
  pulley(a, b, wheel) { this.things.push(["pulley", a, b, wheel]); }
  cannon(c) { this.things.push(["cannon", c]); }
}
const mass = (o) => (o.density ?? 1) * o.shapes.reduce((m, s) => m + (s.r ? Math.PI * s.r * s.r : s.w * s.h), 0);

function reach(kit, info) {
  let left = Math.min(0, info.end[0]), right = Math.max(0, info.end[0]), top = Math.max(0.9, info.top ?? 0), bottom = info.bottom ?? -0.3;
  for (const [kind, o] of kit.things) if (kind === "add") for (const s of o.shapes) {
    const a = (o.a ?? 0) + s.a, w = s.r ?? (Math.abs(cos(a)) * s.w + Math.abs(sin(a)) * s.h) / 2, h = s.r ?? (Math.abs(sin(a)) * s.w + Math.abs(cos(a)) * s.h) / 2;
    left = Math.min(left, o.x + s.x - w); right = Math.max(right, o.x + s.x + w); top = Math.max(top, o.y + s.y + h); bottom = Math.min(bottom, o.y + s.y - h);
  }
  return { left, right, top, bottom };
}

function finish(k) {
  // The last ball rolls into the finish.
  const w = 2.6;
  k.add({ role: "floor", shapes: [box(w + 1.2, 0.24)], x: (w + 1.2) / 2, y: -0.12, still: true });
  k.add({ role: "finish", shapes: [box(0.5, 1.7)], x: w, y: 0.85, still: true, bounce: 0.3, trigger: "finish" });
  return { end: [w + 1.2, 0], top: 2.6 };
}
function start(k) {
  k.add({ role: "floor", shapes: [box(1.3, 0.24, 0, 0, -0.12)], x: 0.9, y: 0.1, still: true });
  k.add({ role: "ball", shapes: [circle(BALL)], x: 0.75, y: 0.55, density: 1 / (Math.PI * BALL * BALL), bounce: 0.15, out: true, first: true });
  return { end: [1.5, 0], top: 1.4 };
}

// Lays the steps out in rows, back and forth, each row under the last.
export function assemble(recipe) {
  // Try a few widths and keep the machine that fills a screen best.
  const all = WIDTHS.map((width) => layOut(recipe, width));
  const off = (m) => Math.abs(Math.log((m.bounds[2] - m.bounds[0]) / (m.bounds[3] - m.bounds[1]) / 1.4));
  return all.reduce((best, m) => (off(m) < off(best) ? m : best));
}
function layOut(recipe, width) {
  const list = [{ kind: "start" }, ...recipe.steps, { kind: "finish" }].map((s, i) => {
    const kit = new Kit(), info = (s.kind === "start" ? start : s.kind === "finish" ? finish : PARTS[s.kind])(kit, s);
    return { step: s, index: i, kit, info, ...reach(kit, info) };
  });
  const rows = [[]];
  let x = 0;
  for (const it of list) {
    if (rows.at(-1).length && x + it.info.end[0] > width) { rows.push([]); x = 0; }
    rows.at(-1).push(it); x += it.info.end[0];
  }
  const world = new World(), stations = [], balls = [], cannons = [], ropes = [];
  let rowTop = 0, dir = 1, edge = 0; // edge: where this row starts
  rows.forEach((row, r) => {
    // Heights inside the row, from its own start at 0.
    let y = 0, top = -Infinity, bottom = Infinity;
    for (const it of row) { it.y = y; top = Math.max(top, y + it.top); bottom = Math.min(bottom, y + it.bottom); y += it.info.end[1]; }
    const base = r ? rowTop - GAP - Math.max(top, 1.2) : 0;
    let cx = edge;
    if (r) { // the turn: the ball drops down a chute and rolls back the other way
      const px = edge, before = -dir; // the old direction
      const last = stations.at(-1), fromY = last.exit[1];
      world.add({ role: "wall", shapes: [box(0.2, fromY + 1.3 - base + 0.4)], x: px + before * 1.35, y: (fromY + 1.3 + base + 0.6) / 2 - 0.1, still: true, friction: 0.05, bounce: 0.02, station: last.index, turn: true });
      const sx = px + before * 1.45, ex = px - before * 0.4, h = 0.5, dx = ex - sx, len = Math.sqrt(dx * dx + h * h);
      world.add({ role: "floor", shapes: [box(len + 0.1, 0.24)], x: (sx + ex) / 2, y: base + h / 2 - 0.12, a: asin(h / len) * before, still: true, bounce: 0.02, station: last.index, turn: true });
      cx = ex; last.exit = [ex, base]; last.turns = true;
    }
    for (const it of row) {
      const made = new Map(), at = [cx, base + it.y], station = { ...it.step, index: it.index, dir, enter: at, exit: [cx + dir * it.info.end[0], base + it.y + it.info.end[1]], pass: it.info.pass, bodies: [] };
      const X = (v) => at[0] + dir * v, Y = (v) => at[1] + v;
      for (const [kind, ...a] of it.kit.things) {
        if (kind === "add") {
          const o = a[0], b = world.add({ ...o, shapes: o.shapes.map((s) => ({ ...s, x: s.x * dir, a: s.a * dir })), x: X(o.x), y: Y(o.y), a: (o.a ?? 0) * dir, station: it.index, stop: o.stop === undefined ? undefined : Y(o.stop) });
          if (o.iy !== undefined) { b.m = o.m; b.iy = o.iy; }
          if (o.out) { balls.push(b); station.ball = b; }
          if (o.trigger) station[o.trigger === "finish" ? "target" : "button"] = b;
          made.set(o, b); station.bodies.push(b);
        } else if (kind === "hinge") { const h = world.hinge(made.get(a[0]), X(a[1]), Y(a[2]), a[3]); station.pin = [h.x, h.y]; }
        else if (kind === "pulley") { const p = made.get(a[0]), q = made.get(a[1]); world.pulley(p, q); ropes.push({ a: p, b: q, y: Y(a[2]) }); }
        else { const c = a[0]; cannons.push({ ball: made.get(c.ball), x: X(c.x), y: Y(c.y), vx: c.vx * dir, vy: c.vy, fuse: c.fuse, station }); }
      }
      stations.push(station); cx += dir * it.info.end[0];
    }
    rowTop = base + Math.min(bottom, -0.3); edge = cx; dir = -dir;
  });
  const all = world.bodies.map((b) => b.box);
  const bounds = [Math.min(...all.map((b) => b[0])), Math.min(...all.map((b) => b[1])), Math.max(...all.map((b) => b[2])), Math.max(...all.map((b) => b[3]))];
  return { recipe, world, stations, balls, cannons, ropes, bounds, events: [], done: false, stopped: false, reached: 0, quiet: 0 };
}

// Lets go of the first ball. "nudge" shifts things by a hair, to see if the machine only works by luck.
export function release(m, nudge = 0) {
  const b = m.balls[0];
  m.world.wake(b); b.vx = 0.9 + nudge * 0.25; b.x += nudge * 0.02;
}

export function advance(m) {
  const { world, stations } = m;
  world.step();
  for (const c of m.cannons) {
    if (c.fired) continue;
    c.ball.asleep = true;
    if (c.lit === undefined && world.hits.some((h) => h.p === c.station.button || h.q === c.station.button)) { c.lit = world.time; m.events.push({ kind: "fuse", at: world.time, x: c.x, y: c.y, station: c.station.index }); }
    if (c.lit !== undefined && world.time - c.lit >= c.fuse) {
      c.fired = true; c.firedAt = world.time; world.wake(c.ball); c.ball.vx = c.vx; c.ball.vy = c.vy;
      m.events.push({ kind: "bang", at: world.time, x: c.x, y: c.y, station: c.station.index });
    }
  }
  // How far has the action got? A step is done once its ball is past its end. A cannon can fire
  // while the ball before it is still settling, so look a little ahead too.
  for (const s of stations.slice(m.reached, m.reached + 4)) {
    if (s.at !== undefined) continue;
    if (s.target) {
      // Only the last ball counts, and only once every step has done its job. It may push another ball into the finish.
      if (s.index !== m.reached) continue;
      const b = carrier(m, s), far = (o) => Math.abs(o.x - s.target.x), touching = 0.25 + BALL + 0.05;
      if (b.woke < 0 || Math.abs(b.y - s.target.y) > 1.3 || far(b) > touching + BALL * 2) continue;
      if (far(b) > touching && !m.balls.some((o) => o !== b && far(o) < touching && Math.abs(o.x - b.x) < BALL * 2 + 0.05 && Math.abs(o.y - b.y) < BALL)) continue;
      m.done = true;
    }
    else {
      const b = (s.carrier ??= s.ball ?? carrier(m, s));
      // A trampoline or a windmill has to be touched, not flown over.
      if (s.kind === "trampoline" && !s.touched) s.touched = world.hits.some((h) => (h.p === b && s.bodies.includes(h.q) && h.q.role === "pad") || (h.q === b && s.bodies.includes(h.p) && h.p.role === "pad"));
      if (s.kind === "windmill" && !s.touched) s.touched = s.bodies.some((o) => o.role === "windmill" && o.woke >= 0);
      if (b.woke < 0 || s.touched === false) continue;
      // At a turn the ball comes back the other way, so there only its height counts.
      if (s.turns ? b.y > s.exit[1] + 1.2 : (b.x - s.exit[0]) * s.dir < -0.05 || b.y > s.exit[1] + 1.6) continue;
    }
    s.at = world.time; m.events.push({ kind: s.target ? "finish" : "step", at: world.time, station: s.index });
  }
  while (m.reached < stations.length && stations[m.reached].at !== undefined) m.reached++;
  // Every second, compare where everything is. Two seconds without movement means the machine has stopped.
  if (world.time >= (m.look ?? 0)) {
    m.look = world.time + 1;
    const now = world.bodies.filter((b) => !b.still && b.role !== "bob").map((b) => (b.y < m.bounds[1] - 5 ? [0, 0, 0] : [b.x, b.y, b.a])), busy = m.cannons.some((c) => c.lit !== undefined && !c.fired);
    const still = !busy && m.was && now.every((p, i) => Math.abs(p[0] - m.was[i][0]) + Math.abs(p[1] - m.was[i][1]) + Math.abs(p[2] - m.was[i][2]) < 0.02);
    m.quiet = still ? m.quiet + 1 : 0; m.was = now;
    m.stopped = m.quiet >= 2;
  }
}
function carrier(m, s) { for (let i = s.index - 1; i >= 0; i--) if (m.stations[i].ball) return m.stations[i].ball; }

export const over = (m, limit = 90) => m.done || m.stopped || m.world.time >= limit;
export function run(recipe, { nudge = 0, limit = 90 } = {}) {
  const m = assemble(recipe);
  release(m, nudge);
  while (!over(m, limit)) advance(m);
  return m;
}
