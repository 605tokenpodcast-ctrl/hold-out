/**
 * The animals you can spot with the camera, and the prints they leave. Same style as sprites.ts:
 * smooth canvas shapes at OBJ_ART texels per world pixel, lit from the upper left, all original.
 * Ground animals face right with their feet on the bottom edge; flip the image to face left.
 * Flying birds are seen from above, heading right; rotate the image to the heading.
 */
import Phaser from 'phaser';
import { make, shadow, poly, circle, ellipse, line, rrect, sideLit, radial, type Ctx } from './sprites';

/** Walk or trot frames for the moose and fox; wing frames for birds in flight. */
export const CRITTER_FRAMES = 4;

// ---------------------------------------------------------------- Moose (a cow: no antlers)

/** `feed`: reaching up for a twig. `lie`: down in its bed in the snow, legs folded under it. */
function moose(c: Ctx, f: number, stand: boolean, pose: 'stand' | 'feed' | 'lie' = 'stand') {
  const feet = 27;
  if (pose === 'lie') { mooseDown(c); return; }
  shadow(c, 16, feet - 0.4, 12.5, 2.4, 0.36);
  // Legs: long and pale below the knee. Walking swings each pair the opposite way.
  const sw = stand ? [0, 0, 0, 0] : [[1.6, -1.6, -1.2, 1.2], [0.6, -0.6, -0.4, 0.4], [-1.6, 1.6, 1.2, -1.2], [-0.6, 0.6, 0.4, -0.4]][f];
  const legs: [number, number, string][] = [[8.6, sw[0], '#2a1e16'], [21.4, sw[2], '#2a1e16'], [10.8, sw[1], '#3a2a1e'], [23.6, sw[3], '#3a2a1e']];
  for (const [x, s, top] of legs) {
    line(c, [[x, 16], [x + s * 0.3, 21]], top, 2.1);
    line(c, [[x + s * 0.3, 21], [x + s, feet - 0.8]], '#9a8c78', 1.4);
    ellipse(c, x + s, feet - 0.6, 1.1, 0.6, '#2a221c');
  }
  // Barrel and the shoulder hump.
  ellipse(c, 15.2, 14, 9.6, 5.2, sideLit(c, 6, 25, '#5c4434', '#22180f', '#3e2c20'));
  ellipse(c, 20.4, 10.6, 4.8, 3.8, sideLit(c, 16, 25, '#5a4232', '#2a1d15'));
  ellipse(c, 14, 10.2, 7, 1.4, 'rgba(255,235,210,0.08)');
  // Short tail.
  ellipse(c, 6.2, 12.2, 0.7, 1.2, '#2a1d15', 0.3);
  if (pose === 'feed') {
    // Neck stretched up and out, nose to the twigs.
    poly(c, [[19.6, 8.4], [24.4, 3.8], [27.4, 6.2], [23.8, 13.4], [20.4, 13.6]], sideLit(c, 19, 28, '#4e3a2c', '#2a1d15'));
    mooseHead(c, 27.4, 4.8, -0.35);
    return;
  }
  // Neck down to the long head and its heavy nose, the bell hanging under the throat.
  poly(c, [[21, 8.6], [25.6, 10], [27.4, 13.6], [23.2, 16.4], [20.6, 14]], sideLit(c, 20, 28, '#4e3a2c', '#2a1d15'));
  c.save(); c.translate(27.6, 14.4); c.rotate(0.55);
  ellipse(c, 0, 0, 3.6, 1.9, sideLit(c, -3.6, 3.6, '#5a4434', '#2e2018'));
  ellipse(c, 2.8, 0.2, 1.9, 1.7, '#3a2a20');
  c.restore();
  circle(c, 30, 16.6, 0.35, '#120c08'); // nostril
  line(c, [[25.4, 16.2], [25, 19.4]], '#2a1d15', 0.9); // bell
  circle(c, 25.6, 12.4, 0.4, '#0e0a08'); // eye
  // Ears.
  ellipse(c, 24.6, 9.2, 1.8, 0.8, '#3e2e22', -0.7);
  ellipse(c, 23.6, 9.6, 1.6, 0.7, '#2e2018', -0.9);
}

