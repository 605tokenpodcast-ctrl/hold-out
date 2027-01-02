/**
 * Fallen birch leaves as they lie in autumn: over each other, thick under the crowns and thinner out in the open, with the dark ground in the gaps. `carpet` is a square of them for the
 * ground's own picture, laid leaf by leaf from the same photographs as the single ones that lie about (flora.ts); `fallen` is how many there are at each place, by where the birches stand. Looks only.
 */
import { S, clamp, rand } from './kit';

/** How many metres of ground the square shows. */
export const CARPET = 1.3;
/** How many leaves lie in it, and the squares of the picture (four across) that hold the leaves themselves. */
const LIE = 1300, KINDS = 8;

/**
 * Two numbers a spot, `n` across: how light it is there (128 is a leaf's own middle), and how far down the heap the leaf on top there lies (0 the last that fell; 255 no leaf). So whoever draws
 * it can lay down as many of them as there should be, and always whole ones; and what fell last is yellow yet, what lies under it brown. `px`: the picture of the leaves, `m` dots a side.
 */
export function carpet(n: number, px?: ArrayLike<number>, m = 512): Uint8Array {
  const N = Math.max(512, n), tone = new Float32Array(N * N).fill(0.3), rank = new Float32Array(N * N).fill(1), r = rand(77), out = new Uint8Array(n * n * 2), q = m / 4, mean: number[] = [], bright = Float32Array.from({ length: 1021 }, (_, i) => (i / 1020) ** 2.2), light = (i: number) => bright[Math.round((px![i] * 0.3 + px![i + 1] * 0.59 + px![i + 2] * 0.11) * 4)];
  if (px) for (let k = 0; k < KINDS; k++) { let sum = 0, many = 0; for (let y = 0; y < q; y += 2) for (let x = 0; x < q; x += 2) { const i = ((Math.floor(k / 4) * q + y) * m + k % 4 * q + x) * 4; if (px[i + 3] > 128) { sum += light(i); many++; } } mean.push(many ? sum / many : 1); }
  const wrap = (v: number) => ((v % N) + N) % N;
  const hit = new Float32Array(3 * (2 * Math.ceil(0.061 / CARPET * N) + 3) ** 2);
  for (let l = 0; l < LIE; l++) {
    const k = Math.floor(r() * KINDS), half = (0.028 + 0.014 * r()) / CARPET * N, a = r() * 6.2832, cs = Math.cos(a), sn = Math.sin(a), X = r() * N, Y = r() * N, lot = 0.72 + 0.5 * r(), lx = (r() - 0.5) * 0.9, ly = (r() - 0.5) * 0.9, fold = (r() - 0.5) * 0.6, flat = 0.62 + 0.38 * r(), R = Math.ceil(half * 1.45), twig = l % 24 === 0;
    const ink = (u: number, v: number): number => { // how light it is at a place on it (-1..1), or below 0 where it isn't
      if (twig) return Math.abs(v + 0.12 * Math.sin(u * 2.6)) < 0.05 && Math.abs(u) < 1.4 ? 0.55 : -1;
      if (Math.abs(u) >= 1 || Math.abs(v) >= 1) return -1;
      if (!px) return (Math.abs(u) / 0.66) ** 1.6 + (Math.abs(v + 0.1) / 0.85) ** 1.8 < 1 ? 1 : -1;
      const i = ((Math.floor(k / 4) * q + Math.min(q - 1, Math.floor((v + 1) / 2 * q))) * m + k % 4 * q + Math.min(q - 1, Math.floor((u + 1) / 2 * q))) * 4; return px[i + 3] > 128 ? Math.min(1.8, light(i) / mean[k]) : -1;
    };
    let many = 0; const reach = (long: number, k: number, off: number): [number, number] => { if (Math.abs(k) < 1e-6) return Math.abs(off) < long ? [-R, R] : [1, 0]; const p = (-long - off) / k, q = (long - off) / k; return p < q ? [p, q] : [q, p]; };
    for (let y = -R; y <= R; y++) {
      const [a0, a1] = twig ? [-R, R] : reach(half * flat, cs, y * sn), [b0, b1] = twig ? [-R, R] : reach(half, -sn, y * cs);
      for (let x = Math.max(-R, Math.ceil(Math.max(a0, b0))), to = Math.min(R, a1, b1); x <= to; x++) {
        const u = (x * cs + y * sn) / half / flat, v = (-x * sn + y * cs) / half, i = ink(u, v); if (i < 0) continue;
        hit[many++] = x; hit[many++] = y; hit[many++] = i * lot * (1 + (lx * u + ly * v) * 0.45 + fold * Math.sign(u) * 0.5);
      }
    }
    // (it stands off what it lies on, which is in its shade along one side)
    const X0 = Math.floor(X), Y0 = Math.floor(Y); for (let h = 0; h < many; h += 3) tone[wrap(Y0 + hit[h + 1] + 3) * N + wrap(X0 + hit[h] + 2)] *= 0.62;
    for (let h = 0; h < many; h += 3) { const at = wrap(Y0 + hit[h + 1]) * N + wrap(X0 + hit[h]); tone[at] = hit[h + 2]; rank[at] = 1 - l / LIE; }
  }
  const up = N / n; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 2; let a = 0, b = 0; for (let v = 0; v < up; v++) for (let u = 0; u < up; u++) { const k = (y * up + v) * N + x * up + u; a += tone[k]; b += rank[k]; } out[i] = clamp(a / up / up * 128, 0, 255); out[i + 1] = b / up / up * 255; }
  return out;
}

/** How thick they lie, for a map of `n` spots a side that begins at `x0` tiles and is `wide` by `high` of them: 0 none .. 255 heaped. Most come straight down; the wind takes some further. */
export function fallen(n: number, x0: number, wide: number, high: number, birches: readonly { x: number; y: number }[]): Uint8Array {
  const sum = new Float32Array(n * n), kx = n / wide, ky = n / high, FAR = 15 / S;
  for (const b of birches) { const X = b.x + 0.5, Y = b.y + 0.5;
    for (let j = Math.max(0, Math.floor((Y - FAR - x0) * ky)); j <= Math.min(n - 1, (Y + FAR - x0) * ky); j++) for (let i = Math.max(0, Math.floor((X - FAR - x0) * kx)); i <= Math.min(n - 1, (X + FAR - x0) * kx); i++) {
      const d = Math.hypot((i + 0.5) / kx + x0 - X, (j + 0.5) / ky + x0 - Y) * S; sum[j * n + i] += 0.95 * Math.exp(-((d / 3.2) ** 2)) + 0.22 * Math.exp(-((d / 7.5) ** 2));
    } }
  return Uint8Array.from(sum, (v) => 255 * (1 - Math.exp(-1.5 * v)));
}
