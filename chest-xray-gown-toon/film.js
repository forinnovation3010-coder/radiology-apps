// เปลี่ยนชุดก่อนเอกซเรย์ปอด — a patient "rules card" in the Mid-century Cartoon style.
// Title with seven stamped medallions → seven steps (iris through each medallion) → the list ticks itself.
// No narration: the step header carries the step, the caption card the full sentence.
import { PAL, setClock, shape, ink, plane, text, fit, measure, star, sparkle, rays, ellipse, spline, rrect, rect, xform, move,
  clamp, lerp, seg, ss, eo, eio, back, TAU, twos, dashed, paperFinish } from './engine/toon.js';
import { drawOwner, drawHand } from './engine/chars.js';
import { icon } from './engine/icons.js';

const W = 1920, H = 1080;
const hx = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, k) => { const A = hx(a), B = hx(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
const tint = (c, k) => mix(c, '#FFFFFF', k), shade = (c, k) => mix(c, '#2B2420', k);

// ---------- colours: grounds rotate; the patient's street top is coral, the gown powder blue; accent = mustard stars ----------
const COL = { paper: PAL.paper, ink: PAL.ink, accent: PAL.mustard, gown: '#C9DCEA', gownD: '#9DB8CF', street: PAL.coral, streetD: PAL.coralD,
  steps: [PAL.teal, PAL.mustard, PAL.coralL, PAL.avocado, PAL.plum, PAL.blue, PAL.teal] };
const GROUND = [PAL.tealL, PAL.mustardL, PAL.pink, PAL.avocadoL, '#B9A3B6', PAL.blueL, PAL.tealL];

// ---------- content ----------
const STEPS = [
  { title: 'รับชุดและตะกร้า', cap: 'รับชุดและตะกร้าที่เคาน์เตอร์', short: 'รับชุดและตะกร้า' },
  { title: 'ถอดเสื้อทุกตัว', cap: 'ในห้องเปลี่ยนชุด ถอดเสื้อทุกตัว รวมถึงเสื้อชั้นใน', short: 'ถอดเสื้อ รวมถึงเสื้อชั้นใน' },
  { title: 'ถอดโลหะทุกชิ้น', cap: 'ถอดสร้อย ต่างหู กิ๊บติดผม และนำโทรศัพท์ออก', short: 'ถอดสร้อย ต่างหู กิ๊บ' },
  { title: 'ผูกสายด้านหลัง', cap: 'สวมชุดโดยให้สายผูกอยู่ด้านหลัง', short: 'ผูกสายชุดด้านหลัง' },
  { title: 'เก็บของในล็อกเกอร์', cap: 'เก็บของมีค่าไว้ในตู้ล็อกเกอร์', short: 'เก็บของในล็อกเกอร์' },
  { title: 'ตั้งครรภ์? แจ้งก่อน', cap: 'หากตั้งครรภ์หรือไม่แน่ใจ แจ้งเจ้าหน้าที่ก่อนตรวจ', short: 'ตั้งครรภ์ แจ้งเจ้าหน้าที่' },
  { title: 'นั่งรอเรียกชื่อ', cap: 'นั่งรอเจ้าหน้าที่เรียกชื่อ', short: 'นั่งรอเรียกชื่อ' },
];
const UNIT = 'หน่วยงานรังสีวิทยา';

// ---------- timeline ----------
const BEAT = 0.5;
const S = []; {
  let t = 0; const add = (kind, len, i) => { S.push({ kind, t0: t, t1: t + len, i }); t += len; };
  add('title', 5.4);
  STEPS.forEach((_, i) => add('step', i === 2 ? 6.2 : 5.2, i));
  add('end', 7.0);
}
export const DUR = +S[S.length - 1].t1.toFixed(2);
const section = t => S.find(s => t >= s.t0 && t < s.t1) || S[S.length - 1];
const CUES = S.filter(s => s.kind === 'step').map(s => ({ t0: s.t0 + 0.35, t1: s.t1 - 0.12, text: STEPS[s.i].cap }));
export function srtCues() { return CUES; }

const pop = (t, t0, d = 0.28) => back(seg(t, t0, t0 + d), 1.9);
function cam(ctx, cx, cy, z = 1) { ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-cx, -cy); }
function bg(ctx, col) { ctx.fillStyle = col; ctx.fillRect(-4000, -4000, 9920, 9080); }
// a room is a colour plane: wall tint, a floor band, a horizon line with gaps
function room(ctx, col, fy = 900) {
  bg(ctx, col);
  plane(ctx, rect(-2000, fy, 6000, 900), shade(col, 0.12));
  ink(ctx, [[-200, fy], [520, fy]], 4, { seed: 11, taper: false }); ink(ctx, [[600, fy], [1500, fy]], 4, { seed: 12, taper: false }); ink(ctx, [[1580, fy], [2200, fy]], 4, { seed: 13, taper: false });
}

// ---------- shared pieces (lifted from the style's demo helpers, retyped for Thai) ----------
function caption(ctx, t) {
  const cue = CUES.find(s => t >= s.t0 && t < s.t1); if (!cue) return;
  const a = Math.min(ss(seg(t, cue.t0, cue.t0 + 0.16)), 1 - ss(seg(t, cue.t1 - 0.16, cue.t1)));
  const f = fit(ctx, cue.text, '500 {px}px Jost', 42, 1400, 1, 30);
  const w = measure(ctx, f.lines[0], f.font) + 120, h = 80, x = W / 2 - w / 2, y = H - 58 - h;
  ctx.save(); ctx.globalAlpha = a; ctx.translate(0, (1 - a) * 10);
  shape(ctx, rrect(x, y, w, h, 12), { fill: COL.paper, line: 3.2, seed: 901, grain: 0.15, breaks: 0.08, off: [5, 5] });
  star(ctx, x + 30, y + h / 2, 14, { n: 8, inner: 0.4, fill: COL.accent, off: [0, 0], rot: t * 0.8 });
  star(ctx, x + w - 30, y + h / 2, 14, { n: 8, inner: 0.4, fill: COL.accent, off: [0, 0], rot: -t * 0.8 });
  text(ctx, f.lines[0], W / 2, y + h / 2 + f.px * 0.36, { font: f.font, fill: COL.ink, align: 'center' });
  ctx.restore();
}
function stepHeader(ctx, t, s) {
  const k = eo(seg(twos(t), s.t0 + 0.05, s.t0 + 0.4)); if (k <= 0) return;
  const num = s.i + 1;
  ctx.save(); ctx.translate(-(1 - k) * 620, 0);
  shape(ctx, ellipse(128, 136, 56, 56, 40), { fill: COL.ink, line: 0, seed: 700, grain: 0.1, off: [0, 0] });
  text(ctx, String(num), 128, 162, { font: '68px Slab', fill: COL.paper, align: 'center' });
  text(ctx, `ขั้นที่ ${num} จาก ${STEPS.length}`, 208, 106, { font: '600 26px Jost', fill: COL.ink, track: 3 });
  const f = fit(ctx, STEPS[s.i].title, '{px}px Slab', 70, 1100, 1, 44);
  text(ctx, f.lines[0], 206, 182, { font: f.font, fill: COL.ink, plate: PAL.white, off: [4, 4] });
  ctx.restore();
}
function tag(ctx, t, t0, str, x, y, o = {}) {
  const k = pop(t, t0); if (k <= 0) return null;
  const f = fit(ctx, str, '500 {px}px Jost', o.px || 38, o.maxW || 620, 1, 24);
  const w = measure(ctx, f.lines[0], f.font) + 100 + (o.icon ? 50 : 0), h = 30 + f.px * 1.3;
  const X = o.align === 'right' ? x - w : o.align === 'center' ? x - w / 2 : x;
  ctx.save(); ctx.translate(X + w / 2, y + h / 2); ctx.scale(k, k); ctx.translate(-(X + w / 2), -(y + h / 2));
  shape(ctx, rrect(X, y, w, h, 14), { fill: COL.paper, line: 3.6, seed: 710 + (o.seed || 0), grain: 0.15, off: [6, 5] });
  if (o.icon) o.icon(ctx, X + 46, y + h / 2); else star(ctx, X + 38, y + h / 2, 17, { n: 8, inner: 0.42, fill: COL.accent, off: [0, 0], rot: t * 0.6 });
  text(ctx, f.lines[0], X + (o.icon ? 96 : 66), y + h / 2 + f.px * 0.36, { font: f.font, fill: COL.ink });
  ctx.restore();
  return { x: X, y, w, h, text: str };
}
function callout(ctx, t, t0, cx, cy, r, inner, bgc, leader) {
  const k = back(seg(t, t0, t0 + 0.32), 1.5); if (k <= 0) return;
  const R = r * k;
  if (leader) { const a = Math.atan2(leader[1] - cy, leader[0] - cx); dashed(ctx, [[cx + Math.cos(a) * (R + 14), cy + Math.sin(a) * (R + 14)], leader], 4, 14, 10, -t * 40, COL.ink, clamp(k)); shape(ctx, ellipse(leader[0], leader[1], 9, 9, 12), { fill: COL.ink, line: 0, off: [0, 0], grain: 0 }); }
  shape(ctx, ellipse(cx, cy, R + 16, R + 16, 72), { fill: COL.paper, line: 4.5, seed: 720, grain: 0.15, breaks: 0.05 });
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.clip();
  ctx.fillStyle = bgc; ctx.fillRect(cx - R, cy - R, 2 * R, 2 * R);
  ctx.translate(cx, cy); ctx.scale(k, k); inner(ctx); ctx.restore();
  ink(ctx, ellipse(cx, cy, R, R, 72), 4, { closed: true, seed: 721, breaks: 0.1 });
}
function medallion(ctx, i, x, y, r, k, o = {}) {
  if (k <= 0) return;
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.rotate((1 - Math.min(1, k)) * 0.4);
  star(ctx, 0, 0, r * 1.2, { n: 16, inner: 0.84, fill: PAL.white, off: [0, 0], rot: i * 0.2 });
  shape(ctx, ellipse(0, 0, r, r, 64), { fill: o.fill || COL.steps[i], line: 5, seed: 730 + i, grain: 0.3 });
  text(ctx, String(i + 1), 0, r * 0.4, { font: `${Math.round(r * 1.1)}px Slab`, fill: COL.ink, plate: PAL.white, off: [5, 5], align: 'center' });
  ctx.restore();
}

// ---------- small drawings ----------
function counter(ctx, x, y, w, h) {
  shape(ctx, rect(x, y, w, h), { fill: PAL.white, line: 4.5, seed: 300, grain: 0.25, shade: [{ pts: rect(x + w - 60, y, 60, h), color: PAL.paperD }] });
  shape(ctx, rect(x - 20, y - 26, w + 40, 30), { fill: PAL.teal, line: 4, seed: 301, grain: 0.3 });
  ink(ctx, [[x + 30, y + 60], [x + w - 90, y + 60]], 3, { seed: 302, color: PAL.tealD, taper: false });
}
function basket(ctx, x, y, k = 1, fill = COL.gown) {
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  if (fill) shape(ctx, spline([[-62, -40], [-30, -58], [30, -58], [62, -40], [60, -26], [-60, -26]], true, 5), { fill, line: 3, seed: 136, grain: 0.2 });
  shape(ctx, [[-76, -30], [76, -30], [62, 46], [-62, 46]], { fill: PAL.blueL, line: 4, seed: 135, grain: 0.25 });
  for (let i = 0; i < 4; i++) ink(ctx, [[-50 + i * 33, -18], [-44 + i * 30, 36]], 2.4, { seed: 137 + i, color: PAL.blueD, taper: false });
  ctx.restore();
}
function booth(ctx, x0, x1, top, fy) {
  shape(ctx, rect(x0 - 40, top - 20, 40, fy - top + 20), { fill: PAL.white, line: 4, seed: 310, grain: 0.2 });
  shape(ctx, rect(x1, top - 20, 40, fy - top + 20), { fill: PAL.white, line: 4, seed: 311, grain: 0.2, shade: [{ pts: rect(x1 + 20, top - 20, 20, fy - top + 20), color: PAL.paperD }] });
  ink(ctx, [[x0 - 40, top], [x1 + 40, top]], 9, { seed: 312, taper: false, color: PAL.chromeD });
}
function curtain(ctx, x0, x1, top, bottom, open, col = PAL.teal) {   // open 0 closed .. 1 bunched at the left
  const xr = lerp(x1, x0 + 70, open), n = 7;
  for (let i = 0; i < n; i++) {
    const a = lerp(x0, xr, i / n), b = lerp(x0, xr, (i + 1) / n);
    shape(ctx, [[a, top + 6], [b, top + 6], [b + (i % 2 ? -4 : 4), bottom], [a + (i % 2 ? 4 : -4), bottom]], { fill: i % 2 ? shade(col, 0.15) : col, line: 3.2, seed: 320 + i, grain: 0.3, breaks: 0.25 });
    shape(ctx, ellipse(a + 4, top + 4, 8, 8, 10), { fill: PAL.chrome, line: 2.4, seed: 330 + i, grain: 0 });
  }
}
// a garment flipped over the rail: travels on an arc from behind the curtain to the rail
function garment(ctx, kind, u, x, top) {
  if (u <= 0) return;
  const p = eo(u), cx = lerp(x - 80, x, p), cy = top - Math.sin(p * Math.PI) * 140 + (1 - p) * 120;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate((1 - p) * -1.2);
  if (kind === 'shirt') shape(ctx, [[-70, -6], [70, -6], [80, 30], [56, 40], [50, 120], [-50, 120], [-56, 40], [-80, 30]], { fill: COL.street, line: 4, seed: 340, grain: 0.3, shade: [{ pts: rect(10, -10, 80, 140), color: COL.streetD, alpha: 0.5 }] });
  else { ink(ctx, [[-50, -4], [-40, 40]], 4, { seed: 341, color: PAL.pinkD }); ink(ctx, [[50, -4], [40, 40]], 4, { seed: 342, color: PAL.pinkD });
    shape(ctx, ellipse(-30, 56, 30, 24, 20), { fill: PAL.pink, line: 3.4, seed: 343, grain: 0.2 }); shape(ctx, ellipse(30, 56, 30, 24, 20), { fill: PAL.pink, line: 3.4, seed: 344, grain: 0.2 }); }
  ctx.restore();
}
const ITEM_NAMES = ['สร้อยคอ', 'ต่างหู', 'กิ๊บติดผม', 'โทรศัพท์'];
function item(ctx, kind, x, y, s) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  if (kind === 0) { ink(ctx, ellipse(0, -10, 40, 34, 24, 0.15 * Math.PI, 0.85 * Math.PI), 4, { seed: 350, color: PAL.mustardD }); for (let i = 0; i < 7; i++) { const a = (0.2 + i * 0.1) * Math.PI; shape(ctx, ellipse(Math.cos(a) * 40, -10 + Math.sin(a) * 34, 4.5, 4.5, 8), { fill: PAL.mustard, line: 1.6, seed: 351 + i, grain: 0 }); }
    shape(ctx, [[0, 22], [10, 34], [0, 48], [-10, 34]], { fill: PAL.mustard, line: 2.6, seed: 359, grain: 0 }); }
  else if (kind === 1) { [-18, 18].forEach((dx, i) => { ink(ctx, ellipse(dx, 8, 13, 13, 20), 4, { closed: true, seed: 360 + i, color: PAL.mustardD }); shape(ctx, ellipse(dx, -10, 5, 5, 8), { fill: PAL.mustard, line: 2, seed: 362 + i, grain: 0 }); }); }
  else if (kind === 2) { ink(ctx, [[-36, -6], [36, -6], [36, 6], [-32, 10]], 5, { seed: 370, color: PAL.inkSoft, taper: false }); }
  else { shape(ctx, rrect(-20, -36, 40, 72, 8), { fill: PAL.ink, line: 0, seed: 380, grain: 0.1, off: [0, 0] }); shape(ctx, rrect(-15, -29, 30, 52, 4), { fill: PAL.white, line: 0, seed: 381, grain: 0, off: [0, 0] }); }
  ctx.restore();
}
function locker(ctx, x, y, w, h, open) {
  shape(ctx, rect(x, y, w, h), { fill: PAL.chrome, line: 4.5, seed: 400, grain: 0.25, shade: [{ pts: rect(x + w - 40, y, 40, h), color: PAL.chromeD, alpha: 0.6 }] });
  const cw = (w - 40) / 2, ch = (h - 40) / 3;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) {
    const dx = x + 14 + i * (cw + 12), dy = y + 14 + j * (ch + 6), me = i === 0 && j === 1;
    if (me && open > 0) {
      shape(ctx, rect(dx, dy, cw, ch), { fill: PAL.inkSoft, line: 3, seed: 410, grain: 0.1 });
      const ow = cw * Math.cos(open * 1.35);   // the door swings toward us on its left hinge
      shape(ctx, [[dx, dy], [dx - (cw - ow) * 0.35 + 0, dy - 10 * open], [dx - (cw - ow) * 0.35, dy + ch + 10 * open], [dx, dy + ch]].map(([a, b], q) => q === 1 || q === 2 ? [dx - (cw - ow) * 0.6 - ow * 0 - 0, b] : [a, b]), { fill: shade(PAL.chrome, 0.08), line: 3, seed: 411, grain: 0.2 });
    } else {
      shape(ctx, rect(dx, dy, cw, ch), { fill: tint(PAL.chrome, 0.35), line: 3, seed: 412 + i * 3 + j, grain: 0.2 });
      for (let v = 0; v < 3; v++) ink(ctx, [[dx + 20, dy + 16 + v * 9], [dx + 70, dy + 16 + v * 9]], 2.2, { seed: 430 + v, color: PAL.chromeD, taper: false });
      shape(ctx, ellipse(dx + cw - 22, dy + ch / 2, 7, 7, 10), { fill: PAL.inkSoft, line: 0, seed: 440, grain: 0, off: [0, 0] });
    }
  }
  return { door: [x + 14, y + 14 + ch + 6, cw, ch] };
}
function chair(ctx, x, fy) {   // a mid-century shell chair seen from the side (facing +x), hairpin legs
  ink(ctx, [[x - 50, fy - 150], [x - 70, fy]], 5, { seed: 450, taper: false }); ink(ctx, [[x + 50, fy - 150], [x + 70, fy]], 5, { seed: 451, taper: false });
  shape(ctx, spline([[-100, -170], [90, -170], [110, -150], [-80, -140], [-110, -170], [-120, -320], [-96, -330], [-86, -190]].map(([a, b]) => [x + a, fy + b]), true, 5), { fill: PAL.coral, line: 4, seed: 452, grain: 0.3 });
}
function door(ctx, x, fy, lit) {
  shape(ctx, rect(x, fy - 560, 280, 560), { fill: PAL.tealD, line: 4.5, seed: 460, grain: 0.3, shade: [{ pts: rect(x + 140, fy - 560, 140, 560), color: PAL.tealDD, alpha: 0.4 }] });
  ink(ctx, [[x + 140, fy - 560], [x + 140, fy]], 3, { seed: 461, taper: false });
  shape(ctx, rrect(x + 0, fy - 690, 280, 90, 14), { fill: lit > 0.5 ? PAL.coral : PAL.paperD, line: 4, seed: 462, grain: 0.2 });
  if (lit > 0) { ctx.save(); ctx.globalAlpha = lit; rays(ctx, x + 140, fy - 645, 28, 230, tint(PAL.mustard, 0.3), { alpha: 0.5 }); sparkle(ctx, x + 250, fy - 700, 30, { fill: PAL.white }); ctx.restore();
    shape(ctx, rrect(x + 0, fy - 690, 280, 90, 14), { fill: PAL.coral, line: 4, seed: 462, grain: 0.2 }); }
  text(ctx, 'ห้องเอกซเรย์', x + 140, fy - 630, { font: '600 40px Jost', fill: lit > 0.5 ? PAL.white : COL.ink, align: 'center' });
}
function pregnantPicto(ctx, x, y, s) {   // a simple standing figure in profile with a rounded belly
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  shape(ctx, ellipse(0, -150, 34, 34, 30), { fill: PAL.ink, line: 0, seed: 470, grain: 0.1, off: [0, 0] });
  shape(ctx, spline([[-30, -108], [26, -110], [40, -60], [70, -20], [40, 30], [30, 120], [-30, 120], [-34, 20], [-40, -60]], true, 6), { fill: PAL.ink, line: 0, seed: 471, grain: 0.1, off: [0, 0] });
  ctx.restore();
}

