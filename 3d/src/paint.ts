/** The textures, all painted in code when the game starts: bark, boughs, leaves, ground grain, prints, puffs. */
import * as THREE from 'three';
import { rand } from './kit';

type C = CanvasRenderingContext2D;
function canvas(w: number, h: number, draw: (c: C, r: () => number) => void, seed = 1): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!, rand(seed));
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const tile = (t: THREE.Texture) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
/** Draws a thing at (x, y) and again across the edges, so the picture tiles. */
function wrap(w: number, h: number, x: number, y: number, f: (x: number, y: number) => void) {
  for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) if (x + ox > -60 && x + ox < w + 60 && y + oy > -60 && y + oy < h + 60) f(x + ox, y + oy);
}

export function makeTextures() {
  const bark = tile(canvas(128, 256, (c, r) => {
    c.fillStyle = '#8d7a68'; c.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 420; i++) {
      const x = r() * 128, y = r() * 256, h = 14 + r() * 46, d = r();
      c.strokeStyle = d < 0.6 ? `rgba(52,40,32,${0.25 + r() * 0.4})` : `rgba(196,178,156,${0.15 + r() * 0.3})`;
      c.lineWidth = 1 + r() * 3;
      wrap(128, 256, x, y, (a, b) => { c.beginPath(); c.moveTo(a, b); c.quadraticCurveTo(a + (d - 0.5) * 8, b + h / 2, a + (d - 0.5) * 3, b + h); c.stroke(); });
    }
  }, 3));
  const birch = tile(canvas(128, 256, (c, r) => {
    c.fillStyle = '#e9e4d8'; c.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(170,160,145,${r() * 0.25})`; c.fillRect(r() * 128, r() * 256, 10 + r() * 40, 1 + r() * 2); }
    for (let i = 0; i < 26; i++) {
      const x = r() * 128, y = r() * 256, w = 8 + r() * 26;
      c.fillStyle = `rgba(38,32,30,${0.6 + r() * 0.4})`;
      wrap(128, 256, x, y, (a, b) => { c.beginPath(); c.ellipse(a, b, w / 2, 1 + r() * 2.4, 0, 0, 7); c.fill(); });
    }
  }, 5));
  // A spruce bough seen from above: a stem with needled side shoots, stem at the bottom edge.
  const bough = canvas(256, 256, (c, r) => {
    c.lineCap = 'round';
    const shoot = (x: number, y: number, a: number, len: number, dark: number) => {
      const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len;
      c.strokeStyle = '#4c3b2a'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(x, y); c.lineTo(ex, ey); c.stroke();
      for (let k = 0; k < len; k += 1.5) {
        const px = x + Math.cos(a) * k, py = y + Math.sin(a) * k, nl = (9 + r() * 6) * (1 - 0.45 * k / len);
        for (const s of [-1, 1]) {
          const na = a + s * (0.85 + r() * 0.35), l = 30 + r() * 26 - dark;
          c.strokeStyle = `rgb(${l * 1.25 + 14 | 0},${l * 1.6 + 32 | 0},${l * 1.15 + 16 | 0})`;
          c.lineWidth = 1.7; c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.cos(na) * nl, py + Math.sin(na) * nl); c.stroke();
        }
      }
    };
    for (let i = 0; i < 11; i++) {
      const y = 236 - i * 20, len = 104 * Math.sin((1 - i / 11.5) * Math.PI * 0.62 + 0.28) * (0.85 + r() * 0.3);
      for (const s of [-1, 1]) shoot(128, y, -Math.PI / 2 + s * (1.02 - i * 0.03), len, 12);
    }
    shoot(128, 254, -Math.PI / 2, 236, 0);
  }, 7);
  // Birch leaves: a loose clump of small bright leaves.
  const leaves = canvas(256, 256, (c, r) => {
    for (let i = 0; i < 24; i++) { c.strokeStyle = '#5a4636'; c.lineWidth = 1.5; const a = r() * 7; c.beginPath(); c.moveTo(128, 128); c.lineTo(128 + Math.cos(a) * 100 * r(), 128 + Math.sin(a) * 100 * r()); c.stroke(); }
    for (let i = 0; i < 260; i++) {
      const a = r() * 7, d = Math.sqrt(r()) * 112, l = 150 + r() * 100, s = 6 + r() * 6;
      c.fillStyle = `rgb(${l | 0},${l | 0},${l | 0})`;
      c.save(); c.translate(128 + Math.cos(a) * d, 128 + Math.sin(a) * d); c.rotate(r() * 7);
      c.beginPath(); c.moveTo(0, -s); c.quadraticCurveTo(s * 0.9, 0, 0, s); c.quadraticCurveTo(-s * 0.9, 0, 0, -s); c.fill(); c.restore();
    }
  }, 11);
  // Bare twigs for birches in winter and bushes.
  const twigs = canvas(256, 256, (c, r) => {
    c.lineCap = 'round';
    const grow = (x: number, y: number, a: number, len: number, w: number, n: number) => {
      const ex = x + Math.cos(a) * len, ey = y + Math.sin(a) * len;
      c.strokeStyle = '#5b4a42'; c.lineWidth = w; c.beginPath(); c.moveTo(x, y); c.lineTo(ex, ey); c.stroke();
      if (n > 0) for (let i = 0; i < 3; i++) grow(x + (ex - x) * (0.4 + i * 0.3), y + (ey - y) * (0.4 + i * 0.3), a + (r() - 0.5) * 1.7, len * (0.5 + r() * 0.2), w * 0.62, n - 1);
    };
    for (let i = 0; i < 4; i++) grow(128, 252, -Math.PI / 2 + (i - 1.5) * 0.42, 100, 5, 3);
  }, 13);
  // Dry grass and sedge: blades from the bottom edge.
  const grass = canvas(256, 256, (c, r) => {
    // A tuft: rooted close together, tips fanned out, darker at the foot so it grows out of the ground.
    for (let i = 0; i < 54; i++) {
      const k = r() - 0.5, x = 128 + k * 130, h = (90 + r() * 155) * (1 - Math.abs(k) * 0.7), b = k * 90 + (r() - 0.5) * 50, l = 130 + r() * 125, f = c.createLinearGradient(0, 256, 0, 256 - h);
      f.addColorStop(0, `rgb(${l * 0.7 | 0},${l * 0.7 | 0},${l * 0.6 | 0})`); f.addColorStop(0.6, `rgb(${l | 0},${l | 0},${l * 0.95 | 0})`);
      c.fillStyle = f;
      c.beginPath(); c.moveTo(x - 3, 256); c.quadraticCurveTo(x + b * 0.2, 256 - h * 0.6, x + b, 256 - h); c.quadraticCurveTo(x + b * 0.2 + 4, 256 - h * 0.6, x + 3, 256); c.fill();
    }
  }, 17);
  const cattail = canvas(128, 256, (c, r) => {
    for (let i = 0; i < 12; i++) { const x = 20 + r() * 88, b = (r() - 0.5) * 50, h = 150 + r() * 80; c.strokeStyle = r() < 0.5 ? '#7d8a4a' : '#a8955c'; c.lineWidth = 4; c.beginPath(); c.moveTo(x, 256); c.quadraticCurveTo(x, 256 - h * 0.6, x + b, 256 - h); c.stroke(); }
    for (let i = 0; i < 4; i++) { const x = 28 + i * 24 + r() * 8, h = 185 + r() * 55; c.strokeStyle = '#93844e'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, 256); c.lineTo(x, 256 - h); c.stroke(); c.strokeStyle = '#5b3518'; c.lineCap = 'round'; c.lineWidth = 10; c.beginPath(); c.moveTo(x, 256 - h + 12); c.lineTo(x, 256 - h + 48); c.stroke(); c.lineCap = 'butt'; }
  }, 19);
  // Ground grain: needles, leaf litter and soil in greys round 50%, multiplied over the land's colour.
  const ground = tile(canvas(512, 512, (c, r) => {
    c.fillStyle = '#808080'; c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 260; i++) { const x = r() * 512, y = r() * 512, s = 14 + r() * 44, d = r() < 0.5; wrap(512, 512, x, y, (a, b) => { const g = c.createRadialGradient(a, b, 0, a, b, s); g.addColorStop(0, d ? 'rgba(60,60,60,0.3)' : 'rgba(175,175,175,0.26)'); g.addColorStop(1, 'rgba(128,128,128,0)'); c.fillStyle = g; c.fillRect(a - s, b - s, s * 2, s * 2); }); }
    for (let i = 0; i < 5200; i++) {
      const x = r() * 512, y = r() * 512, a = r() * 7, l = 3 + r() * 9, v = 50 + r() * 170;
      c.strokeStyle = `rgba(${v | 0},${v | 0},${v | 0},${0.35 + r() * 0.4})`; c.lineWidth = 0.7 + r() * 1.3;
      wrap(512, 512, x, y, (p, q) => { c.beginPath(); c.moveTo(p, q); c.lineTo(p + Math.cos(a) * l, q + Math.sin(a) * l); c.stroke(); });
    }
  }, 23));
  ground.colorSpace = THREE.NoColorSpace;
  // Ripples, as a height picture sampled twice for the water's slopes.
  const ripple = tile(canvas(256, 256, (c, r) => {
    const im = c.createImageData(256, 256), w: number[][] = [];
    for (let i = 0; i < 26; i++) w.push([Math.round((r() - 0.5) * 18), Math.round((r() - 0.5) * 18), r() * 7, 0.3 + r()]);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
      let dx = 0, dy = 0;
      for (const [kx, ky, p, a] of w) { const q = Math.cos((x * kx + y * ky) / 256 * Math.PI * 2 + p) * a; dx += q * kx; dy += q * ky; }
      const i = (y * 256 + x) * 4;
      im.data[i] = 128 + dx * 2.6; im.data[i + 1] = 128 + dy * 2.6; im.data[i + 2] = 255; im.data[i + 3] = 255;
    }
    c.putImageData(im, 0, 0);
  }, 29));
  ripple.colorSpace = THREE.NoColorSpace;
  const puff = canvas(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.4, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  });
  const print = (draw: (c: C) => void) => canvas(64, 64, (c) => { c.fillStyle = '#fff'; draw(c); });
  const oval = (c: C, x: number, y: number, rx: number, ry: number, a = 0) => { c.beginPath(); c.ellipse(x, y, rx, ry, a, 0, 7); c.fill(); };
  const prints = {
    boot: print((c) => { oval(c, 32, 20, 11, 17); oval(c, 32, 50, 9, 11); }),
    hoof: print((c) => { oval(c, 24, 30, 7, 19, 0.12); oval(c, 40, 30, 7, 19, -0.12); oval(c, 24, 56, 3, 4); oval(c, 40, 56, 3, 4); }),
    hare: print((c) => { oval(c, 20, 16, 6, 14, 0.1); oval(c, 44, 16, 6, 14, -0.1); oval(c, 30, 44, 4, 7); oval(c, 35, 57, 4, 6); }),
    bird: print((c) => { c.strokeStyle = '#fff'; c.lineWidth = 5; for (const a of [-0.6, 0, 0.6]) { c.beginPath(); c.moveTo(32, 42); c.lineTo(32 + Math.sin(a) * 30, 42 - Math.cos(a) * 30); c.stroke(); } c.beginPath(); c.moveTo(32, 42); c.lineTo(32, 58); c.stroke(); }),
    paw: print((c) => { oval(c, 32, 42, 15, 13); for (const [x, y] of [[13, 24], [25, 13], [39, 13], [51, 24]]) oval(c, x, y, 5.5, 8); }),
    bear: print((c) => { oval(c, 32, 42, 21, 17); for (let i = 0; i < 5; i++) { oval(c, 11 + i * 10.5, 19 - Math.sin((i + 0.5) / 5 * Math.PI) * 7, 5, 6); oval(c, 11 + i * 10.5, 7 - Math.sin((i + 0.5) / 5 * Math.PI) * 5, 1.6, 4); } }),
  };
  return { bark, birch, bough, leaves, twigs, grass, cattail, ground, ripple, puff, prints };
}
export type Textures = ReturnType<typeof makeTextures>;
