/**
 * The birch, the undergrowth and the loose things of the forest floor as they were built in Blender (../art/blender/flora.py and
 * wild_forms.py): their shapes and what they're drawn with. ./plants.ts says where they stand. Until they've come, or if they can't,
 * it draws its own.
 */
import * as THREE from 'three';
import { patch, rand, type Patch } from './kit';
import { groupShape, model, picture, relief, tiered, type Model } from './models';

/** The moose's yard in deep winter (yard3d.ts): its middle and how far it reaches (metres; 0: there's none yet). */
export const YARD = { value: new THREE.Vector3() };
/** For `vmain`: trees standing in it have lost every twig as high as a moose reaches. What hung there draws in to `least` of its length, and the boughs over it are bitten off short. */
export const bitten = (least: number): Pick<Patch, 'uniforms' | 'vpars' | 'vmain'> => ({ uniforms: { uYard: YARD }, vpars: 'uniform vec3 uYard;', vmain: `
          #ifdef USE_INSTANCING
            if (uYard.z > 0.0 && distance(instanceMatrix[3].xz, uYard.xy) < uYard.z) {
              float line = 2.15 + 0.5 * fract(instanceMatrix[3].x * 0.71 + instanceMatrix[3].z * 0.37);
              transformed.xz *= mix(${least.toFixed(2)}, 1.0, smoothstep(line - 0.1, line + 0.55, transformed.y * length(instanceMatrix[1].xyz))); wpp = instanceMatrix * vec4(transformed, 1.0);
            }
          #endif` });

/** Squares on the `flora` picture, left to right and top to bottom. */
export const SQUARE = { leafy: 0, leafy2: 1, thin: 2, bare: 3, bushRed: 8, bushThin: 9, bushBare: 10, fallen: 15 } as const;
export const floraReady = () => !!model('flora') && !!model('wild');

/**
 * A plant as a shape in three runs of triangles: whole, simpler, and simplest. `squares`: where on the picture its cards look, for those
 * that change with the season (the birch's cards take the first or the second).
 */
export function plant(name: string, squares?: readonly number[], from: Model = 'flora'): THREE.BufferGeometry {
  const g = model(from)!.groups.get(name)!, geo = new THREE.BufferGeometry(), of = (end: string) => g.parts.find((p) => p.name === name + end)?.index[0] ?? [], runs: [number, number][] = [], all: number[] = [];
  for (const [k, a] of Object.entries(g.attributes)) geo.setAttribute(k, k === 'normal' ? new THREE.BufferAttribute(Float32Array.from(a.array, (q) => q / 127), 3) : a.clone());
  if (squares) {
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), second = u > 1 ? 1 : 0, n = squares[second % squares.length]; uv.setXY(i, (n % 4 + u - second) / 4, (Math.floor(n / 4) + uv.getY(i)) / 4); }
  }
  for (const list of [of(''), of('_low'), of('_shade')]) if (list.length) { runs.push([all.length, list.length]); for (const i of list) all.push(i); }
  geo.computeBoundingBox();
  return tiered(geo, Uint16Array.from(all), runs);
}
/** One of the sculpted things: 'snag', 'stump', 'shrooms' or 'moss'. */
export function wild(name: string): THREE.BufferGeometry {
  const g = groupShape(model('wild')!.groups.get(name)!);
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
  g.deleteAttribute('aTone');
  g.computeBoundingBox();
  return g;
}
/** Mushrooms. Near by they have round caps, a shape of their own (../art/blender/shrooms): it goes in front of the sculpted one's, which leaves that its simpler steps. */
export function mushrooms(): THREE.BufferGeometry {
  const old = wild('shrooms'), round = model('shrooms')?.groups.get('shrooms'); if (!round) return old;
  const n = round.corners, geo = new THREE.BufferGeometry(), [first, ...rest] = old.userData.runs as [number, number][], near = round.parts[0].index[0], ix = new Uint16Array(near.length + old.index!.count - first[1]);
  for (const [k, a] of Object.entries(old.attributes) as [string, THREE.BufferAttribute][]) {
    const q = k === 'color' ? null : round.attributes[k], all = new Float32Array((n + a.count) * a.itemSize).fill(1);
    for (let i = 0; i < n + a.count; i++) for (let c = 0; c < a.itemSize; c++) if (i >= n) all[i * a.itemSize + c] = a.getComponent(i - n, c); else if (q) all[i * a.itemSize + c] = q.getComponent(i, c);
    geo.setAttribute(k, new THREE.BufferAttribute(all, a.itemSize));
  }
  ix.set(near); ix.set(old.index!.array.subarray(first[1]).map((i) => i + n), near.length); geo.computeBoundingBox();
  return tiered(geo, ix, [[0, near.length], ...rest.map(([at, k]): [number, number] => [at - first[1] + near.length, k])]);
}
/** What's left of a felled birch: white-barked, no thicker than the tree was, and the cut on the sculpted things' picture. The spruce's stump stands in for it if it hasn't come. */
export const birchStump = (): [THREE.BufferGeometry, string][] => model('birchstump') ? [[plant('birchstump_cut', undefined, 'birchstump'), 'dead'], [plant('birchstump_bark', undefined, 'birchstump'), 'stub']] : [[wild('stump'), 'dead']];
/** Where single birch leaves lie in the picture's `fallen` square, in its dots (it's 512 of them across): from the left, from the top, wide, high. Found by ../art/leaves.py. */
const LEAVES: readonly (readonly [number, number, number, number])[] = [[187, 103, 22, 28], [212, 106, 24, 29], [368, 107, 26, 31], [337, 114, 23, 20], [411, 118, 20, 25], [181, 144, 26, 22], [223, 184, 23, 23], [182, 206, 29, 23], [106, 213, 21, 26], [33, 258, 20, 24], [190, 269, 23, 27], [351, 276, 25, 22], [447, 278, 27, 27], [95, 297, 22, 24], [419, 305, 26, 22], [52, 315, 23, 21], [149, 352, 20, 22], [188, 359, 28, 22], [237, 366, 31, 23], [127, 382, 20, 25], [311, 396, 27, 22], [276, 399, 29, 24], [211, 405, 30, 25], [230, 440, 29, 22]];
/**
 * A handful of fallen birch leaves, each lying by itself where it came down: thickest in the middle and thinning out to a stride from it, an inch
 * over the ground they're turned to. (The picture's whole ring of sixty was laid down once to a tile before, and the same oval showed again and
 * again.) In two runs of triangles: all `n` of them, and the first `few` for slow devices and far off.
 */
