// เปลี่ยนชุดก่อนเอกซเรย์ปอด — a patient guide in the "Isometric People Scene" style.
// One radiology floor, built once along the back wall (x = 0), the corridor running up-right (toward −y):
// entrance → counter → changing booths → lockers → staff desk → waiting seats and the X-ray room door.
// Everything is a function of t.
import { C, W, H, TOPS, LEGS, iso, tri, mix, hex, css, TAU, clamp, lerp, seg, ss, eo, eio,
  onPlane, quad, fillPoly, rect, font, phraseLayout, floorType, phraseBox, drawPerson, drawSeated, subtitlesTH } from './kit.js';

// ---------- palette for this film (style colour logic: one accent for the rule, one subject hue, one marking colour) ----------
const P = {
  floor: '#ECE3D3', grid: 'rgba(170,150,120,.13)', wall: '#F5EEE2', wallTop: '#FBF7EF',
  teal: '#3D6B6B', tealMid: '#6E9896', tealLt: '#A9C6C4', curtain: '#8DB3B0',
  gown: '#BFD5E3', staff: '#3D6B6B', ginger: C.ginger, accent: C.accent, accentLt: C.accentLt, ink: C.ink,
  basket: '#D7DCD9', lamp: '#E9E2D2',
};

// ---------- the place ----------
const CORR = 2.8;                                     // corridor line people walk along
const COUNTER = { x0: .9, x1: 1.6, y0: 19.1, y1: 21.5, h: 1.05 };
const BOOTHS = [{ y0: 15.0, y1: 16.5 }, { y0: 13.5, y1: 15.0 }, { y0: 12.0, y1: 13.5 }];   // b1 = the hero's
const BOOTH_X = 1.6, BOOTH_H = 2.2;
const bc = i => (BOOTHS[i].y0 + BOOTHS[i].y1) / 2;
const LOCK = { x1: .55, y0: 8.7, y1: 11.4, h: 1.9, cols: 3, rows: 3 };
const DESK = { x0: .8, x1: 1.5, y0: 3.4, y1: 5.0, h: .8 };
const SPOT = { x: 2.05, y: 4.2 };                     // "stand here" by the staff desk
const CHAIR_X = 3.5, chairY = i => .5 - i * .65;
const DOOR = { y0: -7.6, y1: -6.2, h: 2.2 }, DOOR_SPOT = { x: 1.35, y: -6.9 };

// ---------- timeline ----------
export const DUR = 56.5;
export const SHOTS = [
  { t0: 0, t1: 8.0, name: '1 title / entrance' }, { t0: 8.0, t1: 15.0, name: '2 counter' }, { t0: 15.0, t1: 20.6, name: '3 booth' },
  { t0: 20.6, t1: 26.6, name: '4 metal' }, { t0: 26.6, t1: 32.0, name: '5 gown ties' }, { t0: 32.0, t1: 38.4, name: '6 locker' },
  { t0: 38.4, t1: 44.6, name: '7 tell the staff' }, { t0: 44.6, t1: DUR, name: '8 wait / name' },
];
const CUES = [
  { t0: 8.3, t1: 13.4, text: 'รับชุดและตะกร้าที่เคาน์เตอร์' },
  { t0: 15.1, t1: 20.5, text: 'ในห้องเปลี่ยนชุด ถอดเสื้อทุกตัว รวมถึงเสื้อชั้นใน' },
  { t0: 20.7, t1: 26.5, text: 'ถอดสร้อย ต่างหู กิ๊บติดผม และนำโทรศัพท์ออกจากกระเป๋า' },
  { t0: 27.3, t1: 32.4, text: 'สวมชุดโดยให้สายผูกอยู่ด้านหลัง' },
  { t0: 33.4, t1: 38.3, text: 'เก็บของมีค่าไว้ในตู้ล็อกเกอร์' },
  { t0: 38.6, t1: 44.5, text: 'หากตั้งครรภ์หรือไม่แน่ใจ แจ้งเจ้าหน้าที่ก่อนตรวจ' },
  { t0: 45.0, t1: 50.6, text: 'นั่งรอเจ้าหน้าที่เรียกชื่อ' },
];
const T = {
  TITLE: .5, BASKET0: 8.3, BASKET1: 9.1, TAKE: 9.6,
  CUR_CLOSE: 16.3, SHIRT: 17.5, BRA: 18.5, ITEMS: [21.0, 22.0, 23.0, 24.0], DROP: 25.3, CUR_OPEN: 26.8, GOWN: 26.6,
  TIES: 28.6, LOCK_OPEN: 34.9, BASKET_IN: 35.6, LOCK_SHUT: 36.4, B_CUR: 32.8, SPOT: 38.9,
  SIT: 46.0, LAMP: 48.6, STAND: 49.0, NAME: 50.2,
};