/** Its long head and heavy nose from the side, the nose toward `rot`, the bell hanging under the throat. */
function mooseHead(c: Ctx, x: number, y: number, rot: number) {
  c.save(); c.translate(x, y); c.rotate(rot);
  ellipse(c, 0, 0, 3.6, 1.9, sideLit(c, -3.6, 3.6, '#5a4434', '#2e2018'));
  ellipse(c, 2.8, 0.2, 1.9, 1.7, '#3a2a20'); circle(c, 3.9, 0.2, 0.35, '#120c08');
  circle(c, -1, -0.7, 0.4, '#0e0a08');
  line(c, [[-1.6, 1.5], [-2.2, 4.4]], '#2a1d15', 0.9);
  ellipse(c, -3, -2, 1.8, 0.8, '#3e2e22', -0.7); ellipse(c, -3.8, -1.5, 1.6, 0.7, '#2e2018', -0.9);
  c.restore();
}
function mooseDown(c: Ctx) {
  // The bed it has melted into the snow, and the rim round it.
  ellipse(c, 15, 24, 13.6, 3.2, 'rgba(88,108,142,0.5)'); ellipse(c, 15, 24.4, 12, 2.4, 'rgba(50,60,80,0.45)');
  ellipse(c, 14.4, 19.6, 10.4, 5, sideLit(c, 4, 26, '#5c4434', '#22180f', '#3e2c20'));
  ellipse(c, 20, 16.6, 4.8, 3.6, sideLit(c, 16, 25, '#5a4232', '#2a1d15'));
  ellipse(c, 13.4, 15.8, 7, 1.3, 'rgba(255,235,210,0.09)');
  // Its legs folded under it: a pale shin in front, a hock behind.
  line(c, [[21.6, 23.4], [25.6, 24.2]], '#9a8c78', 1.5); line(c, [[8, 23.8], [12.4, 24.4]], '#8a7c68', 1.4);
  poly(c, [[20.4, 15], [23.6, 10.8], [26.4, 12.4], [24, 19], [20.8, 19.4]], sideLit(c, 20, 27, '#4e3a2c', '#2a1d15'));
  mooseHead(c, 26.6, 12.2, 0.3);
  // Snow over its near side, and lying on its back.
  for (const [x, y, w] of [[5, 25.4, 3.4], [11, 26, 4], [18, 26, 4.2], [24.6, 25.4, 3.4]] as const) { ellipse(c, x, y + 0.4, w, 1, 'rgba(120,140,172,0.6)'); ellipse(c, x, y, w, 0.9, '#edf3f9'); }
  ellipse(c, 12, 15.2, 4.6, 0.6, 'rgba(240,246,252,0.75)'); ellipse(c, 17.4, 14, 2.4, 0.45, 'rgba(240,246,252,0.65)');
}

// ---------------------------------------------------------------- Red fox

function fox(c: Ctx, f: number, pose: 'trot' | 'stand' | 'look') {
  const feet = 12.6;
  shadow(c, 10, feet - 0.3, 7.6, 1.4, 0.32);
  const sw = pose !== 'trot' ? [0, 0] : [[1.4, -1.4], [0.5, -0.5], [-1.4, 1.4], [-0.5, 0.5]][f];
  for (const [x, s] of [[5.2, sw[0]], [13.4, sw[1]], [6.6, -sw[0]], [14.6, -sw[1]]] as [number, number][]) line(c, [[x, 8], [x + s, feet - 0.5]], '#2a1812', 0.9);
  // Brush of a tail, white at the tip.
  c.save(); c.translate(3.8, 7.6); c.rotate(0.5);
  ellipse(c, -1.6, 0, 3.4, 1.5, sideLit(c, -5, 2, '#d8762e', '#9a4418'));
  ellipse(c, -4.4, 0.1, 1.1, 1, '#f4efe6');
  c.restore();
  // Body, with a pale belly.
  ellipse(c, 9.6, 7, 5.2, 2.5, sideLit(c, 4, 15, '#ec8a3e', '#a8481a', '#cf6a2a'));
  ellipse(c, 10, 8.4, 3.6, 0.9, 'rgba(250,240,228,0.8)');
  if (pose === 'look') {
    // Head turned to you: both ears up, white muzzle.
    circle(c, 15.6, 5, 2.5, radial(c, 15.6, 5, 2.5, '#f09048', '#b0501e'));
    poly(c, [[13.6, 3.6], [14, 0.6], [15.2, 3]], '#c05a22'); poly(c, [[17.6, 3.6], [17.2, 0.6], [16, 3]], '#a8481a');
    poly(c, [[14.2, 2.6], [14.1, 1.2], [14.6, 2.4]], '#2a1812'); poly(c, [[17, 2.6], [17.1, 1.2], [16.6, 2.4]], '#2a1812');
    ellipse(c, 15.6, 6.4, 1.5, 1.2, '#f6efe4');
    circle(c, 15.6, 6.9, 0.45, '#1a100c');
    circle(c, 14.7, 4.6, 0.38, '#1a100c'); circle(c, 16.5, 4.6, 0.38, '#1a100c');
    return;
  }
  circle(c, 15.6, 5.2, 2.2, radial(c, 15.6, 5.2, 2.2, '#f09048', '#b0501e'));
  poly(c, [[16.6, 4.8], [19.2, 5.9], [16.6, 6.8]], '#d8722e');
  ellipse(c, 16.4, 6.6, 1.5, 0.6, '#f6efe4');
  circle(c, 19, 5.9, 0.4, '#1a100c');
  poly(c, [[14.2, 3.6], [14.6, 0.8], [15.8, 3.2]], '#b0501e'); poly(c, [[15.4, 3.4], [16.4, 1], [16.8, 3.6]], '#c86226');
  circle(c, 16.6, 4.5, 0.32, '#1a100c');
}

