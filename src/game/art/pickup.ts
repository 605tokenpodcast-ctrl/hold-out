/**
 * #72: the people and the rides that come for you when a run ends: medics in hi-vis, an open
 * aluminium skiff, a rescue helicopter and a bush plane on skis, all seen from above, nose to the
 * right. Original, unbranded art, made the first time a run ends.
 */
import Phaser from 'phaser';
import { make, shadow, circle, ellipse, line, rrect, sideLit, radial, type Ctx, type Facing } from './sprites';

/** Lit from the top of the picture: light above, dark below (for things seen from above with the light behind the camera). */
function topLit(c: Ctx, y0: number, y1: number, light: string, dark: string) {
  const g = c.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, light); g.addColorStop(1, dark);
  return g;
}

/** A medic: a hi-vis jacket with reflective bands, a dark toque, and a red kit bag. Same size and feet as the survivor. */
function medic(c: Ctx, dir: Facing, f: number) {
  const cx = 8, feet = 23;
  const step = f === 1 ? 1 : f === 3 ? -1 : 0, bob = f % 2 === 1 ? 0.5 : 0;
  shadow(c, cx, feet - 0.2, 4.6, 1.5, 0.4);
  const coat = (x0: number, x1: number) => sideLit(c, x0, x1, '#dfe94e', '#7a8616', '#b2c02e');
  const pants = '#24304a', boot = '#1c1a18', hat = '#1e2a44', skin = '#e3b08a';
  const band = (x0: number, x1: number, y: number) => {
    line(c, [[x0, y], [x1, y]], '#f0f4f5', 0.85);
    line(c, [[x0, y + 0.5], [x1, y + 0.5]], 'rgba(110,120,126,0.7)', 0.22);
  };
  const bag = (x: number, y: number) => {
    rrect(c, x, y, 3.8, 3.2, 0.6, sideLit(c, x, x + 3.8, '#d8343a', '#7e1618'));
    line(c, [[x + 1.9, y + 0.7], [x + 1.9, y + 2.5]], '#ffffff', 0.55);
    line(c, [[x + 1, y + 1.6], [x + 2.8, y + 1.6]], '#ffffff', 0.55);
  };
  if (dir === 'side') {
    const back = -step * 1.6, front = step * 1.6;
    rrect(c, cx - 1.4 + back, feet - 6.5, 2.4, 5.6, 1, '#1c2436');
    rrect(c, cx - 1.6 + back, feet - 1.6, 3.2, 1.6, 0.6, boot);
    rrect(c, cx - 1.2 + front, feet - 6.5, 2.4, 5.6, 1, pants);
    rrect(c, cx - 1.2 + front, feet - 1.6, 3.4, 1.6, 0.6, boot);
    rrect(c, cx - 3, 8.5 + bob, 6.4, 9.5, 2.2, coat(cx - 3, cx + 3.4));
    band(cx - 2.8, cx + 3.2, 12.2 + bob); band(cx - 2.8, cx + 3.2, 15.4 + bob);
    rrect(c, cx - 0.6 + step * 0.8, 10 + bob, 2.2, 6, 1, '#a6b428');
    bag(cx - 0.8 + step * 0.8, 15 + bob);
    const hx = cx + 0.2, hy = 6 + bob;
    circle(c, hx, hy, 3.4, hat);
    ellipse(c, hx + 1.9, hy + 0.6, 1.3, 2, skin);
    circle(c, hx + 2.5, hy + 0.2, 0.3, '#2a2020');
    c.beginPath(); c.arc(hx, hy, 3.4, Math.PI * 1.1, Math.PI * 1.7); c.strokeStyle = 'rgba(160,180,220,0.35)'; c.lineWidth = 0.5; c.stroke();
    return;
  }
  rrect(c, cx - 2.9, feet - 6.6 + Math.max(0, -step) * 0.8, 2.6, 5.8 - Math.max(0, -step) * 0.8, 1, pants);
  rrect(c, cx + 0.3, feet - 6.6 + Math.max(0, step) * 0.8, 2.6, 5.8 - Math.max(0, step) * 0.8, 1, pants);
  rrect(c, cx - 3.1, feet - 1.7 - Math.max(0, -step) * 0.6, 3, 1.7, 0.6, boot);
  rrect(c, cx + 0.1, feet - 1.7 - Math.max(0, step) * 0.6, 3, 1.7, 0.6, boot);
  rrect(c, cx - 4.2, 8.5 + bob, 8.4, 9.5, 2.4, coat(cx - 4.2, cx + 4.2));
  band(cx - 4, cx + 4, 12.4 + bob); band(cx - 4, cx + 4, 15.6 + bob);
  rrect(c, cx - 5.5, 10 + bob + step * 0.5, 1.9, 6, 0.9, '#b2c02e');
  rrect(c, cx + 3.6, 10 + bob - step * 0.5, 1.9, 6, 0.9, '#8f9c20');
  circle(c, cx - 4.6, 16.2 + bob + step * 0.5, 0.95, '#22262c');
  circle(c, cx + 4.6, 16.2 + bob - step * 0.5, 0.95, '#22262c');
  const hy = 5.6 + bob;
  if (dir === 'up') {
    bag(cx - 1.9, 9 + bob);
    circle(c, cx, hy, 3.5, hat);
    c.beginPath(); c.arc(cx, hy, 3.5, Math.PI * 1.05, Math.PI * 1.95); c.strokeStyle = 'rgba(160,180,220,0.3)'; c.lineWidth = 0.5; c.stroke();
    return;
  }
  line(c, [[cx, 9 + bob], [cx, 17.6 + bob]], 'rgba(60,70,10,0.6)', 0.35); // zip
  circle(c, cx, hy, 3.5, hat);
  ellipse(c, cx, hy + 1.2, 2.2, 2.1, radial(c, cx, hy + 1.2, 2.2, '#f0c29c', '#c98a64'));
  circle(c, cx - 0.8, hy + 0.9, 0.3, '#2a2020'); circle(c, cx + 0.8, hy + 0.9, 0.3, '#2a2020');
}