// ---------- floor phrases ----------
const PH = [
  { id: 'title', x: 6.6, y: 31.0, t0: T.TITLE, t1: 7.4, lines: [[['เปลี่ยนชุด', 'B']], [['ก่อน', 'B'], ['เอกซเรย์ปอด', 'A']]], indent: .9 },
  { id: 'get', x: 5.4, y: 22.6, t0: 8.7, t1: 14.2, lines: [[['รับ', 'A'], ['ชุด', 'B']]] },
  { id: 'top', x: 5.0, y: 16.6, t0: 15.6, t1: 20.3, lines: [[['ถอดเสื้อ', 'B']], [['ทุกตัว', 'A']]], indent: .6 },
  { id: 'metal', x: 4.2, y: 15.8, t0: 21.2, t1: 26.3, lines: [[['ถอด', 'B'], ['โลหะ', 'A']]] },
  { id: 'ties', x: 5.0, y: 16.6, t0: 28.9, t1: 32.2, lines: [[['ผูก', 'A'], ['ด้านหลัง', 'B']]] },
  { id: 'keep', x: 5.2, y: 12.4, t0: 34.4, t1: 38.2, lines: [[['เก็บ', 'A'], ['ของ', 'B']]] },
  { id: 'preg', x: 4.8, y: 6.8, t0: 39.3, t1: 44.4, lines: [[['ตั้งครรภ์?', 'B']], [['แจ้ง', 'A'], ['เจ้าหน้าที่', 'B']]], indent: .5 },
  { id: 'wait', x: 6.2, y: 2.6, t0: 46.4, t1: 50.0, lines: [[['รอ', 'A'], ['เรียกชื่อ', 'B']]] },
  { id: 'unit', x: 6.2, y: 3.4, t0: T.NAME, t1: 99, lines: [[['หน่วยงาน', 'B']], [['รังสีวิทยา', 'A']]], indent: .7 },
];
let LAY = null;
const layouts = () => LAY || (LAY = PH.map(p => phraseLayout(p)));

// ---------- camera: keyframes within shots, hard cuts between some ----------
const CAM = [
  [0, 5.2, 29.0, 3.0, 56], [3.6, 5.0, 27.4, 0, 62], [5.0, 4.6, 26.0, 0, 66], [8.0, 3.9, 20.4, .7, 110], [11.0, 3.9, 20.2, .7, 118],
  [15.0, 3.6, 15.9, .9, 110], [20.4, 3.6, 15.6, .9, 118], [21.8, 2.6, 14.6, 1.0, 145], [26.2, 2.6, 14.6, 1.0, 152],
  [27.4, 3.6, 15.4, 1.0, 130], [31.8, 3.6, 15.3, 1.0, 138], [35.0, 3.4, 10.8, .9, 118], [38.38, 3.4, 10.7, .9, 124],
  { cut: 38.4 }, [38.4, 3.4, 5.8, .8, 112], [44.58, 3.4, 5.6, .8, 104],
  { cut: 44.6 }, [44.6, 4.2, 1.0, .9, 112], [46.6, 4.2, .5, .9, 108], [50.6, 4.5, -1.6, .4, 72], [DUR, 4.5, -1.7, .4, 68],
];
function camAt(t) {
  let segs = [[]]; for (const k of CAM) { if (k.cut != null) segs.push([]); else segs[segs.length - 1].push(k); }
  let ks = segs[0]; for (const s of segs) if (s.length && t >= s[0][0]) ks = s;
  if (t <= ks[0][0]) return ks[0];
  for (let i = 1; i < ks.length; i++) if (t <= ks[i][0]) { const a = ks[i - 1], b = ks[i], f = eio((t - a[0]) / (b[0] - a[0])); return a.map((v, j) => lerp(v, b[j], f)); }
  return ks[ks.length - 1];
}

// ---------- people ----------
const HERO = { h: 1.62, top: TOPS[0], legs: LEGS[0], hairLong: 1 };
const PB = { h: 1.6, top: P.gown, legs: LEGS[3], hairLong: 1 };
const SEATED = [{ i: 0, h: 1.7, legs: LEGS[1], hairLong: 0 }, { i: 1, h: 1.6, legs: LEGS[2], hairLong: 1 }, { i: 5, h: 1.75, legs: LEGS[0], hairLong: 0 },
  { i: 6, h: 1.62, legs: LEGS[3], hairLong: 1 }, { i: 8, h: 1.68, legs: LEGS[1], hairLong: 0 }];
