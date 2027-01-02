/** Pictures given to the graphics card one at a time, unpacked on the side (../src/handover.ts). */
import * as THREE from 'three';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { HandOver, shown } from '../src/handover';

class Img { constructor(public src: string, public width = 8, public height = 8) { } }
const card = () => { const at = new Map<THREE.Texture, { __version?: number }>(), sent: [THREE.Texture, unknown][] = []; return { sent, r: { properties: { get: (t: THREE.Texture) => at.get(t) ?? (at.set(t, {}), at.get(t)!) }, initTexture(t: THREE.Texture) { sent.push([t, t.image]); at.get(t)!.__version = t.version; } } as unknown as THREE.WebGLRenderer }; };
const pic = (src: string, w = 8) => { const t = new THREE.Texture(new Img(src, w) as unknown as HTMLImageElement); t.flipY = false; t.needsUpdate = true; return t; }, settle = () => new Promise((r) => { setTimeout(r, 5); });
let closed = 0; const bitmap = { width: 8, height: 8, close() { closed++; } };
beforeEach(() => { closed = 0; vi.stubGlobal('HTMLImageElement', Img); vi.stubGlobal('fetch', (src: string) => (src === 'gone' ? Promise.reject(new Error('offline')) : Promise.resolve({ blob: () => Promise.resolve({}) }))); vi.stubGlobal('createImageBitmap', () => Promise.resolve(bitmap)); });
afterEach(() => { vi.unstubAllGlobals(); });

it('sends each once, unpacked, one to a picture, and leaves the texture its own file to send again from', async () => {
  const { r, sent } = card(), h = new HandOver(r), a = pic('a'), b = pic('b'), own = a.image; h.add([a, b, a]); expect(h.wants([a])).toBe(true);
  h.step(0); expect(sent).toHaveLength(0); await settle(); h.step(10); expect(sent).toEqual([[a, bitmap]]); expect(a.image).toBe(own); expect(closed).toBe(1); expect(h.has(a)).toBe(true); expect(h.wants([a])).toBe(false); expect(h.wants([b])).toBe(true);
  h.step(20); await settle(); h.step(30); expect(sent, 'nothing waits for it, so it takes its time').toHaveLength(1); h.step(400); await settle(); h.step(410); expect(sent[1][0]).toBe(b); h.add([a, b]); expect(h.wants([a, b])).toBe(false);
});
it('sends what something waits for first, and at once', async () => {
  const { r, sent } = card(), h = new HandOver(r), [a, b, c] = ['a', 'b', 'c'].map((s) => pic(s)); h.add([a, b]); h.add([c, b], true);
  for (let i = 0; i < 4; i++) { h.step(i); await settle(); h.step(i); } expect(sent.map(([t]) => t)).toEqual([c, b]); h.step(900); await settle(); h.step(901); expect(sent[2][0]).toBe(a);
});
it('sends it as it is when it cannot be unpacked: offline, of another size, painted, or upside down', async () => {
  const { r, sent } = card(), h = new HandOver(r), gone = pic('gone'), half = pic('a', 16), flipped = pic('b'), painted = new THREE.DataTexture(new Uint8Array(4), 1, 1); flipped.flipY = true; painted.needsUpdate = true;
  h.add([gone, half, flipped, painted], true); for (let i = 0; i < 8; i++) { h.step(i); await settle(); } expect(sent.map(([t, im]) => [t, im === t.image])).toEqual([[gone, true], [half, true], [flipped, true], [painted, true]]);
});
it('finds the pictures a material shows', () => { const map = pic('a'), m = new THREE.MeshLambertMaterial({ map, normalMap: pic('b') }); expect(shown(m)).toContain(map); expect(shown(m)).toHaveLength(2); expect(shown(new THREE.MeshLambertMaterial({ map: new THREE.Texture() }))).toHaveLength(0); });
