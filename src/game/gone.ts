/**
 * Runs a scene's clean-up once, however the scene goes away. Leaving a run destroys the whole Phaser
 * game, and that sends its scenes only 'destroy': 'shutdown' comes only to a scene stopped on its own
 * (stepping out of a shelter). Clean-ups waiting for 'shutdown' alone never ran, so every run left its
 * ground workers, and with them its world, in the page. Phaser-free so a test can check it.
 */
interface SceneEvents { once(event: string, fn: () => void): unknown; off(event: string, fn: () => void): unknown }

/** Phaser's names for the two (Scenes.Events). */
const GONE = ['shutdown', 'destroy'];

export function whenGone(scene: { events: SceneEvents }, cleanUp: () => void) {
  const run = () => {
    for (const e of GONE) scene.events.off(e, run);
    cleanUp();
  };
  for (const e of GONE) scene.events.once(e, run);
}
