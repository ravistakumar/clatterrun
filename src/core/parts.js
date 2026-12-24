// The parts a machine is made of. Each one is built from (0, 0), where the last part left off,
// running to the right. It gets a ball rolling in and passes a ball on.
import { circle, box, sin, cos, asin } from "./physics.js";

export const BALL = 0.3;
const rad = (d) => (d * Math.PI) / 180;
const SIZES = { small: 0.85, medium: 1.25, large: 1.8, giant: 2.6 };
const WEIGHTS = { light: 0.45, normal: 1, heavy: 2.4 };
const PITCH = { gentle: 6, medium: 13, steep: 24 };
export const WORDS = { size: Object.keys(SIZES), weight: Object.keys(WEIGHTS), steep: ["gentle", "medium", "steep"] };

// A floor whose top runs from (x1, y1) to (x2, y2).
function floor(k, x1, y1, x2, y2, extra = {}) {
  const dx = x2 - x1, dy = y2 - y1, l = Math.sqrt(dx * dx + dy * dy), t = 0.24, a = asin(dy / l);
  return k.add({ role: "floor", shapes: [box(l + 0.02, t)], x: (x1 + x2) / 2 + (dy / l) * (t / 2), y: (y1 + y2) / 2 - (dx / l) * (t / 2), a, still: true, ...extra });
}
const wall = (k, x, y1, y2, extra = {}) => k.add({ role: "wall", shapes: [box(0.2, y2 - y1)], x, y: (y1 + y2) / 2, still: true, friction: 0.1, bounce: 0.05, ...extra });
const ball = (k, x, y, extra = {}) => k.add({ role: "ball", shapes: [circle(BALL)], x, y: y + BALL, bounce: 0.15, density: 1 / (Math.PI * BALL * BALL), out: true, ...extra });
// Every part ends the same way: a waiting ball on flat floor, then a short slope.
function waiting(k, x, y, flat = 0.28) { floor(k, x - 0.5, y, x + flat, y); floor(k, x + flat, y, x + flat + 1.3, y - 0.14); return [x + flat + 1.3, y - 0.14]; }

