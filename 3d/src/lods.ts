/**
 * Simpler versions of the scanned things and of the survivor's body (made by ../art/lods.mjs): shorter lists of
 * triangles over the very same corners.
 */
import file from './art/lods.bin?url';
import { packed } from './packed';
import type { Scan } from './scans';

export interface Lods { scans: Map<Scan, Uint16Array>; figure: Uint16Array[] }
export function unpackLods(b: Uint8Array): Lods {
  const n = new DataView(b.buffer, b.byteOffset).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))) as { scans: Record<Scan, number>; figure: number[] };
  let at = 4 + n;
  const take = (count: number) => { const s = b.slice(at, at + count * 2); at += count * 2; return new Uint16Array(s.buffer); };
  return { scans: new Map(Object.entries(head.scans).map(([k, c]) => [k as Scan, take(c)])), figure: head.figure.map(take) };
}
let coming: Promise<Lods | null> | null = null;
/** Fetches them, once. Never rejects: null if they can't be had, and then everything is drawn in full. */
export function loadLods(): Promise<Lods | null> { return coming ??= packed(file).then(unpackLods).catch(() => null); }
