/**
 * The packed shapes and sounds (./art/*.bin). On the web each is a file of its own, gzipped by the build
 * (../vite.config.ts); on the artifact page, which can fetch nothing, they're written into the script.
 */

/** A packed file's bytes. A failed fetch is tried once more before it rejects. */
export async function packed(url: string): Promise<Uint8Array> {
  if (url.startsWith('data:')) {
    const text = atob(url.slice(url.indexOf(',') + 1)), b = new Uint8Array(text.length);
    for (let i = 0; i < b.length; i++) b[i] = text.charCodeAt(i);
    return b;
  }
  for (let tries = 0; ; tries++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`${r.status} for ${url}`);
      const b = new Uint8Array(await r.arrayBuffer());
      return b[0] === 0x1f && b[1] === 0x8b ? await unzip(b) : b;
    } catch (e) { if (tries) throw e; }
  }
}

async function unzip(b: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  // Safari before 16.4 can't by itself.
  if (typeof DecompressionStream === 'undefined') return (await import('three/examples/jsm/libs/fflate.module.js')).gunzipSync(b);
  return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
