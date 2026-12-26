/**
 * Every sprite in the world, drawn with smooth canvas shapes at OBJ_ART texels per world pixel
 * (crisp on phones), lit from the upper left, each with a soft shadow on the ground. Images using
 * these textures are scaled by 1 / OBJ_ART. Nothing here is loaded from files: it's all original.
 */
import Phaser from 'phaser';
import { FIRE_SIZE, FIRE_TIERS, type FireTier } from '../fire-look';
import { STAGE_KEY, LOOK_KEY, type ShelterLook } from '../struct-look';
import { PLAIN, parseBodyKey, survKey, type BodyLook } from '../body';
import type { Pose } from '../work-look';

/** Texels per world pixel for sprites. */
export const OBJ_ART = 4;
/** Variants per tree kind (picked per tree from its id). */
export const TREE_VARIANTS = 3;
/** Walk-cycle frames per facing. */
export const WALK_FRAMES = 4;
/** Flame frames for a burning fire. */
export const FLAME_FRAMES = 4;

export type Ctx = CanvasRenderingContext2D;
export type Pt = [number, number];

export function make(scene: Phaser.Scene, key: string, w: number, h: number, draw: (c: Ctx) => void) {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const t = scene.textures.createCanvas(key, Math.ceil(w * OBJ_ART), Math.ceil(h * OBJ_ART))!;
  const c = t.getContext();
  c.save();
  c.scale(OBJ_ART, OBJ_ART);
  c.lineJoin = 'round'; c.lineCap = 'round';
  draw(c);
  c.restore();
  t.refresh();
}

/**
 * Owner, Dec 17 (graphics upgrade for the player): a soft dark rim round the figure's solid parts,
 * so you read clearly against busy ground, snow and trees. Faint things (the ground shadow) get none.
 */
export function makeOutlined(scene: Phaser.Scene, key: string, w: number, h: number, draw: (c: Ctx) => void) {
  make(scene, key, w, h, draw);
  const t = scene.textures.get(key) as Phaser.Textures.CanvasTexture;
  const c = t.getContext(), W = t.width, H = t.height;
  const img = c.getImageData(0, 0, W, H), d = img.data;
  const solid = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) solid[i] = d[i * 4 + 3] > 170 ? 1 : 0;
  const R = 2; // texels (half a world pixel at OBJ_ART 4)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (solid[i]) continue;
    let near = 0;
    for (let dy = -R; dy <= R && !near; dy++) for (let dx = -R; dx <= R; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= W || yy >= H || dx * dx + dy * dy > R * R + 1) continue;
      if (solid[yy * W + xx]) { near = 1; break; }
    }
    if (!near) continue;
    // Rim under whatever is there (the shadow): dark warm brown, mostly opaque.
    const a0 = d[i * 4 + 3] / 255, ra = 0.72, a = ra + a0 * (1 - ra);
    d[i * 4] = (22 * ra + d[i * 4] * a0 * (1 - ra)) / a; d[i * 4 + 1] = (17 * ra + d[i * 4 + 1] * a0 * (1 - ra)) / a; d[i * 4 + 2] = (14 * ra + d[i * 4 + 2] * a0 * (1 - ra)) / a;
    d[i * 4 + 3] = a * 255;
  }
  c.putImageData(img, 0, 0);
  t.refresh();
}

