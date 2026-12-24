/** What's made for a while, a day's sky or a hunt's bow, is let go of when it's done with, and not before. */
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { cloudPicture, dropClouds } from '../src/clouds';
import { groupShape } from '../src/models';

vi.mock('../src/photos', async (real) => ({ ...await real<object>(), photo: () => ({ naturalWidth: 2, naturalHeight: 4 }) }));

describe('the pictures of the clouds', () => {
  afterEach(() => { dropClouds(); vi.unstubAllGlobals(); });
  it('the one in the sky is kept while the next day\'s comes in, whichever came first', () => {
    let drawn = 0;
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => ({ drawImage() { drawn++; }, getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8Array(w * h * 4) }) }) }) });
    const heaps = cloudPicture('heaps'); let gone = false; heaps.addEventListener('dispose', () => { gone = true; });
    cloudPicture('grey'); // a grey day between two windy ones
    expect(cloudPicture('heaps')).toBe(heaps);
    cloudPicture('wisps'); // and it clears
    expect(gone).toBe(false); expect(cloudPicture('heaps')).toBe(heaps); expect(drawn).toBe(3);
  });
});

describe('the hands and bow a hunt has made for it', () => {
  it('aren\'t kept once it\'s over', async () => {
    const one = () => { const g = groupShape({ name: 'riser', corners: 3, attributes: { position: new THREE.BufferAttribute(new Float32Array(9), 3) }, parts: [{ name: 'riser', at: 0, corners: 3, runs: [3], index: [new Uint16Array([0, 1, 2])] }] }); g.dispose(); return new WeakRef(g); };
    setFlagsFromString('--expose_gc'); const collect = runInNewContext('gc') as () => void, over = [one(), one(), one()];
    await new Promise((r) => setTimeout(r)); collect();
    expect(over.map((w) => w.deref())).toEqual([undefined, undefined, undefined]);
  });
});
