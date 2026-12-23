// Makes src/art/survivor.bin, spruce.bin, flora.bin, wild.bin, camp.bin (at one detail) and the animals' (moose, bear, deer, wolf) from the models built in Blender (./blender/README.md), each part at three
// amounts of detail over the same corners. Needs the meshoptimizer package.
//
//   node art/models.mjs <folder with survivor.glb, moose.glb and so on, and what pictures.py puts there> [names...]        (names: only those)
//
// A file: the length of its head (4 bytes), the head (JSON), then for each group its places (int16, in 1/32767 of `size`), pictures'
// places (uint16), directions (int8), and if it has them colours (uint8, square root of 1/`bright`), the picture's colour there (uint8), joints and weights (uint8 x 4),
// each padded to four bytes; then its triangles (uint16), part by part: near, middling, far.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const [from, ...only] = process.argv.slice(2), { MeshoptSimplifier: M } = createRequire(process.cwd() + '/')('meshoptimizer');
await M.ready;
/** What goes in one mesh; `keep` is the share of triangles left at the two simpler steps, `card` how many corners each lock of hair has, `tone` the small picture its far colours come from. */
const beast = (tone, hide, wet, keep = [0.42, 0.13]) => [{ name: 'hide', tone, keep: [0.45, 0.16], parts: hide }, ...wet.map((name) => ({ name, keep: [0.5, 0.2], parts: [name] })), { name: 'coat', keep, parts: [['coat', 4]] }];
const PLAN = {
  survivor: [
    { name: 'cloth', tone: 'cloth', keep: [0.45, 0.18], parts: ['coat', 'trousers', 'hood', 'boot', 'sole', 'sock', 'laces', 'glove', 'hat', 'band', 'headlamp', 'lens', 'harness', 'buckles', 'pack', 'lid', 'packstraps', 'bedroll'] },
    { name: 'face', tone: 'face', keep: [0.4, 0.14], parts: ['face'] }, { name: 'eyes', keep: [0.4, 0.1], parts: ['eyes'] },
    { name: 'beard', keep: [0.55, 0.25], parts: [['beard', 6], ['tash', 6], ['locks', 6], ['brows', 4]] }, { name: 'fur', keep: [0.5, 0.22], parts: [['ruff', 4], ['pom', 4]] },
  ],
  moose: [{ name: 'hide', tone: 'moose', keep: [0.45, 0.16], parts: ['body', 'ear', 'hoof'] }, { name: 'antler', tone: 'moose', keep: [0.45, 0.16], parts: ['antler'] }, { name: 'eyes', keep: [0.5, 0.2], parts: ['eye'] }, { name: 'coat', keep: [0.42, 0.13], parts: [['coat', 4]] }],
  ...Object.fromEntries(['moosecut', 'moosebare', 'deercut', 'deerbare'].map((n) => [n, [{ name: 'hide', tone: n, keep: [0.42, 0.15], parts: ['body', 'ear', 'hoof', ...(n[0] === 'm' ? ['antler'] : [])] }, { name: 'eye', keep: [0.5, 0.2], parts: ['eye'] }, { name: 'coat', keep: [0.42, 0.13], parts: [['coat', 4]] }]])),
  bear: beast('bear', ['body', 'ear', 'claw'], ['eye', 'nose']), deer: beast('deer', ['body', 'ear', 'hoof'], ['eye']), wolf: beast('wolf', ['body', 'ear', 'claw'], ['eye', 'nose']),
  camp: ['ring', 'coals', 'brand', 'bag', 'blanket', 'pad', 'sack', 'snowshoe', 'fishdry', 'strip', 'strip2', 'fishraw', 'joint', 'hide', 'hearth', 'chimney', 'quinzhee'].map((name) => ({ name, parts: [name] })),
  fox: beast('fox', ['body', 'ear', 'claw'], ['eye', 'nose'], [0.62, 0.24]), hare: beast('hare', ['body', 'ear'], ['eye'], [0.62, 0.24]), otter: beast('otter', ['body', 'ear'], ['eye', 'nose'], [0.62, 0.24]),
  ...Object.fromEntries(['owl', 'grouse', 'jay', 'loon'].map((n) => [n, [{ name: 'hide', tone: n, keep: [0.45, 0.16], parts: ['body', 'beak', ...(n === 'loon' ? [] : ['feet'])] }, { name: 'wing', tone: n, keep: [0.5, 0.2], parts: ['folded'] }, ...['eye', ...(n === 'owl' ? ['pupil'] : [])].map((name) => ({ name, keep: [0.5, 0.2], parts: [name] })), { name: 'coat', keep: [0.6, 0.3], parts: [['coat', 4]] }, { name: 'wingcoat', keep: [0.6, 0.35], parts: [['wingcoat', 4]] }, { name: 'tail', parts: ['tail'] }, ...(n === 'loon' ? [] : [{ name: 'spread', parts: ['spread'] }])]])),
  flora: [['birchwood', '_shade', '_low'], ['birchcrown', '_shade', '_low'], ['sapling', '_low'], ['fern', '_low'], ['grass', '_low'], ['sedge', '_low'], ['bush', '_low'], ['berries'], ['cattail'], ['lingon'], ['fireweed'], ['fringe']].map(([name, ...ends]) => ({ name, parts: [name, ...ends.map((e) => name + e)] })),
  wild: [['snag', 0.4, 0.14], ['stump', 0.45, 0.2], ['stones', 0.5, 0.3], ['shrooms', 0.45, 0.2], ['moss', 0.5, 0.25]].map(([name, ...keep]) => ({ name, tone: 'wild', keep, parts: [name] })),
  spruce: [{ name: 'boughs', parts: ['boughs', 'boughs_shade', 'boughs_low'] }, { name: 'trunk', parts: ['trunk', 'twigs', 'trunk_shade'] }],
};
const pad = (b) => Buffer.concat([b, Buffer.alloc((4 - b.length % 4) % 4)]), raw = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
let seed = 5; const random = () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

