// A small 2D physics engine: circles, boxes, hinges and a pulley.
// It uses only + - * / and Math.sqrt, which give the same answer on every device,
// so a machine that works here works in every browser.
const PI = Math.PI;
export function sin(a) {
  a -= Math.floor(a / (2 * PI) + 0.5) * 2 * PI;
  if (a > PI / 2) a = PI - a; else if (a < -PI / 2) a = -PI - a;
  const s = a * a;
  return a * (1 + s * (-1 / 6 + s * (1 / 120 + s * (-1 / 5040 + s * (1 / 362880 + s * (-1 / 39916800 + s / 6227020800))))));
}
export const cos = (a) => sin(a + PI / 2);
export function asin(t) { let a = t; for (let i = 0; i < 6; i++) a -= (sin(a) - t) / cos(a); return a; } // for slopes, not for walls
export const STEP = 1 / 120;
const GRAVITY = 10, ROUNDS = 12, SLOP = 0.004, PUSH = 0.18;

export const circle = (r, x = 0, y = 0) => ({ r, x, y, a: 0 });
export const box = (w, h, x = 0, y = 0, a = 0) => ({ w, h, x, y, a });

function place(b) {
  const c = cos(b.a), s = sin(b.a);
  b.box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of b.shapes) {
    p.cx = b.x + p.x * c - p.y * s; p.cy = b.y + p.x * s + p.y * c;
    if (p.r) { grow(b.box, p.cx - p.r, p.cy - p.r); grow(b.box, p.cx + p.r, p.cy + p.r); continue; }
    const pc = cos(b.a + p.a), ps = sin(b.a + p.a), hw = p.w / 2, hh = p.h / 2;
    p.v = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([x, y]) => [p.cx + x * pc - y * ps, p.cy + x * ps + y * pc]);
    p.n = [[ps, -pc], [pc, ps], [-ps, pc], [-pc, -ps]];
    for (const v of p.v) grow(b.box, v[0], v[1]);
  }
}
const grow = (b, x, y) => { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; };

// Contact finders return [{ x, y, nx, ny, depth, id }] with the normal pointing from p to q.
function circles(p, q) {
  const dx = q.cx - p.cx, dy = q.cy - p.cy, d2 = dx * dx + dy * dy, r = p.r + q.r;
  if (d2 >= r * r) return [];
  const d = Math.sqrt(d2), nx = d ? dx / d : 0, ny = d ? dy / d : 1;
  return [{ x: p.cx + nx * p.r, y: p.cy + ny * p.r, nx, ny, depth: r - d, id: 0 }];
}
function boxCircle(p, q) {
  let best = -Infinity, k = 0;
  for (let i = 0; i < 4; i++) { const s = (q.cx - p.v[i][0]) * p.n[i][0] + (q.cy - p.v[i][1]) * p.n[i][1]; if (s > best) { best = s; k = i; } }
  if (best >= q.r) return [];
  const [ax, ay] = p.v[k], [bx, by] = p.v[(k + 1) % 4], ex = bx - ax, ey = by - ay;
  const t = Math.max(0, Math.min(1, ((q.cx - ax) * ex + (q.cy - ay) * ey) / (ex * ex + ey * ey)));
  const x = ax + ex * t, y = ay + ey * t;
  let nx = p.n[k][0], ny = p.n[k][1], depth = q.r - best;
  if (best > 0) { const dx = q.cx - x, dy = q.cy - y, d = Math.sqrt(dx * dx + dy * dy); if (d >= q.r) return []; nx = dx / d; ny = dy / d; depth = q.r - d; }
  return [{ x, y, nx, ny, depth, id: 0 }];
}
function gap(p, q) {
  let best = -Infinity, k = 0;
  for (let i = 0; i < 4; i++) {
    let low = Infinity;
    for (const v of q.v) { const s = (v[0] - p.v[i][0]) * p.n[i][0] + (v[1] - p.v[i][1]) * p.n[i][1]; if (s < low) low = s; }
    if (low > best) { best = low; k = i; }
  }
  return [best, k];
}
function boxes(p, q) {
  const [s1, k1] = gap(p, q); if (s1 >= 0) return [];
  const [s2, k2] = gap(q, p); if (s2 >= 0) return [];
  const flip = s2 > s1 + 0.002, a = flip ? q : p, b = flip ? p : q, k = flip ? k2 : k1, n = a.n[k];
  let j = 0, low = Infinity;
  for (let i = 0; i < 4; i++) { const d = b.n[i][0] * n[0] + b.n[i][1] * n[1]; if (d < low) { low = d; j = i; } }
  let edge = [[...b.v[j], j], [...b.v[(j + 1) % 4], (j + 1) % 4]];
  const v1 = a.v[k], v2 = a.v[(k + 1) % 4], len = Math.sqrt((v2[0] - v1[0]) ** 2 + (v2[1] - v1[1]) ** 2), tx = (v2[0] - v1[0]) / len, ty = (v2[1] - v1[1]) / len;
  for (const [sx, sy, v, tag] of [[-tx, -ty, v1, 4], [tx, ty, v2, 8]]) {
    const d = edge.map((e) => (e[0] - v[0]) * sx + (e[1] - v[1]) * sy);
    if (d[0] > 0 && d[1] > 0) return [];
    if (d[0] > 0 || d[1] > 0) { const t = d[0] / (d[0] - d[1]), o = d[0] > 0 ? 0 : 1; edge[o] = [edge[0][0] + (edge[1][0] - edge[0][0]) * t, edge[0][1] + (edge[1][1] - edge[0][1]) * t, tag + o]; }
  }
  const out = [], sign = flip ? -1 : 1;
  for (const e of edge) {
    const s = (e[0] - v1[0]) * n[0] + (e[1] - v1[1]) * n[1];
    if (s < 0) out.push({ x: e[0], y: e[1], nx: n[0] * sign, ny: n[1] * sign, depth: -s, id: (flip ? 1000 : 0) + k * 100 + e[2] });
  }
  return out;
}
function touch(p, q) {
  if (p.r && q.r) return circles(p, q);
  if (q.r) return boxCircle(p, q);
  if (p.r) return boxCircle(q, p).map((c) => ({ ...c, nx: -c.nx, ny: -c.ny }));
  return boxes(p, q);
}

