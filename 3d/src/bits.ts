/**
 * Long work done a bit at a time, so the page has its turn in between: the bar moves, and a press of a button is heard. `all` stops where it can be broken off; it's gone on with for `ms`
 * at a stretch, while `wanted`. In a tab that's out of sight a page gets its turn once a second at most, so there it's done in one go. `done`: that's all of it, or it's not wanted any more.
 */
export function bits(all: Iterator<void>, ms: number, wanted: () => boolean, done: () => void) {
  const on = () => { if (!wanted()) { done(); return; } const t = performance.now(); do if (all.next().done) { done(); return; } while (document.hidden || performance.now() - t < ms); setTimeout(on, 0); };
  on();
}