// ---------------------------------------------------------------- Snowshoe hare, in its winter coat

function hare(c: Ctx, hop: number) {
  const feet = 10.6;
  shadow(c, 6, feet - 0.3, 4.4, 1.1, 0.3);
  const white = (x0: number, x1: number) => sideLit(c, x0, x1, '#ffffff', '#c6cfdc', '#eef2f6');
  if (hop) {
    // Mid-bound: stretched out, ears laid back.
    ellipse(c, 5.6, 6.4, 4.75, 2.55, 'rgba(112,124,146,0.6)', -0.15); circle(c, 9.4, 4.6, 2.15, 'rgba(112,124,146,0.6)');
    ellipse(c, 5.6, 6.4, 4.4, 2.2, white(1, 10), -0.15);
    ellipse(c, 2, 8.4, 2.4, 0.6, '#dcd6ca', 0.4);
    circle(c, 9.4, 4.6, 1.8, white(7.6, 11.2));
    ellipse(c, 7.2, 3.2, 2.6, 0.6, white(5, 9.6), -0.25);
    circle(c, 4.8, 3.8, 0.5, '#3a3030'); // dark ear tip
    circle(c, 10.2, 4.3, 0.35, '#1a1414');
    return;
  }
  // A grey rim so a white hare still reads against white snow.
  const rim = 'rgba(112,124,146,0.6)';
  ellipse(c, 5.4, 7.6, 3.95, 3.15, rim); circle(c, 8.6, 5.2, 2.25, rim);
  ellipse(c, 7.8, 2.2, 1, 2.4, rim, -0.25); ellipse(c, 8.8, 2.4, 0.9, 2.2, rim, 0.1);
  ellipse(c, 5.4, 7.6, 3.6, 2.8, white(1.8, 9));
  ellipse(c, 4, 8.2, 2.4, 2.2, white(1.6, 6.4));
  ellipse(c, 5, 10, 2.4, 0.6, '#e2dccf');
  circle(c, 8.6, 5.2, 1.9, white(6.7, 10.5));
  ellipse(c, 7.8, 2.2, 0.7, 2.1, white(7, 8.6), -0.25);
  ellipse(c, 8.8, 2.4, 0.6, 1.9, white(8.2, 9.6), 0.1);
  circle(c, 7.4, 0.5, 0.5, '#3a3030'); circle(c, 9, 0.7, 0.45, '#3a3030');
  circle(c, 9.4, 4.9, 0.38, '#1a1414');
  circle(c, 10.4, 5.6, 0.3, '#c89a9a');
}

// ---------------------------------------------------------------- Loon, swimming

