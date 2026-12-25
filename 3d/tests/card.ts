/** A stand-in for a graphics card, for three.js's own renderer to work on: it takes every call and says that all is well. `asked` counts them. `aside`: it makes shaders on the side; `busy` while it's still at it. `lose`: it's taken away and given back. */
export function card(aside = true) {
  const asked: Record<string, number> = {}, at = { busy: false }; let n = 1;
  const says: Record<string, (...a: unknown[]) => unknown> = {
    getContextAttributes: () => ({ alpha: false, antialias: true }), getSupportedExtensions: () => [], isContextLost: () => false, getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }),
    getParameter: (p) => (p === 'VERSION' ? 'WebGL 2.0' : p === 'SCISSOR_BOX' || p === 'VIEWPORT' ? [0, 0, 8, 8] : 16), getProgramParameter: (_p, what) => (what === 0x91b1 ? !at.busy : what === 'LINK_STATUS' ? true : 0), getProgramInfoLog: () => '', getShaderInfoLog: () => '',
  };
  const gl = new Proxy({}, { has: () => true, get: (_t, k) => (typeof k !== 'string' ? undefined : /^[A-Z][A-Z0-9_]*$/.test(k) ? k : (...a: unknown[]) => { asked[k] = (asked[k] ?? 0) + 1; return says[k] ? says[k](...a) : a[0] === 'KHR_parallel_shader_compile' && !aside ? null : k.startsWith('create') || k === 'getExtension' ? { id: n++, loseContext() {} } : null; }) });
  const told: [string, (e: unknown) => void][] = [], canvas = { width: 8, height: 8, style: {}, getContext: () => gl, addEventListener: (n: string, f: () => void) => { told.push([n, f]); }, removeEventListener() {}, remove() {} };
  const lose = () => { for (const what of ['webglcontextlost', 'webglcontextrestored']) for (const [n, f] of told) if (n === what) f({ preventDefault() {} }); };
  return { gl: gl as unknown as WebGL2RenderingContext, asked, at, canvas: canvas as unknown as HTMLCanvasElement, lose };
}