/** An open aluminium skiff, bow to the right, an outboard on the stern and a driver in hi-vis. 30 x 12. */
function skiff(c: Ctx) {
  const y = 6;
  const hull = () => {
    c.beginPath(); c.moveTo(3, y - 4.4); c.lineTo(21, y - 4.6); c.quadraticCurveTo(29.5, y - 3, 29.6, y);
    c.quadraticCurveTo(29.5, y + 3, 21, y + 4.6); c.lineTo(3, y + 4.4); c.closePath();
  };
  hull(); c.fillStyle = topLit(c, y - 4.6, y + 4.6, '#d4dade', '#6e7680'); c.fill();
  c.strokeStyle = '#4a525a'; c.lineWidth = 0.4; c.stroke();
  // Inside the hull: the ribs and two benches.
  c.beginPath(); c.moveTo(4, y - 3.4); c.lineTo(21, y - 3.6); c.quadraticCurveTo(27.6, y - 2.2, 27.8, y);
  c.quadraticCurveTo(27.6, y + 2.2, 21, y + 3.6); c.lineTo(4, y + 3.4); c.closePath();
  c.fillStyle = '#8a929a'; c.fill();
  for (let x = 7; x < 24; x += 3) line(c, [[x, y - 3.3], [x, y + 3.3]], 'rgba(60,66,72,0.45)', 0.3);
  for (const x of [9, 17]) rrect(c, x, y - 3.4, 2.2, 6.8, 0.3, sideLit(c, x, x + 2.2, '#b8bec4', '#7a828a'));
  // A rescue stripe along each gunwale.
  line(c, [[4, y - 4.1], [22, y - 4.3]], '#e2562a', 0.6); line(c, [[4, y + 4.1], [22, y + 4.3]], '#e2562a', 0.6);
  // The outboard and its driver.
  rrect(c, 0, y - 1.6, 3.6, 3.2, 0.8, sideLit(c, 0, 3.6, '#3a3e44', '#141618'));
  line(c, [[3.4, y], [6.5, y + 1.2]], '#2a2c30', 0.5);
  circle(c, 6.6, y, 2.4, topLit(c, y - 2.4, y + 2.4, '#e6ef5a', '#7a8616'));
  circle(c, 6.9, y, 1.5, '#1e2a44');
  // A kit bag in the bow.
  rrect(c, 22, y - 1.5, 3, 3, 0.5, '#c8302f');
  line(c, [[23.5, y - 0.9], [23.5, y + 0.9]], '#ffffff', 0.4); line(c, [[22.6, y], [24.4, y]], '#ffffff', 0.4);
}

