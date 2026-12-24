/**
 * The birch, the undergrowth and the loose things of the forest floor as they were built in Blender (../art/blender/flora.py and
 * wild_forms.py): their shapes and what they're drawn with. ./plants.ts says where they stand. Until they've come, or if they can't,
 * it draws its own.
 */
import * as THREE from 'three';
import { patch, type Patch } from './kit';
import { groupShape, model, picture, relief, tiered } from './models';

/** Squares on the `flora` picture, left to right and top to bottom. */
export const SQUARE = { leafy: 0, leafy2: 1, thin: 2, bare: 3, bushRed: 8, bushThin: 9, bushBare: 10, fallen: 15 } as const;
export const floraReady = () => !!model('flora') && !!model('wild');

/**
 * A plant as a shape in three runs of triangles: whole, simpler, and simplest. `squares`: where on the picture its cards look, for those
 * that change with the season (the birch's cards take the first or the second).
 */
export function plant(name: string, squares?: readonly number[]): THREE.BufferGeometry {
  const g = model('flora')!.groups.get(name)!, geo = new THREE.BufferGeometry(), of = (end: string) => g.parts.find((p) => p.name === name + end)?.index[0] ?? [], runs: [number, number][] = [], all: number[] = [];
  for (const [k, a] of Object.entries(g.attributes)) geo.setAttribute(k, k === 'normal' ? new THREE.BufferAttribute(Float32Array.from(a.array, (q) => q / 127), 3) : a.clone());
  if (squares) {
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), second = u > 1 ? 1 : 0, n = squares[second % squares.length]; uv.setXY(i, (n % 4 + u - second) / 4, (Math.floor(n / 4) + uv.getY(i)) / 4); }
  }
  for (const list of [of(''), of('_low'), of('_shade')]) if (list.length) { runs.push([all.length, list.length]); for (const i of list) all.push(i); }
  geo.computeBoundingBox();
  return tiered(geo, Uint16Array.from(all), runs);
}
/** One of the sculpted things: 'snag', 'stump', 'stones', 'shrooms' or 'moss'. */
export function wild(name: string): THREE.BufferGeometry {
  const g = groupShape(model('wild')!.groups.get(name)!);
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
  g.deleteAttribute('aTone');
  g.computeBoundingBox();
  return g;
}
/** Birch leaves lying in a patch a metre wide, an inch over the ground they're turned to. */
export function fallenLeaves(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0.03, 0), uv = g.attributes.uv, n = SQUARE.fallen;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (n % 4 + uv.getX(i)) / 4, (Math.floor(n / 4) + 1 - uv.getY(i)) / 4);
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(uv.count * 3).fill(1), 3));
  return g;
}

/** Snow caught in twigs, stalks and leaves: more on what faces the sky, in clumps. */
const DUSTED = (most: number) => `if (uSnow > 0.25 || uRime > 0.0) {
  float clump = smoothstep(0.3, 0.7, vnoise(vWP.xz * 5.0 + vWP.y * 6.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.85, 0.91), max(smoothstep(0.3, 0.8, uSnow) * (0.25 + 0.75 * clump) * ${most.toFixed(2)}, uRime * 0.6));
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
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.85, 0.91), max(lies * max(0.8 * smoothstep(0.2, 0.12, vUp - clump * 0.07), 0.35 * smoothstep(0.7, 0.85, clump)), uRime * 0.5));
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
export function floraMats(): Record<'spray' | 'reed' | 'under' | 'turf' | 'lying' | 'wild' | 'dead' | 'loose', THREE.Material> {
  const leaf = (p: { key: string; sway: number; through: number; wide?: boolean; cut?: boolean; fade?: [number, number]; near?: [number, number]; snow: number; relief?: boolean; more?: Partial<Patch> }) => patch(
    new THREE.MeshLambertMaterial({ vertexColors: true, map: picture('flora'), ...(p.relief ? relief('flora_n') : {}), alphaTest: 0.4, side: THREE.DoubleSide, alphaToCoverage: true }),
    { key: `flora-${p.key}`, sway: p.sway, soft: true, wide: p.wide, cut: p.cut, through: p.through, fade: p.fade, near: p.near, color: DUSTED(p.snow), ...p.more });
  const solid = (key: string, fade?: [number, number], more?: Partial<Patch>) => patch(new THREE.MeshLambertMaterial({ vertexColors: true, map: picture('wild'), ...relief('wild_n') }), { key, snow: true, cut: !fade, fade, shine: { wet: 0.85 }, ...more });
  return {
    spray: leaf({ key: 'spray', sway: 0.0042, through: 1.1, wide: true, cut: true, snow: 0.6, relief: true, more: TURNING }), reed: leaf({ key: 'reed', sway: 0.03, through: 0.6, snow: 0, more: REED_SNOW }),
    under: leaf({ key: 'under', sway: 0.05, through: 0.8, fade: [20, 29], near: [1.3, 2.6], snow: 0.8 }), turf: leaf({ key: 'turf', sway: 0.05, through: 0.9, fade: [20, 29], snow: 0.7, more: COLLARED }), lying: leaf({ key: 'lying', sway: 0, through: 0, fade: [20, 29], snow: 1 }),
    wild: solid('wild'), dead: solid('dead', undefined, WEATHERED), loose: solid('loose', [18, 28]),
  };
}
