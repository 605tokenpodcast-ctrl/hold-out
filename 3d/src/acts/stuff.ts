/**
 * What things in the hands are made of: the pictures the camp's things have, but whole however near the eye comes, and with no snow lying on them. World3D has these
 * made ready with the camp's own (`all`), so nothing waits for a shader as it's first taken up.
 */
import * as THREE from 'three';
import { gearReady, toolMat, toolsReady } from '../gear';
import { TIMBER, patch, type Grain } from '../kit';
import { picture, relief } from '../models';
import type { Textures } from '../paint';

export class Stuffs {
  /** Anything plainly coloured; the names things.ts knows it by. A colour near a grey one shines like steel. */
  readonly plain: THREE.Material; readonly cut: THREE.Material; readonly hide: THREE.Material; readonly cloth: THREE.Material;
  /** Wood, bark on and bark off, for Build.log and Build.plank; `spruce` and `birch` are sawn the other day. */
  readonly bark: Grain; readonly wood: Grain; readonly spruce: Grain; readonly birch: Grain;
  /** A picture of a spruce bough on nothing, for flat cards (plants.ts, camp.ts), or null without pictures. */
  readonly bough: THREE.Material | null = null;
  private timber: THREE.Material | null = null; private edge: THREE.Material | null = null; private made: THREE.Material | null = null; private bed: THREE.Material | null = null;
  constructor(private kit: THREE.Material, tex: Textures | null) {
    this.plain = this.cut = this.hide = this.cloth = kit;
    if (tex) {
      this.timber = patch(new THREE.MeshLambertMaterial({ vertexColors: true, map: tex.timber, normalMap: tex.timberN }), { key: 'h-timber' });
      this.bough = patch(new THREE.MeshLambertMaterial({ vertexColors: true, map: tex.bough, alphaTest: 0.42, side: THREE.DoubleSide }), { key: 'h-bough' });
    }
    const mat = this.timber ?? kit; this.bark = { mat, strip: TIMBER.bark, end: 0, ends: '#a89880' }; this.wood = { mat, strip: TIMBER.wood, end: 1, ends: '#ecd6b2' }; this.spruce = { ...this.bark, end: 1, ends: '#fff0c4' }; this.birch = { ...this.bark, end: 1, ends: '#fff2d8' };
  }
  /** For the things built in Blender for the camp (gear.ts, `gear(...)`): hides, fish, joints, sacks, blankets; null until they've come. */
  get gear() { return this.made ??= gearReady() ? patch(new THREE.MeshLambertMaterial({ vertexColors: true, map: picture('camp'), ...relief('camp_n') }), { key: 'h-gear', shine: { wet: 0.7 } }) : null; }
  /** What you sleep in and under, on its own picture. */
  get beds() { return this.bed ??= gearReady() ? patch(new THREE.MeshLambertMaterial({ vertexColors: true, map: picture('bedding'), ...relief('bedding_n'), normalScale: new THREE.Vector2(0.55, -0.55) }), { key: 'h-gear', shine: { wet: 0.7 } }) : null; }
  /** And for the tools (`tool(...)`, `held(...)`) and what's tied with cord. */
  get tool() { return this.edge ??= toolsReady() ? toolMat('tools-made') : null; }
  /** All of them there are so far. */
  get all(): THREE.Material[] { return [this.kit, this.timber, this.bough, this.gear, this.beds, this.tool].filter((m): m is THREE.Material => !!m); }
  dispose() { for (const m of [this.timber, this.bough, this.made, this.bed, this.edge]) m?.dispose(); }
}
