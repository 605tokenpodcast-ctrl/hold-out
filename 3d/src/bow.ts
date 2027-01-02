/**
 * What you see of yourself when an animal is in front of you: your own sleeves and gloves, and the bow or
 * the slingshot. It hangs in front of the camera (x right, y up, -z ahead) and bends as you draw. The shapes are built in Blender
 * (./art/bow.bin); the ones put together here are drawn if those haven't come.
 */
import * as THREE from 'three';
import type { Weapon } from '../../src/sim/hunting';
import { Build, clamp, dispose, ease, hide, mix, patch, moves } from './kit';
import { groupShape, loadModel, model, picture, relief } from './models';
import { quiverShape, roughArrow } from './quiver';

type V = [number, number, number];
const V3 = THREE.Vector3, COAT = '#543226', CUFF = '#382219', GLOVE = '#3a2c20';
/** It's modelled for a view this many degrees high; `pose` keeps it the same size on screen in any other. */
const MADE_FOR = 55;
const tube = (p: V[], r: number, n = 20, sides = 7) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map((q) => new V3(...q))), n, r, sides);
/** A thin line between two places, set anew each frame. */
class Cord {
  readonly mesh: THREE.Mesh;
  constructor(mat: THREE.Material, r: number, private flat = 1) { this.mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 6).translate(0, 0.5, 0), mat); this.mesh.frustumCulled = false; }
  private d = new V3();
  span(a: THREE.Vector3, b: THREE.Vector3) { const d = this.d.copy(b).sub(a), l = d.length() || 1e-4; this.mesh.position.copy(a); this.mesh.quaternion.setFromUnitVectors(UP, d.divideScalar(l)); this.mesh.scale.set(1, l, this.flat); }
}
const UP = new V3(0, 1, 0), AHEAD = new V3(0, 0, -1);

type Made = 'riser' | 'limb_up' | 'limb_low' | 'arrow' | 'fork' | 'pouch' | 'glove_left' | 'glove_right';
export const loadHands = () => loadModel('bow');
/** Where the string is tied on the upper limb, from the limb's own foot: at rest and at full draw. The lower is its mirror image. */
export const TIED = { rest: [0.537, 0.1233], drawn: [0.4946, 0.229] } as const;
const made = (mat: THREE.Material, name: Made) => new THREE.Mesh(groupShape(model('bow')!.groups.get(name)!), mat);
/** The picture they share. `worn`: how far gone the gloves are, how they're mended (1 hide, 2 fur) and how worn the sleeves (#292). */
const leather = (worn = [0, 0, 0]) => patch(new THREE.MeshLambertMaterial({ map: picture('bow'), ...relief('bow_n') }), {
  key: 'bowhands', rim: 0.35, shine: { wet: 0.5 }, uniforms: { uOld: { value: new THREE.Vector3(...worn) } }, pars: 'uniform vec3 uOld;',
  // The sleeve (a duller red than the bow's bindings) in the worn rust of the figure's coat: figure.ts WORN.
  color: 'float red = (diffuseColor.r - max(diffuseColor.g, diffuseColor.b)) / (diffuseColor.r + 0.005); red = smoothstep(0.3, 0.45, red) * smoothstep(0.86, 0.78, red) * smoothstep(2.0, 1.6, diffuseColor.g / (diffuseColor.b + 0.002)); diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(0.3333)) * vec3(0.62, 0.29, 0.2), red * 0.95);' + `
      if (uOld.x + uOld.y + uOld.z > 0.0) {
        // The leather scuffed pale where it's handled, a scrap of hide sewn over the worst of it, and the sleeve faded.
        float a = vnoise(vMapUv * 85.0) * 0.6 + vnoise(vMapUv.yx * 260.0) * 0.4, on = vnoise(vMapUv * 13.0 + 4.0) - 0.52; vec3 c = diffuseColor.rgb;
        c = mix(c, vec3(0.24, 0.165, 0.105) * (0.45 + a), (1.0 - red) * uOld.x * 0.85 * smoothstep(0.62 - 0.3 * uOld.x, 0.78, a));
        if (uOld.y > 0.5) { vec3 skin = uOld.y > 1.5 ? vec3(0.11, 0.075, 0.048) * (0.4 + 1.2 * vnoise(vMapUv * vec2(90.0, 700.0))) : vec3(0.27, 0.152, 0.07) * (0.55 + 0.75 * a); c = mix(c * (1.0 - 0.5 * (1.0 - red) * smoothstep(-0.035, 0.0, on)), skin, (1.0 - red) * smoothstep(0.0, 0.012, on)); }
        diffuseColor.rgb = mix(c, dot(c, vec3(0.3333)) * vec3(2.0, 1.7, 1.45), red * uOld.z * (0.25 + 0.55 * a));
      }`,
});

