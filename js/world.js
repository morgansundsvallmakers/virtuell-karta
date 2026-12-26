// world subsystem. Dependencies are supplied by main.js through ctx.
export function init(ctx) {
  async function load(data) {
    ctx.cancelObject();
    ctx.status('Läser värld…');
    const gltf = await new ctx.GLTFLoader().parseAsync(data, '');
    const g = gltf.scene;
    g.updateMatrixWorld(true);
    const b = new ctx.THREE.Box3().setFromObject(g);
    if (b.isEmpty()) throw Error('Modellen saknar geometri.');
    g.traverse((o) => {
      if (o.isMesh) {
        if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          if (m.isMeshStandardMaterial) {
            m.metalness = 0;
            m.roughness = Math.max(0.65, m.roughness);
            m.needsUpdate = true;
          }
        }
      }
    });
    const nextDoors = [];
    g.traverse((o) => {
      if (o.userData.type === 'door') nextDoors.push(ctx.makeDoor(o));
    });
    // Exclude the entire moving subtree from the static tree by temporarily detaching it.
    const detached = nextDoors.map((d) => ({ node: d.node, parent: d.node.parent }));
    for (const d of detached) d.parent.remove(d.node);
    let oct;
    try {
      oct = new ctx.Octree().fromGraphNode(g);
    } finally {
      for (const d of detached) d.parent.add(d.node);
    }
    g.updateMatrixWorld(true);
    let start = null;
    g.traverse((o) => {
      if (
        !start &&
        Array.isArray(o.userData.spawn) &&
        o.userData.spawn.length === 3 &&
        o.userData.spawn.every(Number.isFinite)
      ) {
        start = new ctx.THREE.Vector3(...o.userData.spawn);
        o.updateWorldMatrix(true, false);
        start.applyMatrix4(o.matrixWorld);
      }
    });
    if (!start) {
      const c = b.getCenter(new ctx.THREE.Vector3());
      start = new ctx.THREE.Vector3(c.x, b.min.y + ctx.eye + 0.12, c.z);
    }
    if (ctx.world) {
      ctx.scene.remove(ctx.world);
      ctx.disposeGraph(ctx.world);
    }
    ctx.world = g;
    ctx.tree = oct;
    ctx.doors = nextDoors;
    for (const d of ctx.doors) ctx.refreshDoor(d);
    ctx.bounds = b;
    ctx.spawn.copy(start);
    ctx.roofs = [];
    g.traverse((o) => {
      if (o.userData.kind === 'roof' || o.name === 'roof') ctx.roofs.push(o);
    });
    ctx.markShadowRoot?.(g);
    ctx.scene.add(g);
    ctx.walk();
    ctx.$('doorAction').style.display = ctx.doors.length ? '' : 'none';
    ctx.status(
      'Värld inläst (mobilstöd v1). ' +
        (ctx.doors.length ? ctx.doors.length + ' rörlig dörr. ' : '') +
        (ctx.roofs.length ? 'Tak döljs i översikten.' : 'Översikten visar hela modellen.') +
        (start ? '' : '') +
        ''
    );
  }

  function unloadWorld() {
    if (ctx.world) {
      ctx.scene.remove(ctx.world);
      ctx.disposeGraph(ctx.world);
    }
    ctx.world = ctx.tree = ctx.bounds = null;
    ctx.doors = [];
    ctx.roofs = [];
    ctx.invalidateShadows?.();
  }
  Object.assign(ctx, { load, unloadWorld });
}