export function fallenLeaves(n = 16, few = 8): THREE.BufferGeometry {
  const r = rand(15), pos: number[] = [], uv: number[] = [], col: number[] = [], ix: number[] = [], left = SQUARE.fallen % 4 * 512, top = Math.floor(SQUARE.fallen / 4) * 512;
  for (let i = 0; i < n; i++) {
    const [x, y, w, h] = LEAVES[Math.floor(r() * LEAVES.length)], k = (1.2 + 0.45 * r()) / 512, a = r() * 6.2832, d = 0.66 * r() ** 0.7, turn = r() * 6.2832, lean = 0.3 * (r() - 0.5), c = 0.8 + 0.3 * r(), red = 0.85 + 0.15 * r();
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      // Its box and a dot more all round, turned where it lies, one edge a little off the ground; each a hair higher than the last, so that where two overlap one is on top.
      const px = u * (w + 2) / 2 * k, pz = v * (h + 2) / 2 * k;
      pos.push(d * Math.cos(a) + px * Math.cos(turn) - pz * Math.sin(turn), 0.025 + 0.0016 * i + px * lean, d * Math.sin(a) + px * Math.sin(turn) + pz * Math.cos(turn));
      uv.push((left + x + w / 2 + u * (w + 2) / 2) / 2048, (top + y + h / 2 + v * (h + 2) / 2) / 2048); col.push(c, c * (0.92 + 0.08 * red), c * red);
    }
    ix.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4, i * 4 + 3, i * 4 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(n * 12), 3));
  return tiered(g, Uint16Array.from(ix), [[0, n * 6], [0, few * 6]]);
}