function loon(c: Ctx) {
  const wl = 6.4;
  ellipse(c, 8.6, wl + 0.2, 8, 1.2, 'rgba(255,255,255,0.18)');
  ellipse(c, 8.4, wl - 1, 6.6, 2.2, sideLit(c, 2, 15, '#2a3036', '#0c0f12'));
  // The white chequers on its back.
  c.fillStyle = 'rgba(240,244,248,0.85)';
  for (let row = 0; row < 2; row++) for (let i = 0; i < 6 - row; i++) c.fillRect(4.4 + i * 1.5 + row * 0.7, wl - 2.4 + row * 1, 0.55, 0.45);
  ellipse(c, 2.4, wl - 1.2, 1.6, 0.8, '#0c0f12', 0.3); // tail
  // Neck with its white necklace, then the head and dagger bill.
  poly(c, [[12.6, wl - 2.4], [14.2, 2.8], [15.4, 3.4], [14.6, wl - 1.4]], '#111518');
  line(c, [[13.4, 4.4], [14.6, 4.2]], 'rgba(240,244,248,0.9)', 0.35); line(c, [[13.6, 4.9], [14.8, 4.7]], 'rgba(240,244,248,0.9)', 0.3);
  ellipse(c, 15, 2.8, 1.9, 1.4, radial(c, 15, 2.8, 1.9, '#24342e', '#0a0e0c'));
  poly(c, [[16.4, 2.6], [19, 3.1], [16.4, 3.5]], '#2a2e32');
  circle(c, 15.5, 2.5, 0.38, '#b0201a');
}

// ---------------------------------------------------------------- River otter

function otter(c: Ctx, chew: boolean) {
  const base = 7.6;
  shadow(c, 9, base - 0.2, 8, 1.3, 0.3);
  const fur = (x0: number, x1: number) => sideLit(c, x0, x1, '#7a5636', '#33220f', '#5a3e26');
  poly(c, [[4, 4.6], [0.2, 6.8], [0.6, 7.2], [4.4, 6.4]], fur(0, 5)); // tail
  rrect(c, 3, 3.2, 11.6, 3.8, 1.9, fur(3, 15));
  ellipse(c, 9, 6, 4.2, 0.8, 'rgba(210,180,140,0.35)');
  for (const x of [4.6, 12.2]) ellipse(c, x, base - 0.5, 1.1, 0.6, '#2a1c10');
  const hy = chew ? 4.8 : 3.8;
  circle(c, 15.2, hy, 2, fur(13.2, 17.2));
  ellipse(c, 16.6, hy + 0.5, 1.2, 0.9, '#b49270');
  circle(c, 17.4, hy + 0.2, 0.36, '#140c06');
  circle(c, 15.6, hy - 0.6, 0.32, '#140c06');
  circle(c, 14.2, hy - 1.6, 0.5, '#4a3220');
  line(c, [[16.8, hy + 0.6], [18.6, hy + 0.2]], 'rgba(230,220,200,0.6)', 0.15); line(c, [[16.8, hy + 0.8], [18.6, hy + 1.1]], 'rgba(230,220,200,0.6)', 0.15);
  if (chew) { ellipse(c, 16.8, hy + 2, 1.8, 0.6, sideLit(c, 15, 18.6, '#dfe6ea', '#7a8a94'), 0.2); circle(c, 13.6, 6.4, 0.6, '#2a1c10'); }
}

// ---------------------------------------------------------------- Birds in flight, seen from above

/** span: 1 = wings flat out (gliding), smaller = mid-beat. */
function eagleTop(c: Ctx, span: number) {
  const cy = 15, half = 13.5 * span;
  const wing = sideLit(c, 6, 18, '#5a4230', '#2a1c12', '#3e2c1e');
  for (const s of [-1, 1]) {
    poly(c, [[8, cy + s * 1.4], [10.5, cy + s * (half * 0.55)], [9.6, cy + s * half], [12.2, cy + s * (half - 0.4)], [12.6, cy + s * (half * 0.92)], [14, cy + s * (half * 0.9)], [15.6, cy + s * (half * 0.45)], [15, cy + s * 1.6]], wing);
    for (let i = 0; i < 4; i++) line(c, [[10 + i * 1.2, cy + s * half * 0.86], [9.8 + i * 1.3, cy + s * (half + 0.4)]], '#1c120a', 0.5);
  }
  poly(c, [[3, cy - 2.4], [7.4, cy - 1.2], [7.4, cy + 1.2], [3, cy + 2.4], [2.2, cy]], '#f2efe6'); // white tail
  ellipse(c, 11.2, cy, 5.2, 2, sideLit(c, 6, 16, '#4e3828', '#24180e'));
  circle(c, 17, cy, 1.9, radial(c, 17, cy, 1.9, '#ffffff', '#d8d4ca'));
  poly(c, [[18.6, cy - 0.7], [20.6, cy], [18.6, cy + 0.7]], '#e8b830');
}
function owlTop(c: Ctx, span: number) {
  const cy = 9, half = 8.4 * span;
  const wing = sideLit(c, 3, 12, '#b0aca4', '#5e5a54', '#8a867e');
  for (const s of [-1, 1]) poly(c, [[4.5, cy + s], [6.2, cy + s * half], [9.2, cy + s * (half - 0.6)], [10.4, cy + s * 1.2]], wing);
  poly(c, [[1.4, cy - 1.4], [4.6, cy - 1], [4.6, cy + 1], [1.4, cy + 1.4]], '#7a766e');
  ellipse(c, 7.4, cy, 3.6, 2, '#8a867e');
  circle(c, 11, cy, 2.2, radial(c, 11, cy, 2.2, '#c8c4bc', '#7a766e'));
}

