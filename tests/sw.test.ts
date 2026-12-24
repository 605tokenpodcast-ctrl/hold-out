/**
 * The offline copy (scripts/sw.js) on a bad line, over two versions of the game. The worker itself is
 * run here, with a pretend site and a pretend cache in the browser.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import src from '../scripts/sw.js?raw';

const BASE = 'https://game.example/';

/** What the site serves, by path, and which paths the line drops. */
let site: Record<string, string>;
let drops: (path: string) => boolean;
const pathOf = (r: string | { url: string }) => new URL(typeof r === 'string' ? r : r.url).pathname.slice(1);
const net = async (r: string | { url: string }) => {
  const p = pathOf(r);
  if (drops(p)) throw new TypeError('Failed to fetch');
  const page = p === '' || !(p in site); // a file it doesn't have gets the page, as if all were well
  return new Response(page ? site[''] : site[p], { headers: { 'content-type': page ? 'text/html' : p.endsWith('.js') ? 'text/javascript' : 'image/png' } });
};

class Shelf {
  kept = new Map<string, Response>();
  async match(r: string | { url: string }) { return this.kept.get(pathOf(r))?.clone(); }
  async put(r: string | { url: string }, res: Response) { this.kept.set(pathOf(r), res); }
}
let shelves: Map<string, Shelf>;
const caches = {
  open: async (k: string) => { if (!shelves.has(k)) shelves.set(k, new Shelf()); return shelves.get(k)!; },
  keys: async () => [...shelves.keys()],
  delete: async (k: string) => shelves.delete(k),
  match: async (r: string | { url: string }) => { for (const c of shelves.values()) { const hit = await c.match(r); if (hit) return hit; } return undefined; },
};

/** The worker of one version of the game. */
function worker(version: string) {
  const on: Record<string, (e: unknown) => void> = {};
  const self = { registration: { scope: BASE }, addEventListener: (t: string, f: (e: unknown) => void) => { on[t] = f; }, skipWaiting: async () => {}, clients: { claim: async () => {} } };
  new Function('self', 'caches', 'fetch', 'location', 'CACHE', 'FILES', src)(self, caches, net, new URL(BASE), `holdout-${version}`, ['./', `assets/game-${version}.js`, 'assets/phaser.js', 'icon.png']);
  const fire = (type: string, more: object = {}) => {
    let answer: Promise<unknown> | undefined;
    on[type]({ ...more, waitUntil: (p: Promise<unknown>) => { answer = p; }, respondWith: (p: Promise<unknown>) => { answer = p; } });
    return answer;
  };
  const get = async (path: string, mode = 'no-cors') => {
    const res = await (fire('fetch', { request: { url: BASE + path, method: 'GET', mode } }) as Promise<Response>);
    return res.type === 'error' ? null : res.text();
  };
  return { install: () => fire('install')!, activate: () => fire('activate')!, visit: (path = '') => get(path, 'navigate'), get };
}
const publish = (version: string) => { site = { '': `page ${version}`, [`assets/game-${version}.js`]: `game ${version}`, 'assets/phaser.js': 'phaser', 'icon.png': 'icon' }; };
const online = () => { drops = () => false; };
const offline = () => { drops = () => true; };

beforeEach(async () => { shelves = new Map(); online(); publish('one'); });

describe('the offline copy', () => {
  it('starts the version that is installed', async () => {
    const w = worker('one');
    await w.install(); await w.activate();
    offline();
    expect(await w.visit('?c=frost-raven')).toBe('page one');
    expect(await w.get('assets/game-one.js')).toBe('game one');
  });

  it('is still the whole old version when an update is cut off half way', async () => {
    const one = worker('one');
    await one.install(); await one.activate();
    publish('two');
    drops = (p) => p === 'assets/game-two.js';
    expect(await one.visit()).toBe('page two'); // the new page came, its code didn't
    await expect(worker('two').install()).rejects.toThrow();
    offline();
    expect(await one.visit()).toBe('page one');
    expect(await one.get('assets/game-one.js')).toBe('game one');
    // The next visit fetches the rest, and that version takes over.
    online();
    const two = worker('two');
    await two.install(); await two.activate();
    offline();
    expect(await two.visit()).toBe('page two');
    expect(await two.get('assets/game-two.js')).toBe('game two');
    expect(await two.get('assets/game-one.js')).toBe('game one'); // for a tab still open on it
  });

  it('is not replaced by a file of the site opened as a page by itself', async () => {
    const w = worker('one');
    await w.install(); await w.activate();
    expect(await w.visit('icon.png')).toBe('icon');
    offline();
    expect(await w.visit()).toBe('page one');
  });

  it('never takes the page for a file the site does not have', async () => {
    const w = worker('one');
    await w.install(); await w.activate();
    await w.get('assets/gone.js');
    expect(await caches.match(BASE + 'assets/gone.js')).toBeUndefined();
    publish('two');
    delete site['assets/game-two.js'];
    await expect(worker('two').install()).rejects.toThrow(/game-two/);
  });
});