/** Snow caught in twigs, stalks and leaves: more on what faces the sky, in clumps. */
const DUSTED = (most: number) => `if (uSnow > 0.25 || uRime > 0.0) {
  float clump = smoothstep(0.3, 0.7, vnoise(vWP.xz * 5.0 + vWP.y * 6.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.97, 1.0, 1.05), max(smoothstep(0.3, 0.8, uSnow) * (0.25 + 0.75 * clump) * ${most.toFixed(2)} * (1.0 - 0.75 * uShed), uRime * 0.6));
}`;
/** Grass standing out of the snow keeps its straw colour: a collar of snow at its foot, and a little caught in it. */
const COLLARED: Partial<Patch> = {
  vpars: 'varying float vUp;', vmain: `vUp = transformed.y;
          #ifdef USE_INSTANCING
            vUp *= length(instanceMatrix[1].xyz);
          #endif`, pars: 'varying float vUp;',
  color: `if (uSnow > 0.25 || uRime > 0.0) {
  float clump = vnoise(vec2((vWP.x + vWP.z) * 17.0, vWP.y * 11.0)), lies = smoothstep(0.3, 0.8, uSnow);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.45, 1.36, 1.5), lies);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.97, 1.0, 1.05), max(lies * max(0.8 * smoothstep(0.2, 0.12, vUp - clump * 0.07), 0.3 * smoothstep(0.7, 0.85, clump)), uRime * 0.5));
}`,
};
/** Bulrushes stand up into the weather: rime all over, and snow plastered in clumps on the upper stalks and the heads, whose dark brown still shows between (#198). */
export const REED_SNOW: Pick<Patch, 'vpars' | 'vmain' | 'pars' | 'color'> = {
  vpars: 'varying float vUp;', vmain: 'vUp = transformed.y;', pars: 'varying float vUp;',
  color: `if (uSnow > 0.25 || uRime > 0.0) {
  float clump = smoothstep(0.35, 0.65, vnoise(vec2((vWP.x + vWP.z) * 19.0, vWP.y * 8.0))), high = smoothstep(0.4, 1.5, vUp), brown = high * smoothstep(0.3, 0.14, dot(diffuseColor.rgb, vec3(0.33)));
  float lies = max(smoothstep(0.3, 0.8, uSnow) * (0.3 + (0.2 + 0.4 * high) * clump), uRime * (0.55 + 0.25 * high));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.85, 0.91), lies * (1.0 - 0.85 * brown * (1.0 - 0.75 * clump)));
}`,
};
/** What they're drawn with. `spray` is for things you see over and through (birches, bushes), so it clears a wide way to you; `under` for what grows round your feet. */
/** Wood long dead and bare: silver, with fine grain and drying cracks running up it that its picture is too small to hold. */
const WEATHERED: Partial<Patch> = { color: `if (uSheen > 0.5 && distance(vWP, uEye) < 22.0) {
  float round_ = atan(vWN.x, vWN.z) * 1.9, grain = vnoise(vec2(round_ * 31.0, vWP.y * 2.6)) * 0.6 + vnoise(vec2(round_ * 74.0 + 9.0, vWP.y * 5.0)) * 0.4, split = smoothstep(0.70, 0.86, vnoise(vec2(round_ * 15.0 + 3.0, vWP.y * 0.9)));
  diffuseColor.rgb *= (0.70 + 0.56 * grain) * (1.0 - 0.55 * split * (1.0 - smoothstep(0.3, 0.7, uSnow) * smoothstep(0.3, 0.7, normalize(vWN).y)));
}` };
/** Birches don't turn together: one stand is still half green while the next has gone to amber, and a crown isn't one colour through. */
const TURNING: Partial<Patch> = { color: `{
  float turned = vnoise(vWP.xz * 0.16 + 7.0) * 0.75 + (uSheen > 0.5 ? vnoise(vWP.xz * 0.9 + vWP.y * 0.7) : 0.5) * 0.25;
  diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.62, 0.86, 0.95), vec3(1.05, 0.84, 0.8), smoothstep(0.25, 0.75, turned)), smoothstep(1.6, 2.6, diffuseColor.r / (diffuseColor.b + 0.01)));
}
${DUSTED(0.6)}` };
const leaf = (p: { key: string; sway: number; through: number; wide?: boolean; cut?: boolean; fade?: [number, number]; near?: [number, number]; snow: number; relief?: boolean; more?: Partial<Patch> }) => patch(
  new THREE.MeshLambertMaterial({ vertexColors: true, map: picture('flora'), ...(p.relief ? relief('flora_n') : {}), alphaTest: 0.4, side: THREE.DoubleSide, alphaToCoverage: true }),
  { key: `flora-${p.key}`, sway: p.sway, soft: true, wide: p.wide, cut: p.cut, through: p.through, fade: p.fade, near: p.near, color: DUSTED(p.snow), ...p.more });
/** Dead bracken and leaves raked up over a debris hut (./camp.ts): the same picture, lying still. */
export const rakedMat = () => leaf({ key: 'raked', sway: 0, through: 0.35, cut: true, snow: 0.35 });
export function floraMats(): Record<'spray' | 'reed' | 'under' | 'turf' | 'lying' | 'wild' | 'dead' | 'loose', THREE.Material> {
  const solid = (key: string, fade?: [number, number], more?: Partial<Patch>) => patch(new THREE.MeshLambertMaterial({ vertexColors: true, map: picture('wild'), ...relief('wild_n') }), { key, snow: true, cut: !fade, fade, shine: { wet: 0.85 }, ...more });
  return {
    spray: leaf({ key: 'spray', sway: 0.0042, through: 1.1, wide: true, cut: true, snow: 0.6, relief: true, more: { ...TURNING, ...bitten(0.5) } }), reed: leaf({ key: 'reed', sway: 0.03, through: 0.6, snow: 0, more: REED_SNOW }),
    under: leaf({ key: 'under', sway: 0.05, through: 0.8, fade: [20, 29], near: [1.3, 2.6], snow: 0.4 }), turf: leaf({ key: 'turf', sway: 0.05, through: 0.9, fade: [20, 29], snow: 0.7, more: COLLARED }), lying: leaf({ key: 'lying', sway: 0, through: 0, fade: [20, 29], snow: 1 }),
    wild: solid('wild'), dead: solid('dead', undefined, WEATHERED), loose: solid('loose', [18, 28]),
  };
}