/** An arrow to loose: the made one, or one in `plain` if that hasn't come. */
export function arrow(plain: THREE.Material): THREE.Object3D {
  if (!model('bow')) return arrowShape(plain);
  const mat = leather(), m = made(mat, 'arrow'); m.geometry.addEventListener('dispose', () => mat.dispose());
  return m;
}
/** An arrow, its point ahead (-z) and its nock at the origin. */
export function arrowShape(mat: THREE.Material, len = 0.74): THREE.Group {
  const b = new Build().log(mat, [0, 0, 0], [0, 0, -len], 0.0036, '#8a7350', 0.0036, 7).add(mat, new THREE.ConeGeometry(0.011, 0.045, 4).rotateX(-Math.PI / 2).scale(1, 0.35, 1), '#9aa1a6', new THREE.Matrix4().makeTranslation(0, 0, -len - 0.018)).log(mat, [0, 0, 0.004], [0, 0, -0.012], 0.0048, '#d8d2c2', 0.0042, 6);
  for (const [i, c] of ['#c9482e', '#e2ddce', '#e2ddce'].entries()) { const v = new THREE.Shape([new THREE.Vector2(0.003, -0.02), new THREE.Vector2(0.016, -0.026), new THREE.Vector2(0.013, -0.062), new THREE.Vector2(0.003, -0.095)]); const g = new THREE.ExtrudeGeometry(v, { depth: 0.0008, bevelEnabled: false }).rotateX(Math.PI / 2); b.add(mat, g, c, new THREE.Matrix4().makeRotationZ(i * 2.094 + Math.PI / 2)); }
  return b.group(false, true);
}
/** A pebble for the slingshot. */
export const stoneShape = (mat: THREE.Material, r = 0.008) => new Build().ball(mat, [0, 0, 0], [r, r * 0.85, r * 0.95], '#7d7f80', [0, 0, 0], 8, 0.08).group(false, true);

/** A gloved fist closed round something upright through the origin, its forearm running back (+z) into the sleeve. `side` 1: the right hand. */
function fist(mat: THREE.Material, side: 1 | -1): THREE.Group {
  const b = new Build(), x = (n: number) => n * side;
  // The back of the hand and the wrist, then the sleeve with its cuff.
  b.skin(mat, [{ y: -0.004, z: -0.012, w: 0.02, d: 0.036, c: GLOVE }, { y: -0.004, z: 0.012, w: 0.027, d: 0.044, c: GLOVE }, { y: -0.004, z: 0.045, w: 0.029, d: 0.043, c: GLOVE }, { y: -0.006, z: 0.08, w: 0.028, d: 0.034, c: GLOVE }, { y: -0.007, z: 0.115, w: 0.031, d: 0.035, c: '#33261b' }], { sides: 18, steps: 4 }, [x(0.031), 0, 0]);
  for (let i = 0; i < 4; i++) {
    const y = 0.03 - i * 0.0215, k = [0.96, 1.04, 1, 0.86][i], r = [0.0112, 0.0118, 0.0112, 0.0102][i];
    b.add(mat, tube([[x(0.036), y, 0.006], [x(0.034), y, -0.018 * k], [x(0.016), y, -0.034 * k], [x(-0.008), y - 0.001, -0.034 * k], [x(-0.024), y - 0.002, -0.019 * k], [x(-0.022), y - 0.002, 0.002]], r, 16, 9), GLOVE).ball(mat, [x(-0.022), y - 0.002, 0.002], [r, r, r], GLOVE, [0, 0, 0], 9).ball(mat, [x(0.034), y, -0.014 * k], [r * 1.18, r * 1.1, r * 1.25], '#413224', [0, 0, 0], 9);
  }
  b.add(mat, tube([[x(0.022), 0.03, 0.034], [x(0.004), 0.043, 0.022], [x(-0.014), 0.045, 0.004], [x(-0.022), 0.042, -0.014]], 0.0125, 12, 9), GLOVE).ball(mat, [x(-0.022), 0.042, -0.014], [0.0125, 0.0125, 0.0125], GLOVE, [0, 0, 0], 9);
  const folds = (a: number, t: number) => 1 + 0.035 * Math.sin(t * 34 + Math.sin(a) * 1.6) + 0.02 * Math.sin(t * 61 + a * 2);
  b.skin(mat, [{ y: -0.008, z: 0.1, w: 0.038, d: 0.041, c: CUFF }, { y: -0.008, z: 0.108, w: 0.044, d: 0.047, c: CUFF }, { y: -0.009, z: 0.135, w: 0.045, d: 0.048, c: CUFF }, { y: -0.009, z: 0.142, w: 0.045, d: 0.048, c: COAT }], { sides: 20, steps: 3 }, [x(0.031), 0, 0]);
  b.skin(mat, [{ y: -0.009, z: 0.138, w: 0.043, d: 0.046, c: COAT }, { y: -0.01, z: 0.18, w: 0.045, d: 0.048, c: COAT }, { y: -0.012, z: 0.25, w: 0.049, d: 0.051, c: COAT }, { y: -0.012, z: 0.32, w: 0.052, d: 0.054, c: COAT }, { y: -0.012, z: 0.4, w: 0.054, d: 0.056, c: COAT }], { sides: 22, steps: 9, shape: folds }, [x(0.031), 0, 0]);
  return b.group(false, true);
}