const HERO_CHAIR = 3;
const SPEED = 1.5, STRIDE = .7;
// a path: list of [t0, t1, [x0, y0], [x1, y1]]; between segments the person stands where the last one ended
function pathAt(path, t) {
  let pos = path[0][2], walking = false, dist = 0, dir = [0, -1];
  for (const [a, b, p0, p1] of path) {
    const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    if (t < a) break;
    const f = clamp((t - a) / (b - a)); pos = [lerp(p0[0], p1[0], f), lerp(p0[1], p1[1], f)]; dist += L * f;
    if (t < b) { walking = true; dir = [(p1[0] - p0[0]) / L, (p1[1] - p0[1]) / L]; }
  }
  return { x: pos[0], y: pos[1], walking, phase: dist / STRIDE * Math.PI, dir };
}
const HERO_PATH = [
  [1.8, 8.0, [CORR, 29.5], [CORR, 20.2]],
  [11.0, 14.6, [CORR, 20.2], [CORR, bc(1)]],
  [14.6, 15.9, [CORR, bc(1)], [.8, bc(1)]],
  [27.4, 28.5, [.8, bc(1)], [CORR, bc(1)]],
  [32.0, 34.8, [CORR, bc(1)], [CORR, 10.05]],
  [34.8, 35.5, [CORR, 10.05], [1.25, 10.05]],
  [37.0, 37.9, [1.25, 10.05], [CORR, 10.05]],
  [37.9, 45.57, [CORR, 10.05], [CORR, chairY(HERO_CHAIR)]],
  [45.57, 46.0, [CORR, chairY(HERO_CHAIR)], [CHAIR_X, chairY(HERO_CHAIR)]],
  [49.4, 49.8, [CHAIR_X, chairY(HERO_CHAIR)], [CORR, chairY(HERO_CHAIR)]],
  [49.8, 53.43, [CORR, chairY(HERO_CHAIR)], [CORR, DOOR_SPOT.y]],
  [53.43, 54.4, [CORR, DOOR_SPOT.y], [DOOR_SPOT.x, DOOR_SPOT.y]],
];
const B_PATH = [
  [33.2, 34.4, [.8, bc(2)], [CORR, bc(2)]],
  [34.4, 40.1, [CORR, bc(2)], [CORR, SPOT.y]],
  [40.1, 40.6, [CORR, SPOT.y], [SPOT.x, SPOT.y]],
];
const heroSit = t => ss(seg(t, T.SIT, T.SIT + .45)) * (1 - ss(seg(t, T.STAND, T.STAND + .4)));
const heroGown = t => t >= T.GOWN;
const heroBasket = t => (t >= T.TAKE && t < 15.6) || (t >= T.GOWN && t < T.BASKET_IN);