// ---------------------------------------------------------------- Great grey owl, perched

function owl(c: Ctx, turned: boolean) {
  line(c, [[0, 15.4], [12, 14.6]], '#4a3626', 1.4);
  line(c, [[9, 14.8], [11.6, 12.8]], '#4a3626', 0.7);
  ellipse(c, 6, 10, 3.8, 4.8, sideLit(c, 2, 10, '#bdb9b0', '#64605a', '#8e8a82'));
  for (let i = 0; i < 5; i++) line(c, [[4.4 + i * 0.8, 8.4 + (i % 2) * 0.6], [4.2 + i * 0.8, 13.4]], 'rgba(60,56,52,0.35)', 0.3);
  ellipse(c, 6, 14, 2.6, 0.7, '#6e6a64'); // tail over the branch
  line(c, [[5, 14.6], [5, 15.2]], '#d8b040', 0.4); line(c, [[7, 14.6], [7, 15.2]], '#d8b040', 0.4);
  const fx = turned ? 7.2 : 6;
  circle(c, fx, 5.6, 3.3, radial(c, fx, 5.6, 3.3, '#d6d2ca', '#8a867e'));
  c.strokeStyle = 'rgba(58,54,50,0.38)'; c.lineWidth = 0.22;
  for (const r of [1.2, 2, 2.8]) { c.beginPath(); c.arc(fx - (turned ? 0 : 1.1), 5.5, r * 0.55, 0, Math.PI * 2); c.stroke(); if (!turned) { c.beginPath(); c.arc(fx + 1.1, 5.5, r * 0.55, 0, Math.PI * 2); c.stroke(); } }
  if (turned) {
    circle(c, fx + 1.2, 5.4, 0.62, '#f0d040'); circle(c, fx + 1.3, 5.4, 0.3, '#141010');
  } else {
    circle(c, fx - 1.1, 5.4, 0.62, '#f0d040'); circle(c, fx + 1.1, 5.4, 0.62, '#f0d040');
    circle(c, fx - 1.1, 5.4, 0.3, '#141010'); circle(c, fx + 1.1, 5.4, 0.3, '#141010');
    ellipse(c, fx - 0.9, 8.4, 0.9, 0.45, '#f4f2ee'); ellipse(c, fx + 0.9, 8.4, 0.9, 0.45, '#f4f2ee'); // white "bow tie"
  }
  poly(c, [[fx + (turned ? 2.2 : -0.4), 6.2], [fx + (turned ? 3 : 0.4), 6.2], [fx + (turned ? 2.4 : 0), 7.2]], '#e0c040');
}

// ---------------------------------------------------------------- #58 Camp robbers

/** A grey jay on the ground, side on, facing right: fluffy grey, white face and collar, dark nape. hop: wings half up. */
function jay(c: Ctx, hop: boolean) {
  shadow(c, 5.2, 7.4, 3.2, 0.7, 0.25);
  line(c, [[4.6, 6], [4.4, 7.4]], '#2a2622', 0.35); line(c, [[5.6, 6], [5.8, 7.4]], '#2a2622', 0.35);
  poly(c, [[0.4, 3.4], [2.8, 4.2], [2.8, 5.4], [0.2, 4.6]], '#5e6266'); // long tail
  ellipse(c, 5, 4.6, 3.1, 2, sideLit(c, 2, 8, '#a4a8ac', '#606468'));
  ellipse(c, 6.2, 5.4, 1.8, 1, '#d4d6d6'); // pale breast
  if (hop) poly(c, [[3.4, 4.2], [5.6, 0.8], [6.6, 1.4], [5.4, 4.4]], '#7a7e82');
  else ellipse(c, 4.4, 4.4, 2.2, 1.1, '#7e8286', -0.15);
  circle(c, 7.6, 3, 1.6, radial(c, 7.4, 2.7, 1.6, '#f6f6f4', '#d6d8d8'));
  poly(c, [[6.2, 2.4], [7.8, 1.6], [7.4, 3.2], [6.2, 3.6]], '#3a3c3e'); // dark nape
  circle(c, 8.1, 2.8, 0.34, '#141414');
  poly(c, [[9.1, 2.8], [10, 3.1], [9.1, 3.4]], '#1e1e1e');
}

