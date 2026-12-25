import { normalizeLight } from './local-lights.js?v=local-lights3';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
export function init(ctx) {
  const cache = new Map(),
    leases = new WeakMap();
  function disposeGraph(root) {
    const geometries = new Set(),
      materials = new Set(),
      textures = new Set(),
      skeletons = new Set();
    root.traverse((o) => {
      if (o.geometry) geometries.add(o.geometry);
      if (o.skeleton) skeletons.add(o.skeleton);
      for (const m of Array.isArray(o.material) ? o.material : [o.material])
        if (m) {
          materials.add(m);
          for (const v of Object.values(m)) if (v?.isTexture) textures.add(v);
        }
    });
    for (const m of ctx.variantMaterials(root)) {
      materials.add(m);
      for (const v of Object.values(m)) if (v?.isTexture) textures.add(v);
    }
    for (const s of skeletons) s.dispose();
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    for (const t of textures) t.dispose();
  }
  function drop(id, entry) {
    if (--entry.refs === 0) {
      cache.delete(id);
      if (entry.root) disposeGraph(entry.root);
    }
  }
  async function acquire(id) {
    if (!ctx.models.has(id)) throw Error('Modell saknas: ' + id);
    let e = cache.get(id);
    if (!e) {
      e = { refs: 0, root: null };
      cache.set(id, e);
      e.promise = (async () => {
        const gltf = await new ctx.GLTFLoader().parseAsync(await ctx.modelData(id), '');
        const g = gltf.scene;
        // Recover embedded light metadata for objects imported by older app versions.
        const model = ctx.models.get(id);
        if (model && model.light === undefined) {
          const light = normalizeLight(gltf.parser.json.extras?.virtualLight);
          if (light) {
            await ctx.setModelProperties(id, { light });
            model.light = light;
          }
        }
        e.root = g;
        e.variantNames = await ctx.prepareVariants(gltf);
        e.variantActions = gltf.parser.json.extras?.variantActions;
        g.updateMatrixWorld(true);
        const b = new ctx.THREE.Box3().setFromObject(g);
        if (b.isEmpty()) throw Error('Tom modell.');
        e.minY = b.min.y;
        // Bounds in the floor-anchored wrapper's local coordinates.
        e.collisionBounds = b.translate(new ctx.THREE.Vector3(0, -e.minY, 0));
      })();
    }
    e.refs++;
    try {
      await e.promise;
      const g = clone(e.root),
        wrap = new ctx.THREE.Group();
      ctx.copyVariants(e.root, g);
      wrap.userData.variantNames = e.variantNames;
      wrap.userData.variantActions = e.variantActions;
      g.position.y -= e.minY;
      wrap.add(g);
      leases.set(wrap, { id, e });
      return wrap;
    } catch (err) {
      drop(id, e);
      throw err;
    }
  }
  function release(root) {
    const lease = leases.get(root);
    if (!lease) return;
    leases.delete(root);
    root.removeFromParent();
    const skeletons = new Set();
    root.traverse((o) => {
      if (o.skeleton) skeletons.add(o.skeleton);
    });
    for (const s of skeletons) s.dispose();
    drop(lease.id, lease.e);
  }
  Object.assign(ctx, {
    acquireModel: acquire,
    releaseModel: release,
    disposeGraph,
    modelCache: cache
  });
}
