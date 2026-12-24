/**
 * The far shore in the lake: the scene drawn once more from under the surface, small, into a picture
 * the water shows broken up by its ripples. It's made as the screen is (same tones and shaders).
 */
import * as THREE from 'three';
import { U } from './kit';
import type { Land } from './land';

export class Mirror {
  private rt = new THREE.WebGLRenderTarget(16, 16, { samples: 0 });
  private cam = new THREE.PerspectiveCamera();
  private plane = new THREE.Plane(); private clip = new THREE.Vector4(); private q = new THREE.Vector4();
  private up = new THREE.Vector3(); private to = new THREE.Vector3();
  private turn = 0;
  constructor(private land: Land) {
    // Has three draw into it as it draws to the screen: same tone mapping, same colours, same programs.
    (this.rt as unknown as { isXRRenderTarget: boolean }).isXRRenderTarget = true;
    this.rt.texture.colorSpace = THREE.SRGBColorSpace; this.rt.texture.generateMipmaps = true; this.rt.texture.minFilter = THREE.LinearMipmapLinearFilter; // the smaller copies are what rough water shows
    land.wu.uMirror.value = this.rt.texture;
  }
  resize(w: number, h: number) { const k = Math.min(1, 620 / Math.max(w, h)); this.rt.setSize(Math.round(w * k), Math.round(h * k)); }

  /** `k`: how much of it shows, 0..1. `hide`: things not worth a second drawing. */
  draw(r: THREE.WebGLRenderer, scene: THREE.Scene, main: THREE.PerspectiveCamera, k: number, hide: THREE.Object3D[]) {
    const wu = this.land.wu; wu.uMirrorK.value = k;
    r.getDrawingBufferSize(wu.uRes.value);
    if (k <= 0 || (this.turn++ & 1 && this.turn > 2)) return; // every other frame is plenty for something this blurred
    const C = this.cam, e = main.matrixWorld.elements, P = C.projectionMatrix;
    C.position.set(main.position.x, -main.position.y, main.position.z);
    C.up.copy(this.up.set(e[4], -e[5], e[6]));
    C.lookAt(this.to.set(main.position.x - e[8], -(main.position.y - e[9]), main.position.z - e[10]));
    C.near = main.near; C.far = main.far; C.updateMatrixWorld();
    P.copy(main.projectionMatrix); P.elements[8] *= -1; P.elements[12] *= -1;
    // The near plane laid along the surface, so the lake bed doesn't stand in the way (Lengyel's oblique clipping).
    this.plane.setComponents(0, 1, 0, 0.03).applyMatrix4(C.matrixWorldInverse);
    const c = this.clip.set(this.plane.normal.x, this.plane.normal.y, this.plane.normal.z, this.plane.constant), q = this.q;
    q.set((Math.sign(c.x) + P.elements[8]) / P.elements[0], (Math.sign(c.y) + P.elements[9]) / P.elements[5], -1, (1 + P.elements[10]) / P.elements[14]);
    c.multiplyScalar(2 / c.dot(q));
    P.elements[2] = c.x; P.elements[6] = c.y; P.elements[10] = c.z + 1; P.elements[14] = c.w;
    C.projectionMatrixInverse.copy(P).invert();
    const off = [this.land.water, ...(this.land.creeks ? [this.land.creeks] : []), ...hide].filter((o) => o.visible), cut = U.cut.value;
    for (const o of off) o.visible = false;
    U.cut.value = 0;
    r.setRenderTarget(this.rt); r.clear(); r.render(scene, C); r.setRenderTarget(null);
    U.cut.value = cut;
    for (const o of off) o.visible = true;
  }
  dispose() { this.rt.dispose(); }
}