/** A raven in flight from above, heading right: all black, long fingered wings, wedge tail. */
function ravenTop(c: Ctx, span: number) {
  const cy = 12, half = 11 * span;
  const wing = sideLit(c, 4, 15, '#3a3e46', '#0c0d10', '#1e2026');
  for (const s of [-1, 1]) {
    poly(c, [[6.8, cy + s * 1.2], [8.6, cy + s * (half * 0.6)], [8.2, cy + s * half], [10.6, cy + s * (half - 0.6)], [12.6, cy + s * (half * 0.5)], [12.6, cy + s * 1.4]], wing);
    for (let i = 0; i < 4; i++) line(c, [[8.4 + i * 1.1, cy + s * half * 0.84], [8.2 + i * 1.2, cy + s * (half + 0.5)]], '#08090b', 0.45);
  }
  poly(c, [[1.6, cy - 2.2], [6, cy - 1], [6, cy + 1], [1.6, cy + 2.2], [2.6, cy]], '#121418'); // wedge tail
  ellipse(c, 9.2, cy, 4.2, 1.6, sideLit(c, 5, 13, '#2c3038', '#0a0b0e'));
  circle(c, 13.8, cy, 1.5, '#16181c');
  poly(c, [[15, cy - 0.6], [17, cy], [15, cy + 0.6]], '#202226');
}

/** A fox's or wolf's paw print: a pad and four toes (drawn white, tinted like the others). */
function canidPaw(c: Ctx) {
  ellipse(c, 2.5, 3.2, 1.1, 0.85, '#ffffff');
  for (const [x, y] of [[1.2, 1.6], [2, 0.9], [3, 0.9], [3.8, 1.6]]) circle(c, x, y, 0.48, '#ffffff');
}

// ---------------------------------------------------------------- Prints (drawn white: tinted for snow or mud)

/** #100: a marten's lope: two small five-toed prints side by side, one a little ahead. Travel is up. */
function martenPaws(c: Ctx) {
  for (const [ox, oy] of [[0, 0.8], [2.6, 0]]) {
    ellipse(c, ox + 1.2, oy + 2.4, 0.8, 0.7, '#ffffff');
    for (let i = 0; i < 5; i++) circle(c, ox + 0.2 + i * 0.5, oy + 1.2 - Math.sin((i / 4) * Math.PI) * 0.5, 0.26, '#ffffff');
  }
}
/** #100: a wolverine's print: broad, five toes with claw marks, much wider than a wolf's. */
function wolverinePaw(c: Ctx) {
  ellipse(c, 3.2, 4.2, 2.1, 1.4, '#ffffff');
  for (let i = 0; i < 5; i++) {
    const x = 0.9 + i * 1.15, y = 2.2 - Math.sin((i / 4) * Math.PI) * 0.8;
    circle(c, x, y, 0.55, '#ffffff');
    line(c, [[x, y - 0.5], [x + (i - 2) * 0.12, y - 1.3]], '#ffffff', 0.25);
  }
}
/** #100: a wolf's print: a big oval dog track, four toes and claw dots. */
function wolfPaw(c: Ctx) {
  ellipse(c, 3, 4.1, 1.5, 1.15, '#ffffff');
  for (const [x, y] of [[1.2, 2.3], [2.3, 1.2], [3.7, 1.2], [4.8, 2.3]]) { circle(c, x, y, 0.62, '#ffffff'); circle(c, x + (x - 3) * 0.12, y - 0.95, 0.2, '#ffffff'); }
}
/** #100: scat on a stump or a rock: a dark twist, drawn in its own colours (not tinted). */
function scat(c: Ctx) {
  for (const [x, y, r] of [[1.4, 2.2, 0.75], [2.4, 1.7, 0.7], [3.3, 2.1, 0.62], [4, 1.5, 0.45]]) {
    circle(c, x, y, r, '#2b2018'); circle(c, x - r * 0.3, y - r * 0.3, r * 0.35, '#4a3a2c');
  }
}

