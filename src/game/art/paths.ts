/**
 * Paints the paths of paths.ts on a piece of ground (canvas, no files): a trench of flattened snow, thrown up along its edges, its
 * walls in shade and its floor catching the light. Each band is laid down whole before it's blended in, so nothing shows where one
 * stretch of path runs into the next.
 */
import { hash2 } from '../../sim/rng';
import type { P, Piece, Web } from '../paths';

type C = CanvasRenderingContext2D;
/** How wide (world px), what colour, how strong: the broken rim, the walls from the edge in, the floor. */
type Band = [number, string, number];
const OWN: Band[] = [[13.6, '#f8fbfe', 0.5], [11.2, '#8fa2bd', 0.26], [9.8, '#8297b4', 0.3], [7, '#a9b8cc', 0.5], [3.2, '#e2eaf3', 0.45]];
const YARD: Band[] = [[19.5, '#f8fbfe', 0.55], [16.6, '#8ea1bc', 0.24], [15, '#7b90af', 0.3], [11.6, '#97a9c1', 0.52], [6, '#b5c3d5', 0.35]];
const RUN: Band[] = [[5.6, '#ffffff', 0.42], [4, '#8c9fba', 0.32], [2.7, '#6d83a4', 0.36]];

/** `x`, `y`: the corner of the piece (world px); `k`: texels to a world px; `spare`: a canvas as big, to lay each band on. */
export function paintPiece(c: C, spare: C, q: Piece, x: number, y: number, size: number, k: number) {
  const at = (t: C) => t.setTransform(k, 0, 0, k, -x * k, -y * k);
  const lay = (trace: (t: C) => void, bands: readonly Band[]) => {
    for (const [w, color, a] of bands) {
      spare.setTransform(1, 0, 0, 1, 0, 0); spare.clearRect(0, 0, size, size); at(spare);
      spare.lineWidth = w; spare.lineCap = spare.lineJoin = 'round'; spare.strokeStyle = spare.fillStyle = color; trace(spare);
      c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = a; c.drawImage(spare.canvas, 0, 0);
    }
    c.globalAlpha = 1; at(c);
  };
  const net = (n: Web) => (t: C) => {
    t.beginPath(); for (const [p, q2] of n.lines) { t.moveTo(...p); t.lineTo(...q2); } t.stroke();
    t.beginPath(); for (const s of n.patches) { t.moveTo(...s[0]); for (const p of s.slice(1)) t.lineTo(...p); t.closePath(); } t.fill();
    for (const [dx, dy] of n.dots) { t.beginPath(); t.arc(dx, dy, t.lineWidth / 2, 0, Math.PI * 2); t.fill(); }
  };
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, size, size);
  if (q.runs.length) lay((t) => { t.beginPath(); for (const l of q.runs) { t.moveTo(...l[0]); for (let i = 1; i < l.length - 1; i++) t.quadraticCurveTo(...l[i], (l[i][0] + l[i + 1][0]) / 2, (l[i][1] + l[i + 1][1]) / 2); t.lineTo(...l[l.length - 1]); } t.stroke(); }, RUN);
  if (q.yard) { lay(net(q.yard), YARD); q.yard.tiles.forEach((p) => churn(c, p)); q.beds.forEach((b) => bed(c, b)); }
  if (q.own) { lay(net(q.own), OWN); q.own.tiles.forEach((p) => crumbs(c, p, 3, 5.4)); }
}
const dab = (c: C, x: number, y: number, w: number, h: number, color: string, turn = 0) => { c.fillStyle = color; c.beginPath(); c.ellipse(x, y, w, h, turn, 0, Math.PI * 2); c.fill(); };
/** Lumps of snow broken off the edges. */
function crumbs(c: C, [x, y]: P, n: number, out: number) {
  for (let i = 0; i < n; i++) {
    const h = hash2(Math.round(x * 13) * 4096 + Math.round(y * 13), 40 + i), a = ((h & 1023) / 1023) * Math.PI * 2, r = out * (0.75 + ((h >> 10) & 7) / 14), s = 0.5 + ((h >> 14) & 7) / 14, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
    dab(c, px + 0.25, py + 0.45, s * 1.1, s * 0.7, 'rgba(110,130,164,0.4)'); dab(c, px, py, s, s * 0.65, 'rgba(255,255,255,0.8)');
  }
}
/** Trodden up by their feet, with droppings here and there and bits of bark they've dropped. */
function churn(c: C, [x, y]: P) {
  crumbs(c, [x, y], 5, 8.4);
  for (let i = 0; i < 9; i++) {
    const h = hash2(Math.round(x * 11) * 4096 + Math.round(y * 11), 70 + i), px = x + ((h & 255) / 255 - 0.5) * 13, py = y + (((h >> 8) & 255) / 255 - 0.5) * 13, turn = ((h >> 16) & 63) / 10;
    if (i < 6) dab(c, px, py, 0.8 + ((h >> 22) & 3) / 4, 0.55, i % 3 ? 'rgba(92,114,150,0.32)' : 'rgba(246,250,254,0.55)', turn);
    else if (i === 6 && h % 7 === 0) for (let j = 0; j < 7; j++) dab(c, px + ((h >> j) & 3) * 0.9, py + ((h >> (j + 6)) & 3) * 0.7, 0.62, 0.42, j % 3 ? '#4a3725' : '#37281a', turn + j);
    else if (h % 5 === 0) dab(c, px, py, 1.3, 0.28, 'rgba(98,72,48,0.75)', turn);
  }
}
/** Where one of them has lain: a hollow melted down and frozen again, glazed and grey, with its hairs in the ice. */
function bed(c: C, b: { x: number; y: number; a: number }) {
  c.save(); c.translate(b.x, b.y); c.rotate(b.a);
  dab(c, 0, 0, 14.4, 9.8, 'rgba(249,252,254,0.75)'); dab(c, 0, 0, 12.6, 8.2, 'rgba(118,139,170,0.55)'); dab(c, 0, 0, 11.4, 7.2, 'rgba(104,126,160,0.5)');
  dab(c, 0.5, 0.7, 9.8, 6, 'rgba(158,175,198,0.85)'); dab(c, -1.4, 1.2, 6.4, 3.4, 'rgba(178,194,214,0.7)');
  c.lineCap = 'round';
  for (let i = 0; i < 14; i++) { const h = hash2(Math.round(b.x) * 4096 + Math.round(b.y), 90 + i), x = ((h & 255) / 255 - 0.5) * 16, y = (((h >> 8) & 255) / 255 - 0.5) * 8, t = ((h >> 16) & 63) / 10; c.strokeStyle = 'rgba(58,42,30,0.65)'; c.lineWidth = 0.28; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(t) * 1.8, y + Math.sin(t) * 1.8); c.stroke(); }
  c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 0.6; c.beginPath(); c.ellipse(0, 0, 10.6, 6.6, 0, 0.5, 1.5); c.stroke();
  c.restore();
}
