/** What's made for a while, such as a hunt's bow, is let go of when it's done with, and not before. */
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { groupShape } from '../src/models';

describe('the hands and bow a hunt has made for it', () => {
  it('aren\'t kept once it\'s over', async () => {
    const one = () => { const g = groupShape({ name: 'riser', corners: 3, attributes: { position: new THREE.BufferAttribute(new Float32Array(9), 3) }, parts: [{ name: 'riser', at: 0, corners: 3, runs: [3], index: [new Uint16Array([0, 1, 2])] }] }); g.dispose(); return new WeakRef(g); };
    setFlagsFromString('--expose_gc'); const collect = runInNewContext('gc') as () => void, over = [one(), one(), one()];
    await new Promise((r) => setTimeout(r)); collect();
    expect(over.map((w) => w.deref())).toEqual([undefined, undefined, undefined]);
  });
});
