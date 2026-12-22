// Draws the four fir branches bake.py builds a bough from: slices of a real sapling's crown, seen from above.
// Run it in a browser page that can import three and reach the model's folder; it gives back
// { name: PNG data URL }, to be saved as spray/<name>.png. Each slice: which tree, the way it points,
// half its angle, from and to what height, how long, and its name.
(async () => {
  const THREE = await import('three'); const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); const out = {};
  const g = await new GLTFLoader().loadAsync('./fir_sapling_medium/fir_sapling_medium.gltf');
  const s = new THREE.Scene(); s.add(new THREE.HemisphereLight(0xffffff, 0x667766, 3)); const d = new THREE.DirectionalLight(0xffffff, 1.6); d.position.set(-1, 3, -1); s.add(d);
  r.setSize(1024, 1024); r.setClearColor(0, 0);
  for (const [ti, az, half, y0, y1, R, name] of [[0, 5.498, 0.6, 0.4, 3.2, 2.9, 'wide'], [1, 2.356, 0.52, 0.3, 2.6, 2.3, 'open'], [2, 1.571, 0.52, 0, 1.8, 2.3, 'dense'], [1, 5.498, 0.52, 0.3, 2.6, 2.3, 'narrow']]) {
    const n = g.scene.children[ti].clone(); n.position.set(0, 0, 0); const add = [];
    n.traverse((o) => { if (!o.isMesh || /dead/.test(o.material.name)) return;
      const p = o.geometry.attributes.position, ix = o.geometry.index.array, keep = [], twig = /twig/.test(o.material.name);
      const ok = (i) => { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(x, z) - az; return y > y0 && y < y1 && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < half && Math.hypot(x, z) > (twig ? 0.02 : 0.05); };
      for (let i = 0; i < ix.length; i += 3) if (ok(ix[i]) && ok(ix[i + 1]) && ok(ix[i + 2])) keep.push(ix[i], ix[i + 1], ix[i + 2]);
      const ge = o.geometry.clone(); ge.setIndex(keep); add.push(new THREE.Mesh(ge, new THREE.MeshLambertMaterial({ map: o.material.map, side: 2 }))); });
    const G = new THREE.Group(); G.add(...add); G.rotation.y = -az + Math.PI; s.add(G); // points to -z
    const c = new THREE.OrthographicCamera(-R * 0.45, R * 0.45, R * 1.02, -R * 0.0, 0.1, 50); c.position.set(0, 20, 0); c.up.set(0, 0, -1); c.lookAt(0, 0, 0);
    r.render(s, c); out[name] = r.domElement.toDataURL(); s.remove(G);
  }
  return out;
})()
