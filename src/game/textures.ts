import Phaser from 'phaser';
import { Tile, World } from '../sim/world';
import { hash2 } from '../sim/rng';

export const TS = 16; // tile size in pixels

type Ctx = CanvasRenderingContext2D;

const BASE: Record<Tile, [number, number, number]> = {
  [Tile.Deep]: [38, 70, 96],
  [Tile.Water]: [58, 98, 122],
  [Tile.Sand]: [170, 150, 112],
  [Tile.Meadow]: [138, 128, 72],
  [Tile.Forest]: [70, 86, 52],
  [Tile.Rock]: [112, 110, 104],
  [Tile.Bog]: [92, 88, 56],
  [Tile.Creek]: [70, 112, 128],
};
const ICE: [number, number, number] = [196, 214, 226];
const SNOW: [number, number, number] = [226, 232, 238];

function rgb(c: [number, number, number], d = 0): string {
  return `rgb(${Math.max(0, Math.min(255, c[0] + d))},${Math.max(0, Math.min(255, c[1] + d))},${Math.max(0, Math.min(255, c[2] + d))})`;
}
function mix(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Paints the whole ground map into one canvas texture. */
export function paintMap(scene: Phaser.Scene, world: World, key: string, snow: number, ice: 'open' | 'thin' | 'solid', autumn: number) {
  const MW = world.w, MH = world.h;
  const at = (x: number, y: number) => y * MW + x;
  const w = MW * TS, h = MH * TS;
  let tex = scene.textures.get(key) as Phaser.Textures.CanvasTexture;
  // A run on the other map size (#41) needs a canvas of its own size.
  if (scene.textures.exists(key) && (tex.width !== w || tex.height !== h)) scene.textures.remove(key);
  if (!scene.textures.exists(key)) tex = scene.textures.createCanvas(key, w, h)!;
  const ctx = tex.getContext();
  for (let ty = 0; ty < MH; ty++) {
    for (let tx = 0; tx < MW; tx++) {
      const t = world.tiles[at(tx, ty)] as Tile;
      let c = BASE[t];
      const water = t === Tile.Deep || t === Tile.Water;
      if (t === Tile.Meadow || t === Tile.Forest || t === Tile.Bog) c = mix(c, [150, 110, 60], autumn * 0.35);
      if (water && ice !== 'open') c = mix(c, ICE, ice === 'thin' ? 0.55 : 0.9);
      if (t === Tile.Creek && ice === 'solid') c = mix(c, ICE, 0.8);
      const hs = hash2(tx * 7 + 3, ty * 13 + 5);
      const patch = (hs % 1000) / 1000;
      if (!water && t !== Tile.Creek && snow > 0 && patch < snow * 1.15) c = mix(c, SNOW, Math.min(1, snow * 1.3));
      if (water && ice === 'solid' && snow > 0.7) c = mix(c, SNOW, 0.5);
      ctx.fillStyle = rgb(c);
      ctx.fillRect(tx * TS, ty * TS, TS, TS);
      // Texture speckles.
      for (let i = 0; i < 6; i++) {
        const r = hash2(hs, i);
        const px = r % TS, py = (r >>> 8) % TS;
        const d = ((r >>> 16) % 3) - 1;
        ctx.fillStyle = rgb(c, d * (water ? 8 : 14));
        ctx.fillRect(tx * TS + px, ty * TS + py, water ? 3 : 1, 1);
      }
    }
  }
  // Soft shoreline: darken land edges next to water.
  ctx.fillStyle = 'rgba(30,40,30,0.18)';
  for (let ty = 0; ty < MH; ty++)
    for (let tx = 0; tx < MW; tx++) {
      const t = world.tiles[at(tx, ty)];
      if (t === Tile.Deep || t === Tile.Water) continue;
      if (ty + 1 < MH && (world.tiles[at(tx, ty + 1)] === Tile.Water || world.tiles[at(tx, ty + 1)] === Tile.Deep)) ctx.fillRect(tx * TS, ty * TS + TS - 2, TS, 2);
    }
  tex.refresh();
}

function make(scene: Phaser.Scene, key: string, w: number, h: number, draw: (c: Ctx) => void) {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const t = scene.textures.createCanvas(key, w, h)!;
  const ctx = t.getContext();
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  t.refresh();
}
const px = (c: Ctx, color: string, x: number, y: number, w = 1, h = 1) => { c.fillStyle = color; c.fillRect(x, y, w, h); };

function spruce(c: Ctx, snow: boolean) {
  px(c, '#4a3322', 7, 19, 2, 5);
  const layers = [[8, 2, 1], [8, 5, 3], [8, 8, 4], [8, 11, 5], [8, 14, 6], [8, 17, 7]];
  for (const [cx, y, r] of layers) {
    px(c, '#1f3d2b', cx - r, y, r * 2, 3);
    px(c, '#2d5a3c', cx - r + 1, y, r, 2);
    if (snow) px(c, '#e8eef2', cx - r + 1, y, r * 2 - 2, 1);
  }
  px(c, '#1f3d2b', 7, 0, 2, 2);
}
function birch(c: Ctx, bare: boolean, autumn: boolean) {
  px(c, '#e8e4da', 7, 9, 2, 15);
  px(c, '#2a2a2a', 7, 12, 1, 1); px(c, '#2a2a2a', 8, 16, 1, 1); px(c, '#2a2a2a', 7, 20, 1, 1);
  if (bare) {
    px(c, '#8a7f72', 4, 5, 1, 5); px(c, '#8a7f72', 11, 4, 1, 6); px(c, '#8a7f72', 5, 9, 2, 1); px(c, '#8a7f72', 9, 8, 2, 1); px(c, '#8a7f72', 8, 2, 1, 7);
    return;
  }
  const leaf = autumn ? ['#c99a2e', '#e0b84a'] : ['#6f8f3a', '#8fae4c'];
  for (const [x, y, w, h] of [[3, 3, 10, 6], [2, 5, 12, 4], [5, 1, 6, 3], [4, 9, 8, 2]]) px(c, leaf[0], x, y, w, h);
  for (const [x, y] of [[5, 3], [9, 4], [4, 6], [11, 6], [7, 2], [8, 8]]) px(c, leaf[1], x, y, 2, 1);
}

export function makeTextures(scene: Phaser.Scene) {
  make(scene, 'spruce', 16, 24, (c) => spruce(c, false));
  make(scene, 'spruce_snow', 16, 24, (c) => spruce(c, true));
  make(scene, 'birch', 16, 24, (c) => birch(c, false, false));
  make(scene, 'birch_autumn', 16, 24, (c) => birch(c, false, true));
  make(scene, 'birch_bare', 16, 24, (c) => birch(c, true, false));
  // A dead standing tree (#42): grey, barkless, broken top, a few bare stubs.
  make(scene, 'snag', 16, 24, (c) => {
    px(c, '#8d867c', 7, 4, 2, 20); px(c, '#a59e93', 7, 4, 1, 20); px(c, '#6e675e', 9, 8, 1, 14);
    px(c, '#8d867c', 4, 9, 3, 1); px(c, '#8d867c', 3, 8, 1, 1); px(c, '#8d867c', 9, 12, 3, 1); px(c, '#8d867c', 12, 11, 1, 1);
    px(c, '#8d867c', 5, 15, 2, 1); px(c, '#6e675e', 8, 2, 1, 2); px(c, '#4a443d', 6, 22, 4, 2);
  });
  make(scene, 'stump', 16, 16, (c) => { px(c, '#5a4030', 5, 10, 6, 5); px(c, '#b89a70', 5, 10, 6, 2); px(c, '#8a6a48', 7, 10, 2, 1); });
  make(scene, 'deadfall', 16, 16, (c) => {
    px(c, '#5b4330', 1, 10, 13, 3); px(c, '#7a5a40', 2, 10, 11, 1); px(c, '#4a3526', 3, 7, 2, 4); px(c, '#4a3526', 10, 12, 4, 2);
  });
  make(scene, 'bush', 16, 16, (c) => {
    px(c, '#3e5a2e', 2, 6, 12, 8); px(c, '#4f7038', 3, 5, 10, 4);
    for (const [x, y] of [[4, 7], [8, 6], [11, 9], [6, 10], [10, 12], [3, 11]]) px(c, '#b3263a', x, y, 2, 2);
  });
  make(scene, 'bush_bare', 16, 16, (c) => {
    px(c, '#6a5a48', 4, 6, 1, 8); px(c, '#6a5a48', 8, 4, 1, 10); px(c, '#6a5a48', 11, 7, 1, 7); px(c, '#6a5a48', 5, 9, 6, 1);
  });
  make(scene, 'mushroom', 16, 16, (c) => {
    px(c, '#e6dcc8', 5, 10, 2, 4); px(c, '#a0522d', 3, 8, 6, 3); px(c, '#e6dcc8', 10, 11, 2, 3); px(c, '#c8913a', 9, 9, 4, 2);
  });
  make(scene, 'rocks', 16, 16, (c) => {
    px(c, '#77746d', 2, 9, 7, 5); px(c, '#94918a', 3, 9, 5, 2); px(c, '#6a675f', 9, 11, 5, 3); px(c, '#8a877f', 10, 11, 3, 1);
  });
  make(scene, 'cattail', 16, 16, (c) => {
    for (const x of [4, 7, 10, 12]) { px(c, '#6b8a3a', x, 6, 1, 9); px(c, '#5a3a20', x, 4 + (x % 3), 1, 3); }
  });
  make(scene, 'cattail_dead', 16, 16, (c) => { for (const x of [4, 7, 10, 12]) px(c, '#9a8a60', x, 7, 1, 8); });

  // Structures.
  make(scene, 'campfire', 16, 16, (c) => {
    for (const [x, y] of [[3, 12], [6, 13], [9, 13], [12, 12], [4, 10], [11, 10]]) px(c, '#7a7670', x, y, 2, 2);
    px(c, '#5b4330', 4, 11, 8, 2);
    px(c, '#e8641e', 5, 6, 6, 5); px(c, '#f6b23a', 6, 7, 4, 4); px(c, '#fff0a0', 7, 9, 2, 2); px(c, '#e8641e', 7, 4, 2, 2);
  });
  make(scene, 'campfire_out', 16, 16, (c) => {
    for (const [x, y] of [[3, 12], [6, 13], [9, 13], [12, 12], [4, 10], [11, 10]]) px(c, '#7a7670', x, y, 2, 2);
    px(c, '#2a2420', 5, 10, 6, 3); px(c, '#4a4440', 6, 10, 2, 1);
  });
  make(scene, 'campfire_coals', 16, 16, (c) => {
    for (const [x, y] of [[3, 12], [6, 13], [9, 13], [12, 12], [4, 10], [11, 10]]) px(c, '#7a7670', x, y, 2, 2);
    px(c, '#2a2420', 5, 10, 6, 3);
    for (const [x, y, col] of [[5, 11, '#c2401a'], [7, 10, '#e8641e'], [8, 11, '#f08a2a'], [10, 11, '#c2401a'], [6, 12, '#8a2a12'], [9, 12, '#e8641e']] as [number, number, string][]) px(c, col, x, y, 1, 1);
  });
  // Tip-ups: a stick across the hole with a spring flag, down or up.
  make(scene, 'tipup', 16, 16, (c) => {
    px(c, '#5b4330', 2, 11, 12, 1); px(c, '#5b4330', 7, 7, 1, 5); px(c, '#d0d6da', 7, 12, 1, 3);
    px(c, '#e0302a', 8, 9, 3, 2);
  });
  make(scene, 'tipup_flag', 16, 16, (c) => {
    px(c, '#5b4330', 2, 11, 12, 1); px(c, '#5b4330', 7, 2, 1, 10); px(c, '#d0d6da', 7, 12, 1, 3);
    px(c, '#ff3b2a', 8, 2, 5, 3); px(c, '#ffd23a', 8, 2, 5, 1);
  });
  // A deer or moose waiting to be butchered and packed out.
  make(scene, 'carcass', 20, 12, (c) => {
    px(c, '#6b4a30', 3, 5, 12, 5); px(c, '#7d5838', 4, 4, 10, 2); px(c, '#5a3c26', 14, 4, 4, 3);   // body and head
    px(c, '#4a3220', 5, 10, 1, 2); px(c, '#4a3220', 8, 10, 1, 2); px(c, '#4a3220', 11, 10, 1, 2);  // legs
    px(c, '#e8dcc8', 17, 2, 1, 2); px(c, '#e8dcc8', 16, 1, 1, 1);                                   // antler tip
    px(c, '#8a1e1e', 7, 7, 3, 1);                                                                     // the wound
  });
  make(scene, 'leanto', 24, 20, (c) => {
    px(c, '#5b4330', 2, 6, 1, 13); px(c, '#5b4330', 21, 6, 1, 13); px(c, '#5b4330', 2, 6, 20, 1);
    c.fillStyle = '#3f6f8f'; c.beginPath(); c.moveTo(2, 7); c.lineTo(22, 7); c.lineTo(22, 19); c.lineTo(2, 19); c.closePath();
    c.fillStyle = '#3f6f8f'; c.fillRect(3, 7, 18, 11); c.fillStyle = '#5585a5'; c.fillRect(3, 7, 18, 2);
  });
  make(scene, 'debris', 24, 20, (c) => {
    c.fillStyle = '#4a5a32'; c.beginPath(); c.ellipse(12, 15, 11, 6, 0, Math.PI, 0); c.fill();
    c.fillStyle = '#5e6e3c'; c.beginPath(); c.ellipse(12, 15, 8, 4, 0, Math.PI, 0); c.fill();
    px(c, '#2a2016', 3, 15, 5, 4); px(c, '#4a3a2a', 10, 9, 10, 1);
  });
  make(scene, 'aframe', 28, 26, (c) => {
    c.fillStyle = '#5b4330'; c.beginPath(); c.moveTo(14, 2); c.lineTo(27, 25); c.lineTo(1, 25); c.closePath(); c.fill();
    c.fillStyle = '#3e5a2e'; c.beginPath(); c.moveTo(14, 4); c.lineTo(25, 24); c.lineTo(3, 24); c.closePath(); c.fill();
    c.fillStyle = '#2a2016'; c.beginPath(); c.moveTo(14, 13); c.lineTo(18, 25); c.lineTo(10, 25); c.closePath(); c.fill();
  });
  make(scene, 'cabin', 32, 30, (c) => {
    for (let y = 12; y < 29; y += 3) { px(c, '#6b4a30', 2, y, 28, 3); px(c, '#8a6440', 2, y, 28, 1); }
    c.fillStyle = '#4a3322'; c.beginPath(); c.moveTo(0, 13); c.lineTo(16, 2); c.lineTo(32, 13); c.closePath(); c.fill();
    px(c, '#2a2016', 13, 19, 6, 10); px(c, '#ffd27a', 23, 17, 4, 3); px(c, '#7a7670', 24, 0, 4, 7);
  });
  make(scene, 'rack', 16, 16, (c) => {
    px(c, '#5b4330', 2, 3, 1, 12); px(c, '#5b4330', 13, 3, 1, 12); px(c, '#5b4330', 2, 4, 12, 1); px(c, '#5b4330', 2, 8, 12, 1);
    px(c, '#c08a5a', 4, 5, 2, 3); px(c, '#c08a5a', 8, 5, 2, 3); px(c, '#c08a5a', 5, 9, 2, 3);
  });
  make(scene, 'cache', 16, 24, (c) => {
    px(c, '#5b4330', 3, 8, 1, 16); px(c, '#5b4330', 12, 8, 1, 16); px(c, '#6b4a30', 1, 2, 14, 7); px(c, '#8a6440', 1, 2, 14, 1); px(c, '#4a3322', 2, 9, 12, 1);
  });
  make(scene, 'snare', 16, 16, (c) => {
    // A stake with bright orange flagging tape, so snares are easy to find.
    px(c, '#3a2a1e', 4, 2, 2, 13); px(c, '#ff7a1a', 6, 2, 6, 2); px(c, '#ffb070', 6, 2, 6, 1); px(c, '#ff7a1a', 10, 4, 2, 2);
    c.strokeStyle = '#e8e8e8'; c.lineWidth = 1; c.beginPath(); c.arc(10.5, 12, 2.5, 0, Math.PI * 2); c.stroke();
    px(c, '#e8e8e8', 6, 12, 2, 1);
  });
  make(scene, 'gillnet', 16, 16, (c) => {
    for (let x = 1; x < 16; x += 3) px(c, '#d8d0b8', x, 7, 1, 1);
    px(c, '#e0e0d0', 1, 6, 14, 1); px(c, '#d04030', 0, 5, 2, 2); px(c, '#d04030', 14, 5, 2, 2);
  });
  make(scene, 'frame', 16, 16, (c) => {
    px(c, '#8a6440', 2, 4, 1, 11); px(c, '#8a6440', 13, 4, 1, 11); px(c, '#8a6440', 2, 4, 12, 1); px(c, '#8a6440', 3, 12, 10, 1);
  });
  make(scene, 'icehole', 16, 16, (c) => {
    c.fillStyle = '#1c3448'; c.beginPath(); c.ellipse(8, 9, 5, 3, 0, 0, Math.PI * 2); c.fill(); px(c, '#ffffff', 5, 6, 6, 1);
  });

  // The survivor: a figure in a red parka.
  make(scene, 'player', 12, 18, (c) => {
    px(c, '#2a2420', 3, 15, 2, 3); px(c, '#2a2420', 7, 15, 2, 3);
    px(c, '#4a4a58', 3, 11, 6, 4);
    px(c, '#b03a2e', 2, 5, 8, 7); px(c, '#d04a3a', 3, 5, 6, 2); px(c, '#b03a2e', 1, 6, 1, 5); px(c, '#b03a2e', 10, 6, 1, 5);
    px(c, '#e0b090', 4, 2, 4, 3); px(c, '#3a3030', 3, 0, 6, 2); px(c, '#3a3030', 3, 2, 1, 2);
    px(c, '#556b2f', 2, 6, 1, 4);
  });
  make(scene, 'player_back', 12, 18, (c) => {
    px(c, '#2a2420', 3, 15, 2, 3); px(c, '#2a2420', 7, 15, 2, 3);
    px(c, '#4a4a58', 3, 11, 6, 4);
    px(c, '#b03a2e', 2, 5, 8, 7); px(c, '#556b2f', 3, 5, 6, 6); px(c, '#6b8a3a', 3, 5, 6, 1);
    px(c, '#3a3030', 3, 0, 6, 5);
  });
  make(scene, 'glow', 64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,170,80,0.55)'); g.addColorStop(1, 'rgba(255,140,60,0)');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  });
}
