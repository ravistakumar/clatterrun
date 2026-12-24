// Draws a machine on a canvas: a painted wall, wooden parts with shadows, and whatever emoji the AI picked.
import { BALL } from "../core/parts.js";

const INK = "#2b2118", BRIGHT = ["#e4572e", "#f3a712", "#2e86ab", "#76b041", "#d6518f", "#7a5cc9"];
const shade = (hex, k) => `#${[1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k))).toString(16).padStart(2, "0")).join("")}`;

const cache = new Map();
function emoji(ctx, text, size) { // drawn once to a small picture, because text that turns every frame is slow
  const key = `${text}|${Math.round(size)}`;
  if (!cache.has(key)) {
    if (cache.size > 300) cache.clear();
    const c = document.createElement("canvas"), s = Math.ceil(size * 1.5); c.width = c.height = s;
    const g = c.getContext("2d"); g.font = `700 ${size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",system-ui,sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = INK;
    g.fillText(text, s / 2, s / 2 + size * 0.06); cache.set(key, c);
  }
  return cache.get(key);
}

export function draw(ctx, m, view, now, { say = "" } = {}) {
  const { w, h, x: cx, y: cy, zoom: z } = view, colors = m.recipe.colors ?? {}, wall = colors.wall ?? "#f7e3b5", wood = colors.wood ?? "#c98a4b";
  const X = (x) => view.mx + (x - cx) * z, Y = (y) => view.my - (y - cy) * z;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = wall; ctx.fillRect(0, 0, w, h);
  // Peg holes, so you can see the camera move.
  ctx.fillStyle = shade(wall, 0.88);
  const gap = z < 22 ? 2 : 1, r = z * 0.045;
  for (let gx = Math.floor((0 - view.mx) / z + cx); gx < (w - view.mx) / z + cx + 1; gx += gap) for (let gy = Math.floor(cy - (h - view.my) / z); gy < cy + view.my / z + 1; gy += gap) if ((gx % gap) === 0 && (gy % gap) === 0) { ctx.beginPath(); ctx.arc(X(gx), Y(gy), r, 0, 7); ctx.fill(); }

  const path = (s) => { ctx.beginPath(); if (s.r) ctx.arc(X(s.cx), Y(s.cy), s.r * z, 0, 7); else { s.v.forEach((v, i) => ctx[i ? "lineTo" : "moveTo"](X(v[0]), Y(v[1]))); ctx.closePath(); } };
  const seen = m.world.bodies.filter((b) => b.box[2] > (0 - view.mx) / z + cx - 1 && b.box[0] < (w - view.mx) / z + cx + 1 && Y(b.box[1]) > -z && Y(b.box[3]) < h + z && b.role !== "finish");
  // Shadows on the wall.
  ctx.save(); ctx.translate(z * 0.13, z * 0.17); ctx.fillStyle = shade(wall, 0.8);
  for (const b of seen) for (const s of b.shapes) { path(s); ctx.fill(); }
  ctx.restore();

  const line = Math.max(1, z * 0.035); ctx.lineJoin = "round";
  // Ropes and rods sit behind the parts.
  ctx.strokeStyle = INK; ctx.lineWidth = line * 1.2;
  for (const p of m.ropes) {
    ctx.beginPath(); ctx.moveTo(X(p.a.x), Y(p.a.y + 0.45)); ctx.lineTo(X(p.a.x), Y(p.y)); ctx.lineTo(X(p.b.x), Y(p.y)); ctx.lineTo(X(p.b.x), Y(p.b.y + 0.45)); ctx.stroke();
    for (const q of [p.a, p.b]) { ctx.beginPath(); ctx.arc(X(q.x), Y(p.y) , z * 0.2, 0, 7); ctx.fillStyle = shade(wood, 1.15); ctx.fill(); ctx.stroke(); }
  }
  for (const b of seen) if (b.role === "bob") { ctx.beginPath(); ctx.moveTo(X(b.hinge.x), Y(b.hinge.y)); ctx.lineTo(X(b.x), Y(b.y)); ctx.stroke(); }

  const pic = (text, x, y, size, a = 0) => { const px = Math.max(8, size * z), c = emoji(ctx, text, Math.min(256, Math.ceil(px / 8) * 8)), s = px * 1.5; ctx.save(); ctx.translate(X(x), Y(y)); ctx.rotate(-a); ctx.drawImage(c, -s / 2, -s / 2, s, s); ctx.restore(); };
  for (const b of seen) {
    const s = m.stations[b.station], main = s?.color ?? BRIGHT[(b.station ?? 0) % BRIGHT.length];
    let fill = wood;
    if (b.role === "domino") fill = s.color ? (b.index % 2 ? shade(main, 0.86) : main) : BRIGHT[b.index % BRIGHT.length];
    else if (b.role === "wall" || b.role === "backstop") fill = shade(wood, 0.82);
    else if (["pad", "windmill", "bucket", "gate", "button", "plank"].includes(b.role)) fill = main;
    else if (b.role === "bob") fill = "#9aa3ad";
    if (b.role === "ball" && b.first === undefined && m.cannons.some((c) => c.ball === b && !c.fired)) continue;
    if (b.role === "ball" || b.role === "bob") {
      const l = b.role === "ball" ? m.recipe.ball : s.look;
      if (l) { pic(l, b.x, b.y, BALL * 2.1, b.a); continue; }
      if (b.role === "ball") fill = BRIGHT[b.id % BRIGHT.length];
    }
    ctx.fillStyle = fill; ctx.strokeStyle = shade(fill, 0.55); ctx.lineWidth = line;
    for (const p of b.shapes) { path(p); ctx.fill(); ctx.stroke(); }
    if (b.role === "floor") { const v = b.shapes[0].v; ctx.beginPath(); ctx.moveTo(X(v[3][0]), Y(v[3][1])); ctx.lineTo(X(v[2][0]), Y(v[2][1])); ctx.strokeStyle = shade(wood, 1.3); ctx.lineWidth = line * 1.5; ctx.stroke(); }
    if (b.role === "ball") { ctx.beginPath(); ctx.arc(X(b.x), Y(b.y), BALL * 0.55 * z, -b.a, -b.a + 1.6); ctx.strokeStyle = "#ffffffaa"; ctx.lineWidth = line * 1.6; ctx.stroke(); }
    if (b.role === "domino" && s.look) pic(s.look, b.x, b.y + b.shapes[0].h * 0.2 * Math.cos(b.a), b.shapes[0].w * 1.5 + 0.12, b.a);
    if (s?.look && ["windmill", "bucket", "button"].includes(b.role)) pic(s.look, b.x, b.role === "button" ? b.y - 0.1 : b.y - (b.role === "bucket" ? 0.05 : 0), 0.62, b.role === "windmill" ? b.a : 0);
    if (b.role === "windmill" && !s.look) { ctx.beginPath(); ctx.arc(X(b.x), Y(b.y), z * 0.14, 0, 7); ctx.fillStyle = INK; ctx.fill(); }
  }
  for (const c of m.cannons) {
    const a = Math.atan2(c.vy, c.vx), kick = c.fired ? Math.max(0, 0.25 - (m.world.time - c.firedAt) * 0.6) : 0;
    ctx.save(); ctx.translate(X(c.x), Y(c.y)); ctx.rotate(-a); ctx.translate(-kick * z, 0);
    ctx.fillStyle = "#4a4f57"; ctx.strokeStyle = INK; ctx.lineWidth = line; ctx.beginPath(); ctx.roundRect(-0.55 * z, -0.42 * z, 1.55 * z, 0.84 * z, [0.4 * z, 0.08 * z, 0.08 * z, 0.4 * z]); ctx.fill(); ctx.stroke(); ctx.restore();
    ctx.fillStyle = shade(wood, 0.82); ctx.strokeStyle = shade(wood, 0.5); ctx.beginPath(); ctx.moveTo(X(c.x - 0.3), Y(c.y - 0.3)); ctx.lineTo(X(c.x + 0.3), Y(c.y - 0.3)); ctx.lineTo(X(c.x + 0.75), Y(c.y - 1.0)); ctx.lineTo(X(c.x - 0.75), Y(c.y - 1.0)); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = wood; ctx.beginPath(); ctx.arc(X(c.x), Y(c.y - 0.35), z * 0.36, 0, 7); ctx.fill(); ctx.stroke();
    if (c.station.look) pic(c.station.look, c.x, c.y - 0.35, 0.5);
    if (c.lit !== undefined && !c.fired) { ctx.fillStyle = "#ff8c1a"; const t = now / 40; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(X(c.x - Math.sign(c.vx) * 0.6) + Math.cos(t + i * 1.3) * z * 0.18, Y(c.y + 0.1) + Math.sin(t * 1.3 + i) * z * 0.18, z * 0.07, 0, 7); ctx.fill(); } }
    if (c.fired && m.world.time - c.firedAt < 0.6) { const t = (m.world.time - c.firedAt) / 0.6; ctx.fillStyle = `rgba(255,255,255,${0.85 * (1 - t)})`; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(X(c.x) + Math.cos(a + (i - 2.5) * 0.25) * z * (1 + t * 1.3), Y(c.y) - Math.sin(a + (i - 2.5) * 0.25) * z * (1 + t * 1.3), z * (0.2 + t * 0.35), 0, 7); ctx.fill(); } }
  }
  // The finish: a big emoji on a pole.
  const end = m.stations.at(-1), t = end.target, won = end.at !== undefined, since = won ? m.world.time - end.at : 0;
  ctx.fillStyle = shade(wood, 0.82); ctx.strokeStyle = shade(wood, 0.5); ctx.lineWidth = line;
  path(t.shapes[0]); ctx.fill(); ctx.stroke();
  const wob = won ? Math.sin(since * 22) * 0.35 * Math.exp(-since * 1.6) : 0;
  pic(m.recipe.finish.look, t.x, t.y + 1.15, won ? 1.5 + 0.3 * Math.exp(-since * 2) : 1.4, wob);
  if (won) confetti(ctx, X, Y, z, t.x, t.y + 1.2, since);

  if (say) label(ctx, say, view.mx, h - view.bottom, Math.min(30 * view.dpr, view.span / (view.span < 500 * view.dpr ? 18 : 13)), view.span);
  if (won && since > 0.5) banner(ctx, m.recipe.finish.message, view, Math.min(1, (since - 0.5) * 3));
}
const chance = (i, k) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
function confetti(ctx, X, Y, z, x, y, t) {
  if (t > 6) return;
  for (let i = 0; i < 130; i++) {
    // Shot up from the finish, slowed by the air, then fluttering down.
    const out = (chance(i, 1) - 0.5) * 11, up = 3 + chance(i, 2) * 9, slow = (1 - Math.exp(-t * 2.2)) / 2.2;
    const px = x + out * slow + Math.sin(t * 3 + i) * 0.12, py = y + up * slow - Math.max(0, t - 0.25) * (0.7 + chance(i, 3) * 0.7), size = z * (0.12 + chance(i, 4) * 0.1);
    ctx.save(); ctx.translate(X(px), Y(py)); ctx.rotate(chance(i, 5) * 6 + t * (chance(i, 6) - 0.5) * 8); ctx.scale(1, 0.3 + 0.7 * Math.abs(Math.cos(t * 5 + i)));
    ctx.globalAlpha = Math.max(0, Math.min(1, 6 - t)); ctx.fillStyle = BRIGHT[i % 6]; ctx.fillRect(-size / 2, -size / 3, size, size * 0.66); ctx.restore();
  }
}
const FONT = '"Avenir Next Rounded","Arial Rounded MT Bold","Nunito","Segoe UI",system-ui,sans-serif';
function wrap(ctx, text, width) {
  const lines = [""];
  for (const word of text.split(/\s+/)) { const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word; if (lines.at(-1) && ctx.measureText(next).width > width) lines.push(word); else lines[lines.length - 1] = next; }
  return lines;
}
function label(ctx, text, x, y, size, span) {
  ctx.font = `700 ${size}px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const lines = wrap(ctx, text, span * 0.84), w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + size * 1.4, h = lines.length * size * 1.2 + size * 0.7;
  ctx.fillStyle = "#fffdf8"; ctx.beginPath(); ctx.roundRect(x - w / 2, y - h, w, h, size * 0.5); ctx.fill();
  ctx.fillStyle = INK; lines.forEach((l, i) => ctx.fillText(l, x, y - h + size * (0.95 + i * 1.2)));
}
function banner(ctx, text, view, t) {
  let size = Math.min(view.span / 11, view.tall / 9, 64 * view.dpr); const k = 1 - (1 - t) ** 3;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.font = `800 ${size}px ${FONT}`; let lines = wrap(ctx, text, view.span * 0.8);
  while ((lines.length > 2 || lines.some((l) => ctx.measureText(l).width > view.span * 0.86)) && size > 12) { size *= 0.9; ctx.font = `800 ${size}px ${FONT}`; lines = wrap(ctx, text, view.span * 0.8); }
  const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + size * 1.4, h = lines.length * size * 1.15 + size * 0.9, y = view.top + 20 * view.dpr - (1 - k) * h * 2;
  ctx.fillStyle = INK; ctx.beginPath(); ctx.roundRect(view.mx - w / 2, y, w, h, size * 0.3); ctx.fill();
  ctx.fillStyle = "#fffdf8"; lines.forEach((l, i) => ctx.fillText(l, view.mx, y + size * (1.05 + i * 1.15)));
}

// Where to look: the ball or domino that is doing the work right now.
export function focus(m) {
  const s = m.stations[Math.min(m.reached, m.stations.length - 1)];
  if (s.at !== undefined) return s.target;
  if (s.ball && !s.ball.asleep && s.ball.woke >= 0) return s.ball;
  const cannon = m.cannons.find((c) => c.station === s && c.lit !== undefined && !c.fired); if (cannon) return { x: cannon.x + Math.sign(cannon.vx), y: cannon.y + 1 };
  const moving = s.bodies.filter((b) => (b.role === "domino" || b.role === "bob") && b.woke >= 0).at(-1);
  return moving ?? s.carrier ?? m.stations.slice(0, s.index).findLast((o) => o.ball).ball;
}
