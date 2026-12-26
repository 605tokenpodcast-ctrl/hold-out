import type { Shelf } from '../../src/game/trail';

/** Where this game keeps things on the device, apart from the 2D game's. */
export const shelf: Shelf = {
  getItem: (k) => localStorage.getItem(`3d.${k}`), setItem: (k, v) => localStorage.setItem(`3d.${k}`, v), removeItem: (k) => localStorage.removeItem(`3d.${k}`),
};
