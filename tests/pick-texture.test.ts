import { describe, it, expect } from 'vitest';
/** Phaser's own piece of shader, so an update of Phaser that changes it is noticed here. */
import own from '../node_modules/phaser/src/renderer/webgl/shaders/GetTexture-glsl.js?raw';
import { nearestTexture, pickNearest } from '../src/game/pick-texture';

describe('which picture a pixel belongs to', () => {
  it('is asked of Phaser\'s shader by the nearest number, not the exact one', () => {
    expect(own.match(/outTexDatum ==/g)).toHaveLength(2);
    const now = nearestTexture(own);
    expect(now.match(/outTexDatum ==/g)).toBeNull();
    expect(now).toContain('if (outTexDatum < 0.5) return texture2D(uMainSampler[0]'); expect(now).toContain('else if (outTexDatum < float(INDEX) + 0.5) return texture2D(uMainSampler[INDEX]');
    expect(nearestTexture('void main () { gl_FragColor = vec4(1.0); }')).toBe('void main () { gl_FragColor = vec4(1.0); }');
  });
  it('goes for every shader made from then on, and is put in once', () => {
    const made: string[] = []; class R { createProgram(_v: string, f: string): unknown { made.push(f); return this; } }
    pickNearest(R); pickNearest(R); const r = new R(); expect(r.createProgram('', own)).toBe(r);
    expect(made).toEqual([nearestTexture(own)]);
  });
});