export class Hands {
  readonly root = new THREE.Group();
  private tilt = new THREE.Group(); private weapon = new THREE.Group();
  private left: THREE.Object3D; private right: THREE.Object3D;
  private limbs: THREE.Object3D[] = []; private cords: Cord[]; private load: THREE.Object3D; private pouch: THREE.Mesh | null = null;
  private skin = hide('hands', [420, 420, 420], 0.3, 0.22, 0.7); private plain = new THREE.MeshLambertMaterial({ vertexColors: true }); private line: THREE.Material;
  /** The Blender shapes' material, when they're what's drawn. */
  private built: THREE.Material | null = model('bow') ? leather() : null; private gloves: THREE.Material | null = null;
  private a = new V3(); private b = new V3(); private n = new V3(); private at = new V3();
  /** The arrows still in the quiver, at the edge of your sight, and which kind is on the string (#290). */
  private rest: THREE.Object3D | null = null;

  /** `shafts`: what's in the quiver besides the one on the string; `rough`: that one is of your own making; `worn`: how your gloves and sleeves have fared (worn.ts). */
  constructor(private kind: Weapon, shafts: boolean[] = [], rough = false, seed = 0, worn?: number[]) {
    const bow = kind === 'bow', M = this.plain; moves(this.root, 1.6);
    this.line = new THREE.MeshLambertMaterial({ color: bow ? '#a89c82' : '#b98b45' });
    const B = this.built;
    if (!B) void loadHands(); // for the next one
    if (B && bow) {
      this.weapon.add(made(B, 'riser'));
      for (const up of [1, -1]) { const m = made(B, up > 0 ? 'limb_up' : 'limb_low'); m.position.y = up * 0.17; this.weapon.add(m); this.limbs.push(m); }
      this.load = made(B, 'arrow');
    } else if (B) {
      this.weapon.add(made(B, 'fork')); this.pouch = made(B, 'pouch'); this.load = stoneShape(M);
    } else if (bow) {
      // A plain wooden recurve: a handle with a shelf for the arrow, and two limbs that bend at it.
      this.weapon.add(new Build().skin(M, [{ y: -0.2, z: -0.004, w: 0.017, d: 0.009, c: '#4a2c17' }, { y: -0.1, z: 0.004, w: 0.016, d: 0.018, c: '#5b371d' }, { y: -0.045, z: 0, w: 0.0145, d: 0.019, c: '#2a1c12' }, { y: 0.03, z: 0, w: 0.0145, d: 0.019, c: '#2a1c12' }, { y: 0.05, z: 0.002, w: 0.019, d: 0.021, c: '#5b371d' }, { y: 0.068, z: 0, w: 0.0125, d: 0.017, c: '#6a4325' }, { y: 0.13, z: 0, w: 0.013, d: 0.017, c: '#5b371d' }, { y: 0.2, z: -0.004, w: 0.017, d: 0.009, c: '#4a2c17' }], { sides: 14, steps: 5 }).group(false, true));
      for (const up of [1, -1]) {
        const g = new THREE.Group(); g.position.y = up * 0.17;
        g.add(new Build().skin(M, [{ y: 0, z: -0.004, w: 0.018, d: 0.0075, c: '#7a4d2a' }, { y: up * 0.14, z: 0.012, w: 0.0165, d: 0.006, c: '#8a5b32' }, { y: up * 0.32, z: 0.075, w: 0.0135, d: 0.0055, c: '#8a5b32' }, { y: up * 0.46, z: 0.125, w: 0.0105, d: 0.005, c: '#7a4d2a' }, { y: up * 0.55, z: 0.12, w: 0.0075, d: 0.005, c: '#2a1c12' }], { sides: 10, steps: 6 }).group(false, true));
        this.weapon.add(g); this.limbs.push(g);
      }
      this.load = arrowShape(M);
    } else {
      // A forked stick, two strips of rubber and a scrap of hide.
      const f = new Build().log(M, [0, -0.12, 0], [0, 0.045, 0], 0.0125, '#7b5a37', 0.0115, 9);
      for (const x of [-1, 1]) f.add(M, tube([[0, 0.03, 0], [x * 0.024, 0.062, 0], [x * 0.036, 0.1, 0], [x * 0.039, 0.135, 0]], 0.0092, 14, 8), '#86643f').ball(M, [x * 0.039, 0.135, 0], [0.0092, 0.006, 0.0092], '#c7ab7c', [0, 0, 0], 8).add(M, new THREE.TorusGeometry(0.0098, 0.0022, 5, 12).rotateX(Math.PI / 2), '#2b2622', new THREE.Matrix4().makeTranslation(x * 0.039, 0.118, 0));
      this.weapon.add(f.group(false, true));
      this.pouch = new THREE.Mesh(new Build().ball(this.skin, [0, 0, 0], [0.011, 0.012, 0.006], '#5a3f28', [0, 0, 0], 8).geo(this.skin), this.skin);
      this.load = stoneShape(M);
    }
    if (bow && rough) { if (this.load) { this.load.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); }); } this.load = roughArrow(M, seed).group(false, true); }
    if (bow && shafts.length) { this.rest = quiverShape(new Build(), M, shafts, 1.1).group(false, true); this.root.add(this.rest); }
    const r = bow ? 0.0012 : 0.0022;
    this.cords = [new Cord(this.line, r, bow ? 1 : 2.2), new Cord(this.line, r, bow ? 1 : 2.2)];
    const G = B && (this.gloves = worn?.some((v) => v > 0) ? leather(worn) : null) || B;
    this.left = G ? made(G, 'glove_left') : fist(this.skin, -1); this.right = G ? made(G, 'glove_right') : fist(this.skin, 1);
    this.tilt.add(this.weapon, this.left, this.right, this.load, ...this.cords.map((c) => c.mesh)); if (this.pouch) this.tilt.add(this.pouch);
    this.root.add(this.tilt);
    this.root.traverse((o) => { o.frustumCulled = false; });
  }

  /** `pull` 0..1 how far it's drawn, `up` 0..1 raised to aim or held low, `kick` 1..0 just after letting go; `wx`, `wy`: how far your hands have wandered (radians); `t` seconds. */
  pose(cam: THREE.PerspectiveCamera, s: { pull: number; up: number; kick: number; loaded: number; wx: number; wy: number; t: number }) {
    const bow = this.kind === 'bow', wide = cam.aspect > 1, up = ease(0, 1, s.up), p = s.pull;
    this.root.position.copy(cam.position); this.root.quaternion.copy(cam.quaternion);
    const k = Math.tan(cam.fov * Math.PI / 360) / Math.tan(MADE_FOR * Math.PI / 360); this.root.scale.set(k, k, 1);
    const hush = Math.sin(s.t * 1.5) * 0.004 * (1 - 0.7 * p);
    // Held low across you; raised, it stands just right of what you look at, its top leaning away.
    this.tilt.position.set(mix(wide ? 0.1 : 0.03, 0.055, up) + s.wx * 0.5, mix(-0.36, bow ? -0.2 : -0.215, up) + hush + s.wy * 0.5, mix(-0.5, -0.62, up) + s.kick * 0.02);
    this.tilt.rotation.set(mix(-0.35, 0, up) - s.kick * 0.05, mix(0.35, 0, up), mix(-0.95, bow ? -0.3 : -0.12, up));
    // Slung round at your hip: its feathers show low in the corner till you raise the bow, and it goes out of sight behind your arm.
    if (this.rest) { const half = Math.tan(MADE_FOR * Math.PI / 360) * 0.56 * cam.aspect; this.rest.position.set(half - (wide ? 0.13 : 0.01) + 0.06 * up, (wide ? -0.86 : -0.93) - 0.24 * up + hush, -0.44); this.rest.rotation.set(-0.3, 0.5, wide ? 0.1 : 0.05); this.rest.visible = up < 0.98; }
    const rest = bow ? 0.14 : 0.035, back = bow ? 0.47 : 0.4, n = this.n;
    // The nocking point: on the string, straight behind the shelf, drawn back to your cheek.
    const twang = s.kick > 0 ? Math.sin(s.kick * 40) * 0.012 * s.kick : 0;
    n.set(bow ? -0.006 * (1 - p) : 0.0, bow ? 0.056 : mix(0.1, 0.07, p), rest + (back - rest) * p + twang);
    const B = this.built;
    if (B && bow) {
      this.limbs.forEach((g, i) => { (g as THREE.Mesh).morphTargetInfluences![0] = p; const u = i ? -1 : 1; (i ? this.b : this.a).set(0, u * (0.17 + mix(TIED.rest[0], TIED.drawn[0], p)), mix(TIED.rest[1], TIED.drawn[1], p)); });
    } else if (bow) {
      this.limbs.forEach((g, i) => { const u = i ? -1 : 1; g.rotation.x = u * (0.02 + 0.3 * p); this.at.set(0, u * 0.548, 0.12).applyEuler(g.rotation).add(g.position); (i ? this.b : this.a).copy(this.at); });
    } else { const [x, y, z] = B ? [0.0385, 0.1175, 0.008] : [0.039, 0.12, 0]; this.a.set(-x, y, z); this.b.set(x, y, z); if (p < 0.02 && !s.loaded) n.set(0, 0.06, 0.02); }
    // The made pouch has a hole at each end for its bands.
    const apart = B && !bow ? 0.019 : 0;
    this.cords[0].span(this.a, this.at.set(n.x - apart, n.y, n.z)); this.cords[1].span(this.b, this.at.set(n.x + apart, n.y, n.z));
    if (this.pouch) this.pouch.position.copy(n);
    this.load.visible = s.loaded > 0.5; this.load.position.copy(n);
    if (bow) { this.at.set(-0.018, 0.07, 0).sub(n).normalize(); this.load.quaternion.setFromUnitVectors(AHEAD, this.at); }
    // Left hand on the handle, right hand at the string with the nock between its fingers.
    this.left.position.set(0, bow ? -0.008 : -0.05, 0); if (!B) this.left.rotation.set(mix(0.7, 0.62, up), mix(-0.15, bow ? -0.5 : -0.4, up), 0.05);
    const off = clamp(1 - s.loaded * 2) * 0.22 + s.kick * 0.05;
    if (B) { this.right.position.set(n.x + off * 0.5, n.y - off, n.z + off * 0.3); return; } // both hands have their turn in their shape
    this.right.position.set(n.x + 0.012 + off * 0.5, n.y - 0.012 - off, n.z + 0.022 + off * 0.3); this.right.rotation.set(0.45, mix(0.6, 0.35, p), bow ? 0.25 : 0.9);
  }
  dispose() { this.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); }); dispose(this.root); this.built?.dispose(); this.gloves?.dispose(); this.skin.dispose(); this.plain.dispose(); this.line.dispose(); }
}