/** A rescue helicopter from above, nose to the right: a white cabin with a red band, a tail boom, skids. 34 x 34 (the rotor is apart). */
function heliBody(c: Ctx) {
  const cy = 17;
  for (const s of [-1, 1]) {
    line(c, [[9, cy + s * 4.6], [22, cy + s * 4.6]], '#2a2c30', 0.6);
    line(c, [[12, cy + s * 3.4], [12, cy + s * 4.6]], '#2a2c30', 0.4);
    line(c, [[19, cy + s * 3.4], [19, cy + s * 4.6]], '#2a2c30', 0.4);
  }
  // Tail boom, fin and tail rotor.
  rrect(c, 0.6, cy - 0.9, 12, 1.8, 0.8, topLit(c, cy - 0.9, cy + 0.9, '#f0f3f5', '#9aa2aa'));
  rrect(c, 0.2, cy - 2.8, 2.4, 1.2, 0.4, '#c8302f');
  ellipse(c, 1.4, cy + 2.6, 2.2, 0.5, 'rgba(60,64,70,0.55)');
  // The cabin, a red band, and the windows at the nose.
  ellipse(c, 17.5, cy, 8.4, 4.4, topLit(c, cy - 4.4, cy + 4.4, '#f8f9fa', '#a2aab2'));
  c.save(); c.beginPath(); c.ellipse(17.5, cy, 8.4, 4.4, 0, 0, Math.PI * 2); c.clip();
  c.fillStyle = '#c8302f'; c.fillRect(13, cy - 5, 2.4, 10);
  c.fillStyle = 'rgba(30,44,60,0.9)'; c.beginPath(); c.ellipse(24, cy, 3.4, 3.6, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = 'rgba(160,200,230,0.35)'; c.beginPath(); c.ellipse(24.6, cy - 1.2, 1.6, 1.1, 0, 0, Math.PI * 2); c.fill();
  c.restore();
  circle(c, 17, cy, 1.3, '#3a3e44'); circle(c, 17, cy, 0.6, '#8a9098');
}

/** The main rotor: a pale disc of blur with two blade streaks, spun as it's shown. 34 x 34. */
function heliRotor(c: Ctx) {
  const g = c.createRadialGradient(17, 17, 2, 17, 17, 16.5);
  g.addColorStop(0, 'rgba(40,44,50,0.3)'); g.addColorStop(0.85, 'rgba(40,44,50,0.22)'); g.addColorStop(1, 'rgba(40,44,50,0)');
  c.fillStyle = g; c.beginPath(); c.arc(17, 17, 16.5, 0, Math.PI * 2); c.fill();
  for (const a of [0, Math.PI]) {
    c.save(); c.translate(17, 17); c.rotate(a);
    c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 16, -0.24, 0.05); c.closePath();
    c.fillStyle = 'rgba(30,32,36,0.55)'; c.fill();
    c.restore();
  }
}

/** A high-wing bush plane on skis from above, nose to the right: yellow wings, a white body, a dark stripe. 40 x 40 (the prop is apart). */
function bushPlane(c: Ctx) {
  const cy = 20;
  for (const s of [-1, 1]) rrect(c, 19, cy + s * 3.4 - 0.6, 11, 1.2, 0.6, '#3a3e44'); // skis
  rrect(c, 1, cy - 6.5, 4.2, 13, 1.2, sideLit(c, 1, 5.2, '#f2c430', '#a07c12')); // tailplane
  c.beginPath(); c.moveTo(2, cy - 0.9); c.lineTo(20, cy - 2.6); c.quadraticCurveTo(31, cy - 2.6, 32.5, cy);
  c.quadraticCurveTo(31, cy + 2.6, 20, cy + 2.6); c.lineTo(2, cy + 0.9); c.closePath();
  c.fillStyle = topLit(c, cy - 2.6, cy + 2.6, '#fbfaf6', '#a8a49a'); c.fill();
  line(c, [[4, cy], [31, cy]], 'rgba(40,40,60,0.55)', 0.5);
  // The wing across the top, a stripe, and the tip lights.
  rrect(c, 17, 1, 6.5, 38, 1.4, sideLit(c, 17, 23.5, '#f6cc36', '#a8800e'));
  line(c, [[20.2, 2], [20.2, 38]], 'rgba(60,40,10,0.35)', 0.3);
  line(c, [[22.6, 2.5], [22.6, 37.5]], '#2a3a6a', 0.7);
  circle(c, 20, 1.8, 0.5, '#d03030'); circle(c, 20, 38.2, 0.5, '#30b050');
  ellipse(c, 25.4, cy, 1.4, 2.2, 'rgba(30,44,60,0.85)'); // windshield
  rrect(c, 29, cy - 2, 3.4, 4, 1.4, '#3a3e44'); // cowling
}

/** A propeller blur at the nose. 10 x 10. */
function propBlur(c: Ctx) {
  const g = c.createRadialGradient(5, 5, 0, 5, 5, 5);
  g.addColorStop(0, 'rgba(30,30,34,0.45)'); g.addColorStop(1, 'rgba(30,30,34,0)');
  c.fillStyle = g; c.fillRect(0, 0, 10, 10);
  line(c, [[5, 0.6], [5, 9.4]], 'rgba(20,20,24,0.35)', 0.5);
}

/** The medics and the rides, made once (the first time a run ends, or the first floatplane). */
export function makePickupTextures(scene: Phaser.Scene) {
  if (scene.textures.exists('ride_boat')) return;
  for (const dir of ['side', 'up', 'down'] as Facing[]) for (let f = 0; f < 4; f++) make(scene, `medic_${dir}${f}`, 16, 24, (c) => medic(c, dir, f));
  make(scene, 'ride_heli', 34, 34, heliBody);
  make(scene, 'ride_rotor', 34, 34, heliRotor);
  make(scene, 'ride_plane', 40, 40, bushPlane);
  make(scene, 'ride_prop', 10, 10, propBlur);
  make(scene, 'ride_boat', 30, 12, skiff);
}
