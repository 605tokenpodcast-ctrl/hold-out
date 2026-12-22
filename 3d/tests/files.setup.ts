/** There's no server in the tests, so the game's own packed files are "fetched" off the disk. */
import { readFileSync } from 'node:fs';

globalThis.fetch = async (url) => new Response(readFileSync(new URL(`..${String(url)}`, import.meta.url)));