// ---------- drawing helpers ----------
function floor(g) {
  g.fillStyle = P.floor; g.fillRect(0, 0, W, H);
  g.save(); g.strokeStyle = P.grid; g.lineWidth = 1; g.beginPath();
  for (let x = 0; x <= 30; x += 1) { g.moveTo(...iso.P(x, -30, 0)); g.lineTo(...iso.P(x, 45, 0)); }
  for (let y = -30; y <= 45; y += 1) { g.moveTo(...iso.P(0, y, 0)); g.lineTo(...iso.P(30, y, 0)); }
  g.stroke(); g.restore();
  // wayfinding guide line in the marking colour, along the corridor's camera side
  fillPoly(g, quad(rect(3.25, 3.37, DOOR.y0 - 1, 34), .001), P.ginger, .85);
}
function wall(g) {
  iso.boxNow(-.3, -14, 0, .3, 74, 2.9, tri(P.wall, .2, .12));
  // a teal dado band and a skirting line on the room face of the wall
  fillPoly(g, [iso.P(0, -14, .9), iso.P(0, 60, .9), iso.P(0, 60, 1.0), iso.P(0, -14, 1.0)], P.tealLt, .9);
  fillPoly(g, [iso.P(0, -14, 0), iso.P(0, 60, 0), iso.P(0, 60, .1), iso.P(0, -14, .1)], hex(mix(P.wall, '#5B4434', .12)));
}
// a sign plate on the wall (plane 'yz', reads up-right)
function wallSign(g, y, z, text, o = {}) {
  const px = o.px || .3; g.save(); g.font = font(o.w || 700, 100); const w = g.measureText(text).width * px / 100 + .5; g.restore();
  onPlane(g, .02, y, z, 'yz', g2 => {
    g2.fillStyle = o.bg || P.teal; g2.beginPath(); g2.roundRect(0, -px * 1.9, w, px * 1.9, .06); g2.fill();
    g2.fillStyle = o.fg || '#F6F1E7'; g2.font = font(o.w || 700, px); g2.textBaseline = 'alphabetic'; g2.fillText(text, .25, -px * .55);
  });
  return w;
}
function counterDesk(g, D, t) {
  iso.boxNow(D.x0, D.y0, 0, D.x1 - D.x0, D.y1 - D.y0, D.h, tri('#EEE7DA', .25, .16));
  fillPoly(g, [iso.P(D.x1, D.y0, D.h - .18), iso.P(D.x1, D.y1, D.h - .18), iso.P(D.x1, D.y1, D.h - .1), iso.P(D.x1, D.y0, D.h - .1)], P.teal);
}
function staffAt(g, x, y, p) { iso.bill(x, y, 0, gg => drawPerson(gg, p, {}), { cull: false }); iso.flush(); }
// basket: a low open box with a folded gown or clothes in it
function basketNow(x, y, z, fill, a = 1) {
  const g = iso.g; g.save(); g.globalAlpha *= a;
  iso.boxNow(x - .22, y - .3, z, .44, .6, .2, tri(P.basket, .25, .2));
  if (fill) iso.boxNow(x - .17, y - .25, z + .2, .34, .5, .06, tri(fill, .25, .2));
  g.restore();
}
// carried basket in a billboard (metres, y up negative), at the person's right hip
function basketBill(g, h, fill) {
  const B = tri(P.basket, .25, .2);
  if (fill) { const F = tri(fill, .2, .2); g.fillStyle = F[0]; g.fillRect(.1 * h, -.6 * h, .2 * h, .05 * h); }
  g.beginPath(); g.moveTo(.08 * h, -.56 * h); g.lineTo(.32 * h, -.56 * h); g.lineTo(.3 * h, -.44 * h); g.lineTo(.1 * h, -.44 * h); g.closePath(); g.fillStyle = B[1]; g.fill();
  g.fillStyle = B[2]; g.fillRect(.24 * h, -.56 * h, .07 * h, .12 * h);
}
// the hospital gown, seen from behind: knee length, opening down the back, two ties
function drawGowned(g, p, s = {}) {
  const h = p.h, sw = s.walking ? Math.sin(s.phase) : 0, bob = s.walking ? Math.abs(Math.cos(s.phase)) * .012 * h : 0;
  const G = tri(P.gown, .18, .22), Lg = p.legs, Ld = hex(mix(Lg, '#15171A', .25));
  g.save(); g.translate(0, -bob);
  const leg = (hx, fx, col) => { g.beginPath(); g.moveTo(hx - .034 * h, -.4 * h); g.lineTo(hx + .034 * h, -.4 * h); g.lineTo(fx + .028 * h, -.02 * h); g.lineTo(fx - .028 * h, -.02 * h); g.closePath(); g.fillStyle = col; g.fill(); g.beginPath(); g.ellipse(fx - .008 * h, -.012 * h, .04 * h, .016 * h, 0, 0, TAU); g.fillStyle = '#232524'; g.fill(); };
  leg(.04 * h, .045 * h - sw * .1 * h, Ld); leg(-.04 * h, -.045 * h + sw * .1 * h, Lg);
  const arm = (sx, swing, col) => { g.save(); g.translate(sx, -.79 * h); g.rotate(swing); g.fillStyle = col; g.beginPath(); g.roundRect(-.026 * h, 0, .052 * h, .3 * h, .026 * h); g.fill(); g.fillStyle = hex(mix(C.skin, '#5A3A2A', .1)); g.beginPath(); g.roundRect(-.022 * h, .13 * h, .044 * h, .17 * h, .02 * h); g.fill(); g.restore(); };
  arm(.125 * h, -sw * .22 + .04, G[2]);
  // gown body: shoulders to knees, a little flared
  g.beginPath(); g.moveTo(-.12 * h, -.78 * h); g.quadraticCurveTo(-.12 * h, -.815 * h, -.09 * h, -.815 * h); g.lineTo(.09 * h, -.815 * h); g.quadraticCurveTo(.12 * h, -.815 * h, .12 * h, -.78 * h); g.lineTo(.15 * h, -.36 * h); g.lineTo(-.15 * h, -.36 * h); g.closePath(); g.fillStyle = G[1]; g.fill();
  g.beginPath(); g.moveTo(.03 * h, -.815 * h); g.lineTo(.09 * h, -.815 * h); g.quadraticCurveTo(.12 * h, -.815 * h, .12 * h, -.78 * h); g.lineTo(.15 * h, -.36 * h); g.lineTo(.035 * h, -.36 * h); g.closePath(); g.fillStyle = G[2]; g.fill();
  // the opening down the back, and the ties (accent while the rule is shown)
  const hi = s.ties || 0, tie = css(mix(hex(mix(P.gown, '#2A3A44', .45)), P.accent, hi));
  g.strokeStyle = hex(mix(P.gown, '#2A3A44', .3)); g.lineWidth = .012 * h; g.beginPath(); g.moveTo(0, -.81 * h); g.lineTo(0, -.37 * h); g.stroke();
  if (s.trace > 0) { g.strokeStyle = P.accent; g.lineWidth = .02 * h; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, -.8 * h); g.lineTo(0, lerp(-.8, -.38, s.trace) * h); g.stroke(); }
  for (const yy of [-.73, -.58]) {
    g.fillStyle = tie; g.beginPath(); g.ellipse(-.03 * h, yy * h, .03 * h, .014 * h, -.3, 0, TAU); g.ellipse(.03 * h, yy * h, .03 * h, .014 * h, .3, 0, TAU); g.fill();
    g.beginPath(); g.moveTo(-.006 * h, yy * h); g.lineTo(-.02 * h, (yy + .07) * h); g.lineTo(-.008 * h, (yy + .07) * h); g.closePath(); g.moveTo(.006 * h, yy * h); g.lineTo(.022 * h, (yy + .065) * h); g.lineTo(.01 * h, (yy + .065) * h); g.closePath(); g.fill();
  }
  arm(-.125 * h, sw * .22 - .04, G[1]);
  // head
  g.fillStyle = hex(mix(C.skin, '#5A3A2A', .15)); g.fillRect(-.022 * h, -.85 * h, .044 * h, .05 * h);
  if (p.hairLong) { g.beginPath(); g.roundRect(-.07 * h, -.9 * h, .14 * h, .15 * h, .05 * h); g.fillStyle = C.hair; g.fill(); }
  g.beginPath(); g.arc(0, -.885 * h, .066 * h, 0, TAU); g.fillStyle = C.hair; g.fill();
  g.beginPath(); g.ellipse(-.058 * h, -.872 * h, .012 * h, .02 * h, 0, 0, TAU); g.fillStyle = C.skin; g.fill();
  g.restore();
}
// seated in a gown (shoulders and head above the seat back)
function drawSeatedGown(g, p, s = {}) { drawSeated(g, { ...p, top: P.gown }, s); }

