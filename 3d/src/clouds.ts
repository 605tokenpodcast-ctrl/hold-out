/**
 * The clouds: photographed ones (../art/clouds.py), a picture for each kind of sky, laid over the sky's own colours and turned so
 * their sun is the game's. The pictures say how much of the sky a cloud covers and how lit it is; sky.ts says what colour that is now.
 */
import * as THREE from 'three';
import type { Weather } from '../../src/sim/climate';
import { hashXY } from '../../src/game/art/noise';
import { photo } from './photos';

export type CloudName = 'wisps' | 'puffs' | 'heaps' | 'broken' | 'grey';
/** A picture, and how much of it shows, 0..1. */
export interface Clouds { name: CloudName; much: number }

/** The clouds of a day: high wisps, small puffs or next to none when it's clear, heaped or broken ones on the wind, a whole ceiling otherwise. */
export function cloudsFor(seed: number, day: number, w: Weather): Clouds {
  const h = hashXY(day, 77, seed) / 4294967296;
  if (w === 'clear') return h < 0.45 ? { name: 'wisps', much: 0.35 + 0.9 * h } : h < 0.85 ? { name: 'puffs', much: 0.95 } : { name: 'puffs', much: 0.15 };
  if (w === 'wind') return { name: h < 0.55 ? 'heaps' : 'broken', much: 1 };
  return { name: 'grey', much: 1 };
}

/** For shaders: how much cloud there is somewhere in the sky (x) and how lit it is (y). `at`: the bearing, atan(z, x). */
export const CLOUDS = `
  uniform sampler2D cloudA, cloudB; uniform float cloudT, sunAt; uniform vec2 cloudK;
  vec2 clouds(float at, float up) {
    vec2 q = vec2((at - sunAt) / 6.2831853 + 0.5, up); vec2 a = texture2D(cloudA, q).rg * vec2(cloudK.x, 1.0);
    if (cloudT > 0.0) { vec2 b = texture2D(cloudB, q).rg * vec2(cloudK.y, 1.0); a = vec2(mix(a.x, b.x, cloudT), mix(a.y * a.x, b.y * b.x, cloudT) / max(mix(a.x, b.x, cloudT), 0.001)); }
    return a * vec2(0.35 + 0.65 * smoothstep(0.0, 0.10, up), 1.0); // thinner low down, through all that air
  }`;

function texture(data: Uint8Array<ArrayBuffer>, w: number, h: number): THREE.DataTexture {
  const t = new THREE.DataTexture(data, w, h, THREE.RGFormat);
  t.wrapS = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}
export const NO_CLOUDS = texture(new Uint8Array([0, 0]), 1, 1);
const made = new Map<CloudName, THREE.Texture>();
/** The picture as a texture, made the first day it's wanted; the last two used are kept. Without the photo, a clear sky or a plain grey one. */
export function cloudPicture(name: CloudName): THREE.Texture {
  let t = made.get(name);
  if (t) { made.delete(name); made.set(name, t); return t; } // the one in the sky now is the last to go
  const im = photo(`sky_${name}`);
  if (im) {
    const w = im.naturalWidth, h = im.naturalHeight / 2, c = document.createElement('canvas'); c.width = w; c.height = h * 2;
    const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, w, h * 2).data, out = new Uint8Array(w * h * 2);
    for (let k = 0; k < 2; k++) for (let j = 0; j < h; j++) for (let i = 0, p = (k * h + j) * w * 4, o = (h - 1 - j) * w * 2 + k; i < w; i++, p += 4, o += 2) out[o] = d[p];
    t = texture(out, w, h);
  } else t = name === 'grey' ? texture(new Uint8Array([255, 128]), 1, 1) : NO_CLOUDS;
  for (const [k, old] of made) if (made.size >= 2) { if (old !== NO_CLOUDS) old.dispose(); made.delete(k); }
  made.set(name, t);
  return t;
}
export function dropClouds() { for (const t of made.values()) if (t !== NO_CLOUDS) t.dispose(); made.clear(); }