export class World {
  constructor() { this.bodies = []; this.hinges = []; this.pulleys = []; this.memory = new Map(); this.time = 0; this.hits = []; }

  // shapes sit around the body's centre. "still" bodies never move. "rail" bodies only move up and down.
  add({ shapes, x, y, a = 0, density = 1, still = false, rail = false, friction = 0.45, bounce = 0.1, awake = false, group = 0, ...rest }) {
    let m = 0, inertia = 0;
    for (const s of shapes) {
      const area = s.r ? PI * s.r * s.r : s.w * s.h, own = s.r ? (s.r * s.r) / 2 : (s.w * s.w + s.h * s.h) / 12;
      m += area * density; inertia += area * density * (own + s.x * s.x + s.y * s.y);
    }
    const b = { ...rest, id: this.bodies.length, shapes, x, y, a, vx: 0, vy: 0, w: 0, m, ix: still || rail ? 0 : 1 / m, iy: still ? 0 : 1 / m, ii: still || rail ? 0 : 1 / inertia, still, rail, friction, bounce, group, asleep: !awake, quiet: 0, woke: awake ? 0 : -1, hinge: null };
    place(b); this.bodies.push(b); return b;
  }
  hinge(b, x, y, drag = 0) { const h = { b, x, y, lx: x - b.x, ly: y - b.y, px: 0, py: 0, drag }; b.hinge = h; this.hinges.push(h); return h; }
  pulley(a, b) { this.pulleys.push({ a, b, sum: a.y + b.y, p: 0 }); a.mate = b; b.mate = a; }
  wake(b) {
    if (b.still) return;
    b.quiet = 0;
    if (b.asleep) { b.asleep = false; if (b.woke < 0) b.woke = this.time; if (b.mate) this.wake(b.mate);
      if (b.rail) for (const o of this.bodies) if (o.asleep && !o.still && o.box[0] < b.box[2] + 0.1 && o.box[2] > b.box[0] - 0.1 && o.box[1] < b.box[3] && o.box[3] > b.box[1]) this.wake(o); // it was leaning on this
    }
  }