// small things to take off: drawn in metres around (0,0), about s tall
function item(g, kind, s, col) {
  g.save(); g.strokeStyle = col; g.fillStyle = col; g.lineCap = 'round'; g.lineJoin = 'round';
  if (kind === 'necklace') {
    g.lineWidth = s * .06; g.beginPath(); g.arc(0, -s * .15, s * .36, .12 * Math.PI, .88 * Math.PI); g.stroke();
    g.beginPath(); g.moveTo(-s * .34, -s * .07); g.lineTo(-s * .3, -s * .45); g.moveTo(s * .34, -s * .07); g.lineTo(s * .3, -s * .45); g.stroke();
    g.beginPath(); g.moveTo(0, s * .2); g.lineTo(s * .09, s * .31); g.lineTo(0, s * .42); g.lineTo(-s * .09, s * .31); g.closePath(); g.fill();
  } else if (kind === 'earrings') {
    g.lineWidth = s * .07; for (const dx of [-.2, .2]) { g.beginPath(); g.arc(dx * s, s * .08, s * .15, 0, TAU); g.stroke(); g.beginPath(); g.arc(dx * s, -s * .12, s * .05, 0, TAU); g.fill(); }
  } else if (kind === 'clip') {
    g.lineWidth = s * .07; g.beginPath(); g.moveTo(-s * .38, -s * .06); g.lineTo(s * .38, -s * .06); g.lineTo(s * .38, s * .06); g.lineTo(-s * .34, s * .1); g.stroke();
    g.beginPath(); g.moveTo(-s * .38, -s * .06); g.quadraticCurveTo(-s * .5, 0, -s * .38, s * .09); g.stroke();
  } else if (kind === 'phone') {
    g.beginPath(); g.roundRect(-s * .2, -s * .38, s * .4, s * .76, s * .07); g.fill();
    g.fillStyle = '#F6F1E7'; g.globalAlpha *= .85; g.beginPath(); g.roundRect(-s * .15, -s * .3, s * .3, s * .56, s * .03); g.fill();
  }
  g.restore();
}
const ITEMS = ['necklace', 'earrings', 'clip', 'phone'];

// garments hung over the curtain rail (billboard hanging down from the rail)
function garment(g, kind, a) {
  g.save(); g.globalAlpha *= a;
  if (kind === 'shirt') { const S = tri(HERO.top, .18, .26); g.fillStyle = S[1]; g.beginPath(); g.moveTo(-.22, 0); g.lineTo(.22, 0); g.lineTo(.2, .5); g.lineTo(-.2, .5); g.closePath(); g.fill(); g.fillStyle = S[2]; g.fillRect(.06, 0, .15, .5); g.fillStyle = S[0]; g.fillRect(-.24, -.03, .48, .06); }
  else { g.strokeStyle = '#C9A99A'; g.lineWidth = .025; g.beginPath(); g.moveTo(-.18, 0); g.lineTo(-.12, .18); g.moveTo(.18, 0); g.lineTo(.12, .18); g.stroke(); g.fillStyle = '#E3C9BC'; g.beginPath(); g.ellipse(-.1, .24, .09, .07, 0, 0, TAU); g.ellipse(.1, .24, .09, .07, 0, 0, TAU); g.fill(); g.fillStyle = '#C9A99A'; g.fillRect(-.03, .21, .06, .04); }
  g.restore();
}

