import type { Photo, SightKind } from '../sim/camera';
import { snowCover } from '../sim/climate';
import { hash2 } from '../sim/rng';

/** Little pixel-art snapshots for the album and the end card. Drawn, not stored, so saves stay small. */
export const PHOTO_W = 64, PHOTO_H = 44;

export function drawPhoto(ctx: CanvasRenderingContext2D, p: Photo, seed: number, ox = 0, oy = 0) {
  const r = rnd(hash2(seed, p.minute));
  const px = (c: string, x: number, y: number, w = 1, h = 1) => { ctx.fillStyle = c; ctx.fillRect(ox + x, oy + y, w, h); };
  const sday = p.season ?? p.day; // the season the photo was taken in (#117 hard winter)
  const snow = snowCover(sday) > 0.4;
  const night = p.kind === 'aurora';
  const dusk = p.kind === 'owl';
  const lake = p.kind === 'loon' || p.kind === 'eagle' || p.kind === 'otter' || p.kind === 'aurora';
  // Sky.
  const sky = night ? ['#060b16', '#0b1426', '#10203a'] : dusk ? ['#2a2a4a', '#6a4a5a', '#c07850'] : snow ? ['#9fb4c8', '#b8c8d6', '#d2dce4'] : ['#7fa8c8', '#9cbcd4', '#c4d6e2'];
  for (let y = 0; y < 26; y++) px(sky[Math.min(2, Math.floor(y / 9))], 0, y, PHOTO_W, 1);
  if (night) {
    for (let i = 0; i < 30; i++) px('#d8e4ff', Math.floor(r() * PHOTO_W), Math.floor(r() * 24));
    // Curtains of green.
    for (let x = 0; x < PHOTO_W; x++) {
      const top = 3 + Math.round(4 * Math.sin(x / 7 + r() * 0.3) + 3 * Math.sin(x / 3.1));
      for (let y = top; y < top + 12 + Math.round(4 * Math.sin(x / 5)); y++) px(y - top < 3 ? '#7dffb0' : y - top < 8 ? '#2fd07a' : '#1a7a5a', x, y);
      if (x % 9 < 3) for (let y = top - 4; y < top; y++) px('#b07dff', x, y);
    }
  }
  // Far treeline.
  for (let x = 0; x < PHOTO_W; x += 3) {
    const h = 5 + Math.floor(r() * 6);
    const col = night ? '#05080c' : snow ? '#3a4a46' : '#26402e';
    for (let i = 0; i < h; i++) px(col, x + 1 - Math.floor(i / 3) % 2, 26 - i, 1 + Math.floor((h - i) / 3), 1);
  }
  // Ground or water.
  for (let y = 26; y < PHOTO_H; y++) {
    const c = lake ? (night ? '#0c1830' : snow && sday > 26 ? '#c8d6e0' : '#3a6a8a') : snow ? '#e2e8ee' : '#5a6a3a';
    px(c, 0, y, PHOTO_W, 1);
  }
  if (lake && !night) for (let i = 0; i < 10; i++) px('#8fb8d0', Math.floor(r() * PHOTO_W), 28 + Math.floor(r() * 14), 3, 1);
  if (night) for (let x = 0; x < PHOTO_W; x += 2) px('#2a8a5a', x, 30 + Math.floor(r() * 10), 2, 1);
  subject(px, p.kind, r);
}

type Px = (c: string, x: number, y: number, w?: number, h?: number) => void;
function subject(px: Px, k: SightKind, r: () => number) {
  const x0 = 20 + Math.floor(r() * 16);
  switch (k) {
    case 'moose':
      px('#3a2618', x0, 24, 16, 8); px('#3a2618', x0 + 14, 20, 5, 6); px('#2a1a10', x0 + 17, 23, 4, 3);
      px('#c8b89a', x0 + 12, 17, 8, 2); px('#c8b89a', x0 + 12, 15, 2, 2); px('#c8b89a', x0 + 18, 15, 2, 2);
      for (const lx of [1, 4, 11, 14]) px('#2a1a10', x0 + lx, 32, 2, 8);
      break;
    case 'loon':
      px('#101418', x0, 32, 12, 4); px('#101418', x0 + 10, 28, 3, 5); px('#101418', x0 + 12, 28, 3, 2);
      for (let i = 0; i < 5; i++) px('#e8ecef', x0 + 2 + i * 2, 33);
      px('#c02020', x0 + 11, 29); px('#e8ecef', x0 + 10, 31, 3, 1);
      break;
    case 'eagle':
      px('#3a2818', x0, 14, 20, 3); px('#3a2818', x0 + 6, 12, 8, 6); px('#f2f2ee', x0 + 13, 11, 4, 3); px('#e8b020', x0 + 17, 12, 2, 1);
      px('#f2f2ee', x0 + 6, 17, 4, 2);
      break;
    case 'fox':
      px('#c8602a', x0, 30, 12, 5); px('#c8602a', x0 + 11, 27, 5, 5); px('#c8602a', x0 + 11, 25, 1, 2); px('#c8602a', x0 + 15, 25, 1, 2);
      px('#f2ece0', x0 + 13, 30, 3, 2); px('#c8602a', x0 - 7, 29, 8, 3); px('#f2ece0', x0 - 8, 29, 2, 2);
      for (const lx of [1, 9]) px('#2a1a10', x0 + lx, 35, 2, 5);
      break;
    case 'otter':
      px('#4a3020', x0, 30, 14, 4); px('#4a3020', x0 + 12, 27, 5, 5); px('#2a1a10', x0 + 16, 29, 1, 1); px('#4a3020', x0 - 6, 32, 7, 2);
      px('#c8c0a8', x0 + 14, 31, 3, 1);
      break;
    case 'hare':
      px('#f4f6f8', x0, 32, 9, 6); px('#f4f6f8', x0 + 7, 29, 5, 5); px('#f4f6f8', x0 + 8, 24, 2, 5); px('#f4f6f8', x0 + 10, 25, 1, 4);
      px('#2a2a2a', x0 + 10, 30); px('#2a2a2a', x0 + 8, 24, 2, 1);
      px('#1e3a28', 6, 12, 10, 26); px('#2a4a34', 8, 10, 6, 4);
      break;
    case 'owl':
      px('#3a2a1a', 0, 16, PHOTO_W, 2);
      px('#8a8a84', x0, 6, 9, 11); px('#9a9a94', x0 + 1, 7, 7, 5); px('#e8c020', x0 + 2, 9); px('#e8c020', x0 + 6, 9); px('#3a3a34', x0 + 4, 10, 1, 2);
      break;
    case 'aurora':
      break;
  }
}

function rnd(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

/** An album strip as HTML canvases, filled in after it's attached to the page. */
export function albumHtml(photos: Photo[], max = 12): string {
  if (!photos.length) return '';
  const shown = photos.slice(-max);
  return `<div class="album">${shown.map((p, i) => `<figure><canvas class="photo" data-i="${photos.length - shown.length + i}" width="${PHOTO_W}" height="${PHOTO_H}"></canvas><figcaption>Day ${p.day}: ${p.caption}</figcaption></figure>`).join('')}</div>`;
}
export function paintAlbum(root: ParentNode, photos: Photo[], seed: number) {
  root.querySelectorAll<HTMLCanvasElement>('canvas.photo').forEach((cv) => {
    const p = photos[Number(cv.dataset.i)];
    if (p) drawPhoto(cv.getContext('2d')!, p, seed);
  });
}