function hoof(c: Ctx, big: boolean) {
  const s = big ? 1.35 : 1;
  c.save(); c.scale(s, s);
  ellipse(c, 1.2, 2, 0.75, 1.6, '#ffffff', 0.12);
  ellipse(c, 2.8, 2, 0.75, 1.6, '#ffffff', -0.12);
  c.restore();
}
function bearPaw(c: Ctx) {
  ellipse(c, 3.5, 4.6, 2.4, 1.8, '#ffffff');
  for (let i = 0; i < 5; i++) circle(c, 1.2 + i * 1.15, 1.8 - Math.sin((i / 4) * Math.PI) * 0.7, 0.62, '#ffffff');
}

/** #64: a snowshoe hare's bound: the big hind feet land side by side ahead of the two small front feet. Travel is up. */
function harePrints(c: Ctx) {
  ellipse(c, 1.4, 2, 0.9, 1.8, '#ffffff'); ellipse(c, 3.8, 2, 0.9, 1.8, '#ffffff'); // hind, splayed wide
  ellipse(c, 2.5, 4.9, 0.55, 0.7, '#ffffff'); ellipse(c, 2.7, 6.3, 0.55, 0.7, '#ffffff'); // front, one behind the other
}
/** #64: a grouse's or ptarmigan's 3-toed print. Travel is up. */
function birdPrint(c: Ctx) {
  line(c, [[1.6, 3.2], [1.6, 0.4]], '#ffffff', 0.45);
  line(c, [[1.6, 3.2], [0.3, 1.2]], '#ffffff', 0.45);
  line(c, [[1.6, 3.2], [2.9, 1.2]], '#ffffff', 0.45);
}
/** #64: where a bird dived into the snow to roost: a soft hollow with wingtip brushes either side. */
function roost(c: Ctx) {
  ellipse(c, 4, 2.4, 2.2, 1.5, '#ffffff');
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) line(c, [[4 + s * 2.4, 1.4 + i * 0.7], [4 + s * (3.4 + i * 0.2), 1 + i * 0.9]], '#ffffff', 0.3);
}

/** #65: a small songbird in flight from above, heading right; up: wings raised. */
function sbirdFly(c: Ctx, up: boolean) {
  const cy = 3.5, half = up ? 1.6 : 3.2;
  for (const s of [-1, 1]) poly(c, [[2.6, cy + s * 0.5], [3.4, cy + s * half], [4.6, cy + s * (half - 0.4)], [4.4, cy + s * 0.6]], '#5a5048');
  poly(c, [[0.4, cy - 0.7], [2, cy - 0.4], [2, cy + 0.4], [0.4, cy + 0.7]], '#4a423c');
  ellipse(c, 3.4, cy, 1.8, 0.9, '#6e645a');
  circle(c, 5.4, cy, 0.8, '#2a2622');
}
/** #65: a chickadee perched, side on, facing right: black cap and bib, white cheek, grey back, buff flanks. */
function sbirdPerch(c: Ctx, turned: boolean) {
  line(c, [[2.4, 4.6], [2.2, 5.4]], '#2a2622', 0.3); line(c, [[3, 4.6], [3.2, 5.4]], '#2a2622', 0.3);
  poly(c, [[0.2, 2.8], [1.4, 3.2], [1.4, 3.9], [0, 3.6]], '#6a6e72'); // tail
  ellipse(c, 2.6, 3.6, 1.6, 1.2, sideLit(c, 1, 4, '#9aa0a4', '#5e6266'));
  ellipse(c, 3, 4.1, 1.1, 0.6, '#d8c4a0'); // buff flank
  const hx = turned ? 3.6 : 4;
  circle(c, hx, 2.2, 1.05, '#f2f2ee');
  poly(c, [[hx - 1, 2], [hx - 0.6, 1.1], [hx + 0.8, 1.1], [hx + 1, 1.9]], '#161616'); // cap
  poly(c, [[hx - 0.1, 2.7], [hx + 0.7, 2.6], [hx + 0.3, 3.3]], '#161616'); // bib
  if (!turned) { circle(c, hx + 0.5, 1.9, 0.18, '#000000'); poly(c, [[hx + 1, 2], [hx + 1.6, 2.15], [hx + 1, 2.3]], '#1e1e1e'); }
}

// ---------------------------------------------------------------- A bear at the edge of the light (#93)