/** A seeded random stream, so each variant draws the same every time. */
export function rnd(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

export function shadow(c: Ctx, x: number, y: number, rx: number, ry: number, a = 0.32) {
  c.save();
  c.translate(x, y); c.scale(1, ry / rx);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(10,16,12,${a})`); g.addColorStop(0.7, `rgba(10,16,12,${a * 0.55})`); g.addColorStop(1, 'rgba(10,16,12,0)');
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, rx, 0, Math.PI * 2); c.fill();
  c.restore();
}
export function poly(c: Ctx, pts: Pt[], fill: string | CanvasGradient, stroke?: string, lw = 0.5) {
  c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.closePath(); c.fillStyle = fill; c.fill();
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
}
export function circle(c: Ctx, x: number, y: number, r: number, fill: string | CanvasGradient) {
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = fill; c.fill();
}
export function ellipse(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, rot = 0) {
  c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); c.fillStyle = fill; c.fill();
}
export function line(c: Ctx, pts: Pt[], color: string, w: number) {
  c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.strokeStyle = color; c.lineWidth = w; c.stroke();
}
export function rrect(c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient) {
  c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill();
}
/** A shape lit from the left: light at x0, dark at x1. */
export function sideLit(c: Ctx, x0: number, x1: number, light: string, dark: string, mid?: string) {
  const g = c.createLinearGradient(x0, 0, x1, 0);
  g.addColorStop(0, light); if (mid) g.addColorStop(0.5, mid); g.addColorStop(1, dark);
  return g;
}
export function radial(c: Ctx, x: number, y: number, r: number, inner: string, outer: string) {
  const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, inner); g.addColorStop(1, outer);
  return g;
}

// ---------------------------------------------------------------- Trees and plants

/**
 * flag (#47): a spruce on a windswept spot, flagged by the prevailing wind from the east: short,
 * bare stubs on the windward (right) side, its boughs streaming west, the top leaning with them.
 */
function spruce(c: Ctx, v: number, snow: boolean, flag = false, bitten = false) {
  const r = rnd(11 + v * 7);
  const W = 24, base = 38, cx = W / 2;
  shadow(c, cx + 1.5, base - 1, 10, 3.4, 0.38);
  rrect(c, cx - 1.3, base - 9, 2.6, 8.5, 0.8, sideLit(c, cx - 1.3, cx + 1.3, '#6d4a30', '#3a2618'));
  const tiers = 6 + (v % 2);
  const top = 2 + v * 0.6;
  const bottom = base - 7;
  const step = (bottom - top - 6) / (tiers - 1);
  const hue = ['#2f6a46', '#2c6141', '#336f4a'][v];
  for (let i = 0; i < tiers; i++) {
    const yb = bottom - i * step;
    const half = (10.5 - i * (8.5 / tiers)) * (0.94 + r() * 0.1) * (flag ? 0.86 : 1);
    const yt = yb - step - 4.2;
    // Flagged: the windward side is cut back to stubs and the tiers lean downwind.
    const tx = flag ? cx - i * 0.45 : cx;
    const hr = flag ? half * 0.3 : half, hl = flag ? half * 1.2 : half;
    const pts: Pt[] = [[tx, yt]];
    const n = 7;
    for (let k = 0; k <= n; k++) {
      const x = tx + hr - ((hr + hl) * k) / n;
      const droop = k % 2 === 0 ? 0 : -1.4 - r() * 0.6;
      pts.push([x, yb + droop + (Math.abs(x - tx) / (x > tx ? hr : hl)) * 0.8]);
    }
    // Deep winter: where the moose are yarded, every twig is bitten off as high as they reach.
    if (bitten && i < 2) {
      for (const s of [-1, 1]) for (let k = 0; k < 2; k++) line(c, [[tx + s * 0.9, yb - 1 - k * 2], [tx + s * (2.4 + r() * 2.2), yb - 1.9 - k * 2.1]], '#5a4532', 0.55);
      if (i) line(c, [[tx, yb + 1], [tx, yb - step - 2]], '#4a3424', 2);
      continue;
    }
    if (flag) for (let k = 0; k < 2; k++) line(c, [[tx + hr * 0.6, yb - 1.5 - k * 1.6], [tx + hr + 1.6 + r(), yb - 2 - k * 1.6]], '#4a3626', 0.45); // dead stubs
    poly(c, pts, sideLit(c, tx - hl, tx + hr, hue, '#132a1c', '#21452f'));
    // Needle texture: light strokes on the sunny side, dark under each tier.
    for (let k = 0; k < 9; k++) {
      const t = r(), x = tx - hl * (0.85 - t * 1.3), y = yt + (yb - yt) * (0.35 + r() * 0.55);
      if (x > tx ? x - tx > hr * ((y - yt) / (yb - yt)) : tx - x > hl * ((y - yt) / (yb - yt))) continue;
      line(c, [[x, y], [x + (x < tx ? -1.2 : 1.2), y + 1.2]], x < tx ? 'rgba(120,180,120,0.35)' : 'rgba(0,0,0,0.25)', 0.45);
    }
    line(c, pts.slice(1), 'rgba(6,18,10,0.45)', 0.5);
    if (snow) {
      // Snow lies on top of each tier's lower boughs: a lumpy white band just above the drooping edge.
      const edge = pts.slice(1);
      const upper: Pt[] = [], lower: Pt[] = [];
      for (let k = 0; k < edge.length; k++) {
        const [x, y] = edge[k];
        const f = 1 - Math.abs(x - tx) / (x > tx ? hr : hl);
        upper.push([x, y - 1.1 - f * 1.6 - r() * 0.7]);
        lower.push([x, y - 0.35]);
      }
      poly(c, [...upper, ...lower.reverse()], sideLit(c, tx - hl, tx + hr, '#f7fafd', '#aebfd4', '#e4ecf5'));
    }
  }
  // The leader at the very top.
  const lx = flag ? cx - tiers * 0.45 : cx;
  poly(c, [[lx, top - 2], [lx + 1, top + 2], [lx - 1, top + 2]], snow ? '#eef3f8' : '#204a33');
}

function birch(c: Ctx, v: number, look: 'autumn' | 'thin' | 'bare' | 'snow') {
  const r = rnd(31 + v * 13);
  const base = 34, cx = 11 + (v - 1) * 0.6;
  shadow(c, cx + 1.5, base - 1, 8, 2.8, 0.32);
  const lean = (v - 1) * 0.8;
  // The white trunk with dark marks.
  c.beginPath(); c.moveTo(cx - 1.3, base); c.lineTo(cx - 0.9 + lean, 9); c.lineTo(cx + 0.9 + lean, 9); c.lineTo(cx + 1.3, base); c.closePath();
  c.fillStyle = sideLit(c, cx - 1.3, cx + 1.3, '#f4f1ea', '#a9a397'); c.fill();
  for (let k = 0; k < 7; k++) {
    const y = 12 + k * 3.1 + r() * 1.5, x = cx - 0.9 + lean * (1 - (y - 9) / (base - 9)) + r() * 1.2;
    line(c, [[x, y], [x + 0.8 + r() * 0.6, y + 0.15]], '#2c2a28', 0.55);
  }
  if (look === 'bare' || look === 'snow' || look === 'thin') {
    const br = rnd(77 + v);
    const twig = (x: number, y: number, ang: number, len: number, w: number, depth: number) => {
      const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
      line(c, [[x, y], [x2, y2]], '#857a6c', w);
      if (look === 'snow' && depth < 2) line(c, [[x, y - 0.25], [x2, y2 - 0.25]], 'rgba(244,248,252,0.9)', w * 0.6);
      if (depth > 0) { twig(x2, y2, ang - 0.45 - br() * 0.2, len * 0.66, w * 0.65, depth - 1); twig(x2, y2, ang + 0.4 + br() * 0.2, len * 0.62, w * 0.65, depth - 1); }
    };
    twig(cx + lean, 12, -Math.PI / 2, 4.5, 0.9, 3);
    twig(cx + lean * 0.8, 16, -Math.PI / 2 - 0.75, 4, 0.7, 2);
    twig(cx + lean * 0.8, 15, -Math.PI / 2 + 0.75, 4, 0.7, 2);
    if (look === 'thin') {
      // Owner, Dec 17 (the scene fits the text: "Late fall"): the last gold leaves clinging on.
      const lr = rnd(5 + v * 7), ccx = cx + lean, ccy = 11;
      for (let k = 0; k < 46; k++) {
        const a = lr() * Math.PI * 2, d = Math.sqrt(lr()) * 6.5;
        const x = ccx + Math.cos(a) * d * 1.1, y = ccy + Math.sin(a) * d * 0.85;
        ellipse(c, x + 0.25, y + 0.3, 0.75, 0.5, 'rgba(90,50,14,0.6)', a);
        ellipse(c, x, y, 0.7, 0.48, lr() < 0.35 ? '#f2cf5c' : lr() < 0.6 ? '#d99a2b' : '#c27a1e', a);
      }
    }
    return;
  }
  const pal = ['#7a4512', '#c07a1c', '#e9b23c', '#f8dc74'];
  const ccx = cx + lean, ccy = 11;
  const blobs: [number, number, number][] = [];
  for (let k = 0; k < 10; k++) {
    const a = r() * Math.PI * 2, d = r() * 5.5;
    blobs.push([ccx + Math.cos(a) * d * 1.1, ccy + Math.sin(a) * d * 0.85, 3.2 + r() * 1.8]);
  }
  blobs.sort((a, b) => a[1] - b[1]);
  for (const [x, y, rr] of blobs) circle(c, x + 0.8, y + 0.9, rr, pal[0]);
  for (const [x, y, rr] of blobs) circle(c, x, y, rr * 0.92, radial(c, x, y, rr, pal[2], pal[1]));
  for (const [x, y, rr] of blobs.slice(0, 6)) circle(c, x - rr * 0.35, y - rr * 0.4, rr * 0.35, pal[3]);
  // Leaf flecks.
  for (let k = 0; k < 26; k++) {
    const a = r() * Math.PI * 2, d = r() * 7;
    circle(c, ccx + Math.cos(a) * d * 1.1, ccy + Math.sin(a) * d * 0.9, 0.45, r() < 0.5 ? pal[3] : pal[0]);
  }
}

function snag(c: Ctx) {
  const base = 32, cx = 8;
  shadow(c, cx + 1.5, base - 1, 6, 2.2, 0.3);
  poly(c, [[cx - 1.6, base], [cx - 1.1, 7], [cx - 0.2, 3.5], [cx + 0.4, 6], [cx + 1, 4.8], [cx + 1.2, 8], [cx + 1.6, base]], sideLit(c, cx - 1.6, cx + 1.6, '#b4ada2', '#5f5850', '#8d867c'));
  for (let k = 0; k < 6; k++) line(c, [[cx - 0.8 + (k % 3) * 0.7, 9 + k * 3.8], [cx - 0.7 + (k % 3) * 0.7, 12 + k * 3.8]], 'rgba(40,36,32,0.45)', 0.35);
  line(c, [[cx - 0.9, 12], [cx - 4.5, 9.5]], '#8d867c', 0.8);
  line(c, [[cx + 1, 15], [cx + 4.8, 12.6]], '#7a736a', 0.7);
  line(c, [[cx - 0.9, 19], [cx - 3.2, 17.8]], '#8d867c', 0.6);
  line(c, [[cx + 1, 22], [cx + 2.8, 21]], '#6e675e', 0.5);
}

function stump(c: Ctx, snowy: boolean) {
  shadow(c, 9, 12.4, 6, 2, 0.3);
  rrect(c, 4.5, 6.5, 9, 6, 1.2, sideLit(c, 4.5, 13.5, '#7b5536', '#3e2a1b'));
  ellipse(c, 9, 6.8, 4.5, 1.9, snowy ? '#eef3f8' : '#c9a77a');
  if (!snowy) { c.strokeStyle = 'rgba(120,84,50,0.7)'; c.lineWidth = 0.35; c.beginPath(); c.ellipse(9, 6.8, 2.8, 1.1, 0, 0, Math.PI * 2); c.stroke(); c.beginPath(); c.ellipse(9, 6.8, 1.2, 0.5, 0, 0, Math.PI * 2); c.stroke(); }
}

function deadfall(c: Ctx) {
  shadow(c, 12, 12.5, 10, 2.2, 0.3);
  c.save(); c.translate(12, 9.5); c.rotate(-0.12);
  rrect(c, -10, -2.2, 20, 4.4, 2.2, c.createLinearGradient(0, -2.2, 0, 2.2));
  const g = c.createLinearGradient(0, -2.2, 0, 2.2); g.addColorStop(0, '#8a6644'); g.addColorStop(0.5, '#6a4b31'); g.addColorStop(1, '#3d2a1b');
  rrect(c, -10, -2.2, 20, 4.4, 2.2, g);
  ellipse(c, 9.8, 0, 1.4, 2.1, '#b38f63');
  line(c, [[-4, -1.5], [-6, -4.5]], '#5a3f29', 0.8); line(c, [[3, -1.8], [4.5, -4.2]], '#5a3f29', 0.7);
  circle(c, -6, 0.8, 1.2, 'rgba(96,130,62,0.8)'); circle(c, 1, -0.6, 0.9, 'rgba(96,130,62,0.7)');
  c.restore();
}

function bush(c: Ctx, look: 'autumn' | 'berries' | 'bare') {
  const r = rnd(5);
  shadow(c, 9.5, 14.6, 8, 2.3, 0.32);
  if (look === 'bare' || look === 'berries') {
    const tips: Pt[] = [];
    for (let k = 0; k < 9; k++) {
      const a = -Math.PI / 2 + (k - 4) * 0.28, x = 9 + Math.cos(a) * (6 + r() * 3), y = 15 + Math.sin(a) * (7 + r() * 3);
      line(c, [[9, 15], [x, y]], '#6e5e4c', 0.55);
      line(c, [[9 + (x - 9) * 0.55, 15 + (y - 15) * 0.55], [9 + (x - 9) * 0.55 + (k % 2 ? 1.4 : -1.4), 15 + (y - 15) * 0.55 - 1.2]], '#6e5e4c', 0.35);
      tips.push([x, y]);
    }
    if (look === 'berries') {
      // Leaves gone, berries still hanging on the twigs (late fall).
      for (const [x, y] of tips) for (let j = 0; j < 2; j++) {
        const bx = 9 + (x - 9) * (0.6 + j * 0.25), by = 15 + (y - 15) * (0.6 + j * 0.25) + 0.6;
        circle(c, bx + 0.2, by + 0.2, 0.8, '#4a0c14'); circle(c, bx, by, 0.7, '#b8233a'); circle(c, bx - 0.25, by - 0.25, 0.22, '#ffb3bd');
      }
    }
    return;
  }
  const leaf = ['#4a1a12', '#d0582a', '#7a2a18', '#f08a3c'];
  const blobs: [number, number, number][] = [[5, 10, 3.6], [9, 8, 4.4], [13, 10, 3.6], [7, 12, 3.4], [11.5, 12.3, 3.4]];
  for (const [x, y, rr] of blobs) circle(c, x + 0.6, y + 0.7, rr, leaf[0]);
  for (const [x, y, rr] of blobs) circle(c, x, y, rr * 0.93, radial(c, x, y, rr, leaf[1], leaf[2]));
  for (let k = 0; k < 18; k++) { const x = 3.5 + r() * 12, y = 5.5 + r() * 8; ellipse(c, x, y, 0.8, 0.5, r() < 0.5 ? leaf[3] : leaf[0], r() * 3); }
  for (let k = 0; k < 14; k++) {
    const x = 4 + r() * 11, y = 6.5 + r() * 7.5;
    circle(c, x + 0.25, y + 0.25, 0.85, '#5a0f18');
    circle(c, x, y, 0.75, '#c3283c');
    circle(c, x - 0.25, y - 0.3, 0.25, '#ffb3bd');
  }
}

function mushrooms(c: Ctx) {
  shadow(c, 7, 11, 6, 1.6, 0.28);
  const caps: [number, number, number, string][] = [[4.5, 8, 2.6, '#9b4f2a'], [9.5, 9, 2.1, '#c9843a'], [7.5, 6.3, 1.7, '#a35a2e']];
  for (const [x, y, rr, col] of caps) {
    rrect(c, x - 0.6, y, 1.2, 11 - y, 0.5, '#ece2cc');
    c.beginPath(); c.ellipse(x, y, rr, rr * 0.62, 0, Math.PI, 0); c.fillStyle = radial(c, x, y - 0.5, rr, '#e8a66a', col); c.fill();
    circle(c, x - rr * 0.4, y - rr * 0.25, 0.3, 'rgba(255,240,220,0.8)');
  }
}

function rocks(c: Ctx, snowy: boolean) {
  // Owner, Dec 17 ("stones are tough to click"): a bigger, clearer pile of lichen-spotted boulders
  // with a dark rim, so it reads against stony ground and between trees.
  shadow(c, 11.5, 15, 10.5, 2.8, 0.42);
  const stones: Pt[][] = [
    [[1.6, 14.6], [2.2, 9.6], [5.4, 6.8], [9.4, 7.4], [11.4, 10.6], [10.6, 14.8]],
    [[9.4, 14.8], [10.2, 10.2], [13.4, 8], [17.6, 8.8], [20.2, 12.2], [19, 15]],
    [[6.2, 15.4], [6.8, 12.8], [9.8, 11.8], [12.6, 13.2], [12.4, 15.6]],
  ];
  const r = rnd(17);
  for (const st of stones) {
    const xs = st.map((p) => p[0]), x0 = Math.min(...xs), x1 = Math.max(...xs);
    const ys = st.map((p) => p[1]), y0 = Math.min(...ys), y1 = Math.max(...ys);
    poly(c, st, sideLit(c, x0, x1, '#b9b6ad', '#4c4943', '#86837b'), 'rgba(22,22,20,0.75)', 0.5);
    // Shade on the lower face, light on the top ridge.
    c.save(); c.beginPath(); c.moveTo(st[0][0], st[0][1]); for (const p of st.slice(1)) c.lineTo(p[0], p[1]); c.closePath(); c.clip();
    const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, 'rgba(255,255,250,0.18)'); g.addColorStop(0.55, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(10,10,12,0.32)');
    c.fillStyle = g; c.fillRect(x0, y0, x1 - x0, y1 - y0);
    if (!snowy) for (let k = 0; k < 5; k++) {
      // Lichen: pale grey-green flecks, and on one stone an orange crust.
      const lx = x0 + 1 + r() * (x1 - x0 - 2), ly = y0 + 0.8 + r() * (y1 - y0) * 0.55;
      const orange = st === stones[1] && k === 0;
      ellipse(c, lx, ly, 0.45 + r() * 0.45, 0.3 + r() * 0.25, orange ? 'rgba(206,128,56,0.8)' : 'rgba(186,196,162,0.7)', r() * 3);
    }
    c.restore();
    line(c, st.slice(1, 4), snowy ? '#f4f8fb' : 'rgba(232,230,222,0.6)', snowy ? 1.6 : 0.45);
  }
  if (snowy) { ellipse(c, 6.5, 7.6, 3.2, 1, '#f4f8fb'); ellipse(c, 15.2, 8.8, 3.6, 1, '#eef3f8'); }
  else {
    // A few loose stones and a tuft of moss at the foot.
    for (const [x, y] of [[0.8, 15.6], [20.8, 15.4], [14, 16]] as Pt[]) ellipse(c, x, y, 0.9, 0.55, '#7f7c75');
    ellipse(c, 4.5, 15.2, 2, 0.6, 'rgba(98,128,70,0.85)');
  }
}

function cattails(c: Ctx, dead: boolean) {
  const r = rnd(9);
  shadow(c, 8, 17.5, 6, 1.5, 0.22);
  for (let k = 0; k < 7; k++) {
    const x = 3 + k * 1.7 + r() * 0.8, h = 9 + r() * 6, lean = (r() - 0.5) * 2;
    if (dead) { line(c, [[x, 18], [x + lean, 18 - h * 0.8]], '#a6946a', 0.45); continue; }
    line(c, [[x, 18], [x + lean * 1.6, 18 - h * 0.7]], '#5f8a3a', 0.5); // leaf
    line(c, [[x, 18], [x + lean, 18 - h]], '#7aa24a', 0.35);
    if (k % 2 === 0) rrect(c, x + lean - 0.6, 18 - h - 0.2, 1.2, 3.2, 0.6, sideLit(c, x - 0.6, x + 0.6, '#8a5a32', '#4a2c16'));
  }
}

// ---------------------------------------------------------------- Camp

function stoneRing(c: Ctx, cx: number, cy: number) {
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2;
    const x = cx + Math.cos(a) * 6.4, y = cy + Math.sin(a) * 3.2;
    ellipse(c, x, y + 0.4, 1.6, 1.1, '#3a3834');
    ellipse(c, x, y, 1.5, 1, radial(c, x, y, 1.5, '#b2aea6', '#6a6660'));
  }
}
function fireLogs(c: Ctx, cx: number, cy: number, charred: boolean) {
  const g = charred ? ['#2a2420', '#14100e'] : ['#7a5638', '#3c2919'];
  c.save(); c.translate(cx, cy);
  for (const a of [0.35, -0.35, 1.4]) { c.save(); c.rotate(a); rrect(c, -4.5, -0.9, 9, 1.8, 0.9, sideLit(c, -4.5, 4.5, g[0], g[1])); c.restore(); }
  c.restore();
}
/**
 * A campfire. size scales the flames (#54: tall on fresh logs, licking low in the last minutes);
 * embers is how many coals still glow; cy moves the ring down on the taller canvases.
 */
function campfire(c: Ctx, state: 'burn' | 'coals' | 'out', frame = 0, size = 1, cy = 14, embers = 14) {
  const cx = 10;
  shadow(c, cx, cy + 0.5, 8, 3.4, 0.25);
  ellipse(c, cx, cy, 5.2, 2.6, state === 'out' ? '#5e5a55' : '#2b2420');
  stoneRing(c, cx, cy);
  fireLogs(c, cx, cy - 0.3, state !== 'burn');
  if (state === 'coals') {
    for (let k = 0; k < embers; k++) {
      const a = k * 2.4, d = (k % 5) * 0.8;
      circle(c, cx + Math.cos(a) * d * 1.3, cy - 0.3 + Math.sin(a) * d * 0.6, 0.5, embers < 6 ? ['#c8401a', '#a83014'][k % 2] : ['#ff7a2a', '#e8441a', '#ffb050'][k % 3]);
    }
  }
  if (state !== 'burn') return;
  const r = rnd(101 + frame * 17);
  const flame = (h: number, w: number, col: string, dx: number) => {
    const sway = (r() - 0.5) * 1.6;
    c.beginPath();
    c.moveTo(cx + dx - w, cy - 0.5);
    c.quadraticCurveTo(cx + dx - w * 0.9, cy - h * 0.55, cx + dx + sway, cy - h);
    c.quadraticCurveTo(cx + dx + w * 0.9, cy - h * 0.5, cx + dx + w, cy - 0.5);
    c.closePath(); c.fillStyle = col; c.fill();
  };
  // Small fires gutter: their frames jump about more.
  const hh = [10, 11.5, 9.5, 12][frame % 4] * size * (size < 0.6 ? [1, 0.7, 1.15, 0.8][frame % 4] : 1);
  const wd = 0.6 + 0.4 * Math.min(1.15, size);
  flame(hh * 0.8, 3.6 * wd, 'rgba(214,72,22,0.9)', -1.6 * wd);
  flame(hh, 3.8 * wd, 'rgba(236,110,30,0.95)', 0.6 * wd);
  flame(hh * 0.62, 2.6 * wd, '#f8b13c', -0.2);
  flame(hh * 0.36, 1.4 * wd, '#fff1b0', 0.2);
  for (let k = 0; k < Math.round(3 * size); k++) circle(c, cx - 2 + r() * 4, cy - hh - 1 - r() * 3, 0.35, '#ffc060');
}

function tarpColor(c: Ctx, x0: number, x1: number) { return sideLit(c, x0, x1, '#4f8fb8', '#1f4f72', '#356f98'); }

function leanto(c: Ctx) {
  shadow(c, 15, 22, 14, 3.4, 0.3);
  // The dim space under the tarp, with bough bedding.
  poly(c, [[3, 13], [27, 13], [27, 22.5], [3, 22.5]], '#20231c');
  for (let k = 0; k < 10; k++) line(c, [[5 + k * 2.2, 22], [6.5 + k * 2.2, 19]], k % 2 ? '#3d6a3a' : '#2f5a30', 0.7);
  // Poles and the tarp sloping down to the ground behind.
  line(c, [[3.5, 23], [3.5, 12]], '#6a4a2e', 1.1); line(c, [[26.5, 23], [26.5, 12]], '#6a4a2e', 1.1);
  poly(c, [[1.5, 4], [28.5, 4], [28, 13.5], [2, 13.5]], tarpColor(c, 1.5, 28.5));
  for (let k = 1; k < 4; k++) line(c, [[1.5 + k * 0.1, 4 + k * 2.4], [28.5 - k * 0.1, 4 + k * 2.4]], 'rgba(255,255,255,0.08)', 0.4);
  line(c, [[1, 13], [29, 13]], '#5a3d25', 1.2);
  line(c, [[2, 4.2], [28, 4.2]], 'rgba(0,0,0,0.3)', 0.4);
  // Guy lines.
  line(c, [[1.5, 13], [0.2, 20]], 'rgba(230,220,200,0.7)', 0.3); line(c, [[28.5, 13], [29.8, 20]], 'rgba(230,220,200,0.7)', 0.3);
}

/** Snow, gaps, tarp and lashing for a shelter (#56); a plain boolean is the old snowy/not look. */
const asLook = (v: boolean | ShelterLook): ShelterLook => (typeof v === 'boolean' ? { snow: v ? 1 : 0, gaps: false, tarp: false, lashed: false } : v);
/** A small X of lashing cord. */
function lash(c: Ctx, x: number, y: number, s = 1) {
  line(c, [[x - s, y - s], [x + s, y + s]], '#d8c79a', 0.45); line(c, [[x + s, y - s], [x - s, y + s]], '#cdb886', 0.45);
  line(c, [[x - s * 1.2, y], [x + s * 1.2, y]], 'rgba(120,96,60,0.7)', 0.3);
}

function debris(c: Ctx, v: boolean | ShelterLook) {
  const look = asLook(v);
  const r = rnd(41);
  shadow(c, 14, 19, 13, 3, 0.32);
  c.beginPath(); c.moveTo(1.5, 19); c.bezierCurveTo(3, 6, 24, 4, 27, 19); c.closePath();
  c.fillStyle = sideLit(c, 2, 26, '#7c7a44', '#3b3d22', '#5c5f34'); c.fill();
  for (let k = 0; k < 60; k++) {
    const x = 3 + r() * 22, top = 19 - 11.5 * Math.sin(((x - 1.5) / 25.5) * Math.PI);
    const y = top + 1 + r() * (18.5 - top);
    line(c, [[x, y], [x + (r() - 0.5) * 2.4, y + 1.2]], ['#8d7a46', '#4e6a33', '#6b5532', '#3e5a2e'][k % 4], 0.5);
  }
  line(c, [[5, 9.5], [27, 7]], '#6a4a2e', 1);
  c.beginPath(); c.moveTo(4, 19); c.quadraticCurveTo(6.5, 12.5, 10, 19); c.closePath(); c.fillStyle = '#17150f'; c.fill();
  if (look.gaps) {
    // Worn thin: holes where the leaf litter has blown off, ribs showing through.
    const g = rnd(91);
    for (let k = 0; k < 9; k++) { const x = 11 + g() * 13, y = 9 + g() * 8; line(c, [[x, y], [x + 1.6 + g(), y + 0.6]], '#120f0a', 0.7 + g() * 0.5); }
    line(c, [[14, 8], [14.5, 15]], 'rgba(110,80,50,0.9)', 0.6); line(c, [[19, 7.6], [19.6, 15.5]], 'rgba(110,80,50,0.9)', 0.6);
  }
  if (look.tarp) {
    c.beginPath(); c.moveTo(4.5, 13.5); c.bezierCurveTo(6, 4.5, 22, 3.8, 24.5, 13); c.bezierCurveTo(19, 10.2, 9, 10.4, 4.5, 13.5);
    c.fillStyle = tarpColor(c, 4.5, 24.5); c.fill();
    line(c, [[4.5, 13.5], [3.4, 17.5]], 'rgba(230,220,200,0.7)', 0.3); line(c, [[24.5, 13], [25.8, 17.5]], 'rgba(230,220,200,0.7)', 0.3);
  }
  if (look.snow) {
    // Heavier snow hangs lower and sags in the middle.
    const d = (look.snow - 1) * 1.6, sag = look.snow === 3 ? 1.2 : 0;
    c.beginPath(); c.moveTo(3 - d * 0.3, 15 + d); c.bezierCurveTo(5, 6 + sag, 23, 5 + sag, 25.5 + d * 0.3, 14 + d); c.bezierCurveTo(20, 10.5 + d, 9, 10.5 + d, 3 - d * 0.3, 15 + d); c.fillStyle = '#eef3f8'; c.fill();
    if (look.snow >= 2) line(c, [[4, 14.6 + d], [9, 11 + d], [20, 11 + d], [24.6, 13.8 + d]], 'rgba(160,180,205,0.7)', 0.4);
  }
  if (look.lashed) { lash(c, 4, 17.6); lash(c, 25.2, 17); lash(c, 15.5, 7.4, 0.8); }
}

function aframe(c: Ctx, v: boolean | ShelterLook) {
  const look = asLook(v);
  const r = rnd(43);
  shadow(c, 16, 29, 15, 3.4, 0.34);
  const apex: Pt = [16, 3], L: Pt = [1.5, 29], R: Pt = [30.5, 29];
  poly(c, [apex, R, L], sideLit(c, 2, 30, '#4f7a3a', '#1f3820', '#36592c'));
  // Thatch of boughs in rows.
  for (let row = 0; row < 9; row++) {
    const y = 6 + row * 2.7;
    const half = ((y - 3) / 26) * 14.5;
    for (let k = 0; k < 6 + row; k++) {
      const x = 16 - half + r() * half * 2;
      line(c, [[x, y], [x + (x < 16 ? -1.6 : 1.6), y + 1.8]], ['#5e8a44', '#2d4d25', '#7a9a55', '#3f6a33'][k % 4], 0.6);
    }
  }
  if (look.gaps) {
    // Worn: dark slits where the boughs have slipped.
    const g = rnd(97);
    for (let k = 0; k < 10; k++) {
      const y = 8 + g() * 18, half = ((y - 3) / 26) * 13, x = 16 - half + g() * half * 2;
      line(c, [[x, y], [x + (x < 16 ? -1.8 : 1.8), y + 1.4]], '#0b0a07', 0.8 + g() * 0.4);
    }
  }
  if (look.tarp) {
    poly(c, [[16, 3.6], [26.5, 21.5], [5.5, 21.5]], tarpColor(c, 5.5, 26.5));
    for (let k = 1; k < 4; k++) line(c, [[16 - k * 2.6, 3.6 + k * 4.5], [16 + k * 2.6, 3.6 + k * 4.5]], 'rgba(255,255,255,0.08)', 0.4);
    line(c, [[5.5, 21.5], [4, 28]], 'rgba(230,220,200,0.7)', 0.3); line(c, [[26.5, 21.5], [28, 28]], 'rgba(230,220,200,0.7)', 0.3);
  }
  // Log rafters crossing at the top, and the ridge pole.
  line(c, [[16, 3], [1, 29.5]], '#6a4a2e', 1.3); line(c, [[16, 3], [31, 29.5]], '#5a3d25', 1.3);
  line(c, [[13.5, 0.8], [18.5, 5.4]], '#7a5636', 1.1); line(c, [[18.5, 0.8], [13.5, 5.4]], '#6a4a2e', 1.1);
  // The low doorway.
  c.beginPath(); c.moveTo(11, 29); c.lineTo(16, 17.5); c.lineTo(21, 29); c.closePath(); c.fillStyle = '#120f0b'; c.fill();
  line(c, [[11, 29], [16, 17.5], [21, 29]], 'rgba(90,64,40,0.8)', 0.6);
  if (look.snow) {
    // Heavier snow reaches further down the roof; at its worst the slopes bow under it.
    const d = (look.snow - 1) * 3.2, x = 7.5 * (16 + d - 3) / 13, sag = look.snow === 3 ? 1 : 0;
    poly(c, [[16, 3.4], [16 + x + 0.5, 16 + d], [20 + d * 0.3, 14.5 + d + sag], [16, 15.8 + d + sag * 1.6], [12 - d * 0.3, 14.2 + d + sag], [16 - x - 0.5, 16 + d]], '#f2f6fa');
    line(c, [[16 - x - 0.4, 16 + d], [12 - d * 0.3, 14.2 + d + sag], [16, 15.8 + d + sag * 1.6], [20 + d * 0.3, 14.5 + d + sag], [16 + x + 0.4, 16 + d]], 'rgba(160,180,205,0.8)', 0.4);
  }
  if (look.lashed) { lash(c, 3, 27.6); lash(c, 29, 27.6); lash(c, 16, 3.4, 0.9); }
}

function cabin(c: Ctx, v: boolean | ShelterLook) {
  const look = asLook(v);
  shadow(c, 21, 37, 20, 3.6, 0.36);
  // Front wall of stacked logs.
  const wallTop = 17, wallBot = 37;
  for (let y = wallTop; y < wallBot; y += 2.5) {
    const g = c.createLinearGradient(0, y, 0, y + 2.5);
    g.addColorStop(0, '#9a7048'); g.addColorStop(0.45, '#7a5434'); g.addColorStop(1, '#4a311e');
    rrect(c, 3, y, 36, 2.6, 1.2, g);
  }
  // Log ends at the corners.
  for (let y = wallTop + 1.2; y < wallBot; y += 2.5) { circle(c, 2.6, y, 1.3, '#c2a070'); circle(c, 39.4, y, 1.3, '#a88658'); circle(c, 2.6, y, 0.5, '#8a6a44'); circle(c, 39.4, y, 0.5, '#7a5a38'); }
  // Moss chinking lines; worn, it has fallen out in places and dark gaps show between the logs.
  for (let y = wallTop + 2.5; y < wallBot; y += 2.5) line(c, [[3.5, y], [38.5, y]], 'rgba(90,110,60,0.55)', 0.35);
  if (look.gaps) {
    const g = rnd(93);
    for (let k = 0; k < 9; k++) { const y = wallTop + 2.5 * (1 + Math.floor(g() * 7)), x = 4 + g() * 30; line(c, [[x, y], [x + 2 + g() * 3, y]], '#0e0a06', 0.7); }
  }
  // Door and window.
  rrect(c, 9, 24.5, 7.5, 12.5, 0.6, sideLit(c, 9, 16.5, '#6e4e30', '#3a2717'));
  for (let k = 1; k < 4; k++) line(c, [[9 + k * 1.9, 25], [9 + k * 1.9, 36.6]], 'rgba(0,0,0,0.25)', 0.3);
  line(c, [[9.5, 27.5], [16, 27.5]], '#2d1f12', 0.6); line(c, [[9.5, 34], [16, 34]], '#2d1f12', 0.6);
  circle(c, 15, 31, 0.45, '#c9b27a');
  rrect(c, 25, 24, 8, 6, 0.4, '#3a2717');
  rrect(c, 25.8, 24.8, 6.4, 4.4, 0.2, c.createLinearGradient(25.8, 24.8, 32.2, 29.2));
  const glass = c.createLinearGradient(25.8, 24.8, 32.2, 29.2); glass.addColorStop(0, '#9fc0d6'); glass.addColorStop(1, '#2c4a62');
  rrect(c, 25.8, 24.8, 6.4, 4.4, 0.2, glass);
  line(c, [[29, 24.8], [29, 29.2]], '#3a2717', 0.5); line(c, [[25.8, 27], [32.2, 27]], '#3a2717', 0.5);
  // Roof: bark and poles over a ridge, overhanging the wall.
  poly(c, [[0, 18.5], [6, 4], [36, 4], [42, 18.5]], sideLit(c, 0, 42, '#6b5440', '#33261a', '#4e3c2c'));
  for (let k = 0; k < 13; k++) { const x = 1.5 + k * 3.2; line(c, [[x + 0.2, 18.2], [6 + (x - 1.5) * (30 / 39), 4.4]], 'rgba(20,14,8,0.35)', 0.35); }
  line(c, [[0, 18.6], [42, 18.6]], '#2a1e13', 0.9);
  line(c, [[6, 4], [36, 4]], '#7a6048', 0.9);
  if (look.snow) {
    // Thicker snow on the roof, hanging over the eave, with icicles when it's heavy.
    const d = (look.snow - 1) * 1.3;
    c.beginPath(); c.moveTo(0.4 - d * 0.4, 17.6 + d); c.lineTo(6, 3.4 - d * 0.6); c.lineTo(36, 3.4 - d * 0.6); c.lineTo(41.6 + d * 0.4, 17.6 + d);
    for (let k = 0; k <= 12; k++) c.lineTo(41.6 - k * 3.43, 16.6 + d + (k % 2) * 1.3);
    c.closePath(); c.fillStyle = sideLit(c, 0, 42, '#f7fafd', '#c2d0e2'); c.fill();
    if (look.snow === 3) for (let k = 0; k < 9; k++) { const x = 3 + k * 4.3; poly(c, [[x - 0.5, 18.6 + d], [x + 0.5, 18.6 + d], [x, 20.6 + d + (k % 3) * 0.8]], 'rgba(214,232,244,0.9)'); }
  }
  // Stone chimney.
  rrect(c, 31, 0, 4.6, 9, 0.5, sideLit(c, 31, 35.6, '#9a958c', '#56524c'));
  for (let k = 0; k < 4; k++) line(c, [[31, 2 + k * 2], [35.6, 2 + k * 2]], 'rgba(40,38,34,0.5)', 0.3);
}

/** The rack's strips, top bar left to right, then the lower bar. */
const RACK_AT: Pt[] = [[5.5, 5], [8, 5], [10.5, 5], [6.5, 9.5], [9.5, 9.5], [12, 9.5]];
/**
 * #69 the smoking rack: two pole tripods and cross bars, hung with split fish (pale orange flesh,
 * dark skin edges, a tail) and darker strips of meat, or bare.
 */
function rackHung(c: Ctx, fish: number, meat: number) {
  shadow(c, 9, 17, 8, 2, 0.28);
  line(c, [[2, 17], [4, 3]], '#6a4a2e', 0.9); line(c, [[6, 17], [4, 3]], '#5a3d25', 0.9);
  line(c, [[12, 17], [14, 3]], '#6a4a2e', 0.9); line(c, [[16, 17], [14, 3]], '#5a3d25', 0.9);
  line(c, [[3, 5], [15, 5]], '#7a5636', 0.8); line(c, [[3.4, 9.5], [14.6, 9.5]], '#7a5636', 0.7);
  RACK_AT.slice(0, fish + meat).forEach(([x, y], i) => {
    if (i < fish) {
      // A fish split down the back and spread: two flanks of smoked flesh, the tail hanging below.
      poly(c, [[x - 1.1, y + 0.3], [x + 1.1, y + 0.3], [x + 0.7, y + 3.4], [x, y + 3.8], [x - 0.7, y + 3.4]], sideLit(c, x - 1.1, x + 1.1, '#d98a4e', '#8a4422'));
      line(c, [[x, y + 0.4], [x, y + 3.6]], 'rgba(90,40,20,0.7)', 0.25);
      poly(c, [[x, y + 3.6], [x - 0.8, y + 4.7], [x + 0.8, y + 4.7]], '#5a3a26');
    } else {
      rrect(c, x - 0.6, y + 0.3, 1.2, 4, 0.5, sideLit(c, x - 0.6, x + 0.6, '#8a3424', '#4a1a12'));
      line(c, [[x - 0.4, y + 1.6], [x + 0.4, y + 1.8]], 'rgba(230,200,170,0.5)', 0.25);
    }
  });
}
/** The rack textures by load, made on first use ('rack_bare', or 'rack_' + fish + meat). */
export function ensureRackTexture(scene: Phaser.Scene, key: string) {
  if (scene.textures.exists(key)) return;
  const m = /^rack_(\d)(\d)$/.exec(key);
  make(scene, key, 18, 18, (c) => rackHung(c, m ? +m[1] : 0, m ? +m[2] : 0));
}

/** #69 the woodpile, cut ends to you: a pyramid of rounds with the bark of the logs running back. */
function woodpileArt(c: Ctx, size: number, sticks: number, snow: boolean) {
  const rows = [[2], [3, 2], [4, 3, 2]][size - 1] ?? [];
  const base = 14.4, cx = 10;
  shadow(c, cx, base + 0.6, 3 + size * 2.4, 1.6, 0.3);
  // Sticks leaning on the pile's right side.
  for (let i = 0; i < [0, 3, 7][sticks]; i++) line(c, [[cx + 4 + size * 1.6 + i * 0.7, base + 0.4], [cx + 1.5 + size * 1.2 + i * 0.9, base - 6 - size * 1.4 - (i % 3)]], ['#6a4a2a', '#7a5a36', '#5a3c22'][i % 3], 0.5);
  rows.forEach((n, r) => {
    const y = base - 1.9 - r * 3.1;
    for (let i = 0; i < n; i++) {
      const x = cx + (i - (n - 1) / 2) * 3.7;
      // The log running back into the pile, then its cut end.
      rrect(c, x - 1.8, y - 4.2, 3.6, 4.4, 1.2, sideLit(c, x - 1.8, x + 1.8, '#6e4c2e', '#3e2a18'));
      circle(c, x, y, 1.85, '#5a3d24');
      circle(c, x, y, 1.5, radial(c, x - 0.3, y - 0.3, 1.5, '#d8b07c', '#a87e4c'));
      c.beginPath(); c.arc(x, y, 0.75, 0, 6.28); c.strokeStyle = 'rgba(110,76,44,0.55)'; c.lineWidth = 0.2; c.stroke();
    }
    if (snow && r === rows.length - 1) for (let i = 0; i < n; i++) ellipse(c, cx + (i - (n - 1) / 2) * 3.7, y - 4, 1.9, 0.8, '#f4f8fc');
  });
  if (!rows.length && sticks) for (let i = 0; i < 5 * sticks; i++) line(c, [[cx - 3 + i * 0.6, base], [cx - 1 + (i % 4) * 1.6, base - 2 - (i % 3) * 0.6]], ['#6a4a2a', '#7a5a36', '#5a3c22'][i % 3], 0.45);
}
/** The woodpile textures ('wood_' + size 0-3 + sticks 0-2, '_snow' in winter), made on first use. */
export function ensureWoodTexture(scene: Phaser.Scene, key: string) {
  if (scene.textures.exists(key)) return;
  const m = /^wood_(\d)(\d)(_snow)?$/.exec(key);
  if (!m) return;
  make(scene, key, 20, 18, (c) => woodpileArt(c, +m[1], +m[2], !!m[3]));
}

/** #69 fish bones by the fire: a spine with its ribs and the head. */
function fishbones(c: Ctx) {
  line(c, [[1, 2], [6.4, 2]], '#e8e2d2', 0.35);
  for (let i = 0; i < 6; i++) { const x = 1.8 + i * 0.75; line(c, [[x, 2], [x - 0.3, 0.8]], '#ddd6c4', 0.2); line(c, [[x, 2], [x - 0.3, 3.2]], '#ddd6c4', 0.2); }
  ellipse(c, 7, 2, 0.9, 0.8, '#e2dccb'); circle(c, 7.2, 1.8, 0.2, '#4a4038');
  poly(c, [[1, 2], [0.1, 1.1], [0.1, 2.9]], '#d8d0bc');
}

/** #69 a hide laced into a pole frame to dry after a big kill; a moose's dark hide has its antlers leaning by it. */
function hideFrame(c: Ctx, moose: boolean) {
  shadow(c, 9, 21, 8, 1.6, 0.28);
  for (const [x0, x1] of [[2.4, 3.2], [15.6, 14.8]]) line(c, [[x0, 21], [x1, 2]], '#5e4128', 0.8);
  line(c, [[1.8, 3.4], [16.2, 3.4]], '#6a4a2e', 0.7); line(c, [[2.2, 18], [15.8, 18]], '#6a4a2e', 0.7);
  const [hi, lo] = moose ? ['#6a4c36', '#3a2618'] : ['#c89a66', '#8a6036'];
  poly(c, [[5, 5], [9, 4.4], [13, 5], [13.6, 9], [12.6, 13.4], [13.2, 16.4], [9, 17], [4.8, 16.4], [5.4, 13.4], [4.4, 9]], sideLit(c, 4, 14, hi, lo));
  // Lacing to the frame.
  for (let k = 0; k < 4; k++) { line(c, [[3.1, 5 + k * 3.8], [5, 5.4 + k * 3.7]], '#d8cfb0', 0.2); line(c, [[14.9, 5 + k * 3.8], [13, 5.4 + k * 3.7]], '#d8cfb0', 0.2); }
  if (moose) {
    // A palmate antler leaning against the left leg of the frame.
    const pts: Pt[] = [[16, 21], [15.4, 16], [16.8, 12.6], [18.6, 12], [18.2, 14], [19.4, 13.2], [19, 15.4], [17.4, 17], [17, 21]];
    poly(c, pts.map(([x, y]) => [19.8 - x, y] as Pt), sideLit(c, 0, 5, '#e8dcc0', '#a8987a'));
  }
}

/**
 * #145: a blaze: bark chopped off the trunk at eye height down to the pale wood, a mark that
 * catches the eye against dark spruce bark (and on a birch, the orange-brown under the white).
 */
export function ensureBlazeTexture(scene: Phaser.Scene, key: string, kind: 'spruce' | 'birch'): string {
  const out = key + '_blz';
  if (scene.textures.exists(out) || !scene.textures.exists(key)) return scene.textures.exists(out) ? out : key;
  const src = scene.textures.get(key).getSourceImage() as HTMLCanvasElement;
  const w = src.width / OBJ_ART, h = src.height / OBJ_ART;
  make(scene, out, w, h, (c) => {
    c.drawImage(src, 0, 0, w, h);
    const spruce = kind === 'spruce';
    // On the trunk below the lowest boughs (spruce), or the bare white stem under the crown (birch).
    const x = spruce ? w / 2 : 11 + (Number(key.slice(-1)) - 1) * 0.6 + (Number(key.slice(-1)) - 1) * 0.8 * 0.3, y = spruce ? h - 6 : h - 9.5;
    ellipse(c, x, y, 1.35, 2.1, spruce ? '#4a2f1c' : '#5a3b24', 0);
    ellipse(c, x, y - 0.1, 1.05, 1.75, spruce ? '#f6e7c1' : '#e2a062', 0);
    line(c, [[x - 0.55, y - 1.1], [x + 0.45, y - 1.35]], 'rgba(255,255,255,0.7)', 0.3);
  });
  return out;
}

/** #145: a stone cairn: a few flat stones stacked, smaller to the top, that stands up out of light snow. */
function cairn(c: Ctx, snowy: boolean) {
  shadow(c, 7, 17.4, 6, 1.6, 0.4);
  const stones: [number, number, number, number][] = [[7, 15.2, 5.4, 2.3], [6.6, 11.6, 4.4, 1.9], [7.3, 8.4, 3.4, 1.7], [6.9, 5.5, 2.4, 1.5], [7.1, 3.1, 1.5, 1.2]];
  for (const [x, y, rx, ry] of stones) {
    ellipse(c, x, y, rx + 0.4, ry + 0.4, 'rgba(22,22,20,0.8)', 0);
    const g = c.createLinearGradient(x - rx, y - ry, x + rx, y + ry); g.addColorStop(0, '#c9c5ba'); g.addColorStop(1, '#5a5650');
    ellipse(c, x, y, rx, ry, g, 0);
    if (snowy) ellipse(c, x - 0.2, y - ry * 0.45, rx * 0.8, ry * 0.42, '#f2f6fa', 0);
    else line(c, [[x - rx * 0.6, y - ry * 0.55], [x + rx * 0.4, y - ry * 0.7]], 'rgba(240,238,230,0.55)', 0.35);
  }
}

function cache(c: Ctx) {
  shadow(c, 9, 27, 8, 2, 0.3);
  for (const x of [3, 15]) rrect(c, x - 0.6, 9, 1.2, 18, 0.4, sideLit(c, x - 0.6, x + 0.6, '#7a5636', '#3c2919'));
  rrect(c, 1, 5, 16, 6, 0.6, sideLit(c, 1, 17, '#8a6440', '#4a3322'));
  for (let k = 1; k < 3; k++) line(c, [[1.2, 5 + k * 2], [16.8, 5 + k * 2]], 'rgba(0,0,0,0.3)', 0.3);
  poly(c, [[0, 5.5], [3, 1.5], [15, 1.5], [18, 5.5]], sideLit(c, 0, 18, '#6b5440', '#33261a'));
  line(c, [[5, 27], [8, 11]], '#6a4a2e', 0.6); line(c, [[7, 27], [10, 11]], '#6a4a2e', 0.6);
  for (let k = 0; k < 5; k++) { const t = 0.15 + k * 0.17; line(c, [[5 + 3 * t, 27 - 16 * t], [7 + 3 * t, 27 - 16 * t]], '#6a4a2e', 0.45); }
}

/**
 * A shelter going up, or what's left after a storm (#56): its frame, with the walls and roof
 * built up from the ground to the stage reached (poles only, half-walled, nearly roofed).
 */
function staged(c: Ctx, type: 'leanto' | 'debris' | 'aframe' | 'cabin' | 'quinzhee', stage: number) {
  // #13: a quinzhee goes up as a growing heap, then the doorway is dug in.
  if (type === 'quinzhee') { quinzhee(c, false, [0.45, 1, 1][stage], [0, 0, 0.5][stage]); return; }
  const [w, h] = SHELTER_SIZE[type];
  const frac = [0.22, 0.5, 0.8][stage];
  const pole = (a: Pt, b: Pt, wd = 1) => line(c, [a, b], '#7a5636', wd);
  c.save(); c.beginPath(); c.rect(0, h * (1 - frac), w, h * frac); c.clip();
  if (type === 'leanto') leanto(c); else if (type === 'debris') debris(c, false); else if (type === 'aframe') aframe(c, false); else cabin(c, false);
  c.restore();
  // The frame stands above the work done so far.
  if (type === 'leanto') { pole([3.5, 23], [3.5, 12], 1.1); pole([26.5, 23], [26.5, 12], 1.1); pole([1, 12.6], [29, 12.6], 1.2); }
  else if (type === 'debris') { pole([3, 19], [27, 7], 1); for (const x of [8, 13, 18, 23]) pole([x, 7 + (27 - x) * 0.5], [x - 1.5, 19], 0.55); }
  else if (type === 'aframe') { pole([16, 3], [1, 29.5], 1.3); pole([16, 3], [31, 29.5], 1.3); pole([13.5, 0.8], [18.5, 5.4], 1.1); pole([18.5, 0.8], [13.5, 5.4], 1.1); }
  else if (stage === 2) { for (let k = 0; k < 7; k++) pole([2 + k * 6.3, 18.5], [6 + k * 5, 4], 0.7); pole([6, 4], [36, 4], 0.9); }
  // Cut material waiting on the ground.
  const g = rnd(61 + stage);
  for (let k = 0; k < 3 - stage; k++) { const x = 2 + g() * (w - 8), y = h - 1 - g() * 1.5; line(c, [[x, y], [x + 5 + g() * 3, y - 0.4]], k % 2 ? '#7a5636' : '#8a6440', 0.9); }
}
const SHELTER_SIZE = { leanto: [30, 24], debris: [28, 20], aframe: [32, 30], quinzhee: [30, 22], cabin: [42, 38] } as const;

/** Makes a shelter's look or build-stage texture the first time it's needed (#56). */
export function ensureStructTexture(scene: Phaser.Scene, key: string) {
  if (scene.textures.exists(key)) return;
  let m = STAGE_KEY.exec(key);
  if (m) {
    const type = m[1] as keyof typeof SHELTER_SIZE, [w, h] = SHELTER_SIZE[type];
    make(scene, key, w, h, (c) => staged(c, type, +m![2]));
    return;
  }
  m = LOOK_KEY.exec(key);
  if (m) {
    const type = m[1] as 'debris' | 'aframe' | 'cabin', [w, h] = SHELTER_SIZE[type];
    const look: ShelterLook = { snow: +m[2] as ShelterLook['snow'], gaps: m[3] === '1', tarp: m[4] === '1', lashed: m[5] === '1' };
    make(scene, key, w, h, (c) => (type === 'debris' ? debris(c, look) : type === 'aframe' ? aframe(c, look) : cabin(c, look)));
  }
}

/** #57: 'set' (as before), 'bait' (a scrap at the loop), 'lost' (wire snapped, stick knocked flat, scuffed ground and fur). */
/** `cord`: one of twisted cord, not wire (deep winter): a thicker, brown loop held open on two twigs, that a hare can bite through. */
function snare(c: Ctx, look: 'set' | 'bait' | 'lost' = 'set', cord = false) {
  const wire = cord ? '#8a6a42' : '#dcdcdc', thick = cord ? 0.75 : 0.4;
  if (look === 'lost') {
    // Scuffed, churned ground, a tuft of fur, the stick down and the wire snapped and kinked.
    ellipse(c, 7.5, 12, 5.6, 2.6, 'rgba(70,52,34,0.45)');
    for (const [x, y] of [[4, 11], [10.5, 13.4], [6.5, 14], [11.8, 10.6]] as const) ellipse(c, x, y, 0.9, 0.5, 'rgba(50,36,22,0.6)');
    c.save(); c.translate(8, 12.6); c.rotate(-1.35);
    rrect(c, -0.7, -5.8, 1.4, 11.5, 0.5, sideLit(c, -0.7, 0.7, '#5a4230', '#2a1e14'));
    c.restore();
    poly(c, [[2.6, 13.6], [6.2, 14.6], [5.4, 15.4], [2.2, 14.6]], sideLit(c, 2.2, 6.2, '#ff9a3a', '#b84616'));
    c.strokeStyle = cord ? wire : '#cfcfcf'; c.lineWidth = thick;
    c.beginPath(); c.moveTo(9.2, 12.2); c.lineTo(10.6, 11.1); c.lineTo(10.2, 10.2); c.lineTo(11.6, 9.4); c.stroke();
    c.beginPath(); c.moveTo(12.6, 13.6); c.lineTo(11.8, 12.6); c.stroke();
    for (let k = 0; k < 5; k++) line(c, [[11 + k * 0.4, 14.6], [11.4 + k * 0.5, 13.4 - (k % 2) * 0.4]], k % 2 ? '#b9a58a' : '#8c7660', 0.35);
    return;
  }
  shadow(c, 6, 15, 4, 1.2, 0.25);
  rrect(c, 4.2, 3, 1.4, 12.5, 0.5, sideLit(c, 4.2, 5.6, '#5a4230', '#2a1e14'));
  poly(c, [[5.5, 3], [12, 3.6], [11, 5.2], [12.4, 6.6], [5.5, 6]], sideLit(c, 5.5, 12, '#ff9a3a', '#d4551a'));
  if (cord) for (const x of [7.4, 11.7]) line(c, [[x, 15.2], [x, 11.4]], '#4e3a28', 0.55);
  c.strokeStyle = wire; c.lineWidth = thick; c.beginPath(); c.ellipse(9.5, 12.5, 2.4, 1.9, 0, 0, Math.PI * 2); c.stroke();
  line(c, [[5.5, 12], [7.2, 12.4]], wire, thick);
  if (cord) { for (let k = 0; k < 7; k++) { const a = k * 0.9; line(c, [[9.5 + Math.cos(a) * 2.1, 12.5 + Math.sin(a) * 1.6], [9.5 + Math.cos(a + 0.18) * 2.7, 12.5 + Math.sin(a + 0.18) * 2.2]], 'rgba(60,42,24,0.7)', 0.2); } line(c, [[5.5, 11.4], [5.5, 12.6]], wire, 1); }
  if (look === 'bait') {
    // A scrap of bait pegged just past the loop.
    ellipse(c, 12.6, 13.4, 1.2, 0.8, sideLit(c, 11.4, 13.8, '#c0584a', '#7a2a22'));
    ellipse(c, 12.3, 13.1, 0.45, 0.25, 'rgba(255,220,200,0.6)');
  }
}

// ---------------------------------------------------------------- Deep winter: the toboggan and the deep snow (owner, Dec 26)

const BIRCH = ['#e0cda8', '#cdb68d', '#d8c49c'];
/** The toboggan lying on the snow, its bent-up front at the top: seen from above, like a print. `load`: meat wrapped in its hide and tied down. */
function tobogganFlat(c: Ctx, load: boolean) {
  ellipse(c, 4.6, 11.6, 3.7, 10.6, 'rgba(60,76,104,0.4)');
  for (let b = 0; b < 3; b++) rrect(c, 1.5 + b * 1.72, 2.2, 1.6, 18.6, 0.35, BIRCH[b]);
  for (const x of [3.16, 4.88]) line(c, [[x, 3], [x, 20.6]], 'rgba(70,48,26,0.55)', 0.22);
  // The bend: the boards come up and over toward you, catching the light on top and dark under.
  rrect(c, 1.4, 0.9, 5.2, 2.7, 1.1, '#efe0c0'); rrect(c, 1.4, 2.8, 5.2, 0.9, 0.4, 'rgba(90,64,38,0.6)');
  for (const y of [5.6, 10, 14.4, 18.8]) { rrect(c, 1, y, 6, 0.95, 0.4, '#a98a5e'); line(c, [[1.1, y + 1], [6.9, y + 1]], 'rgba(60,40,20,0.45)', 0.25); for (const x of [2.3, 4, 5.7]) line(c, [[x - 0.35, y + 0.1], [x + 0.35, y + 0.9]], '#6e5638', 0.35); }
  for (const x of [1.5, 6.5]) line(c, [[x, 3], [x, 19.4]], '#b8a988', 0.3);
  if (!load) return;
  for (const [x, y, w, h] of [[4.1, 7.4, 2.9, 2.7], [3.8, 12.2, 3.1, 3], [4.2, 17, 2.7, 2.6]] as const) {
    ellipse(c, x + 0.3, y + 0.5, w, h, 'rgba(24,18,14,0.5)');
    ellipse(c, x, y, w, h, radial(c, x, y, Math.max(w, h), '#75604e', '#3c2f25'));
    line(c, [[x - w * 0.95, y - 0.8], [x + w * 0.95, y - 0.6]], '#c8b894', 0.35); line(c, [[x - w * 0.9, y + 1], [x + w * 0.9, y + 1.1]], '#c8b894', 0.35);
  }
}
/** Stood up in the snow at camp so it won't freeze down: its bent front at the top, its line hung over it. */
function tobogganUp(c: Ctx) {
  shadow(c, 6, 25, 5, 1.4, 0.35);
  for (let b = 0; b < 3; b++) rrect(c, 3.2 + b * 1.85, 3, 1.75, 21.6, 0.3, sideLit(c, 3, 9, '#ecdcb8', '#a88a60'));
  for (const x of [5, 6.85]) line(c, [[x, 4], [x, 24]], 'rgba(70,48,26,0.6)', 0.25);
  // The bend toward you, seen end on.
  rrect(c, 2.9, 1.2, 6, 3.4, 1.5, sideLit(c, 3, 9, '#f6e9ca', '#b99a6c')); line(c, [[3.4, 4.5], [8.4, 4.5]], 'rgba(60,40,20,0.7)', 0.5);
  for (const y of [8, 13, 18]) { rrect(c, 2.5, y, 6.9, 1, 0.4, sideLit(c, 2.5, 9.4, '#c9a874', '#7c6040')); line(c, [[2.7, y + 1.1], [9.2, y + 1.1]], 'rgba(50,34,18,0.5)', 0.25); }
  // The hauling line, looped over the front.
  c.strokeStyle = '#b8a988'; c.lineWidth = 0.4; c.beginPath(); c.moveTo(4, 3.4); c.bezierCurveTo(3.4, 10, 5.4, 15.4, 6.6, 15.2); c.bezierCurveTo(8, 14.8, 8.4, 9, 7.8, 3.6); c.stroke();
  // Set down in the snow.
  ellipse(c, 6, 24.6, 5, 1.5, '#e4ecf5'); ellipse(c, 5.2, 24.2, 3.2, 0.8, '#f8fbfe');
}
/** The hole you stand in wading: the snow behind your legs, in shade. */
function wadeHole(c: Ctx) { ellipse(c, 8, 4, 6.6, 3.2, 'rgba(92,114,150,0.5)'); ellipse(c, 8, 4.3, 5, 2.4, 'rgba(66,86,122,0.55)'); }
/** And the snow broken up in front of them. */
function wadeLip(c: Ctx) {
  const r = rnd(91);
  for (let k = 0; k < 13; k++) { const a = Math.PI * (0.06 + 0.88 * (k / 12)), x = 8 + Math.cos(a) * 5.6, y = 2.4 + Math.sin(a) * 2.7, s = 0.9 + r() * 0.8; ellipse(c, x + 0.2, y + 0.55, s * 1.1, s * 0.62, 'rgba(96,118,154,0.6)'); ellipse(c, x, y, s, s * 0.6, r() < 0.4 ? '#ffffff' : '#e6eef7'); }
}
/** A piece of the furrow your legs plough, the way you went up; it fades at both ends, so pieces laid along your steps run into one. */
function furrow(c: Ctx) {
  for (let y = 0; y < 48; y++) {
    const f = Math.sin(((y + 0.5) / 48) * Math.PI) ** 2, band = (x: number, w: number, color: string, a: number) => { c.globalAlpha = a * f; c.fillStyle = color; c.fillRect(x, y / 4, w, 0.25); };
    band(0.6, 0.9, '#ffffff', 0.55); band(7.5, 0.9, '#ffffff', 0.55); // snow thrown up along each side
    band(1.4, 6.2, '#8ea3c0', 0.34); band(2.1, 4.8, '#6f87aa', 0.36); band(3, 3, '#5a7196', 0.2);
  }
  c.globalAlpha = 1;
}

/**
 * The gill net's float line. #57: foul 1..2 rides lower and greener with weed trailing off it;
 * iced shows the floats locked in the ice and the net as a dark streak under it.
 */
function gillnet(c: Ctx, foul = 0, iced = false) {
  if (iced) {
    line(c, [[1, 6.4], [19, 6.4]], 'rgba(40,52,62,0.45)', 2.2);
    line(c, [[1, 6.2], [19, 6.2]], 'rgba(30,40,50,0.35)', 0.8);
    for (const x of [1, 5.5, 10, 14.5, 19]) {
      ellipse(c, x, 5.9, 1.7, 0.8, 'rgba(210,226,236,0.45)'); // frozen in: a rim of ice round each
      ellipse(c, x, 5.6, 1.15, 0.55, x === 1 || x === 19 ? 'rgba(200,80,60,0.75)' : 'rgba(228,232,232,0.8)');
    }
    return;
  }
  const sink = foul * 0.45;
  line(c, [[1, 5 + sink], [19, 5 + sink]], foul ? 'rgba(170,176,130,0.85)' : 'rgba(230,226,210,0.85)', 0.4);
  c.strokeStyle = foul ? 'rgba(150,160,110,0.45)' : 'rgba(220,214,190,0.35)'; c.lineWidth = 0.25;
  for (let x = 1.5; x < 19; x += 1.6) { c.beginPath(); c.moveTo(x, 5 + sink); c.lineTo(x + 0.8, 9); c.moveTo(x + 1.6, 5 + sink); c.lineTo(x + 0.8, 9); c.stroke(); }
  for (const x of [1, 5.5, 10, 14.5, 19]) {
    const cap = x === 1 || x === 19;
    ellipse(c, x, 5 + sink, 1.1, 0.8 - foul * 0.15, foul >= 2 ? (cap ? '#8a5a36' : '#a8a476') : foul ? (cap ? '#b8503a' : '#d6d6bc') : cap ? '#d9442e' : '#f2efe6');
    if (!foul) ellipse(c, x - 0.3, 4.7, 0.4, 0.25, 'rgba(255,255,255,0.7)');
    // Weed and slime streaming off the floats.
    for (let k = 0; k < foul * 2; k++) line(c, [[x + 0.4, 5.3 + sink], [x + 1.4 + k * 0.7, 6 + sink + k * 0.5], [x + 2.2 + k, 6.2 + sink + k * 0.6]], k % 2 ? 'rgba(84,110,52,0.8)' : 'rgba(110,128,62,0.75)', 0.45);
  }
}

function frame(c: Ctx) {
  shadow(c, 9, 16.5, 8, 2, 0.25);
  line(c, [[3, 16.5], [3, 6]], '#8a6440', 0.9); line(c, [[15, 16.5], [15, 6]], '#7a5636', 0.9);
  line(c, [[2, 6.5], [16, 6.5]], '#8a6440', 0.8); line(c, [[3, 14], [15, 14]], '#7a5636', 0.7);
  line(c, [[3, 6.5], [15, 14]], 'rgba(150,110,70,0.9)', 0.5);
  for (const [x, y] of [[3, 6.5], [15, 6.5], [3, 14], [15, 14]]) circle(c, x, y, 0.6, '#d8c8a0');
}

function tipup(c: Ctx, flag: boolean) {
  ellipse(c, 7, 13, 3.6, 1.8, '#0e2434');
  ellipse(c, 7, 13, 3.6, 1.8, 'rgba(255,255,255,0)');
  line(c, [[1, 13], [13, 13]], '#6a4a2e', 0.9); line(c, [[7, 10], [7, 16]], '#5a3d25', 0.8);
  if (flag) { line(c, [[7, 13], [7, 2]], '#3a2a1e', 0.5); poly(c, [[7.2, 2], [12.5, 3.2], [7.2, 5]], '#ff3b2a'); poly(c, [[7.2, 2], [12.5, 3.2], [7.2, 3]], '#ffd23a'); }
  else { line(c, [[7, 13], [11, 11.6]], '#3a2a1e', 0.45); poly(c, [[10.6, 11.4], [12.8, 11.8], [11.4, 13]], '#c8281e'); }
}

function icehole(c: Ctx) {
  ellipse(c, 8, 7, 5.6, 3.4, '#a9c2d4');
  ellipse(c, 8, 7, 4.4, 2.5, c.createRadialGradient(7.5, 6.6, 0.5, 8, 7, 4.4));
  const g = c.createRadialGradient(7.6, 6.6, 0.3, 8, 7, 4.4); g.addColorStop(0, '#2f5670'); g.addColorStop(1, '#0b1c28');
  ellipse(c, 8, 7, 4.4, 2.5, g);
  for (const [x, y] of [[3, 5], [13, 6], [5, 10], [11.5, 9.6]]) ellipse(c, x, y, 1.1, 0.7, '#e8f0f6');
}

/** #58: opened up by scavengers: the hide pulled back, ribs showing. */
function carcassHalf(c: Ctx) {
  shadow(c, 12, 12, 10, 2.2, 0.28);
  ellipse(c, 12, 10.4, 9, 2.6, 'rgba(90,20,20,0.35)'); // the stain
  ellipse(c, 10.6, 9.4, 6.6, 2.8, sideLit(c, 4, 17, '#8a5c38', '#46301e'));
  ellipse(c, 11, 8.8, 4.4, 2, '#7a2222');
  for (let i = 0; i < 6; i++) { const x = 7.6 + i * 1.3; line(c, [[x, 7.4], [x + 0.3, 10.2]], '#ece2cc', 0.5); }
  ellipse(c, 18.6, 8.4, 2.2, 1.4, '#6e4a2c');
  line(c, [[19.6, 7.2], [21.6, 3.8], [23, 4.4]], '#e8dcc8', 0.5);
  for (const [x0, y0, x1, y1] of [[5, 11.2], [14, 11.6]].map(([x, y]) => [x, y, x + 1.6, y + 1.6])) line(c, [[x0, y0], [x1, y1]], '#3a2616', 0.7);
}

/** #58: picked over: a ribcage, a skull, scattered bones and a dark patch. */
function carcassBones(c: Ctx) {
  ellipse(c, 12, 10, 10, 2.8, 'rgba(70,20,20,0.3)');
  for (let i = 0; i < 6; i++) { const x = 7 + i * 1.4; c.strokeStyle = '#e6dcc6'; c.lineWidth = 0.55; c.beginPath(); c.arc(x, 9.6, 1.9, Math.PI * 1.1, Math.PI * 1.95); c.stroke(); }
  line(c, [[6, 9.6], [15.4, 9.6]], '#d8ccb2', 0.7); // spine
  ellipse(c, 19, 8.6, 1.9, 1.2, '#e2d8c2'); circle(c, 19.6, 8.4, 0.35, '#3a3026');
  line(c, [[3, 12], [6.4, 11]], '#ddd2bc', 0.6); line(c, [[16, 12.6], [19.6, 12]], '#ddd2bc', 0.6);
  line(c, [[20, 7.4], [22, 4.2]], '#e8dcc8', 0.45);
}

function carcass(c: Ctx) {
  shadow(c, 12, 12, 11, 2.4, 0.3);
  ellipse(c, 11, 9, 8, 3.6, sideLit(c, 3, 19, '#9a6a42', '#4e3220'));
  ellipse(c, 11, 10.8, 6, 1.6, '#d8c6a8');
  ellipse(c, 19, 7.6, 2.4, 1.6, '#7a5232');
  line(c, [[20, 6.4], [22, 3], [23.4, 3.6]], '#e8dcc8', 0.5); line(c, [[21.2, 4.6], [20.6, 2.6]], '#e8dcc8', 0.45);
  for (const x of [6, 9, 13, 15]) line(c, [[x, 11.5], [x + 1.4, 13.2]], '#3a2616', 0.7);
  ellipse(c, 10, 8, 1.1, 0.6, '#7a1a1a');
}

/** #24: a beaver lodge: a low dome of peeled sticks and mud standing out of the water (snow-capped in winter). */
function lodge(c: Ctx, snow: boolean) {
  shadow(c, 14, 15, 13, 2.8, 0.3);
  ellipse(c, 14, 13.4, 13, 3.4, 'rgba(40,58,70,0.35)'); // wet ring at the waterline
  ellipse(c, 14, 10.5, 11.5, 6, sideLit(c, 3, 25, '#7a6248', '#3c2e22', '#5c4836'));
  const r = rnd(24);
  for (let i = 0; i < 26; i++) {
    const a = r() * Math.PI, rr = 3 + r() * 8.5;
    const x = 14 + Math.cos(a) * rr * 1.05 - 0.6, y = 11 - Math.sin(a) * rr * 0.5;
    const ang = (r() - 0.5) * 2.2;
    line(c, [[x - Math.cos(ang) * 2.2, y - Math.sin(ang) * 0.9], [x + Math.cos(ang) * 2.2, y + Math.sin(ang) * 0.9]], r() < 0.3 ? '#d8cbb0' : '#4a3828', 0.55);
  }
  ellipse(c, 14, 14, 11, 1.3, '#5a4632'); // mud at the base
  if (snow) { ellipse(c, 13.6, 7.4, 8.4, 3.2, '#eef3f8'); ellipse(c, 13, 6.8, 5.6, 1.8, '#ffffff'); }
}

/**
 * #13: a quinzhee: a smooth dome of packed snow with a low dark doorway, and (once poked) the air hole
 * near the top, and what the thaw makes of its roof (`sag`). `heap` 0..1 is how much of the mound is up while it's built (no door until it's hollowed).
 */
function quinzhee(c: Ctx, vent: boolean, heap = 1, door = 1, sag = false) {
  const h = (4 + 15.5 * heap) * (sag ? 0.82 : 1), base = 20.5, half = 7 + 7 * heap;
  shadow(c, 15, base, half + 0.5, 3, 0.26);
  c.beginPath(); c.moveTo(15 - half, base);
  // The thaw has let the roof down: a dip in the crown, and it sits lower.
  if (sag) { c.bezierCurveTo(15 - half, base - h * 1.05, 15 - half * 0.45, base - h * 1.12, 15 - 1, base - h * 0.8); c.bezierCurveTo(15 + half * 0.4, base - h * 1.1, 15 + half, base - h * 1.1, 15 + half, base); }
  else c.bezierCurveTo(15 - half, base - h * 1.25, 15 + half, base - h * 1.25, 15 + half, base);
  c.closePath();
  c.fillStyle = sideLit(c, 15 - half, 15 + half, '#f8fbfe', '#aebfd2', '#dfe8f1'); c.fill();
  // Shovel marks and settled snow round the bottom.
  const r = rnd(13);
  for (let k = 0; k < 7 * heap; k++) { const x = 15 - half * 0.7 + r() * half * 1.4, y = base - 2 - r() * h * 0.7; line(c, [[x - 1.6, y], [x + 1.6, y - 0.3]], 'rgba(150,170,195,0.45)', 0.4); }
  ellipse(c, 15, base - 0.4, half + 1, 1.4, 'rgba(225,234,244,0.9)');
  if (door > 0) {
    // The low doorway, dug in from the front, a trench of trodden snow before it.
    const dw = 3.4 * door + 0.6, dh = 5.4 * door + 1;
    ellipse(c, 15, base + 0.2, dw + 1.4, 1.1, 'rgba(120,140,165,0.55)');
    c.beginPath(); c.moveTo(15 - dw, base); c.quadraticCurveTo(15, base - dh * 2, 15 + dw, base); c.closePath(); c.fillStyle = door >= 1 ? '#1a2633' : '#3a4b5e'; c.fill();
    line(c, [[15 - dw, base], [15 - dw * 0.4, base - dh * 0.9], [15 + dw * 0.4, base - dh * 0.9], [15 + dw, base]], 'rgba(255,255,255,0.35)', 0.35);
  }
  if (sag) { // wet, grey and icicled where it has run
    ellipse(c, 14.5, base - h * 0.62, half * 0.5, h * 0.12, 'rgba(120,140,162,0.4)');
    for (const [x, l] of [[11.4, 1.6], [13, 2.4], [16.8, 2], [18.4, 1.3]]) line(c, [[x, base - 5.6], [x, base - 5.6 + l]], 'rgba(214,232,246,0.9)', 0.45);
  }
  if (vent) { ellipse(c, 17.5, base - h * 0.88, 0.9, 0.55, '#33424f'); line(c, [[17.3, base - h * 0.88 - 0.5], [17.9, base - h * 0.88 - 1.6]], 'rgba(230,236,244,0.6)', 0.3); }
}

/** #90: the little carved figure that sits by your fire, a hooded someone no bigger than a thumb. */
function figurine(c: Ctx) {
  shadow(c, 3, 6.6, 2.4, 0.8, 0.3);
  ellipse(c, 3, 5, 1.9, 1.7, sideLit(c, 1, 5, '#e2c58f', '#8a6a3e'));
  circle(c, 3, 2.4, 1.3, sideLit(c, 1.7, 4.3, '#ecd2a0', '#94733f'));
  line(c, [[2.2, 2.6], [3.8, 2.6]], 'rgba(80,56,30,0.7)', 0.3);
}

// ---------------------------------------------------------------- The survivor

export type Facing = 'down' | 'up' | 'side';

/**
 * The survivor in 3 facings and 4 walk frames. `look` (#53) carries their condition: a looser
 * parka and a narrower, hollow-cheeked face as the weight goes, head sunk and arms tucked in
 * the cold, a dark wet parka, head down when spent, white-tipped mitts with frostbite.
 */
function survivor(c: Ctx, dir: Facing, f: number, look: BodyLook = parseBodyKey(PLAIN), radio = false) {
  const W = 16, cx = W / 2, feet = 23;
  const step = f === 1 ? 1 : f === 3 ? -1 : 0;
  const bob = f % 2 === 1 ? 0.5 : 0;
  const t = look.thin, h = look.hunch;
  const sink = 0.65 * h; // the head sinks into the shoulders
  const tuck = 0.75 * h, swing = 1 - 0.35 * h; // arms in, and they swing less
  const down = look.headDown ? 0.7 : 0;
  shadow(c, cx, feet - 0.2, 4.8, 1.6, 0.4);
  const cols = look.wet ? ['#b4402a', '#621a12', '#8e2c1e'] : ['#d9523a', '#8a2a1f', '#b53a2b'];
  const parka = (x0: number, x1: number) => sideLit(c, x0, x1, cols[0], cols[1], cols[2]);
  const sleeve = look.wet ? ['#8a2a1c', '#6a1e14', '#7e2618'] : ['#a03224', '#9c3022', '#8a2a1f'];
  const mitt = (x: number, y: number, dark: string) => {
    circle(c, x, y, 0.95, dark);
    if (look.frost) circle(c, x, y + 0.35, 0.55, '#e8eef2');
  };
  /** Folds in a parka that hangs loose on a thinner body. */
  const folds = (x0: number, x1: number, y0: number, y1: number) => {
    for (let k = 0; k < t * 2; k++) {
      const x = x0 + ((k + 0.5) / (t * 2)) * (x1 - x0);
      line(c, [[x, y0], [x + (k % 2 ? 0.4 : -0.4), y1]], 'rgba(40,10,6,0.35)', 0.3);
    }
  };
  /** Wet: a sheen running down the parka. */
  const sheen = (x: number, y0: number, y1: number) => { if (look.wet) line(c, [[x, y0], [x + 0.2, y1]], 'rgba(255,220,210,0.3)', 0.35); };
  const boot = '#2b2119', pants = look.wet ? '#2a2d38' : '#363a46';
  if (dir === 'side') {
    // Legs swing front and back.
    const back = -step * 1.6, front = step * 1.6;
    rrect(c, cx - 1.4 + back, feet - 6.5, 2.4, 5.6, 1, '#2a2d37');
    rrect(c, cx - 1.6 + back, feet - 1.6, 3.2, 1.6, 0.6, boot);
    rrect(c, cx - 1.2 + front, feet - 6.5, 2.4, 5.6, 1, pants);
    rrect(c, cx - 1.2 + front, feet - 1.6, 3.4, 1.6, 0.6, '#3a2c20');
    // Pack on the back (left), then the body (baggier as you thin, bent when hunched).
    rrect(c, cx - 5.2, 8 + bob + sink * 0.5, 3.6, 7.5, 1.2, sideLit(c, cx - 5.2, cx - 1.6, '#7c8a4a', '#3e4a24'));
    rrect(c, cx - 3, 8.5 + bob + sink * 0.5, 6.4 + t * 0.3, 9.5 - sink * 0.5, 2.2, parka(cx - 3, cx + 3.4));
    rrect(c, cx - 2.8, 16.4 + bob, 6 + t * 0.3, 1.5, 0.7, 'rgba(70,18,12,0.5)'); // hem band
    folds(cx - 1.5, cx + 2.6, 10 + bob, 17.5 + bob);
    sheen(cx + 2.4, 10 + bob, 16 + bob);
    if (!radio) {
      rrect(c, cx - 0.6 + step * 0.8 * swing - tuck * 0.3, 10 + bob + sink * 0.5, 2.2, 6 - sink * 0.4, 1, sleeve[0]); // arm
      mitt(cx + 0.5 + step * 0.9 * swing - tuck * 0.3, 16.2 + bob, '#3a3030');
    }
    // Hood in profile, face to the right (forward and down when spent).
    const hx = cx + 0.2 + down * 0.7, hy = 6 + bob + sink + down * 0.6;
    circle(c, hx, hy, 3.6, parka(hx - 3.6, hx + 3.6));
    ellipse(c, hx + 1.8, hy + 0.3, 1.7 - t * 0.15, 2.6, '#e8dcc4');
    ellipse(c, hx + 2.1, hy + 0.5, 1.1 - t * 0.18, 1.9 - t * 0.1, '#e3b08a');
    if (t) ellipse(c, hx + 1.9, hy + 1.2, 0.45, 0.5, `rgba(110,60,40,${0.18 * t})`);
    if (down) line(c, [[hx + 2.3, hy + 0.1], [hx + 2.9, hy + 0.25]], '#2a2020', 0.3);
    else circle(c, hx + 2.6, hy, 0.32, '#2a2020');
    // #72: the radio up to your face for a check-in.
    if (radio) {
      line(c, [[cx + 0.3, 10.6 + bob], [cx + 2.8, 7.9 + bob]], sleeve[0], 2.1);
      radioSet(c, cx + 2.4, 3.7 + bob);
      mitt(cx + 3, 7.6 + bob, '#3a3030');
    }
    return;
  }
  // Legs, stepping.
  rrect(c, cx - 2.9, feet - 6.6 + Math.max(0, -step) * 0.8, 2.6, 5.8 - Math.max(0, -step) * 0.8, 1, pants);
  rrect(c, cx + 0.3, feet - 6.6 + Math.max(0, step) * 0.8, 2.6, 5.8 - Math.max(0, step) * 0.8, 1, pants);
  rrect(c, cx - 3.1, feet - 1.7 - Math.max(0, -step) * 0.6, 3, 1.7, 0.6, boot);
  rrect(c, cx + 0.1, feet - 1.7 - Math.max(0, step) * 0.6, 3, 1.7, 0.6, boot);
  // Felt-lined pac boots: a pale cuff and a rubber sole.
  for (const [bx, up] of [[cx - 3.1, Math.max(0, -step) * 0.6], [cx + 0.1, Math.max(0, step) * 0.6]] as [number, number][]) {
    line(c, [[bx + 0.3, feet - 1.75 - up], [bx + 2.7, feet - 1.75 - up]], '#cdbb98', 0.45);
    line(c, [[bx + 0.2, feet - 0.15 - up], [bx + 2.8, feet - 0.15 - up]], '#141010', 0.4);
  }
  // A thinner body under the same parka: it hangs wider at the hem.
  const bodyX = cx - 4.2 - t * 0.2, bodyW = 8.4 + t * 0.4;
  if (dir === 'up') {
    rrect(c, bodyX, 8.5 + bob + sink * 0.5, bodyW, 9.5 - sink * 0.5, 2.4, parka(bodyX, bodyX + bodyW));
    folds(cx - 3, cx + 3, 10 + bob, 17.6 + bob);
    // Arms swinging (tucked in when cold).
    rrect(c, cx - 5.4 + tuck, 10 + bob - step * 0.5 * swing, 1.9, 6, 0.9, sleeve[1]);
    if (!radio) rrect(c, cx + 3.5 - tuck, 10 + bob + step * 0.5 * swing, 1.9, 6, 0.9, sleeve[2]);
    // The big pack, with a rolled bag on top.
    rrect(c, cx - 3.6, 8 + bob + sink * 0.5, 7.2, 8.2, 1.6, sideLit(c, cx - 3.6, cx + 3.6, '#8a9a55', '#3e4a24', '#64733a'));
    rrect(c, cx - 3.2, 6.6 + bob + sink * 0.5, 6.4, 2.4, 1.2, sideLit(c, cx - 3.2, cx + 3.2, '#4a6a8a', '#22384e'));
    line(c, [[cx - 2.6, 12.5 + bob], [cx + 2.6, 12.5 + bob]], 'rgba(0,0,0,0.3)', 0.4);
    const hy = 5.4 + bob + sink + down * 0.8;
    circle(c, cx, hy, 3.7, parka(cx - 3.7, cx + 3.7));
    c.beginPath(); c.arc(cx, hy, 3.7, Math.PI * 1.05, Math.PI * 1.95); c.strokeStyle = 'rgba(255,190,170,0.25)'; c.lineWidth = 0.6; c.stroke();
    if (radio) {
      line(c, [[cx + 4.4, 10.4 + bob], [cx + 3.9, 7.4 + bob]], sleeve[2], 1.9);
      radioSet(c, cx + 3.3, 3.9 + bob);
      mitt(cx + 3.9, 7.2 + bob, '#2a2222');
    }
    return;
  }
  // Facing the camera: straps, parka, arms, hood with a fur ruff.
  rrect(c, bodyX, 8.5 + bob + sink * 0.5, bodyW, 9.5 - sink * 0.5, 2.4, parka(bodyX, bodyX + bodyW));
  line(c, [[cx, 9 + bob], [cx, 17.6 + bob]], 'rgba(60,20,14,0.6)', 0.35); // zip
  // Owner, Dec 17 (player upgrade): a darker hem band, a chest pocket and toggles.
  rrect(c, bodyX + 0.2, 16.4 + bob, bodyW - 0.4, 1.5, 0.7, 'rgba(70,18,12,0.5)');
  rrect(c, cx + 0.9, 11 + bob + sink * 0.5, 2.4, 1.7, 0.4, 'rgba(110,28,18,0.55)');
  line(c, [[cx + 1, 11.1 + bob + sink * 0.5], [cx + 3.2, 11.1 + bob + sink * 0.5]], 'rgba(255,200,180,0.35)', 0.25);
  for (const y of [11.5, 13.5, 15.5]) circle(c, cx - 0.7, y + bob, 0.28, '#e8dcc4');
  folds(cx - 3.4, cx + 3.4, 11 + bob, 17.6 + bob);
  sheen(cx - 3, 10 + bob, 16.5 + bob);
  line(c, [[cx - 2.6, 9 + bob + sink * 0.5], [cx - 2.2, 15 + bob]], '#5a6630', 0.8); line(c, [[cx + 2.6, 9 + bob + sink * 0.5], [cx + 2.2, 15 + bob]], '#4a5428', 0.8);
  const ay = 10 + bob + sink * 0.5;
  rrect(c, cx - 5.5 + tuck, ay + step * 0.5 * swing, 1.9, 6, 0.9, cols[2]);
  if (!radio) rrect(c, cx + 3.6 - tuck, ay - step * 0.5 * swing, 1.9, 6, 0.9, sleeve[2]);
  // Cold: hands pulled in together in front.
  if (radio) mitt(cx - 4.6 + tuck, 16.2 + bob + step * 0.5 * swing, '#3a3030');
  else if (h === 2) { mitt(cx - 1.2, 14.6 + bob, '#3a3030'); mitt(cx + 1.2, 14.6 + bob, '#2a2222'); }
  else { mitt(cx - 4.6 + tuck, 16.2 + bob + step * 0.5 * swing, '#3a3030'); mitt(cx + 4.6 - tuck, 16.2 + bob - step * 0.5 * swing, '#2a2222'); }
  const hy = 5.6 + bob + sink + down * 0.5;
  circle(c, cx, hy, 3.8, parka(cx - 3.8, cx + 3.8));
  circle(c, cx, hy + 0.4, 2.9, '#e8dcc4'); // fur ruff
  for (let k = 0; k < 16; k++) { // ...with guard hairs round its rim
    const a = (k / 16) * Math.PI * 2, r0 = 2.5, r1 = 3.25 + (k % 3) * 0.12;
    line(c, [[cx + Math.cos(a) * r0, hy + 0.4 + Math.sin(a) * r0], [cx + Math.cos(a + 0.12) * r1, hy + 0.4 + Math.sin(a + 0.12) * r1]], k % 2 ? '#f7efe0' : '#b9a688', 0.32);
  }
  const fy = hy + 0.6 + down * 0.5;
  ellipse(c, cx, fy, 2.1 - t * 0.25, 2.3 - down * 0.4, radial(c, cx, fy, 2.3, t === 2 ? '#e6b896' : '#f0c29c', t === 2 ? '#b07a5a' : '#c98a64'));
  if (t) for (const sx of [-1, 1]) ellipse(c, cx + sx * (1.25 - t * 0.1), fy + 0.7, 0.42, 0.6, `rgba(110,60,40,${0.16 * t})`); // hollow cheeks
  if (down) { line(c, [[cx - 1.1, fy + 0.1], [cx - 0.5, fy + 0.15]], '#2a2020', 0.3); line(c, [[cx + 0.5, fy + 0.15], [cx + 1.1, fy + 0.1]], '#2a2020', 0.3); }
  else { circle(c, cx - 0.8, fy - 0.2, 0.3, '#2a2020'); circle(c, cx + 0.8, fy - 0.2, 0.3, '#2a2020'); }
  line(c, [[cx - 0.5, fy + 1.2], [cx + 0.5, fy + 1.2]], 'rgba(120,60,40,0.6)', 0.3);
  if (radio) {
    line(c, [[cx + 4.5, 10.4 + bob], [cx + 3.7, 7.2 + bob]], sleeve[2], 1.9);
    radioSet(c, cx + 2.9, 2.9 + bob);
    mitt(cx + 3.6, 7 + bob, '#2a2222');
  }
}

/** #72: a handheld radio, its top-left corner at x, y: a dark case, a stubby antenna, a grille and a light. */
function radioSet(c: Ctx, x: number, y: number) {
  line(c, [[x + 0.45, y + 0.2], [x + 0.6, y - 2.1]], '#16181a', 0.4);
  rrect(c, x, y, 1.6, 3.8, 0.4, sideLit(c, x, x + 1.6, '#4a5058', '#1a1d20'));
  for (let k = 0; k < 3; k++) line(c, [[x + 0.35, y + 1.6 + k * 0.55], [x + 1.25, y + 1.6 + k * 0.55]], 'rgba(0,0,0,0.6)', 0.18);
  circle(c, x + 1.15, y + 0.55, 0.22, '#7a2a20');
}
/** Where the radio's light is in the radio pose: world px from the figure's feet, facing right. */
export const RADIO_LED: Record<Facing, [number, number]> = {
  side: [2.4 + 1.15, -(24 - 3.7 - 0.55)], up: [3.3 + 1.15, -(24 - 3.9 - 0.55)], down: [2.9 + 1.15, -(24 - 2.9 - 0.55)],
};

/**
 * #66: the survivor at work, side on, facing right (flip for left). 4 frames per pose, on a
 * wider, taller canvas (32 x 28) with the feet in the same place as the walking figure.
 */
function posed(c: Ctx, pose: Pose, f: number, look: BodyLook) {
  c.translate(8, 4); // the walking figure's coordinates, centred on the wider canvas
  const cx = 8, feet = 23;
  const cols = look.wet ? ['#b4402a', '#621a12', '#8e2c1e'] : ['#d9523a', '#8a2a1f', '#b53a2b'];
  const parka = (x0: number, x1: number) => sideLit(c, x0, x1, cols[0], cols[1], cols[2]);
  const sleeve = look.wet ? '#8a2a1c' : '#a03224';
  const boot = '#2b2119', pants = look.wet ? '#2a2d38' : '#363a46';
  const kneel = pose === 'kneel';
  shadow(c, cx + 1, feet - 0.2, 5.4, 1.6, 0.4);
  // Legs: kneeling on one knee, or standing braced.
  if (kneel) {
    rrect(c, cx - 3.4, feet - 3, 4.8, 2.3, 1, '#2a2d37'); rrect(c, cx - 4.6, feet - 1.6, 2.6, 1.6, 0.6, boot);
    rrect(c, cx + 0.8, feet - 5.6, 2.4, 5, 1, pants); rrect(c, cx + 0.6, feet - 1.6, 3.4, 1.6, 0.6, '#3a2c20');
  } else {
    rrect(c, cx - 2.4, feet - 6.5, 2.4, 5.6, 1, '#2a2d37'); rrect(c, cx - 2.6, feet - 1.6, 3.2, 1.6, 0.6, boot);
    rrect(c, cx + 0.6, feet - 6.5, 2.4, 5.6, 1, pants); rrect(c, cx + 0.6, feet - 1.6, 3.4, 1.6, 0.6, '#3a2c20');
  }
  // How far the upper body bends forward (radians, about the hip), and drops when kneeling.
  const lean = { chop: [-0.08, 0, 0.18, 0.22], saw: [0.12, 0.16, 0.2, 0.16], chip: [-0.05, 0.05, 0.35, 0.4], cast: [-0.05, 0.1, 0.06, 0.08], kneel: [0.3, 0.32, 0.4, 0.34], bend: [0.6, 0.7, 0.8, 0.7], lash: [0.08, 0.1, 0.12, 0.1] }[pose][f];
  const drop = kneel ? 3.2 : 0;
  // Arm angle: 0 hangs down, -pi/2 points forward, +/-pi straight up (behind the head when > 0).
  const arm = { chop: [2.75, -2.7, -1.25, -0.95], saw: [-1.25, -1.4, -1.6, -1.4], chip: [2.8, -2.8, -0.55, -0.4], cast: [2.4, -1.9, -1.5, -1.62], kneel: [-0.95, -0.75, -0.5, -0.72], bend: [-0.25, -0.05, -0.35, -0.12], lash: [-1.05, -1.25, -0.9, -1.15] }[pose][f];
  const reach = pose === 'saw' ? [0, 0.5, 1, 0.5][f] : 0;
  c.save();
  c.translate(cx, 17 + drop); c.rotate(lean); c.translate(-cx, -17);
  // Pack, body, the far arm, the hood.
  rrect(c, cx - 5.2, 8, 3.6, 7.5, 1.2, sideLit(c, cx - 5.2, cx - 1.6, '#7c8a4a', '#3e4a24'));
  rrect(c, cx - 3, 8.5, 6.4, 9.5, 2.2, parka(cx - 3, cx + 3.4));
  if (look.wet) line(c, [[cx + 2.4, 10], [cx + 2.6, 16]], 'rgba(255,220,210,0.3)', 0.35);
  circle(c, cx + 0.2, 6, 3.6, parka(cx - 3.4, cx + 3.8));
  ellipse(c, cx + 2, 6.3, 1.7, 2.6, '#e8dcc4');
  ellipse(c, cx + 2.3, 6.5, 1.1, 1.9, '#e3b08a');
  circle(c, cx + 2.8, 6.2, 0.32, '#2a2020');
  // The near arm, and whatever is in the hand.
  c.translate(cx + 0.4 + reach, 10.4);
  c.rotate(arm);
  rrect(c, -1.1, -0.4, 2.2, 6.2, 1, sleeve);
  c.translate(0, 6.1);
  circle(c, 0, 0, 1, '#3a3030');
  if (look.frost) circle(c, 0, 0.35, 0.55, '#e8eef2');
  if (pose === 'chop' || pose === 'chip') {
    // Axe: the handle runs on from the hand, the head at the end.
    line(c, [[0, -1.2], [0, 5.2]], '#8a6440', 0.75);
    poly(c, [[-0.6, 4], [2.6, 3.6], [3.1, 5.6], [-0.6, 5.6]], sideLit(c, -0.6, 3.1, '#9aa2a8', '#4a5056'));
    line(c, [[2.7, 3.6], [3.1, 5.6]], '#e8eef2', 0.35);
  } else if (pose === 'saw') {
    // Bow saw held out level: the frame and the toothed blade.
    c.rotate(-arm);
    line(c, [[0, 0], [7, 0]], '#c8ced2', 0.45);
    for (let k = 0; k < 7; k++) line(c, [[k + 0.3, 0.2], [k + 0.7, 0.7]], '#8a9096', 0.25);
    line(c, [[0, 0], [1.2, -2.6], [5.8, -2.6], [7, 0]], '#c24a2a', 0.5);
  } else if (pose === 'cast') {
    // A rod, and once it's out, the line down to the water.
    line(c, [[0, -1], [0, 9]], '#6a4a2e', 0.4);
    if (f > 0) { c.rotate(-arm); const tip = { x: -Math.sin(arm) * 9, y: Math.cos(arm) * 9 }; line(c, [[tip.x, tip.y], [tip.x + 1.5, 13 - (f === 2 ? 0.6 : 0)]], 'rgba(170,176,180,0.8)', 0.2); }
  } else if (pose === 'kneel' && f < 2) {
    // A stick or log on its way to the fire.
    c.rotate(-arm - 1.2);
    rrect(c, -0.5, -0.8, 5, 1.6, 0.6, sideLit(c, -0.5, 4.5, '#8a6440', '#4a3322'));
  } else if (pose === 'lash') {
    // Cord pulled between the hands round a pole.
    line(c, [[0, 0], [2.5, -1.5 + (f % 2) * 0.8]], '#c8b48a', 0.3);
  }
  c.restore();
  if (pose === 'lash') {
    // The pole being lashed, standing in front.
    rrect(c, cx + 6, 6, 1.2, feet - 6, 0.5, sideLit(c, cx + 6, cx + 7.2, '#8a6440', '#4a3322'));
  }
}

/** A work pose texture for a look (#66), made the first time it's needed. */
export function poseTexture(scene: Phaser.Scene, pose: Pose, frame: number, key: string): string {
  const name = `pose_${pose}${frame}_${key}`;
  if (!scene.textures.exists(name)) makeOutlined(scene, name, 32, 28, (c) => posed(c, pose, frame, parseBodyKey(key)));
  return name;
}

/**
 * #66: a felled tree going over, drawn from its own texture rotated round the base (in the
 * canvas, not the sprite). Wide canvas with the base `w / 2` in from the left; k of 4 steps.
 */
/** #66: how far over (radians) a falling tree is drawn at each step of its fall. */
export const FALL_ANGLES = [0.12, 0.45, 0.95, 1.5];
export function fallTexture(scene: Phaser.Scene, key: string, k: number): { name: string; originX: number } | null {
  if (!scene.textures.exists(key)) return null;
  const src = scene.textures.get(key).getSourceImage() as HTMLCanvasElement;
  const w = src.width, h = src.height;
  const name = `fall_${key}_${k}`;
  if (!scene.textures.exists(name)) {
    const t = scene.textures.createCanvas(name, w + h, h)!;
    const c = t.getContext();
    c.translate(w / 2, h);
    c.rotate(FALL_ANGLES[k - 1]);
    c.drawImage(src, -w / 2, -h);
    t.refresh();
  }
  return { name, originX: w / 2 / (w + h) };
}

/** A survivor texture for a look (#53), made the first time it's needed. */
export function survTexture(scene: Phaser.Scene, dir: Facing, frame: number, key: string): string {
  const name = survKey(dir, frame, key);
  if (!scene.textures.exists(name)) makeOutlined(scene, name, 16, 24, (c) => survivor(c, dir, frame, parseBodyKey(key)));
  return name;
}
/** #72: the survivor with the radio up to their face, made the first time it's needed. */
export function radioTexture(scene: Phaser.Scene, dir: Facing, key: string): string {
  const name = `survr_${dir}_${key}`;
  if (!scene.textures.exists(name)) makeOutlined(scene, name, 16, 24, (c) => survivor(c, dir, 0, parseBodyKey(key), true));
  return name;
}

// ---------------------------------------------------------------- Registry

export function makeSprites(scene: Phaser.Scene) {
  for (let v = 0; v < TREE_VARIANTS; v++) {
    make(scene, `spruce${v}`, 24, 40, (c) => spruce(c, v, false));
    make(scene, `spruce_snow${v}`, 24, 40, (c) => spruce(c, v, true));
    make(scene, `spruce_bitten${v}`, 24, 40, (c) => spruce(c, v, false, false, true));
    make(scene, `spruce_bitten_snow${v}`, 24, 40, (c) => spruce(c, v, true, false, true));
    make(scene, `spruce_flag${v}`, 24, 40, (c) => spruce(c, v, false, true));
    make(scene, `spruce_flag_snow${v}`, 24, 40, (c) => spruce(c, v, true, true));
    make(scene, `birch_autumn${v}`, 22, 36, (c) => birch(c, v, 'autumn'));
    make(scene, `birch_bare${v}`, 22, 36, (c) => birch(c, v, 'bare'));
    make(scene, `birch_thin${v}`, 22, 36, (c) => birch(c, v, 'thin'));
    make(scene, `birch_snow${v}`, 22, 36, (c) => birch(c, v, 'snow'));
  }
  make(scene, 'snag', 16, 34, snag);
  make(scene, 'stump', 18, 14, (c) => stump(c, false));
  make(scene, 'stump_snow', 18, 14, (c) => stump(c, true));
  make(scene, 'deadfall', 24, 14, deadfall);
  make(scene, 'bush_autumn', 19, 16, (c) => bush(c, 'autumn'));
  make(scene, 'bush_berries', 19, 16, (c) => bush(c, 'berries'));
  make(scene, 'bush_bare', 19, 16, (c) => bush(c, 'bare'));
  make(scene, 'mushroom', 14, 12, mushrooms);
  make(scene, 'rocks', 22, 17, (c) => rocks(c, false));
  make(scene, 'rocks_snow', 22, 17, (c) => rocks(c, true));
  make(scene, 'cattail', 16, 19, (c) => cattails(c, false));
  make(scene, 'cattail_dead', 16, 19, (c) => cattails(c, true));

  // #54: four flame sizes by fuel left (fire{tier}_{frame}), and coals cooling in four steps.
  // Taller canvas, ring 6 px lower, so a big fire's flames have room.
  for (let t = 0; t < FIRE_TIERS; t++) for (let f = 0; f < FLAME_FRAMES; f++) make(scene, `fire${t}_${f}`, 20, 24, (c) => campfire(c, 'burn', f, FIRE_SIZE[t as FireTier], 20));
  for (let k = 1; k <= 4; k++) make(scene, `coals${k}`, 20, 24, (c) => campfire(c, 'coals', 0, 1, 20, [3, 6, 10, 14][k - 1]));
  make(scene, 'campfire_out', 20, 18, (c) => campfire(c, 'out'));
  make(scene, 'leanto', 30, 24, leanto);
  make(scene, 'quinzhee', 30, 22, (c) => quinzhee(c, false));
  make(scene, 'quinzhee_vent', 30, 22, (c) => quinzhee(c, true));
  make(scene, 'quinzhee_sag', 30, 22, (c) => quinzhee(c, false, 1, 1, true));
  make(scene, 'quinzhee_vent_sag', 30, 22, (c) => quinzhee(c, true, 1, 1, true));
  make(scene, 'figurine', 6, 8, figurine);
  make(scene, 'fishbones', 8, 4, fishbones);
  make(scene, 'hide_deer', 20, 22, (c) => hideFrame(c, false));
  make(scene, 'hide_moose', 20, 22, (c) => hideFrame(c, true));
  make(scene, 'cache', 18, 28, cache);
  make(scene, 'cairn', 14, 19, (c) => cairn(c, false));
  make(scene, 'cairn_snow', 14, 19, (c) => cairn(c, true));
  make(scene, 'snare', 14, 16, (c) => snare(c));
  make(scene, 'snare_bait', 14, 16, (c) => snare(c, 'bait'));
  make(scene, 'snare_lost', 14, 16, (c) => snare(c, 'lost'));
  make(scene, 'snare_cord', 14, 16, (c) => snare(c, 'set', true));
  make(scene, 'snare_cord_bait', 14, 16, (c) => snare(c, 'bait', true));
  make(scene, 'snare_cord_lost', 14, 16, (c) => snare(c, 'lost', true));
  make(scene, 'toboggan', 9, 23, (c) => tobogganFlat(c, false));
  make(scene, 'toboggan_load', 9, 23, (c) => tobogganFlat(c, true));
  make(scene, 'toboggan_up', 12, 27, tobogganUp);
  make(scene, 'wade_hole', 16, 8, wadeHole);
  make(scene, 'wade_lip', 16, 8, wadeLip);
  make(scene, 'furrow', 9, 12, furrow);
  make(scene, 'fleck', 2, 2, (c) => { ellipse(c, 1.1, 1.2, 0.75, 0.7, 'rgba(110,132,168,0.7)'); ellipse(c, 1, 0.95, 0.72, 0.62, '#ffffff'); });
  make(scene, 'gillnet', 20, 10, (c) => gillnet(c));
  make(scene, 'gillnet_foul1', 20, 10, (c) => gillnet(c, 1));
  make(scene, 'gillnet_foul2', 20, 10, (c) => gillnet(c, 2));
  make(scene, 'gillnet_ice', 20, 10, (c) => gillnet(c, 0, true));
  make(scene, 'frame', 18, 18, frame);
  make(scene, 'tipup', 14, 16, (c) => tipup(c, false));
  make(scene, 'tipup_flag', 14, 16, (c) => tipup(c, true));
  make(scene, 'icehole', 16, 12, icehole);
  make(scene, 'carcass', 24, 14, carcass);
  make(scene, 'lodge', 28, 18, (c) => lodge(c, false));
  make(scene, 'lodge_snow', 28, 18, (c) => lodge(c, true));
  make(scene, 'carcass_1', 24, 14, carcassHalf);
  make(scene, 'carcass_2', 24, 14, carcassBones);

  for (const dir of ['down', 'up', 'side'] as Facing[]) for (let f = 0; f < WALK_FRAMES; f++) makeOutlined(scene, `surv_${dir}${f}`, 16, 24, (c) => survivor(c, dir, f));

  // Soft light and smoke.
  make(scene, 'glow', 16, 16, (c) => {
    const g = c.createRadialGradient(8, 8, 0, 8, 8, 8);
    g.addColorStop(0, 'rgba(255,170,80,0.6)'); g.addColorStop(0.5, 'rgba(255,140,60,0.22)'); g.addColorStop(1, 'rgba(255,120,50,0)');
    c.fillStyle = g; c.fillRect(0, 0, 16, 16);
  });
  make(scene, 'puff', 8, 8, (c) => {
    const g = c.createRadialGradient(4, 4, 0, 4, 4, 4);
    g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.6, 'rgba(255,255,255,0.4)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 8, 8);
  });
  // #72 the radio's light and the static off it.
  make(scene, 'led', 2, 2, (c) => {
    const g = c.createRadialGradient(1, 1, 0, 1, 1, 1);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,0.8)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 2, 2);
  });
  make(scene, 'static', 1, 1, (c) => { c.fillStyle = 'rgba(235,240,245,0.95)'; c.fillRect(0.2, 0.2, 0.6, 0.6); });
  // #67 a breath in the cold: a white core with a faint cool rim, so it reads against snow as well as a parka.
  make(scene, 'breath', 8, 8, (c) => {
    const g = c.createRadialGradient(4, 4, 0, 4, 4, 4);
    g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.45, 'rgba(236,242,250,0.72)');
    g.addColorStop(0.75, 'rgba(140,158,186,0.45)'); g.addColorStop(1, 'rgba(140,158,186,0)');
    c.fillStyle = g; c.fillRect(0, 0, 8, 8);
  });
  make(scene, 'spark', 2, 2, (c) => { circle(c, 1, 1, 0.6, '#ffd070'); });
  // #94 a drift in the lee of a shelter (wind from the east): its broad, steep end against the
  // wall on the right, a long smooth back tapering off west, seen from above.
  make(scene, 'snowdrift', 30, 16, (c) => {
    const g = c.createLinearGradient(0, 0, 30, 0);
    g.addColorStop(0, 'rgba(240,245,252,0)'); g.addColorStop(0.35, 'rgba(242,247,253,0.75)'); g.addColorStop(0.82, 'rgba(248,251,255,0.95)'); g.addColorStop(1, 'rgba(206,218,238,0.95)');
    ellipse(c, 16, 11.2, 13.4, 3.6, 'rgba(146,166,204,0.38)'); // its shadow on the snow below it
    c.beginPath();
    c.moveTo(1, 8.5);
    c.bezierCurveTo(8, 3.2, 20, 0.8, 28.6, 2.2);
    c.bezierCurveTo(30, 6, 30, 10, 28.6, 13.8);
    c.bezierCurveTo(20, 15.4, 8, 13.4, 1, 8.5);
    c.fillStyle = g; c.fill();
    // The shadowed face along the wall, and a soft crest line down its back.
    ellipse(c, 27.6, 8, 1.6, 5.4, 'rgba(176,192,220,0.55)');
    c.beginPath(); c.moveTo(4, 8.4); c.bezierCurveTo(12, 7.2, 20, 7, 26.5, 7.6);
    c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 0.7; c.stroke();
  });
  make(scene, 'drip', 2, 3, (c) => { ellipse(c, 1, 1.6, 0.45, 0.75, 'rgba(170,200,235,0.9)'); });
  // A rain puddle on damp ground (#47): dark water with a sky sheen and a muddy rim.
  make(scene, 'puddle', 14, 8, (c) => {
    ellipse(c, 7, 4, 6.4, 3.3, 'rgba(58,46,30,0.5)');
    ellipse(c, 7, 4, 5.6, 2.7, sideLit(c, 1.4, 12.6, '#6f8494', '#2e3e4a', '#4a5e6c'));
    ellipse(c, 5.2, 3.2, 2.4, 0.7, 'rgba(220,232,240,0.35)', -0.15);
  });
  // #63 Living water: foam at the waterline, a cat's-paw of wind ripples, the splash of a rise.
  make(scene, 'foam', 16, 4, (c) => {
    c.lineCap = 'round';
    for (const [w, a, y] of [[1.4, 0.35, 2.2], [0.7, 0.7, 1.9]] as const) {
      c.strokeStyle = `rgba(236,244,246,${a})`; c.lineWidth = w;
      c.beginPath(); c.moveTo(1, y + 0.6); c.quadraticCurveTo(5, y - 0.9, 8, y); c.quadraticCurveTo(11.5, y + 0.9, 15, y - 0.2); c.stroke();
    }
  });
  make(scene, 'catspaw', 18, 7, (c) => {
    const r = rnd(77);
    for (let k = 0; k < 9; k++) {
      const x = 1 + r() * 11, y = 1 + r() * 5, len = 3 + r() * 4;
      c.strokeStyle = `rgba(222,236,242,${0.45 + r() * 0.4})`; c.lineWidth = 0.6;
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + len / 2, y - 0.5, x + len, y); c.stroke();
    }
  });
  make(scene, 'splash', 6, 5, (c) => {
    for (const [x, y, r] of [[3, 3.4, 0.7], [1.6, 2.2, 0.45], [4.5, 2, 0.45], [2.4, 1, 0.35], [3.8, 0.8, 0.35]] as const) circle(c, x, y, r, 'rgba(240,248,250,0.9)');
  });
  // A boot print pressed into snow (#60): sole and heel, darker at the bottom of the dent.
  make(scene, 'print', 3, 5, (c) => {
    ellipse(c, 1.5, 1.5, 1.2, 1.25, 'rgba(84,104,138,0.55)'); ellipse(c, 1.5, 3.75, 0.95, 0.9, 'rgba(84,104,138,0.55)');
    ellipse(c, 1.7, 1.65, 0.75, 0.8, 'rgba(60,78,108,0.35)'); ellipse(c, 1.65, 3.85, 0.6, 0.55, 'rgba(60,78,108,0.35)');
  });
}