// ---------- the patient ----------
const pose = (o) => ({ s: 1.25, dir: 1, view: 'q', face: 'neutral', top: COL.street, topD: COL.streetD, ...o });
const gown = (o) => pose({ gown: true, top: COL.gown, topD: COL.gownD, ...o });
const blinkAt = (u, ts) => ts.some(b => u > b && u < b + 0.13) ? 1 : 0;

// ---------- scenes ----------
function sceneTitle(ctx, t, s) {
  const u = t - s.t0;
  bg(ctx, COL.paper);
  ctx.save(); cam(ctx, 960, 540, lerp(1, 1.03, ss(u / (s.t1 - s.t0))));
  ctx.save(); ctx.globalAlpha = 0.55; rays(ctx, 960, 400, 30, 1300, tint(PAL.mustard, 0.55), {}); ctx.restore();
  // kicker writes on, title plate, unit name
  const kk = eo(seg(u, 0.2, 1.0));
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, 560 + kk * 900, H); ctx.clip();
  text(ctx, 'คู่มือผู้ป่วย', 960, 228, { font: '700 92px Oleo', fill: PAL.coral, align: 'center', plate: PAL.white, off: [4, 4] }); ctx.restore();
  const tk = pop(u, 0.7, 0.35);
  if (tk > 0) { ctx.save(); ctx.translate(960, 380); ctx.scale(tk, tk);
    text(ctx, 'เปลี่ยนชุดก่อนเอกซเรย์ปอด', 0, 0, { font: '118px Slab', fill: COL.ink, plate: PAL.white, off: [6, 6], align: 'center' }); ctx.restore(); }
  const nk = ss(seg(u, 1.3, 1.7));
  if (nk > 0) { ctx.save(); ctx.globalAlpha = nk; star(ctx, 960 - 300, 492, 16, { n: 8, inner: .4, fill: COL.accent, off: [0, 0], rot: t }); star(ctx, 960 + 300, 492, 16, { n: 8, inner: .4, fill: COL.accent, off: [0, 0], rot: -t });
    text(ctx, UNIT, 960, 506, { font: '600 46px Jost', fill: COL.ink, align: 'center' }); ctx.restore(); }
  // seven medallions stamp in a row, one per half beat
  const xs = i => 960 + (i - 3) * 230;
  for (let i = 0; i < 7; i++) medallion(ctx, i, xs(i), 760, 82, pop(u, 1.9 + i * 0.32, 0.24));
  ctx.restore();
  return { focus: [xs(0) + (960 - xs(0)) * (1 - 1 / 1.03) * 0, 760] };
}
function sceneStep(ctx, t, s) {
  const u = t - s.t0, d = s.t1 - s.t0, i = s.i, fy = 900, col = GROUND[i];
  room(ctx, col, fy);
  let focus = [W / 2, H / 2];
  ctx.save(); cam(ctx, 960, 540, lerp(1, 1.04, ss(u / d)));
  if (i === 0) {
    counter(ctx, 1080, 560, 520, fy - 560);
    // a staff hand slides the basket across the counter; she reaches and takes it
    const slide = eio(seg(u, 0.6, 1.4)), take = eio(seg(u, 2.0, 2.6));
    const bx = lerp(1420, 1170, slide);
    if (take <= 0) { basket(ctx, bx, 500, 1.1); drawHand(ctx, bx + 80, 520, Math.PI, 'flat', 1, 1.2); }
    const reach = eio(seg(u, 1.4, 2.0)) * (1 - eio(seg(u, 2.4, 3.0)));
    const p = pose({ x: 820, y: fy, face: u > 2.6 ? 'happy' : 'neutral', blink: blinkAt(u, [1.0, 3.8]),
      armF: { a1: lerp(1.3, 0.25, reach), a2: lerp(1.52, 0.05, reach) }, handF: take > 0 ? 'grip' : 'open',
      prop: take > 0 ? { kind: 'basket', hand: 'F', dx: 40, dy: -10, s: 1.1 / 1.25, fill: COL.gown } : null });
    drawOwner(ctx, p, t);
    tag(ctx, t, s.t0 + 2.6, 'ชุดคนไข้ + ตะกร้า', 1180, 300, { seed: 1 });
    focus = [1180, 470];
  } else if (i === 1 || i === 2) {
    const x0 = 560, x1 = 1080, top = 410;
    booth(ctx, x0, x1, top, fy);
    const close = i === 1 ? eio(seg(u, 0.5, 1.3)) : 1;
    const hands = i === 2;
    const p = hands
      ? gown({ x: 820, y: fy, view: 'front', face: 'focus', blink: blinkAt(u, [2.2, 4.6]),
        armF: { a1: lerp(1.36, -1.2, eio(seg(u, 0.8, 1.2))), a2: lerp(1.5, -2.6, eio(seg(u, 0.8, 1.2))) }, handF: 'grip',
        armB: { a1: lerp(1.78, -1.9, eio(seg(u, 1.8, 2.2))), a2: lerp(1.64, -0.6, eio(seg(u, 1.8, 2.2))) }, handB: 'grip' })
      : pose({ x: 820, y: fy, view: 'front', face: u > 3 ? 'happy' : 'neutral', blink: blinkAt(u, [0.4, 3.2]), ...(u > 1.9 ? { top: PAL.skin, topD: PAL.skinD } : {}) });
    drawOwner(ctx, p, t);
    curtain(ctx, x0, x1, top, fy - 10, 1 - close);
    if (i === 1) { garment(ctx, 'shirt', seg(u, 1.6, 2.2), 760, top); garment(ctx, 'bra', seg(u, 2.6, 3.2), 960, top); tag(ctx, t, s.t0 + 3.0, 'รวมถึงเสื้อชั้นใน', 1210, 470, { seed: 2 }); focus = [960, 380]; }
    else {
      // silence, then each metal thing pops out of the call-out into the basket, one per beat
      callout(ctx, t, s.t0 + 0.6, 1440, 380, 190, g2 => {
        basket(g2, 0, 90, 1.2, null);
        for (let k = 0; k < 4; k++) { const tk = 1.3 + k * 0.9, f = eo(seg(u, tk, tk + 0.4)); if (f <= 0) continue; item(g2, k, -96 + k * 64, lerp(-170, 30, f), 1.35); }
      }, PAL.white, [880, 420]);
      focus = [1440, 380];
    }
  } else if (i === 3) {
    const tie = eio(seg(u, 1.0, 2.6));
    const work = Math.sin(clamp(u - 1.0, 0, 1.6) * 9) * 0.08 * (1 - eio(seg(u, 2.6, 2.8)));
    const p = gown({ x: 820, y: fy, view: 'back', ties: tie, tieCol: tie > 0.98 ? COL.accent : COL.gownD,
      armF: { a1: 1.0 + work, a2: 3.5 - work }, armB: { a1: 2.14 - work, a2: -0.36 + work }, handF: 'grip', handB: 'grip' });
    drawOwner(ctx, p, t);
    callout(ctx, t, s.t0 + 0.8, 1400, 400, 180, g2 => {
      g2.fillStyle = COL.gown; g2.fillRect(-200, -200, 400, 400);
      ink(g2, [[0, -200], [0, 200]], 6, { seed: 480 });
      const k = clamp(tie * 1.2);
      shape(g2, ellipse(-46 * k, 0, 46 * k + 1, 22, 20, 0, TAU, -0.3), { fill: COL.accent, line: 4, seed: 481, grain: 0.1 });
      shape(g2, ellipse(46 * k, 0, 46 * k + 1, 22, 20, 0, TAU, 0.3), { fill: COL.accent, line: 4, seed: 482, grain: 0.1 });
      ink(g2, [[-6, 0], [-30, 90]], 9, { seed: 483, color: PAL.mustardD }); ink(g2, [[6, 0], [34, 84]], 9, { seed: 484, color: PAL.mustardD });
    }, COL.gown, [826, 900 - 330 * 1.25]);
    tag(ctx, t, s.t0 + 2.7, 'ช่องเปิดอยู่ด้านหลัง', 1230, 640, { seed: 8 });
    focus = [1400, 400];
  } else if (i === 4) {
    const open = eio(seg(u, 0.5, 1.0)) * (1 - eio(seg(u, 3.0, 3.4)));
    const L = locker(ctx, 1120, 260, 420, fy - 260, open);
    const reach = eio(seg(u, 1.2, 1.9)) * (1 - eio(seg(u, 2.5, 3.0))), placed = u > 2.2;
    const [dx, dy, cw, ch] = L.door;
    if (placed && open > 0) basket(ctx, dx + cw / 2, dy + ch / 2 + 10, 0.9, COL.street);
    const p = gown({ x: 760, y: fy, face: u > 3.6 ? 'happy' : 'neutral', blink: blinkAt(u, [0.3, 3.9]),
      armF: { a1: lerp(1.3, 0.15, reach), a2: lerp(1.52, -0.15, reach) }, handF: placed ? 'open' : 'grip',
      prop: !placed ? { kind: 'basket', hand: 'F', dx: 40, dy: -10, s: 0.9 / 1.25, fill: COL.street } : null });
    drawOwner(ctx, p, t);
    if (u > 3.4) { const kk = pop(u, 3.4, 0.3); ctx.save(); ctx.translate(dx + cw - 22, dy + ch / 2); ctx.scale(kk, kk); ctx.rotate(eio(seg(u, 3.7, 4.0)) * Math.PI / 2); icon(ctx, 'key', 40, 0, 110, { main: PAL.mustard }); ctx.restore(); }
    tag(ctx, t, s.t0 + 3.6, 'ของมีค่า · โทรศัพท์', 700, 230, { seed: 9 });
    focus = [dx + cw / 2, dy + ch / 2];
  } else if (i === 5) {
    const raise = eio(seg(u, 0.6, 1.1));
    const p = gown({ x: 760, y: fy, view: 'front', face: 'neutral', blink: blinkAt(u, [2.0, 4.3]),
      armF: { a1: lerp(1.36, -1.1, raise), a2: lerp(1.5, -1.5, raise) }, handF: 'open' });
    drawOwner(ctx, p, t);
    callout(ctx, t, s.t0 + 1.2, 1380, 420, 170, g2 => { pregnantPicto(g2, 0, 40, 1.05); star(g2, 90, -90, 26, { n: 8, inner: .4, fill: COL.accent, off: [0, 0] }); }, PAL.white, [930, 280]);
    tag(ctx, t, s.t0 + 2.2, 'หรือไม่แน่ใจ', 1250, 640, { seed: 10 });
    tag(ctx, t, s.t0 + 2.8, 'แจ้งเจ้าหน้าที่ก่อนตรวจ', 1250, 740, { seed: 11 });
    focus = [1380, 420];
  } else if (i === 6) {
    const lit = ss(seg(u, 2.6, 2.9));
    door(ctx, 1300, fy, lit);
    chair(ctx, 760, fy);
    const look = eio(seg(u, 3.0, 3.4));
    const p = gown({ x: 720, y: fy, sit: true, armF: { a1: 1.25, a2: 0.15 }, armB: { a1: 1.6, a2: 0.3 }, handF: 'flat', handB: 'flat', face: lit > 0.5 ? 'wink' : 'neutral', blink: blinkAt(u, [1.0, 4.4]), look: [lerp(0, 8, look), 0] });
    drawOwner(ctx, p, t);
    focus = [1440, 255];
  }
  ctx.restore();
  stepHeader(ctx, t, s);
  if (i === 2) { const u2 = t - s.t0; for (let k = 0; k < 4; k++) tag(ctx, t, s.t0 + 1.3 + k * 0.9, ITEM_NAMES[k], k % 2 ? 1450 : 1160, 640 + Math.floor(k / 2) * 100, { seed: 3 + k, px: 34 }); }
  // the next medallion stamps on this scene's subject one beat before the cut
  if (i < STEPS.length - 1) medallion(ctx, i + 1, focus[0], focus[1], 104, pop(t, s.t1 - BEAT * 1.1, 0.24));
  return { focus };
}
function chairFront(ctx, x, fy) { /* the shell's front lip over the thighs */ shape(ctx, spline([[-100, -170], [90, -170], [110, -150], [-80, -140]].map(([a, b]) => [x + a, fy + b]), true, 5), { fill: PAL.coral, line: 4, seed: 453, grain: 0.3 }); }
function sceneEnd(ctx, t, s) {
  const u = t - s.t0;
  bg(ctx, COL.paper);
  ctx.save(); ctx.globalAlpha = 0.45; rays(ctx, 960, 540, 30, 1300, tint(PAL.mustard, 0.6), {}); ctx.restore();
  text(ctx, 'พร้อมเอกซเรย์ปอดแล้ว', 960, 150, { font: '86px Slab', fill: COL.ink, plate: PAL.white, off: [5, 5], align: 'center' });
  // the seven steps as a checklist, ticking one by one
  for (let i = 0; i < 7; i++) {
    const c = i < 4 ? 0 : 1, r = i < 4 ? i : i - 4, x = c ? 1010 : 250, y = 290 + r * 128;
    medallion(ctx, i, x, y, 40, 1);
    text(ctx, STEPS[i].short, x + 70, y + 16, { font: '500 42px Jost', fill: COL.ink });
    const k = pop(u, 0.5 + i * 0.32, 0.24);
    if (k > 0) { ctx.save(); ctx.translate(x + 600, y); ctx.scale(k, k); icon(ctx, 'check', 0, 0, 70, { main: PAL.avocado }); ctx.restore(); }
  }
  const nk = ss(seg(u, 3.0, 3.4));
  if (nk > 0) { ctx.save(); ctx.globalAlpha = nk; text(ctx, UNIT, 1340, 860, { font: '600 52px Jost', fill: COL.ink, align: 'center' }); star(ctx, 1340 - 270, 843, 18, { n: 8, inner: .4, fill: COL.accent, off: [0, 0], rot: t * .5 }); star(ctx, 1340 + 270, 843, 18, { n: 8, inner: .4, fill: COL.accent, off: [0, 0], rot: -t * .5 }); ctx.restore(); }
  return {};
}
function drawSection(ctx, t, s) {
  ctx.save(); let r = {};
  if (s.kind === 'title') r = sceneTitle(ctx, t, s); else if (s.kind === 'step') r = sceneStep(ctx, t, s); else r = sceneEnd(ctx, t, s);
  ctx.restore(); return r || {};
}

