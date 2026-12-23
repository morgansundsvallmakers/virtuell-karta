// Shared glTF material variants; state belongs to each placed instance.
export function init(ctx) {
  const ext = 'KHR_materials_variants',
    maps = new WeakMap();
  async function prepare(gltf) {
    const parser = gltf.parser,
      variants = parser.json.extensions?.[ext]?.variants || [];
    const jobs = [];
    gltf.scene.traverse((mesh) => {
      if (!mesh.isMesh) return;
      const a = parser.associations.get(mesh);
      const p = parser.json.meshes?.[a?.meshes]?.primitives?.[a?.primitives];
      const mappings = p?.extensions?.[ext]?.mappings;
      if (!mappings?.length) return;
      jobs.push(
        (async () => {
          const choices = new Map();
          for (const mapping of mappings) {
            const material = await parser.getDependency('material', mapping.material);
            // GLTFLoader configures geometry-dependent material flags on a temporary mesh.
            const temp = new ctx.THREE.Mesh(mesh.geometry, material);
            parser.assignFinalMaterial(temp);
            for (const i of mapping.variants) if (variants[i]) choices.set(i + 1, temp.material);
          }
          maps.set(mesh, { base: mesh.material, choices });
        })()
      );
    });
    await Promise.all(jobs);
    return variants.map((v) => v.name);
  }
  function copy(source, target) {
    const a = [],
      b = [];
    source.traverse((o) => a.push(o));
    target.traverse((o) => b.push(o));
    for (let i = 0; i < a.length; i++) {
      const m = maps.get(a[i]);
      if (m) maps.set(b[i], m);
    }
  }
  function materials(root) {
    const out = new Set();
    root.traverse((o) => {
      const m = maps.get(o);
      if (m) {
        out.add(m.base);
        for (const v of m.choices.values()) out.add(v);
      }
    });
    return out;
  }
  function apply(item, state) {
    const names = item.node.userData.variantNames || [];
    item.variant = Number.isInteger(state) && state >= 0 && state <= names.length ? state : 0;
    item.node.traverse((o) => {
      const m = maps.get(o);
      if (m) o.material = m.choices.get(item.variant) || m.base;
    });
    if (item.node.parent === ctx.objectRoot) ctx.markShadowRoot?.(item.node);
  }
  function actionLabel(item) {
    const labels = item.node.userData.variantActions;
    const label = Array.isArray(labels) ? labels[item.variant || 0] : null;
    return typeof label === 'string' && label.trim() ? label.trim().slice(0, 100) : 'Växla';
  }
  function target(hit) {
    if (!hit) return null;
    let o = hit.object;
    while (o && o.parent !== ctx.objectRoot) o = o.parent;
    return (
      [...ctx.placed.values()].find((i) => i.node === o && i.node.userData.variantNames?.length) ||
      null
    );
  }
  async function toggle(item) {
    if (ctx.busy) return;
    await ctx.guard(async () => {
      const old = item.variant || 0,
        label = actionLabel(item);
      apply(item, (old + 1) % (item.node.userData.variantNames.length + 1));
      try {
        await ctx.persist();
      } catch (e) {
        apply(item, old);
        throw e;
      }
      ctx.status(label === 'Växla' ? 'Material växlat.' : label + ' – klart.');
    });
  }
  Object.assign(ctx, {
    prepareVariants: prepare,
    copyVariants: copy,
    variantMaterials: materials,
    applyVariant: apply,
    variantTarget: target,
    variantActionLabel: actionLabel,
    toggleVariant: toggle
  });
}