// ---------- booths ----------
function curtainOpen(i, t) {   // 0 closed .. 1 open (bunched at the near side)
  if (i === 1) return 1 - ss(seg(t, T.CUR_CLOSE, T.CUR_CLOSE + .8)) * (1 - ss(seg(t, T.CUR_OPEN, T.CUR_OPEN + .6)));
  if (i === 2) return ss(seg(t, T.B_CUR, T.B_CUR + .5));
  return 1;
}
function partition(y) { iso.boxNow(0, y - .03, 0, BOOTH_X, .06, BOOTH_H, tri(P.tealLt, .25, .16)); }
function curtain(g, i, t) {
  const B = BOOTHS[i], op = curtainOpen(i, t), yN = B.y1 - .04, yF = lerp(B.y0 + .04, B.y1 - .32, op);
  // rail
  g.strokeStyle = '#9C968A'; g.lineWidth = Math.max(1.5, iso.cam.k * .03); g.beginPath(); g.moveTo(...iso.P(BOOTH_X, B.y0, BOOTH_H)); g.lineTo(...iso.P(BOOTH_X, B.y1, BOOTH_H)); g.stroke();
  const n = 8, T3 = tri(P.curtain, .2, .14);
  for (let k = 0; k < n; k++) {
    const ya = lerp(yN, yF, k / n), yb = lerp(yN, yF, (k + 1) / n);
    fillPoly(g, [iso.P(BOOTH_X, ya, .28), iso.P(BOOTH_X, yb, .28), iso.P(BOOTH_X, yb, BOOTH_H - .05), iso.P(BOOTH_X, ya, BOOTH_H - .05)], k % 2 ? T3[1] : T3[0]);
  }
}
function booths(g, t) {
  // far booth first; inside each: far partition, the person inside, the curtain; the last near partition after
  const hero = pathAt(HERO_PATH, t), bp = pathAt(B_PATH, t);
  for (let i = 2; i >= 0; i--) {
    const B = BOOTHS[i];
    partition(B.y0);
    if (i === 1 && hero.x < BOOTH_X + .05) personNow(g, HERO, hero, t, 'hero');
    if (i === 2 && t < B_PATH[0][1] && bp.x < BOOTH_X + .05 && t > 30) personNow(g, PB, bp, t, 'b');
    curtain(g, i, t);
  }
  partition(BOOTHS[0].y1);
  // sign over the booths
  wallSign(g, 16.3, 2.75, 'ห้องเปลี่ยนชุด', { px: .26 });
  // garments over the hero's rail
  const sh = eo(seg(t, T.SHIRT, T.SHIRT + .4)) * (1 - ss(seg(t, T.CUR_OPEN - .4, T.CUR_OPEN))), br = eo(seg(t, T.BRA, T.BRA + .4)) * (1 - ss(seg(t, T.CUR_OPEN - .4, T.CUR_OPEN)));
  if (sh > 0) iso.bill(BOOTH_X + .02, 14.65, BOOTH_H, gg => { gg.scale(1, -1); gg.scale(1, -1); gg.translate(0, 0); garment(gg, 'shirt', sh); }, { cull: false });
  if (br > 0) iso.bill(BOOTH_X + .02, 14.05, BOOTH_H, gg => garment(gg, 'bra', br), { cull: false });
  iso.flush();
}
// metal things rise one by one over the hero's booth, held in accent, then drop into the basket
function metalItems(g, t) {
  ITEMS.forEach((kind, j) => {
    const t0 = T.ITEMS[j], up = eo(seg(t, t0, t0 + .7)), down = ss(seg(t, T.DROP + j * .12, T.DROP + j * .12 + .55));
    if (up <= 0 || down >= 1) return;
    const yy = lerp(bc(1), 13.75 + j * .5 + .05, up), z = lerp(1.3, 2.65 + (j % 2) * .12, up) - down * 1.7;
    const a = up * (1 - down);
    iso.bill(.85, yy, z, gg => {
      gg.globalAlpha *= a;
      gg.fillStyle = P.accentLt; gg.beginPath(); gg.arc(0, 0, .3, 0, TAU); gg.fill();
      gg.strokeStyle = P.accent; gg.lineWidth = .035; gg.beginPath(); gg.arc(0, 0, .3, 0, TAU * eo(seg(t, t0 + .2, t0 + .8))); gg.stroke();
      item(gg, kind, .42, P.ink);
    }, { cull: false });
  });
  iso.flush();
}

// ---------- lockers ----------
function lockerDoor(i, j) { const w = (LOCK.y1 - LOCK.y0) / LOCK.cols, hh = LOCK.h / LOCK.rows; return { ya: LOCK.y0 + i * w, yb: LOCK.y0 + (i + 1) * w, za: LOCK.h - (j + 1) * hh, zb: LOCK.h - j * hh }; }
function lockers(g, t) {
  iso.boxNow(0, LOCK.y0, 0, LOCK.x1, LOCK.y1 - LOCK.y0, LOCK.h, tri('#D9DEDB', .25, .16));
  const op = ss(seg(t, T.LOCK_OPEN, T.LOCK_OPEN + .5)) * (1 - ss(seg(t, T.LOCK_SHUT, T.LOCK_SHUT + .5)));
  for (let i = 0; i < LOCK.cols; i++) for (let j = 0; j < LOCK.rows; j++) {
    const D = lockerDoor(i, j), x = LOCK.x1 + .002, m = .03;
    const pts = [[x, D.ya + m, D.za + m], [x, D.yb - m, D.za + m], [x, D.yb - m, D.zb - m], [x, D.ya + m, D.zb - m]];
    const hero = i === 1 && j === 1;
    if (hero && op > 0) {
      fillPoly(g, pts.map(p => iso.P(...p)), '#6F746F');   // the dark inside
      if (t >= T.BASKET_IN && t < T.LOCK_SHUT + .5) basketNow(LOCK.x1 * .5 + lerp(.7, 0, ss(seg(t, T.BASKET_IN, T.BASKET_IN + .6))), (D.ya + D.yb) / 2, D.za + .04, HERO.top);
      // the door swings out on its far hinge (at ya), toward the camera
      const a = op * 1.9, w = D.yb - D.ya - 2 * m, hy = D.ya + m;
      const ex = x + Math.sin(a) * w, ey = hy + Math.cos(a) * w;
      fillPoly(g, [iso.P(x, hy, D.za + m), iso.P(ex, ey, D.za + m), iso.P(ex, ey, D.zb - m), iso.P(x, hy, D.zb - m)].map(p => p), '#C9CFCB');
    } else {
      fillPoly(g, pts.map(p => iso.P(...p)), '#E6EAE7');
      onPlane(g, x + .001, D.yb - .14, (D.za + D.zb) / 2, 'yz', g2 => { g2.fillStyle = '#9AA19C'; g2.fillRect(0, -.03, .06, .06); });
    }
  }
  wallSign(g, 11.35, 2.45, 'ตู้เก็บของ', { px: .24 });
}

