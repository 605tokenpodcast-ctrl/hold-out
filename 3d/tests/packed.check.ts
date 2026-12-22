/** #156: the packed shapes and sounds arrive whole however they're sent: plain, gzipped, or written into the script. */
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { packed } from '../src/packed';

const dir = (p: string) => new URL(`../src/${p}`, import.meta.url), raw = new Uint8Array(readFileSync(dir('art/scans.bin'))), same = (b: Uint8Array) => expect(Buffer.from(b).equals(Buffer.from(raw))).toBe(true);
afterEach(() => { vi.unstubAllGlobals(); });

describe('packed files', () => {
  it('reads a plain file, a gzipped one, and one in the script', async () => {
    vi.stubGlobal('fetch', async () => new Response(raw)); same(await packed('/a.bin'));
    vi.stubGlobal('fetch', async () => new Response(gzipSync(raw))); same(await packed('/a.bin'));
    vi.stubGlobal('DecompressionStream', undefined); same(await packed('/a.bin')); // an older Safari
    vi.stubGlobal('fetch', () => { throw new Error('no network'); }); same(await packed(`data:application/octet-stream;base64,${Buffer.from(raw).toString('base64')}`));
  });
  it('asks twice, then gives up', async () => {
    let n = 0;
    vi.stubGlobal('fetch', async () => (n++ ? new Response(raw) : Promise.reject(new Error('dropped')))); same(await packed('/a.bin')); expect(n).toBe(2);
    n = 0; vi.stubGlobal('fetch', async () => { n++; return new Response('', { status: 404 }); }); await expect(packed('/a.bin')).rejects.toThrow('404'); expect(n).toBe(2);
  });
  it('none of them looks gzipped before the build zips it, or is written into the script by its import', () => {
    for (const f of readdirSync(dir('art/')).filter((n) => n.endsWith('.bin'))) { const b = readFileSync(dir(`art/${f}`)); expect(b[0] === 0x1f && b[1] === 0x8b, f).toBe(false); }
    for (const f of readdirSync(dir('.')).filter((n) => n.endsWith('.ts'))) expect(readFileSync(dir(f), 'utf8'), f).not.toMatch(/\.bin\?inline/);
  });
});
