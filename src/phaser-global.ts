// Used only by the artifact build: Phaser is loaded from a CDN script tag
// and read from the global, so the published bundle holds only game code.
import type PhaserType from 'phaser';

const Phaser = (window as unknown as { Phaser: typeof PhaserType }).Phaser;
export default Phaser;