// ---------- waiting area ----------
function chair(i) {
  const y = chairY(i);
  iso.boxNow(CHAIR_X - .03, y - .03, 0, .06, .06, .4, tri('#6A6E6A', .2, .2));
  iso.boxNow(CHAIR_X - .2, y - .24, .4, .44, .48, .08, tri(P.tealLt, .25, .16));
}
function chairBack(i) { const y = chairY(i); iso.boxNow(CHAIR_X + .2, y - .24, .42, .08, .48, .5, tri(P.tealLt, .25, .16)); }
function waiting(g, t, hero) {
  // chairs and the people on them, far to near
  const sit = heroSit(t);
  for (let i = 8; i >= 0; i--) {
    chair(i);
    const y = chairY(i), p = SEATED.find(s => s.i === i);
    if (p) iso.bill(CHAIR_X, y, 0, gg => drawSeatedGown(gg, p), { cull: false }), iso.flush();
    if (i === HERO_CHAIR && sit > 0) { iso.bill(CHAIR_X, y, 0, gg => { gg.globalAlpha *= sit; drawSeatedGown(gg, HERO, { sink: (1 - sit) * -.25 }); }, { cull: false }); iso.flush(); }
    if (i === HERO_CHAIR && hero && hero.x > CORR + .05 && sit < 1) { personNow(g, HERO, hero, t, 'hero', 1 - sit); }
    chairBack(i);
  }
}
function xrayDoor(g, t) {
  const lit = ss(seg(t, T.LAMP, T.LAMP + .4));
  onPlane(g, .015, DOOR.y1, DOOR.h, 'yz', g2 => {
    const w = DOOR.y1 - DOOR.y0; g2.fillStyle = hex(mix(P.teal, '#FFF8EA', .15)); g2.fillRect(0, 0, w, DOOR.h);
    g2.fillStyle = hex(mix(P.teal, '#5B4434', .2)); g2.fillRect(w / 2 - .01, 0, .02, DOOR.h);
    g2.fillStyle = '#C9C2B4'; g2.fillRect(w / 2 - .12, DOOR.h * .5, .05, .2); g2.fillRect(w / 2 + .07, DOOR.h * .5, .05, .2);
  });
  // lamp over the door: lit in the accent when a name is called
  iso.boxNow(.0, (DOOR.y0 + DOOR.y1) / 2 - .4, DOOR.h + .12, .12, .8, .22, tri(hex(mix(P.lamp, P.accent, lit)), .25, .15));
  // radiation trefoil sign beside the door
  onPlane(g, .015, DOOR.y0 - .25, 1.85, 'yz', g2 => {
    g2.fillStyle = '#E8C547'; g2.beginPath(); g2.moveTo(.3, -.02); g2.lineTo(.58, .46); g2.lineTo(.02, .46); g2.closePath(); g2.fill();
    g2.fillStyle = '#2A2E29'; g2.beginPath(); g2.arc(.3, .3, .03, 0, TAU); g2.fill();
    for (let k = 0; k < 3; k++) { const a = -Math.PI / 2 + k * TAU / 3; g2.beginPath(); g2.moveTo(.3, .3); g2.arc(.3, .3, .11, a - .5, a + .5); g2.closePath(); g2.fill(); }
  });
  wallSign(g, DOOR.y1 + .1 + 1.9, 2.75, 'ห้องเอกซเรย์', { px: .24 });
}
function spotSquare(g, s, a, lit) {
  if (a <= 0) return;
  const pts = quad(rect(s.x - .32, s.x + .32, s.y - .32, s.y + .32), .002);
  g.save(); g.globalAlpha *= a;
  fillPoly(g, pts, P.accentLt, .35 * lit);
  g.strokeStyle = css(mix(hex(mix(P.teal, P.floor, .45)), P.accent, lit)); g.lineWidth = 2.4; g.beginPath(); pts.forEach((p, j) => j ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); g.stroke();
  g.restore();
}

