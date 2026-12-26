// Portals are small procedural scene markers, independent of the base GLB.
import { initPortalView } from './portal-view.js?v=scenes2';
import { normalizePortals } from './portal-data.js?v=scenes2';
export function initPortals(ctx) {
  const { THREE } = ctx,
    root = new THREE.Group();
  ctx.scene.add(root);
  const markerGeometry = new THREE.BoxGeometry(1.05, 2.05, 0.035);
  const markerMaterial = new THREE.MeshBasicMaterial({
    color: 0x256b82,
    transparent: true,
    opacity: 0.75
  });
  const frameMaterial = new THREE.MeshBasicMaterial({ color: 0x8be4dd });
  const frameGeometry = new THREE.BoxGeometry(0.045, 2.11, 0.075);
  const topGeometry = new THREE.BoxGeometry(1.14, 0.045, 0.075);
  let markers = new Map(),
    activePortal = null;
  const view = initPortalView(ctx, root, () => markers, markerMaterial);
  const dialog = ctx.$('portalDialog');
  function portals() {
    return normalizePortals(ctx.sceneRecord?.portals);
  }
  function refreshPortals() {
    view.clear();
    root.clear();
    markers = new Map();
    for (const portal of portals()) {
      const group = new THREE.Group();
      // Arrival stands one metre in front of the virtual doorway.
      const offset = new THREE.Vector3(0, 0, -0.95).applyAxisAngle(
        new THREE.Vector3(0, 1, 0),
        portal.yaw
      );
      group.position
        .set(portal.position[0], portal.position[1] - ctx.eye + 1.025, portal.position[2])
        .add(offset);
      group.rotation.y = portal.yaw;
      group.userData.portalId = portal.id;
      const panel = new THREE.Mesh(markerGeometry, markerMaterial);
      group.add(panel);
      for (const side of [-1, 1]) {
        const bar = new THREE.Mesh(frameGeometry, frameMaterial);
        bar.position.x = side * 0.56;
        group.add(bar);
      }
      const top = new THREE.Mesh(topGeometry, frameMaterial);
      top.position.y = 1.05;
      group.add(top);
      root.add(group);
      markers.set(portal.id, { portal, node: group, panel });
    }
    root.updateMatrixWorld(true);
  }
  function portalTarget(hit) {
    if (!hit || hit.distance > 2.5) return null;
    let node = hit.object;
    while (node && node.parent !== root) node = node.parent;
    if (!node) return null;
    return markers.get(node.userData.portalId) || null;
  }
  async function catalog() {
    const scenes = await ctx.allRecords('scenes');
    if (ctx.sceneRecord) {
      const i = scenes.findIndex((s) => s.id === ctx.sceneRecord.id);
      if (i >= 0) scenes[i] = ctx.sceneRecord;
      else scenes.push(ctx.sceneRecord);
    }
    return scenes;
  }
  function requireBuild() {
    if (!ctx.building || !ctx.sceneRecord || ctx.mode !== 'walk')
      throw Error('Välj Byggläge och Gå omkring.');
  }
  async function persistPortals(next) {
    const previous = ctx.sceneRecord.portals;
    ctx.sceneRecord.portals = normalizePortals(next);
    try {
      await ctx.persist();
    } catch (e) {
      ctx.sceneRecord.portals = previous;
      throw e;
    }
    refreshPortals();
  }
  function option(select, value, label) {
    const o = document.createElement('option');
    o.value = value;
    o.textContent = label;
    select.append(o);
  }
  async function drawEditor() {
    const list = ctx.$('portalList'),
      previous = list.value;
    list.replaceChildren();
    for (const p of portals()) option(list, p.id, p.name);
    if (portals().some((p) => p.id === activePortal)) list.value = activePortal;
    else if (portals().some((p) => p.id === previous)) list.value = previous;
    activePortal = list.value;
    const p = portals().find((p) => p.id === activePortal),
      scenes = await catalog();
    ctx.$('portalName').value = p?.name || '';
    ctx.$('portalPreview').checked = p?.preview === true;
    ctx.$('portalPreview').disabled = !p;
    const destinations = ctx.$('portalDestination');
    destinations.replaceChildren();
    for (const scene of scenes)
      for (const target of normalizePortals(scene.portals)) {
        if (scene.id === ctx.sceneRecord.id && target.id === p?.id) continue;
        option(
          destinations,
          JSON.stringify([scene.id, target.id]),
          (scene.name || 'Min värld') + ' – ' + target.name
        );
      }
    const links = ctx.$('portalLinks');
    links.replaceChildren();
    for (const [i, link] of (p?.links || []).entries()) {
      const scene = scenes.find((s) => s.id === link.sceneId),
        target = normalizePortals(scene?.portals).find((t) => t.id === link.portalId);
      option(
        links,
        String(i),
        (scene?.name || 'Saknad scen') + ' – ' + (target?.name || 'Saknad portal')
      );
    }
    ctx.$('portalConnect').disabled = !p || !destinations.options.length;
    ctx.$('portalDisconnect').disabled = !p || !links.options.length;
    ctx.$('portalDelete').disabled = !p;
    ctx.$('portalRename').disabled = !p;
  }
  ctx.$('portalEditor').onclick = () =>
    ctx.guard(async () => {
      requireBuild();
      await drawEditor();
      ctx.keys?.clear();
      document.exitPointerLock?.();
      dialog.showModal();
    });
  ctx.$('portalList').onchange = () =>
    ctx.guard(async () => {
      activePortal = ctx.$('portalList').value;
      await drawEditor();
    });
  ctx.$('portalAdd').onclick = () =>
    ctx.guard(async () => {
      requireBuild();
      if (!ctx.grounded) throw Error('Stå på ett golv där du vill placera ankomstpunkten.');
      const p = ctx.player.start.clone();
      p.y += ctx.eye - ctx.player.radius + 0.04;
      const name = ctx.$('portalNewName').value.trim() || 'Portal ' + (portals().length + 1);
      const id = ctx.uid();
      activePortal = id;
      await persistPortals([
        ...portals(),
        { id, name, position: p.toArray(), yaw: ctx.yaw, links: [] }
      ]);
      await drawEditor();
      ctx.status('Portal placerad framför dig.');
    });
  async function edit(fn) {
    requireBuild();
    const records = portals(),
      p = records.find((p) => p.id === activePortal);
    if (!p) throw Error('Välj en portal.');
    await persistPortals(fn(records, p) || records);
    await drawEditor();
  }
  ctx.$('portalPreview').onchange = () =>
    ctx.guard(() =>
      edit((_, p) => {
        p.preview = ctx.$('portalPreview').checked;
      })
    );
  ctx.$('portalRename').onclick = () =>
    ctx.guard(() =>
      edit((_, p) => {
        p.name = ctx.$('portalName').value.trim() || 'Portal';
      })
    );
  ctx.$('portalDelete').onclick = () =>
    ctx.guard(() =>
      edit((all, p) => (confirm('Ta bort portalen?') ? all.filter((t) => t.id !== p.id) : all))
    );
  ctx.$('portalConnect').onclick = () =>
    ctx.guard(() =>
      edit((_, p) => {
        const [sceneId, portalId] = JSON.parse(ctx.$('portalDestination').value);
        if (!p.links.some((l) => l.sceneId === sceneId && l.portalId === portalId))
          p.links.push({ sceneId, portalId });
      })
    );
  ctx.$('portalDisconnect').onclick = () =>
    ctx.guard(() =>
      edit((_, p) => {
        p.links.splice(Number(ctx.$('portalLinks').value), 1);
      })
    );
  ctx.$('portalEditorClose').onclick = () => dialog.close();
  const travel = ctx.$('portalTravelDialog');
  async function activatePortal(portal) {
    const scenes = await catalog();
    const choices = ctx.$('portalTravelList');
    choices.replaceChildren();
    for (const link of portal.links) {
      const scene = scenes.find((s) => s.id === link.sceneId);
      const target = normalizePortals(scene?.portals).find((p) => p.id === link.portalId);
      if (!target) continue;
      option(
        choices,
        JSON.stringify([scene.id, target.id]),
        (scene.name || 'Min värld') + ' – ' + target.name
      );
    }
    if (!choices.options.length) {
      ctx.status('Portalen saknar en tillgänglig destination.');
      return;
    }
    ctx.keys?.clear();
    document.exitPointerLock?.();
    travel.showModal();
  }
  ctx.$('portalGo').onclick = () =>
    ctx.guard(async () => {
      const [sceneId, portalId] = JSON.parse(ctx.$('portalTravelList').value);
      const scene =
        sceneId === ctx.sceneRecord.id ? ctx.sceneRecord : await ctx.getRecord('scenes', sceneId);
      const arrival = normalizePortals(scene?.portals).find((p) => p.id === portalId);
      if (!arrival) throw Error('Destinationen saknas.');
      await ctx.openSavedScene(sceneId, { arrival, carry: true });
      travel.close();
    });
  ctx.$('portalTravelClose').onclick = () => travel.close();
  Object.assign(ctx, {
    portalRoot: root,
    refreshPortals,
    portalTarget,
    activatePortal,
    renderPortalView: view.render,
    checkPortalCrossing: view.crossing,
    portalDialogOpen: () => dialog.open || travel.open || ctx.$('sceneLibraryDialog').open
  });
}