  step() {
    const dt = STEP, contacts = [], memory = new Map(), live = this.bodies.filter((b) => !b.asleep && !b.still);
    this.hits = [];
    for (const b of live) { if (b.iy) b.vy -= GRAVITY * dt; b.w *= 1 - (b.hinge ? b.hinge.drag : 0.12) * dt; }
    const seen = new Set();
    for (const b of live) for (const o of this.bodies) {
      if (o === b || (b.group && b.group === o.group)) continue;
      const B = b.box, O = o.box;
      if (B[0] > O[2] || O[0] > B[2] || B[1] > O[3] || O[1] > B[3]) continue;
      const [p, q] = b.id < o.id ? [b, o] : [o, b], pair = p.id * 4096 + q.id;
      if (seen.has(pair)) continue;
      seen.add(pair);
      p.shapes.forEach((s, i) => q.shapes.forEach((t, j) => {
        for (const c of touch(s, t)) contacts.push(Object.assign(c, { p, q, key: `${pair}:${i}:${j}:${c.id}` }));
      }));
    }
    for (const c of contacts) {
      const { p, q, nx, ny } = c;
      c.ax = c.x - p.x; c.ay = c.y - p.y; c.bx = c.x - q.x; c.by = c.y - q.y;
      const mass = (x, y) => { const i = c.ax * y - c.ay * x, j = c.bx * y - c.by * x; return 1 / (p.ix * x * x + p.iy * y * y + q.ix * x * x + q.iy * y * y + p.ii * i * i + q.ii * j * j); };
      c.mn = mass(nx, ny); c.mt = mass(-ny, nx); c.f = Math.sqrt(p.friction * q.friction);
      const v = speed(c), into = v[0] * nx + v[1] * ny;
      c.target = (into < -0.6 ? -Math.max(p.bounce, q.bounce) * into : 0) + Math.min(2, (PUSH / dt) * Math.max(0, c.depth - SLOP));
      if (into < -0.5) this.hits.push({ p, q, x: c.x, y: c.y, speed: -into });
      if (p.asleep) this.wake(p);
      if (q.asleep) this.wake(q);
      const old = this.memory.get(c.key); c.pn = old ? old[0] : 0; c.pt = old ? old[1] : 0;
      push(c, nx * c.pn - ny * c.pt, ny * c.pn + nx * c.pt);
    }
    for (const h of this.hinges) {
      const { b } = h; if (b.asleep) continue;
      const c = cos(b.a), s = sin(b.a); h.rx = h.lx * c - h.ly * s; h.ry = h.lx * s + h.ly * c;
      const k11 = b.ix + b.ii * h.ry * h.ry, k12 = -b.ii * h.rx * h.ry, k22 = b.iy + b.ii * h.rx * h.rx, det = k11 * k22 - k12 * k12;
      h.k = [k22 / det, -k12 / det, k11 / det];
      h.ex = (0.2 / dt) * (b.x + h.rx - h.x); h.ey = (0.2 / dt) * (b.y + h.ry - h.y);
      b.vx += b.ix * h.px; b.vy += b.iy * h.py; b.w += b.ii * (h.rx * h.py - h.ry * h.px);
    }
    for (let i = 0; i < ROUNDS; i++) {
      for (const h of this.hinges) {
        const { b } = h; if (b.asleep) continue;
        const x = -(b.vx - b.w * h.ry + h.ex), y = -(b.vy + b.w * h.rx + h.ey), px = h.k[0] * x + h.k[1] * y, py = h.k[1] * x + h.k[2] * y;
        h.px += px; h.py += py; b.vx += b.ix * px; b.vy += b.iy * py; b.w += b.ii * (h.rx * py - h.ry * px);
      }
      for (const r of this.pulleys) {
        if (r.a.asleep) continue;
        const p = -(r.a.vy + r.b.vy + (0.1 / dt) * (r.a.y + r.b.y - r.sum)) / (r.a.iy + r.b.iy);
        r.a.vy += r.a.iy * p; r.b.vy += r.b.iy * p;
      }
      for (const c of contacts) {
        let v = speed(c);
        const t = Math.max(-c.f * c.pn, Math.min(c.f * c.pn, c.pt - c.mt * (v[1] * c.nx - v[0] * c.ny))), dt2 = t - c.pt; c.pt = t;
        push(c, -c.ny * dt2, c.nx * dt2);
        v = speed(c);
        const n = Math.max(0, c.pn + c.mn * (c.target - v[0] * c.nx - v[1] * c.ny)), dn = n - c.pn; c.pn = n;
        push(c, c.nx * dn, c.ny * dn);
      }
    }
    for (const c of contacts) memory.set(c.key, [c.pn, c.pt]);
    this.memory = memory; this.time += dt;
    for (const b of live) {
      if (b.asleep) continue;
      if (b.stop !== undefined && b.y + b.vy * dt < b.stop) b.vy = Math.max(0, (b.stop - b.y) / dt);
      b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.w * dt; place(b);
      if (b.vx * b.vx + b.vy * b.vy + b.w * b.w * 0.1 < 0.0012) { if (++b.quiet > 90) { b.asleep = true; b.vx = b.vy = b.w = 0; } } else b.quiet = 0;
    }
  }
}
const speed = (c) => [c.q.vx - c.q.w * c.by - c.p.vx + c.p.w * c.ay, c.q.vy + c.q.w * c.bx - c.p.vy - c.p.w * c.ax];
// A sleeping body still takes the push that wakes it.
function push(c, x, y) {
  const { p, q } = c;
  p.vx -= p.ix * x; p.vy -= p.iy * y; p.w -= p.ii * (c.ax * y - c.ay * x);
  q.vx += q.ix * x; q.vy += q.iy * y; q.w += q.ii * (c.bx * y - c.by * x);
}