// ---------- a standing / walking person, drawn now ----------
function personNow(g, p, s, t, who, alpha = 1) {
  const gown = who === 'hero' ? heroGown(t) : true;
  const basket = who === 'hero' && heroBasket(t);
  const ties = who === 'hero' ? ss(seg(t, T.TIES, T.TIES + .4)) * (1 - ss(seg(t, 31.6, 32.2))) : 0;
  const trace = who === 'hero' ? eo(seg(t, T.TIES + .1, T.TIES + 1.0)) * (1 - ss(seg(t, 31.6, 32.2))) : 0;
  iso.bill(s.x, s.y, 0, gg => {
    gg.globalAlpha *= alpha;
    if (gown) drawGowned(gg, p, { walking: s.walking, phase: s.phase, ties, trace }); else drawPerson(gg, p, { walking: s.walking, phase: s.phase });
    if (basket) basketBill(gg, p.h, t < T.GOWN ? P.gown : HERO.top);
  }, { cull: false });
  iso.flush();
  globalThis.__POS?.push({ i: who === 'hero' ? 0 : 1, k: s.walking ? 'w' : 's', x: s.x, y: s.y, a: 0 });
}

// ---------- the frame ----------
export function render(g, t) {
  const c = camAt(t); iso.g = g; iso.cam = { x: c[1], y: c[2], z: c[3], k: c[4] };
  const L = layouts();
  floor(g);
  // floor marks
  spotSquare(g, SPOT, 1, ss(seg(t, T.SPOT, T.SPOT + .4)) * (1 - ss(seg(t, 44.0, 44.5))));
  spotSquare(g, DOOR_SPOT, 1, ss(seg(t, T.LAMP, T.LAMP + .4)));
  PH.forEach((p, i) => floorType(g, t, p, L[i]));
  wall(g);
  wallSign(g, 28.3, 2.35, 'หน่วยงานรังสีวิทยา', { px: .34 });
  // staff behind the counter and the desk
  staffAt(g, .42, 20.3, { h: 1.68, top: P.staff, legs: LEGS[2], hairLong: 0 });
  staffAt(g, .4, 4.2, { h: 1.6, top: P.staff, legs: LEGS[0], hairLong: 1 });
  counterDesk(g, COUNTER, t); counterDesk(g, DESK, t);
  // the gown and basket slide across the counter, then the hero takes them
  if (t < T.TAKE) basketNow(lerp(1.05, 1.42, ss(seg(t, T.BASKET0, T.BASKET1))), 20.2, COUNTER.h, P.gown);
  lockers(g, t);
  booths(g, t);
  metalItems(g, t);
  xrayDoor(g, t);
  // people in the corridor (outside the booths, not on a chair), far to near
  const hero = pathAt(HERO_PATH, t), bp = pathAt(B_PATH, t);
  const crowd = [];
  if (hero.x >= BOOTH_X + .05 && hero.x <= CORR + .05 && heroSit(t) <= 0 && t >= 1.6) crowd.push(['hero', HERO, hero]);
  if (t >= B_PATH[0][0] && bp.x >= BOOTH_X + .05) crowd.push(['b', PB, bp]);
  crowd.sort((a, b) => (a[2].x + a[2].y) - (b[2].x + b[2].y)).forEach(([who, p, s]) => personNow(g, p, s, t, who));
  waiting(g, t, hero);
  subtitlesTH(g, t, CUES);
}

// ---------- events and texts ----------
export function events() {
  const ev = [];
  HERO_PATH.forEach(([a, b]) => ev.push({ t: a, type: 'walk0' }, { t: b, type: 'walk1' }));
  PH.forEach((p, i) => ev.push({ t: p.t0, type: 'phrase', id: p.id }));
  ev.push({ t: T.BASKET0, type: 'slide' }, { t: T.CUR_CLOSE, type: 'curtain' }, { t: T.CUR_OPEN, type: 'curtain' }, { t: T.B_CUR, type: 'curtain' });
  T.ITEMS.forEach((t, j) => ev.push({ t, type: 'item', j })); ev.push({ t: T.DROP, type: 'drop' });
  ev.push({ t: T.LOCK_OPEN, type: 'locker' }, { t: T.LOCK_SHUT, type: 'lockershut' }, { t: T.SPOT, type: 'spot' }, { t: T.SIT, type: 'sit' }, { t: T.LAMP, type: 'chime' });
  return ev.sort((a, b) => a.t - b.t);
}
export function texts(t) {
  const L = layouts(), out = [];
  const c = camAt(t); iso.cam = { x: c[1], y: c[2], z: c[3], k: c[4] };
  PH.forEach((p, i) => {
    if (t < p.t0 || t > p.t1 + .3) return;
    const b = phraseBox(p, L[i]);
    out.push({ id: p.id, text: p.lines.map(l => l.map(s => s[0]).join('')).join(' '), ...b });
  });
  return out;
}
