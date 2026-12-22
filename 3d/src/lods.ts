/**
 * Simpler versions of the scanned things and of the survivor's body (made by ../art/lods.mjs): shorter lists of
 * triangles over the very same corners.
 */
import packed from './art/lods.bin?inline';
import type { Scan } from './scans';

export interface Lods { scans: Map<Scan, Uint16Array>; figure: Uint16Array[] }
export function unpackLods(b: Uint8Array): Lods {
  const n = new DataView(b.buffer, b.byteOffset).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))) as { scans: Record<Scan, number>; figure: number[] };
  let at = 4 + n;
  const take = (count: number) => { const s = b.slice(at, at + count * 2); at += count * 2; return new Uint16Array(s.buffer); };
  return { scans: new Map(Object.entries(head.scans).map(([k, c]) => [k as Scan, take(c)])), figure: head.figure.map(take) };
}
let got: Lods | null = null;
export function lods(): Lods {
  if (got) return got;
  const text = atob(packed.slice(packed.indexOf(',') + 1)), b = new Uint8Array(text.length);
  for (let i = 0; i < b.length; i++) b[i] = text.charCodeAt(i);
  return got = unpackLods(b);
}