export const PARTS = {
  ramp(k, s) {
    const l = s.length, d = (sin(rad(PITCH[s.steep])) / cos(rad(PITCH[s.steep]))) * l;
    floor(k, 0, 0, l, -d); floor(k, l, -d, l + 0.6, -d - 0.03);
    return { end: [l + 0.6, -d - 0.03], pass: true };
  },
  stairs(k, s) {
    let x = 0, y = 0;
    for (let i = 0; i < s.count; i++) { y -= 0.42; floor(k, x, y, x + 0.95, y - 0.05, { note: i }); y -= 0.05; x += 0.95; }
    floor(k, x, y, x + 0.6, y - 0.05);
    return { end: [x + 0.6, y - 0.05], pass: true };
  },
  dominoes(k, s) {
    // The row stands a little lower than the ball arrives, so the ball hits the first one high up and tips it.
    const n = s.count, h0 = SIZES[s.size], g = s.grow ? 1.1 : 1, y = -h0 * 0.42;
    let x = 0.85, h = h0, last;
    for (let i = 0; i < n; i++) {
      if (i) h *= g;
      last = k.add({ role: "domino", shapes: [box(h * 0.16, h)], x, y: y + h / 2, density: 2 * WEIGHTS[s.weight], friction: 0.35, note: i, index: i });
      x += h * 0.54;
    }
    // The next ball waits on a shelf, where the last domino is still falling fast when it gets there.
    const sy = y + h * 0.36, bx = last.x + h * 0.36 + BALL * 2;
    floor(k, 0, 0, 0.42, 0); floor(k, 0.3, y, bx - 0.2, y);
    floor(k, bx - 0.33, sy, bx + 0.28, sy); floor(k, bx + 0.28, sy, bx + 1.6, sy - 0.2); ball(k, bx, sy);
    const end = [bx + 1.6, sy - 0.2];
    return { end, top: y + h };
  },
  cradle(k, s) {
    const n = s.count, l = 2.2, gap = 0.03; let x = 1.1;
    floor(k, 0, 0, x - 0.55, 0);
    for (let i = 0; i < n; i++) {
      const b = k.add({ role: "bob", shapes: [circle(BALL)], x, y: BALL + 0.02, density: 1 / (Math.PI * BALL * BALL), bounce: 0.92, friction: 0.05, note: i, index: i });
      k.hinge(b, x, l + BALL, 0.15); x += BALL * 2 + gap;
    }
    k.add({ role: "beam", shapes: [box((n - 1) * 0.63 + 1.2, 0.16)], x: x - 0.63 - ((n - 1) * 0.63) / 2, y: l + BALL + 0.08, still: true });
    // The ball that did the hitting drops into this tray, so it can't fall on the parts below.
    floor(k, 0.35, -0.72, x - 0.35, -0.72); wall(k, 0.25, -0.96, -0.36); wall(k, x - 0.25, -0.96, -0.36);
    const [ex, ey] = waiting(k, x, 0); ball(k, x, 0);
    return { end: [ex, ey], top: l + 0.5 };
  },
  trampoline(k, s) {
    const n = s.count; let x = 0.5, y = -1.7;
    for (let i = 0; i < n; i++) { k.add({ role: "pad", shapes: [box(1.5, 0.22)], x: x + 0.75, y: y - 0.11, still: true, bounce: 0.82, friction: 0.05, note: i, index: i }); x += 1.6; y -= 0.14; }
    y -= 0.35; floor(k, x - 0.1, y, x + 3.4, y - 0.3); wall(k, x + 3.4, y + 0.75, y + 3);
    return { end: [x + 3.4, y - 0.3], pass: true };
  },
  seesaw(k, s) {
    // The plank rests level on its heavy left end. Once the ball is past the middle, it tips.
    const l = 3.6, px = 1.95, py = -0.1;
    const plank = k.add({ role: "plank", shapes: [box(l, 0.14), box(0.5, 0.2, -l / 2 + 0.3, -0.16)], x: px, y: py, density: 0.35, friction: 0.5 });
    k.hinge(plank, px, py, 0.6);
    k.add({ role: "post", shapes: [box(0.3, 0.2)], x: px - l / 2 + 0.3, y: py - 0.36, still: true });
    const x = px + l / 2, y = -1.15; floor(k, x - 0.7, y, x + 1.9, y - 0.22);
    k.add({ role: "post", shapes: [box(0.12, 0.8)], x: px, y: py - 0.55, still: true });
    return { end: [x + 1.9, y - 0.22], pass: true };
  },
  windmill(k, s) {
    const r = 1.05, px = 1.0, py = -1.25;
    const b = k.add({ role: "windmill", shapes: [box(r * 2, 0.12), box(0.12, r * 2)], x: px, y: py, density: 0.5, friction: 0.4, a: 0 });
    k.hinge(b, px, py, 0.5);
    const y = py - r - 0.75; floor(k, px - 1.5, y + 0.45, px + 2.4, y - 0.1); wall(k, px - 1.55, y + 0.3, y + 1.6);
    return { end: [px + 2.4, y - 0.1], pass: true };
  },
  bucket(k, s) {
    // The ball drops into a bucket. The bucket sinks, and on the same rope the gate goes up.
    const bx = 0.75, gx = 3.1, h = 0.95;
    const bucket = k.add({ role: "bucket", shapes: [box(1.0, 0.1, 0, -0.4), box(0.1, 0.9, -0.5, 0), box(0.1, 0.9, 0.5, 0)], x: bx, y: -0.75, rail: true, density: 1.6, friction: 0.6, bounce: 0, stop: -0.75 - h });
    const gate = k.add({ role: "gate", shapes: [box(0.12, 0.9)], x: gx, y: -0.6, rail: true, density: 0, friction: 0.02, bounce: 0 });
    gate.m = bucket.m * 1.35; gate.iy = 1 / gate.m;
    k.pulley(bucket, gate, 1.7);
    wall(k, bx + 0.68, -0.15, 1.35); // stops a fast ball from flying over the bucket
    floor(k, gx - 1.5, -0.93, gx + 1.6, -1.27); wall(k, gx - 1.5, -1.0, -0.1); ball(k, gx - 0.38, -1.055 + 0.03, { friction: 0.3 });
    return { end: [gx + 1.6, -1.27], top: 1.9, bottom: -2.4 };
  },
  cannon(k, s) {
    // The ball drops on the button. A moment later the cannon fires the next one up to a higher shelf.
    const up = 2.2, cx = 2.6, land = cx + 5.4;
    k.add({ role: "button", shapes: [box(0.9, 0.2)], x: 0.7, y: -0.95, still: true, trigger: "cannon", friction: 0.9, bounce: 0 });
    wall(k, 1.25, -1.1, 1.3); wall(k, 0.15, -1.1, -0.26);
    const shot = k.add({ role: "ball", shapes: [circle(BALL)], x: cx, y: -0.4, density: 1 / (Math.PI * BALL * BALL), bounce: 0.05, out: true, held: true });
    // Highest point 1.3 above the shelf, coming down in the middle of it.
    const rise = up + 1.3 + 0.4, vy = Math.sqrt(2 * 10 * rise), t = vy / 10 + Math.sqrt((2 * 1.3) / 10);
    k.cannon({ ball: shot, x: cx, y: -0.4, vx: (land - cx) / t, vy, fuse: 0.9 });
    floor(k, land - 1.6, up, land + 2, up - 0.35); wall(k, land - 1.6, up - 0.1, up + 0.5);
    k.add({ role: "backstop", shapes: [box(0.2, 1.6)], x: land + 1.9, y: up + 1.75, still: true, bounce: 0.02 });
    return { end: [land + 2, up - 0.35], top: up + 3, bottom: -1.3 };
  },
};