// ---------- the frame: iris through the medallion into each step; the end card rises from the bottom ----------
export function renderFilm(ctx, t) {
  setClock(t);
  const idx = S.indexOf(section(t)), s = S[idx], nx = S[idx + 1], pv = S[idx - 1];
  ctx.save();
  const irisOut = nx && nx.kind === 'step' && t >= nx.t0 - BEAT * 0.5 ? nx : null;
  const irisIn = s.kind === 'step' && pv && t < s.t0 + BEAT * 0.4 ? s : null;
  const blockIn = s.kind === 'end' && t < s.t0 + 0.35;
  if (irisOut || irisIn) {
    const inc = irisOut || irisIn, prev = S[S.indexOf(inc) - 1];
    const k = eio(seg(t, inc.t0 - BEAT * 0.5, inc.t0 + BEAT * 0.4));
    const f = drawSection(ctx, Math.min(t, inc.t0 - 1e-3), prev).focus || [W / 2, H / 2];
    const cx = lerp(f[0], W / 2, k), cy = lerp(f[1], H / 2, k), r = lerp(104, 1250, k * k);
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.clip(); drawSection(ctx, Math.max(t, inc.t0 + 1e-3), inc); ctx.restore();
    ink(ctx, ellipse(cx, cy, r, r, 90), 7, { closed: true, seed: 960 });
    if (k < 0.5) { ctx.save(); ctx.globalAlpha = 1 - k * 2; ctx.translate(cx, cy); ctx.scale(1 + k * 3, 1 + k * 3);
      text(ctx, String(inc.i + 1), 0, 104 * 0.4, { font: '114px Slab', fill: COL.ink, plate: PAL.white, off: [5, 5], align: 'center' }); ctx.restore(); }
  } else if (blockIn) {
    const k = eio(seg(t, s.t0, s.t0 + 0.35));
    drawSection(ctx, pv.t1 - 1e-3, pv);
    ctx.save(); ctx.beginPath(); ctx.rect(0, H * (1 - k), W, H); ctx.clip(); drawSection(ctx, t, s); ctx.restore();
    ink(ctx, [[-10, H * (1 - k)], [W + 10, H * (1 - k)]], 6, { seed: 963 });
  } else drawSection(ctx, t, s);
  ctx.restore();
  paperFinish(ctx, W, H, 1);
  caption(ctx, t);
}

// ---------- events and texts ----------
export function events() {
  const ev = [];
  S.forEach(s => { if (s.kind === 'step') ev.push({ t: s.t0, type: 'iris', i: s.i }, { t: s.t1 - BEAT * 1.1, type: 'stamp' }); });
  for (let i = 0; i < 7; i++) ev.push({ t: 1.9 + i * 0.32, type: 'stamp' });
  return ev.sort((a, b) => a.t - b.t);
}
export function texts(t) {
  const s = section(t), out = [];
  if (s.kind === 'title') out.push({ id: 'title', text: 'คู่มือผู้ป่วย เปลี่ยนชุดก่อนเอกซเรย์ปอด ' + UNIT, x0: 300, y0: 150, x1: 1620, y1: 520 });
  if (s.kind === 'step') out.push({ id: 'step' + s.i, text: STEPS[s.i].title, x0: 60, y0: 70, x1: 1200, y1: 200 });
  if (s.kind === 'end') out.push({ id: 'end', text: STEPS.map(x => x.short).join(' ') + UNIT, x0: 200, y0: 80, x1: 1700, y1: 880 });
  return out;
}
