/** Shelters you can step inside (a lean-to is open to the weather: nothing to go into). */
export function hasInterior(type: string): boolean { return type === 'debris' || type === 'aframe' || type === 'cabin'; }
