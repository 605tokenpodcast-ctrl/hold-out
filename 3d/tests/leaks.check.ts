/** What's made for a while is let go of when it's done with, and not before. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cloudPicture, dropClouds } from '../src/clouds';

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
