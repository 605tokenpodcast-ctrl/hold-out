// Makes src/art/survivor.bin, spruce.bin, spruce2.bin, spruce3.bin, spruce4.bin, flora.bin, wild.bin, rocks.bin, camp.bin, larder.bin, bedding.bin, bow.bin, rides.bin, medic.bin, tools.bin, sled.bin, fishing.bin, stores.bin, roofs.bin, fallen.bin, wood.bin, handtools.bin, cabinfront.bin, iceslabs.bin, lodge.bin, shrooms.bin, logsnow.bin (at one detail) and birchstump.bin (at one detail) and the animals' (moose, bear, deer, wolf) from the models built in Blender (./blender/README.md), each part at three
// amounts of detail over the same corners. Needs the meshoptimizer package.
//
//   node art/models.mjs <folder with survivor.glb, moose.glb and so on, and what pictures.py puts there> [names...]        (names: only those)
//
// A file: the length of its head (4 bytes), the head (JSON), then for each group its places (int16, in 1/32767 of `size`), pictures'
// places (uint16), directions (int8), and if it has them colours (uint8, square root of 1/`bright`), the picture's colour there (uint8), joints and weights (uint8 x 4),
// each padded to four bytes; then its triangles (uint16), part by part: near, middling, far. A face also has stains (two of uint8 x 3 a corner:
// face_needs_a and _b under it), after the picture's colour, and last come the shapes it can pull (`morphs`): for each the corners that move (uint16), how far (int16 x 3,
// in 1/32767 of its `size`), and if `turns`, how their directions change (int8 x 3, in 2/127).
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
    { name: 'face', tone: 'face', stains: ['face_needs_a', 'face_needs_b'], turns: true, keep: [0.34, 0.16], parts: ['face'] }, { name: 'eyes', keep: [0.45, 0.2], parts: ['eyes', 'mouth', 'bandage'] },
    { name: 'beard', keep: [0.55, 0.25], parts: [['beard', 6], ['tash', 6], ['locks', 6], ['brows', 4]] }, { name: 'fur', keep: [0.5, 0.22], parts: [['ruff', 4], ['pom', 4]] },
  ],
  moose: [{ name: 'hide', tone: 'moose', keep: [0.45, 0.16], parts: ['body', 'ear', 'hoof'] }, { name: 'antler', tone: 'moose', keep: [0.45, 0.16], parts: ['antler'] }, { name: 'eyes', keep: [0.5, 0.2], parts: ['eye'] }, { name: 'coat', keep: [0.42, 0.13], parts: [['coat', 4]] }],
  ...Object.fromEntries(['moosecut', 'moosebare', 'deercut', 'deerbare'].map((n) => [n, [{ name: 'hide', tone: n, keep: [0.42, 0.15], parts: ['body', 'ear', 'hoof', ...(n[0] === 'm' ? ['antler'] : [])] }, { name: 'eye', keep: [0.5, 0.2], parts: ['eye'] }, { name: 'coat', keep: [0.42, 0.13], parts: [['coat', 4]] }]])),
  bear: beast('bear', ['body', 'ear', 'claw'], ['eye', 'nose']), deer: beast('deer', ['body', 'ear', 'hoof'], ['eye']), wolf: beast('wolf', ['body', 'ear', 'claw'], ['eye', 'nose']),
  camp: ['snowshoe', 'fishraw', 'joint', 'hide'].map((name) => ({ name, parts: [name] })),
  bedding: ['bag', 'blanket', 'blanketlow', 'pad', 'robe', 'robelow', 'drawn'].map((name) => ({ name, parts: [name] })),
  stack: ['hearth', 'chimney'].map((name) => ({ name, parts: [name] })), // (then into camp.bin: blender/stack/3_into_camp.mjs)
  larder: ['sack', 'sack2', 'sack3', 'jerky1', 'jerky2', 'jerky3', 'strip', 'slice1', 'slice2', 'slice3', 'split1', 'split2', 'split3', 'snarebrush'].map((name) => ({ name, parts: [name] })),
  fox: beast('fox', ['body', 'ear', 'claw'], ['eye', 'nose'], [0.62, 0.24]), hare: beast('hare', ['body', 'ear'], ['eye'], [0.62, 0.24]), otter: beast('otter', ['body', 'ear'], ['eye', 'nose'], [0.62, 0.24]),
  ...Object.fromEntries(['owl', 'grouse', 'jay', 'raven', 'loon'].map((n) => [n, [{ name: 'hide', tone: n, keep: [0.45, 0.16], parts: ['body', 'beak', ...(n === 'loon' ? [] : ['feet'])] }, { name: 'wing', tone: n, keep: [0.5, 0.2], parts: ['folded'] }, ...['eye', ...(n === 'owl' ? ['pupil'] : [])].map((name) => ({ name, keep: [0.5, 0.2], parts: [name] })), { name: 'coat', keep: [0.6, 0.3], parts: [['coat', 4]] }, { name: 'wingcoat', keep: [0.6, 0.35], parts: [['wingcoat', 4]] }, { name: 'tail', parts: ['tail'] }, ...(n === 'loon' ? [] : [{ name: 'spread', parts: ['spread'] }])]])),
  // Only ever seen on the wing, so it has no folded ones.
  ...Object.fromEntries(['eagle'].map((n) => [n, [{ name: 'hide', tone: n, keep: [0.45, 0.16], parts: ['body', 'beak', 'feet'] }, { name: 'eye', keep: [0.5, 0.2], parts: ['eye'] }, { name: 'coat', keep: [0.6, 0.3], parts: [['coat', 4]] }, { name: 'tail', parts: ['tail'] }, { name: 'spread', parts: ['spread'] }]])),
  flora: [['birchwood', '_shade', '_low'], ['birchcrown', '_shade', '_low'], ['birchwood2', '_shade', '_low'], ['birchcrown2', '_shade', '_low'], ['grass', '_low'], ['sedge', '_low'], ['bush', '_low'], ['heath', '_low'], ['heath2', '_low'], ['berries'], ['cattail', '_low'], ['plumes', '_low'], ['fescue', '_low']].map(([name, ...ends]) => ({ name, parts: [name, ...ends.map((e) => name + e)] })),
  wild: [['snag', 0.4, 0.14], ['stump', 0.45, 0.2], ['shrooms', 0.45, 0.2], ['moss', 0.5, 0.25]].map(([name, ...keep]) => ({ name, tone: 'wild', keep, parts: [name] })),
  guts: [{ name: 'guts', tone: 'guts', keep: [0.4, 0.12], parts: ['guts'] }],
  birchstump: ['cut', 'bark'].map((n) => ({ name: 'birchstump_' + n, parts: ['', '_shade', '_low'].map((e) => `birchstump_${n}${e}`) })),
  rocks: [['big', 0.2, 0.05], ['mid', 0.25, 0.09], ['small', 0.34, 0.16], ['cobble', 0.32, 0.15]].flatMap(([kind, ...keep]) => [1, 2, 3].map((i) => ({ name: kind + i, keep, parts: [kind + i] }))),
  bow: ['riser', 'limb_up', 'limb_low', 'arrow', 'fork', 'pouch', 'glove_left', 'glove_right'].map((name) => ({ name, turns: name.startsWith('limb'), parts: [name] })),
  rides: ['plane', 'plane_glass', 'prop', 'floats', 'skis', 'ski', 'tailski', 'heli', 'heli_glass', 'rotor', 'tailrotor', 'boat'].map((name) => ({ name, parts: [name] })),
  medic: [{ name: 'headgear', tone: 'medic', keep: [0.5, 0.2], parts: ['helmet', 'goggles', 'chinstrap'] }],
  tools: ['axe', 'hatchet', 'knife', 'saw', 'lash', 'bowgrip', 'bowlimb', 'bowtip', 'bowstring', 'quiver', 'pot', 'potup', 'pan', 'mug'].map((name) => ({ name, parts: [name] })),
  handtools: ['chisel', 'rod', 'stick', 'whittle', 'radio'].map((name) => ({ name, parts: [name] })),
  sled: ['sled', 'load'].map((name) => ({ name, weighed: name === 'sled', parts: [name] })),
  fishing: ['rim', 'water', 'skin', 'sticks', 'set', 'up', 'net', 'netice', 'weed1', 'weed2', 'weed3'].map((name) => ({ name, parts: [name] })),
  stores: ['rack', 'rackcord', 'cachelow', 'cachelowcord', 'cachetop', 'cachetopcord', 'snare', 'snarecord', 'snarebough', 'wire', 'wirelost', 'noose', 'nooselost', 'bait', 'cairnsnow1', 'cairnsnow2', 'cairnsnow3'].map((name) => ({ name, parts: [name] })),
  roofs: ['aframe', 'aframemore', 'aframepoles', 'debris', 'debrisboughs', 'debrissticks', 'debrisleaves', 'debrispokes', 'debrisbrush', 'debrisproud', 'bed', 'snowheap', 'coals', 'brand1', 'brand2', 'ashbed'].map((name) => ({ name, parts: [name] })),
  fallen: ['torn', 'snapped', 'sunk', 'standing', 'lichen'].map((name) => ({ name, parts: [name, name + '_low'] })),
  shrooms: [{ name: 'shrooms', parts: ['shrooms'] }],
  logsnow: ['torn', 'snapped', 'sunk'].map((name) => ({ name, bare: true, parts: [name] })),
  lodge: ['lodgeheap', ...[0, 1, 2, 3, 4].map((k) => 'lodgestick' + k)].map((name) => ({ name, parts: [name] })),
  iceslabs: ['slab0', 'slab1', 'slab2'].map((name) => ({ name, parts: [name] })),
  cabinfront: ['front', 'front_plain', 'pane', 'door', 'door_plain', 'room', 'room_plain', 'floor'].map((name) => ({ name, parts: [name] })),
  wood: ['round1', 'round2', 'half1', 'half2', 'quarter1', 'quarter2', 'quarter3', 'block', 'chips', 'kindling'].map((name) => ({ name, parts: [name] })),
  ...Object.fromEntries(['spruce', 'spruce2', 'spruce3', 'spruce4'].map((n) => [n, [{ name: 'boughs', parts: ['boughs', 'boughs_shade', 'boughs_low'] }, { name: 'trunk', parts: ['trunk', 'twigs', 'trunk_shade'] }, ...(n === 'spruce' ? [{ name: 'young', parts: ['young', 'young_low'] }] : [])]])),
};
/** A bird's whole skull goes with its head, or the eyes and the beak, which do, leave the face when it looks round: from what height up it's all head, and how far back. */
const SKULL = { owl: [0.4, 0.45, 9], grouse: [0.235, 0.262, 0], jay: [0.112, 0.13, -0.03], loon: [0.2, 0.262, 0] };
const pad = (b) => Buffer.concat([b, Buffer.alloc((4 - b.length % 4) % 4)]), raw = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
let seed = 5; const random = () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/** What a small picture has round a place on it, black and all. */
const under = (small, u, v) => { const x = Math.floor(u * 1024), y = Math.floor(v * 1024), sum = [0, 0, 0]; for (let j = y - 2; j <= y + 2; j++) for (let i = x - 2; i <= x + 2; i++) { const at = (Math.min(1023, Math.max(0, j)) * 1024 + Math.min(1023, Math.max(0, i))) * 3; for (let k = 0; k < 3; k++) sum[k] += small[at + k] / 25; } return sum; };
/** How a shape's directions change when it's pulled; corners at one place turn as one, so no seam shows. */
function turning(pos, index, d) {
  const ids = new Map(), id = Array.from({ length: pos.length / 3 }, (_, i) => { const k = [0, 1, 2].map((c) => Math.round(pos[i * 3 + c] * 1e5)).join(); if (!ids.has(k)) ids.set(k, ids.size); return ids.get(k); });
  const facing = (at) => {
    const n = new Float64Array(ids.size * 3);
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = index.subarray(i, i + 3), e = [0, 1, 2].map((k) => at(b, k) - at(a, k)), f = [0, 1, 2].map((k) => at(c, k) - at(a, k)), x = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
      for (const q of [a, b, c]) for (let k = 0; k < 3; k++) n[id[q] * 3 + k] += x[k];
    }
    for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; for (let k = 0; k < 3; k++) n[i + k] /= l; }
    return n;
  };
  const was = facing((i, k) => pos[i * 3 + k]), now = facing((i, k) => pos[i * 3 + k] + d[i * 3 + k]);
  return Float64Array.from(d, (_, i) => { const q = id[Math.floor(i / 3)] * 3 + i % 3; return now[q] - was[q]; });
}