for (const [file, groups] of Object.entries(PLAN)) {
  if (only.length && !only.includes(file)) continue;
  const b = readFileSync(`${from}/${file}.glb`), n = b.readUInt32LE(12), g = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n);
  const get = (i) => { const a = g.accessors[i], v = g.bufferViews[a.bufferView], T = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType], k = a.count * { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], at = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), out = Float64Array.from(new T(bin.buffer.slice(at, at + k * T.BYTES_PER_ELEMENT))); out.wide = k / a.count; if (a.normalized) for (let q = 0; q < k; q++) out[q] /= T.BYTES_PER_ELEMENT === 1 ? 255 : 65535; return out; };
  const joints = g.skins?.[0].joints.map((j) => g.nodes[j].name) ?? [], head = { bones: joints, groups: [] }, blobs = [];
  for (const G of groups) {
    const small = G.tone && readFileSync(`${from}/${G.tone}.rgb`);
    /** The picture's colour round a place on it, edges of the unpainted black left out. */
    const tone = small && ((u, v) => { const x = Math.floor(u * 1024), y = Math.floor(v * 1024), sum = [0, 0, 0]; let n = 0; for (let j = y - 2; j <= y + 2; j++) for (let i = x - 2; i <= x + 2; i++) { const at = (Math.min(1023, Math.max(0, j)) * 1024 + Math.min(1023, Math.max(0, i))) * 3; if (small[at] + small[at + 1] + small[at + 2] < 6) continue; n++; for (let k = 0; k < 3; k++) sum[k] += small[at + k]; } return sum.map((q) => q / Math.max(1, n)); });
    const P = [], N = [], UV = [], C = [], J = [], W = [], parts = [], lists = [];
    for (const q of G.parts) {
      const [name, card] = Array.isArray(q) ? q : [q], p = g.meshes.find((m) => m.name === name).primitives[0], at = P.length / 3, A = p.attributes, pos = get(A.POSITION), nor = get(A.NORMAL), uv = get(A.TEXCOORD_0), index = Uint32Array.from(get(p.indices)), count = pos.length / 3;
      // Under the coat's skirt the legs are drawn in a little, so they don't come through it when it's crouched in.
      if (name === 'trousers') for (let i = 0; i < pos.length; i += 3) { const t = Math.min(1, Math.max(0, (pos[i + 1] - 0.68) / 0.12)), k = 0.022 * t * t * (3 - 2 * t); for (let c = 0; c < 3; c++) pos[i + c] -= nor[i + c] * k; }
      for (const v of pos) P.push(v); for (const v of nor) N.push(v); for (const v of uv) UV.push(v);
      if (A.COLOR_0 !== undefined) { const c = get(A.COLOR_0); for (let i = 0; i < count; i++) C.push(c[i * c.wide], c[i * c.wide + 1], c[i * c.wide + 2]); }
      if (A.JOINTS_0 !== undefined) { for (const v of get(A.JOINTS_0)) J.push(v); for (const v of get(A.WEIGHTS_0)) W.push(v); }
      let steps = [index];
      if (card) {
        // Locks in no order, so any first few of them cover it all, only thinner.
        const by = Array.from({ length: count / card }, () => []); for (let i = 0; i < index.length; i += 3) by[Math.floor(index[i] / card)].push(index[i], index[i + 1], index[i + 2]);
        for (let i = by.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [by[i], by[j]] = [by[j], by[i]]; }
        steps = [1, ...G.keep].map((k) => Uint32Array.from(by.slice(0, Math.ceil(by.length * (name === 'brows' ? 1 : k))).flat()));
      } else if (G.keep) {
        // Close to, its place on the picture is kept and seams stay seams; from far off there's no picture, so only shape and colour count.
        const V = Float32Array.from(pos), near = new Float32Array(count * 5), far = new Float32Array(count * 6);
        for (let i = 0; i < count; i++) { for (let k = 0; k < 3; k++) { near[i * 5 + k] = far[i * 6 + k] = nor[i * 3 + k]; if (tone) far[i * 6 + 3 + k] = tone(uv[i * 2], uv[i * 2 + 1])[k] / 255; } near[i * 5 + 3] = uv[i * 2]; near[i * 5 + 4] = uv[i * 2 + 1]; }
        const want = (k) => Math.round(index.length / 3 * k) * 3;
        steps.push(M.simplifyWithAttributes(index, V, 3, near, 5, [0.2, 0.2, 0.2, 1.5, 1.5], null, want(G.keep[0]), 1)[0], M.simplifyWithAttributes(index, V, 3, far, 6, [0.2, 0.2, 0.2, 0.15, 0.15, 0.15], null, want(G.keep[1]), 1, ['Permissive'])[0]);
      }
      parts.push({ name, at, corners: count, runs: steps.map((s) => s.length) }); lists.push(...steps.map((s) => Uint16Array.from(s, (i) => i + at)));
    }
    const count = P.length / 3, size = P.reduce((a, v) => Math.max(a, Math.abs(v)), 0), bright = C.reduce((a, v) => Math.max(a, v), 0);
    if (count > 65535) throw new Error(`${file} ${G.name}: too many corners`);
    const lo = UV.reduce((a, v) => Math.min(a, v), 0), hi = UV.reduce((a, v) => Math.max(a, v), 1);
    const weights = new Uint8Array(W.length); for (let i = 0; i < W.length; i += 4) { let left = 255, big = i; for (let k = i; k < i + 4; k++) { weights[k] = Math.round(W[k] * 255); left -= weights[k]; if (W[k] > W[big]) big = k; } weights[big] += left; }
    for (const a of [Int16Array.from(P, (v) => Math.round(v / size * 32767)), Uint16Array.from(UV, (v) => Math.round((v - lo) / (hi - lo) * 65535)), Int8Array.from(N, (v) => Math.round(Math.max(-1, Math.min(1, v)) * 127)), ...(C.length ? [Uint8Array.from(C, (v) => Math.round(Math.sqrt(Math.max(0, v) / bright) * 255))] : []), ...(tone ? [Uint8Array.from(Array.from({ length: count }, (_, i) => tone(UV[i * 2], UV[i * 2 + 1])).flat())] : []), ...(J.length ? [Uint8Array.from(J), weights] : []), ...lists]) blobs.push(pad(raw(a)));
    head.groups.push({ name: G.name, corners: count, size, uv: [lo, hi], bright, tone: !!tone, bones: !!J.length, parts });
    console.log(file, G.name, count, 'corners;', [0, 1, 2].map((k) => parts.reduce((a, p) => a + (p.runs[k] ?? 0), 0) / 3).join(' / '), 'triangles');
  }
  const text = Buffer.from(JSON.stringify(head)), full = Buffer.concat([text, Buffer.alloc((4 - text.length % 4) % 4, 32)]), len = Buffer.alloc(4); len.writeUInt32LE(full.length);
  const all = Buffer.concat([len, full, ...blobs]); writeFileSync(fileURLToPath(new URL(`../src/art/${file}.bin`, import.meta.url)), all); console.log(all.length >> 10, 'KB');
}
