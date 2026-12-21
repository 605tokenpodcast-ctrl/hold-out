/** Which way the camera looks over the map: 0 = north (up the map), growing clockwise. Shared by the stick and the world. */
export const cam = { yaw: 0 };

/** A push on the stick (screen: right, down) as a direction on the map, from where the camera is looking. Normalised. */
export function dragToWorld(dx: number, dy: number): { x: number; y: number } {
  const l = Math.hypot(dx, dy);
  if (!l) return { x: 0, y: 0 };
  const c = Math.cos(cam.yaw), s = Math.sin(cam.yaw);
  return { x: (dx * c - dy * s) / l, y: (dx * s + dy * c) / l };
}
