/// <reference lib="webworker" />
// Paints ground chunks off the main thread, so walking stays smooth on phones.
import { groundField, GroundPainter, type GroundLook } from './ground';

let painter: GroundPainter | null = null;

self.onmessage = (e: MessageEvent) => {
  const m = e.data as { type: 'world'; tiles: Uint8Array; w: number; h: number; seed: number; spruce?: Uint8Array; heights?: Uint8Array } | { type: 'paint'; key: string; cx: number; cy: number; look: GroundLook; tag: string };
  if (m.type === 'world') { painter = new GroundPainter(groundField(m.tiles, m.w, m.h, m.seed, m.spruce, m.heights)); return; }
  if (!painter) return;
  const buf = painter.paint(m.cx, m.cy, m.look);
  (self as unknown as Worker).postMessage({ key: m.key, cx: m.cx, cy: m.cy, tag: m.tag, buf }, [buf.buffer]);
};
