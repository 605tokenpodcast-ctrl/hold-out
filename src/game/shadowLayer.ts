/**
 * #71 cast shadows that move with the sun. Each tree, shelter and you near the screen gets a dark
 * copy of its own sprite lying on the ground from its foot, turned away from the sun and stretched
 * by how low it is (sun-shadow.ts). Only objects near the camera get one, and they're only moved when
 * the sun has moved a step or the view changes, so it stays cheap. Looks only.
 */
import Phaser from 'phaser';
import type { Cast } from './sun-shadow';
import { UP } from './view';

const DEPTH = -2.5; // on the ground: over its paint, puddles and prints; under everything standing

export class Shadows {
  private map = new Map<Phaser.GameObjects.Image, Phaser.GameObjects.Image>();
  private mine: Phaser.GameObjects.Image | null = null;
  private key = '';
  private acc = 0;

  constructor(
    private scene: Phaser.Scene,
    /** What casts a shadow round the camera now (trees, shelters). */
    private casters: () => Phaser.GameObjects.Image[],
    private player: Phaser.GameObjects.Image,
    /** Where you stand (world px down the map): lower than your feet are drawn when you're down in deep snow. */
    private foot: () => number = () => player.y,
  ) {}

  /** `viewKey` changes as the camera moves; casters are re-gathered then and every quarter second. */
  update(dt: number, cast: Cast | null, tint: number, viewKey: string) {
    this.acc += dt;
    const key = cast ? `${cast.rot}|${cast.len}|${cast.alpha}|${tint}` : '';
    if (key !== this.key || this.acc > 0.25) {
      const changed = key !== this.key;
      this.acc = 0; this.key = key;
      this.sync(cast, tint, changed || viewKey !== this.lastView);
      this.lastView = viewKey;
    }
    // Yours follows you every frame.
    if (cast) {
      const p = this.player;
      this.mine ??= this.make();
      this.shape(this.mine, p, cast, tint);
      this.mine.y = this.foot();
    } else if (this.mine) { this.mine.destroy(); this.mine = null; }
  }
  private lastView = '';

  private make() {
    return this.scene.add.image(0, 0, '__WHITE').setDepth(DEPTH).setTintMode(Phaser.TintModes.FILL);
  }

  private shape(sh: Phaser.GameObjects.Image, src: Phaser.GameObjects.Image, cast: Cast, tint: number) {
    if (sh.texture.key !== src.texture.key || sh.frame.name !== src.frame.name) sh.setTexture(src.texture.key, src.frame.name);
    sh.setOrigin(src.originX, src.originY).setPosition(src.x, src.y)
      // The caster stands up (its Y scale holds UP); its shadow lies on the ground, foreshortened (#86).
      .setScale(src.scaleX, (src.scaleY / UP) * cast.len).setRotation(cast.rot).setFlipX(src.flipX)
      .setTint(tint).setAlpha(cast.alpha * (src.visible ? 1 : 0));
  }

  private sync(cast: Cast | null, tint: number, all: boolean) {
    if (!cast) { this.clear(); return; }
    const want = new Set(this.casters());
    for (const [src, sh] of this.map) if (!want.has(src) || !src.active) { sh.destroy(); this.map.delete(src); }
    for (const src of want) {
      let sh = this.map.get(src);
      const fresh = !sh;
      if (!sh) { sh = this.make(); this.map.set(src, sh); }
      // A felled tree turns to a stump: follow its texture; reshape all when the sun has moved.
      if (fresh || all || sh.texture.key !== src.texture.key || sh.visible !== src.visible) this.shape(sh, src, cast, tint);
    }
  }

  /** For checks: shadows drawn. */
  count() { return this.map.size + (this.mine ? 1 : 0); }

  clear() {
    for (const sh of this.map.values()) sh.destroy();
    this.map.clear();
    this.mine?.destroy(); this.mine = null;
  }

  destroy() { this.clear(); }
}