/** Directions worked out again from the faces round each corner, the bigger the face the more it counts: a flat board with a narrow bevel is flat to its edge, not lit as if it were round. Edges that were sharp stay sharp. */
function weighed(pos, nor, index) {
  const at = (i) => [0, 1, 2].map((k) => `${Math.round(pos[i * 3 + k] * 1e5)} ${Math.round(nor[i * 3 + k] * 100)}`).join(), sums = new Map();
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = index.subarray(i, i + 3), e = [0, 1, 2].map((k) => pos[b * 3 + k] - pos[a * 3 + k]), f = [0, 1, 2].map((k) => pos[c * 3 + k] - pos[a * 3 + k]), x = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    for (const q of [a, b, c]) { const n = sums.get(at(q)) ?? [0, 0, 0]; for (let k = 0; k < 3; k++) n[k] += x[k]; sums.set(at(q), n); }
  }
  return nor.map((v, i) => { const n = sums.get(at(Math.floor(i / 3))), l = n && Math.hypot(...n); return l ? n[i % 3] / l : v; });
}

for (const [file, groups] of Object.entries(PLAN)) {
  if (only.length && !only.includes(file)) continue;
  const b = readFileSync(`${from}/${file}.glb`), n = b.readUInt32LE(12), g = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n);
  const get = (i) => { const a = g.accessors[i], v = g.bufferViews[a.bufferView], T = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType], k = a.count * { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], at = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), out = Float64Array.from(new T(bin.buffer.slice(at, at + k * T.BYTES_PER_ELEMENT))); out.wide = k / a.count; if (a.normalized) for (let q = 0; q < k; q++) out[q] /= T.BYTES_PER_ELEMENT === 1 ? 255 : 65535; return out; };
  /** A mesh's pulled shapes by name: how far each corner moves. */
  const pulls = (m) => Object.fromEntries((m.extras?.targetNames ?? []).map((name, i) => {
    const a = g.accessors[m.primitives[0].targets[i].POSITION], out = a.bufferView === undefined ? new Float64Array(a.count * 3) : get(m.primitives[0].targets[i].POSITION);
    if (a.sparse) { const at = (q, T, k) => { const v = g.bufferViews[q.bufferView], o = bin.byteOffset + (v.byteOffset ?? 0) + (q.byteOffset ?? 0); return new T(bin.buffer.slice(o, o + k * T.BYTES_PER_ELEMENT)); }, n = a.sparse.count, to = at(a.sparse.indices, { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array }[a.sparse.indices.componentType], n), by = at(a.sparse.values, Float32Array, n * 3); for (let k = 0; k < n; k++) for (let c = 0; c < 3; c++) out[to[k] * 3 + c] = by[k * 3 + c]; }
    return [name, out];
  }));
  const joints = g.skins?.[0].joints.map((j) => g.nodes[j].name) ?? [], head = { bones: joints, groups: [] }, blobs = [];
  for (const G of groups) {
    const small = G.tone && readFileSync(`${from}/${G.tone}.rgb`);
    /** The picture's colour round a place on it, edges of the unpainted black left out. */
    const tone = small && ((u, v) => { const x = Math.floor(u * 1024), y = Math.floor(v * 1024), sum = [0, 0, 0]; let n = 0; for (let j = y - 2; j <= y + 2; j++) for (let i = x - 2; i <= x + 2; i++) { const at = (Math.min(1023, Math.max(0, j)) * 1024 + Math.min(1023, Math.max(0, i))) * 3; if (small[at] + small[at + 1] + small[at + 2] < 6) continue; n++; for (let k = 0; k < 3; k++) sum[k] += small[at + k]; } return sum.map((q) => q / Math.max(1, n)); });
    const stains = (G.stains ?? []).map((n) => readFileSync(`${from}/${n}.rgb`)), morphs = {};
    const P = [], N = [], UV = [], C = [], J = [], W = [], parts = [], lists = [];
    for (const q of G.parts) {
      const [name, card] = Array.isArray(q) ? q : [q], mesh = g.meshes.find((m) => m.name.replace(/\.\d+$/, '') === name), p = mesh.primitives[0], at = P.length / 3, A = p.attributes, pos = get(A.POSITION), index = Uint32Array.from(get(p.indices)), nor = G.weighed ? weighed(pos, get(A.NORMAL), index) : get(A.NORMAL), count = pos.length / 3, uv = A.TEXCOORD_0 === undefined ? new Float64Array(count * 2) : get(A.TEXCOORD_0), moves = pulls(mesh);
      for (const [n, d] of Object.entries(moves)) if (d.some((v) => Math.abs(v) > 1e-4)) (morphs[n] ??= []).push({ at, d, turn: G.turns && turning(pos, index, d) });
      // Under the coat's skirt the legs are drawn in a little, so they don't come through it when it's crouched in.
      if (name === 'trousers') for (let i = 0; i < pos.length; i += 3) { const t = Math.min(1, Math.max(0, (pos[i + 1] - 0.68) / 0.12)), k = 0.012 * t * t * (3 - 2 * t); for (let c = 0; c < 3; c++) pos[i + c] -= nor[i + c] * k; }
      for (const v of pos) P.push(v); for (const v of nor) N.push(v); for (const v of uv) UV.push(v);
      if (A.COLOR_0 !== undefined && !G.bare) { const c = get(A.COLOR_0); for (let i = 0; i < count; i++) C.push(c[i * c.wide], c[i * c.wide + 1], c[i * c.wide + 2]); }
      if (A.JOINTS_0 !== undefined) {
        const jo = get(A.JOINTS_0), we = get(A.WEIGHTS_0), S = ['body', 'coat'].includes(name) && SKULL[file], top = joints.indexOf('head');
        if (S) for (let i = 0; i < count; i++) {
          let t = pos[i * 3 + 2] < S[2] ? Math.min(1, Math.max(0, (pos[i * 3 + 1] - S[0]) / (S[1] - S[0]))) : 0; t *= t * (3 - 2 * t); if (!t) continue;
          const by = new Map([[top, t]]); for (let k = i * 4; k < i * 4 + 4; k++) by.set(jo[k], (by.get(jo[k]) ?? 0) + we[k] * (1 - t));
          const best = [...by].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = best.reduce((a, q) => a + q[1], 0); for (let k = 0; k < 4; k++) { jo[i * 4 + k] = best[k]?.[0] ?? 0; we[i * 4 + k] = (best[k]?.[1] ?? 0) / sum; }
        }
        for (const v of jo) J.push(v); for (const v of we) W.push(v);
      }
      let steps = [index];
      if (card) {
        // Locks in no order, so any first few of them cover it all, only thinner.
        const by = Array.from({ length: count / card }, () => []); for (let i = 0; i < index.length; i += 3) by[Math.floor(index[i] / card)].push(index[i], index[i + 1], index[i + 2]);
        for (let i = by.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [by[i], by[j]] = [by[j], by[i]]; }
        steps = [1, ...G.keep].map((k) => Uint32Array.from(by.slice(0, Math.ceil(by.length * (name === 'brows' ? 1 : k))).flat()));
      } else if (G.keep) {
        // Close to, its place on the picture is kept and seams stay seams; from far off there's no picture, so only shape and colour count.
        const V = Float32Array.from(pos), pulled = Object.values(moves), a = 5 + pulled.length, b = 6 + pulled.length, near = new Float32Array(count * a), far = new Float32Array(count * b);
        for (let i = 0; i < count; i++) { for (let k = 0; k < 3; k++) { near[i * a + k] = far[i * b + k] = nor[i * 3 + k]; if (tone) far[i * b + 3 + k] = tone(uv[i * 2], uv[i * 2 + 1])[k] / 255; } near[i * a + 3] = uv[i * 2]; near[i * a + 4] = uv[i * 2 + 1]; pulled.forEach((d, k) => { near[i * a + 5 + k] = far[i * b + 6 + k] = d[i * 3 + 1] * 100; }); }
        const own = pulled.map(() => 0.05); // corners that are pulled differently (lids, lips) are kept apart
        const want = (k) => Math.round(index.length / 3 * k) * 3;
        steps.push(M.simplifyWithAttributes(index, V, 3, near, a, [0.2, 0.2, 0.2, 1.5, 1.5, ...own], null, want(G.keep[0]), 1)[0], M.simplifyWithAttributes(index, V, 3, far, b, [0.2, 0.2, 0.2, 0.15, 0.15, 0.15, ...own], null, want(G.keep[1]), 1, ['Permissive'])[0]);
      }
      parts.push({ name, at, corners: count, runs: steps.map((s) => s.length) }); lists.push(...steps.map((s) => Uint16Array.from(s, (i) => i + at)));
    }
    const count = P.length / 3, size = P.reduce((a, v) => Math.max(a, Math.abs(v)), 0), bright = C.reduce((a, v) => Math.max(a, v), 0);
    if (count > 65535) throw new Error(`${file} ${G.name}: too many corners`);
    const lo = UV.reduce((a, v) => Math.min(a, v), 0), hi = UV.reduce((a, v) => Math.max(a, v), 1);
    const weights = new Uint8Array(W.length); for (let i = 0; i < W.length; i += 4) { let left = 255, big = i; for (let k = i; k < i + 4; k++) { weights[k] = Math.round(W[k] * 255); left -= weights[k]; if (W[k] > W[big]) big = k; } weights[big] += left; }
    for (const a of [Int16Array.from(P, (v) => Math.round(v / size * 32767)), Uint16Array.from(UV, (v) => Math.round((v - lo) / (hi - lo) * 65535)), Int8Array.from(N, (v) => Math.round(Math.max(-1, Math.min(1, v)) * 127)), ...(C.length ? [Uint8Array.from(C, (v) => Math.round(Math.sqrt(Math.max(0, v) / bright) * 255))] : []), ...(tone ? [Uint8Array.from(Array.from({ length: count }, (_, i) => tone(UV[i * 2], UV[i * 2 + 1])).flat())] : []), ...stains.map((from) => Uint8Array.from(Array.from({ length: count }, (_, i) => under(from, UV[i * 2], UV[i * 2 + 1])).flat())), ...(J.length ? [Uint8Array.from(J), weights] : []), ...lists]) blobs.push(pad(raw(a)));
    const pulledBy = Object.entries(morphs).map(([name, list]) => {
      const who = [], far = [], turn = []; for (const { at, d, turn: t } of list) for (let i = 0; i < d.length / 3; i++) if (Math.hypot(d[i * 3], d[i * 3 + 1], d[i * 3 + 2]) > 5e-5) { who.push(at + i); far.push(d[i * 3], d[i * 3 + 1], d[i * 3 + 2]); if (t) turn.push(t[i * 3], t[i * 3 + 1], t[i * 3 + 2]); }
      const size = far.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
      blobs.push(pad(raw(Uint16Array.from(who))), pad(raw(Int16Array.from(far, (v) => Math.round(v / size * 32767)))), ...(G.turns ? [pad(raw(Int8Array.from(turn, (v) => Math.round(v / 2 * 127))))] : []));
      return { name, corners: who.length, size };
    });
    head.groups.push({ name: G.name, corners: count, size, uv: [lo, hi], bright, tone: !!tone, stains: stains.length, bones: !!J.length, parts, ...(pulledBy.length ? { morphs: pulledBy, turns: !!G.turns } : {}) });
    console.log(file, G.name, count, 'corners;', [0, 1, 2].map((k) => parts.reduce((a, p) => a + (p.runs[k] ?? 0), 0) / 3).join(' / '), 'triangles');
  }
  const text = Buffer.from(JSON.stringify(head)), full = Buffer.concat([text, Buffer.alloc((4 - text.length % 4) % 4, 32)]), len = Buffer.alloc(4); len.writeUInt32LE(full.length);
  const all = Buffer.concat([len, full, ...blobs]); writeFileSync(fileURLToPath(new URL(`../src/art/${file}.bin`, import.meta.url)), all); console.log(all.length >> 10, 'KB');
}
