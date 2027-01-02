/**
 * The small halo round your headlamp when it looks at the eye: what its light does in the eye and in the cold air before it (#316 is the beam itself). None from behind or
 * from the side, where the lens can't be seen. Looks only.
 */
import * as THREE from 'three';
import { clamp } from './kit';

/** How wide it is (metres), how far out of the lamp toward the eye it hangs, so that no part of the hat cuts into it, and where its lens is from the place the light shines from (figure.ts knows that in the body: 1.7122 up, 0.1328 forward). */
const WIDE = 0.3, OUT = 0.16; export const LENS = [0, 0.007, 0.019] as const;

/** How much of it shows: `facing` is how squarely the lamp looks at you, 1 straight on, and `far` how far off it is (metres). Close by the lens itself is seen, and it's less. */
export const haloMuch = (on: number, facing: number, far: number) => on * clamp((facing - 0.25) / 0.75) ** 2 * (0.3 + 0.7 * clamp((far - 0.6) / 2.5));

/** A hot middle that falls off fast, a faint wide rim, and a few rays as a lash or a frosty lens draws them. */
function picture(n = 64): THREE.DataTexture {
  const d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = (x + 0.5) / n * 2 - 1, v = (y + 0.5) / n * 2 - 1, r = Math.hypot(u, v), a = Math.atan2(v, u), edge = clamp((1 - r) / 0.7), ray = 0.5 + 0.3 * Math.sin(a * 5 + 0.7) + 0.2 * Math.sin(a * 11 + 2.1);
    const l = (0.85 * Math.exp(-r * r * 60) + 0.20 * Math.exp(-r * 8) * (0.7 + 0.6 * ray) + 0.03 * Math.exp(-r * 2.4)) * edge * edge * (3 - 2 * edge), i = (y * n + x) * 4;
    d[i] = Math.min(255, l * 238); d[i + 1] = Math.min(255, l * 246); d[i + 2] = Math.min(255, l * 255); d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, n, n); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

export class LampGlow {
  private pic = picture(); private mat = new THREE.SpriteMaterial({ map: this.pic, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: 0 });
  private it = new THREE.Sprite(this.mat); private at = new THREE.Vector3(); private way = new THREE.Vector3(); private to = new THREE.Vector3();
  constructor(private lamp: THREE.Object3D) { this.it.scale.setScalar(WIDE); this.it.renderOrder = 6; this.it.visible = false; lamp.add(this.it); }
  /** Each picture: how bright the lamp burns (0 to 1), and where the eye is. */
  update(on: number, eye: THREE.Vector3) {
    if (on <= 0) { this.it.visible = false; return; }
    this.at.set(...LENS); this.lamp.localToWorld(this.at); this.lamp.getWorldDirection(this.way).negate(); this.to.copy(eye).sub(this.at); const far = this.to.length() || 1, k = haloMuch(on, this.way.dot(this.to) / far, far);
    this.it.visible = k > 0.01; if (!this.it.visible) return;
    this.mat.opacity = k; this.it.position.copy(this.lamp.worldToLocal(this.at.addScaledVector(this.to, Math.min(OUT, far * 0.3) / far)));
  }
  /** One to make its shader with before it first shows (ahead.ts): a picture would wait for it, at nightfall of all times. */
  coming = () => ({ root: new THREE.Group().add(new THREE.Sprite(this.mat)), dispose() { } });
  dispose() { this.it.removeFromParent(); this.it.geometry.dispose(); /* (every sprite's: three.js sends it to the card again for the next run) */ this.mat.dispose(); this.pic.dispose(); }
}