/** Only ever seen as a dark bulk beyond the firelight: no detail, just its shape. Faces right. */
function bearShape(c: Ctx) {
  const ink = sideLit(c, 4, 30, '#1b1714', '#070605', '#100d0b');
  for (const [x, top] of [[8.6, 13], [11.6, 13.4], [18.4, 13], [21.4, 13.6]] as const) rrect(c, x - 1.4, top, 2.8, 19.8 - top, 1, '#0b0908');
  ellipse(c, 7.6, 10.8, 5.2, 5, ink); // rump
  ellipse(c, 14, 11.6, 9.4, 5.8, ink); // barrel
  ellipse(c, 19.2, 8.4, 4.6, 3.8, ink); // shoulder hump
  ellipse(c, 24.6, 10.8, 3.6, 3, ink); // head, a little low
  ellipse(c, 27.8, 11.9, 1.9, 1.3, '#0b0908'); // snout
  circle(c, 23.4, 7.9, 1, '#0b0908'); circle(c, 25.4, 8.1, 0.9, '#0b0908'); // ears
}

/** Eyeshine: a tiny soft point, tinted when drawn. */
function eyeshine(c: Ctx) {
  const g = c.createRadialGradient(1, 1, 0, 1, 1, 1);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  circle(c, 1, 1, 1, g);
}

export function makeCritterSprites(scene: Phaser.Scene) {
  for (let f = 0; f < CRITTER_FRAMES; f++) {
    make(scene, `moose_walk${f}`, 32, 28, (c) => moose(c, f, false));
    make(scene, `fox_trot${f}`, 20, 13, (c) => fox(c, f, 'trot'));
    const span = [1, 0.72, 0.5, 0.72][f];
    make(scene, `eagle_fly${f}`, 22, 30, (c) => eagleTop(c, span));
    make(scene, `owl_fly${f}`, 14, 18, (c) => owlTop(c, span));
    make(scene, `raven_fly${f}`, 18, 24, (c) => ravenTop(c, span));
  }
  make(scene, 'jay', 11, 8, (c) => jay(c, false));
  make(scene, 'jay_hop', 11, 8, (c) => jay(c, true));
  make(scene, 'paw_canid', 5, 4, canidPaw);
  make(scene, 'sbird_fly0', 6.4, 7, (c) => sbirdFly(c, false));
  make(scene, 'sbird_fly1', 6.4, 7, (c) => sbirdFly(c, true));
  make(scene, 'sbird', 5.8, 5.6, (c) => sbirdPerch(c, false));
  make(scene, 'sbird_turn', 5.8, 5.6, (c) => sbirdPerch(c, true));
  make(scene, 'hare_print', 5.2, 7.2, harePrints);
  make(scene, 'bird_print', 3.2, 3.6, birdPrint);
  make(scene, 'roost', 8, 4.4, roost);
  make(scene, 'moose_stand', 32, 28, (c) => moose(c, 0, true));
  make(scene, 'moose_feed', 32, 28, (c) => moose(c, 0, true, 'feed'));
  make(scene, 'moose_lie', 32, 28, (c) => moose(c, 0, true, 'lie'));
  make(scene, 'bear_shape', 30, 20, bearShape);
  make(scene, 'eyeshine', 2, 2, eyeshine);
  make(scene, 'fox_stand', 20, 13, (c) => fox(c, 0, 'stand'));
  make(scene, 'fox_look', 20, 13, (c) => fox(c, 0, 'look'));
  make(scene, 'hare_sit', 12, 11, (c) => hare(c, 0));
  make(scene, 'hare_hop', 12, 11, (c) => hare(c, 1));
  make(scene, 'loon', 20, 8, loon);
  make(scene, 'otter', 19, 8, (c) => otter(c, false));
  make(scene, 'otter_chew', 19, 8, (c) => otter(c, true));
  make(scene, 'owl', 12, 16, (c) => owl(c, false));
  make(scene, 'owl_turned', 12, 16, (c) => owl(c, true));
  make(scene, 'ripple', 16, 8, (c) => { c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 0.5; c.beginPath(); c.ellipse(8, 4, 7.4, 3.4, 0, 0, Math.PI * 2); c.stroke(); });
  make(scene, 'hoof', 4, 4, (c) => hoof(c, false));
  make(scene, 'hoof_big', 6, 6, (c) => hoof(c, true));
  make(scene, 'paw_bear', 7, 7, bearPaw);
  make(scene, 'paw_marten', 5, 4, martenPaws);
  make(scene, 'paw_wolverine', 6.6, 6, wolverinePaw);
  make(scene, 'paw_wolf', 6, 6, wolfPaw);
  make(scene, 'scat', 5, 3.2, scat);
}
