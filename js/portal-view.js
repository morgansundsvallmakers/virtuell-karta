// One bounded, optional render-to-texture view, only for linked markers within
// the active scene. Other scenes remain unloaded. No recursive rendering.
export function initPortalView(ctx, root, getMarkers, normalMaterial) {
  const { THREE, renderer, camera } = ctx;
  const virtual = new THREE.PerspectiveCamera();
  const transfer = new THREE.Matrix4(),
    inverse = new THREE.Matrix4();
  const turn = new THREE.Matrix4().makeRotationY(Math.PI);
  const position = new THREE.Vector3(),
    local = new THREE.Vector3(),
    normal = new THREE.Vector3();
  const frustum = new THREE.Frustum(),
    projection = new THREE.Matrix4();
  const clip = new THREE.Plane();
  const ray = new THREE.Raycaster();
  let target = null,
    material = null,
    displayed = null,
    previous = null,
    cooldown = 0;

  function destination(source) {
    const p = source.portal;
    const link = p.links[0];
    if (!p.preview || p.links.length !== 1 || link.sceneId !== ctx.sceneRecord?.id) return null;
    return getMarkers().get(link.portalId) || null;
  }
  function hide() {
    if (displayed) displayed.panel.material = normalMaterial;
    displayed = null;
  }
  function clear() {
    hide();
    target?.dispose();
    material?.dispose();
    target = material = null;
    previous = null;
  }
  function ensureTarget() {
    const aspect = camera.aspect || 1;
    const width = Math.max(1, Math.min(640, Math.round(640 * aspect)));
    const height = Math.max(1, Math.min(640, Math.round(640 / aspect)));
    if (!target) {
      target = new THREE.WebGLRenderTarget(width, height);
      material = new THREE.ShaderMaterial({
        uniforms: { view: { value: target.texture } },
        vertexShader: `varying vec4 screen;
          void main(){screen=projectionMatrix*modelViewMatrix*vec4(position,1.0);gl_Position=screen;}`,
        fragmentShader: `uniform sampler2D view;varying vec4 screen;
          void main(){gl_FragColor=texture2D(view,screen.xy/screen.w*0.5+0.5);
          #include <colorspace_fragment>
          }`
      });
    } else if (target.width !== width || target.height !== height) target.setSize(width, height);
  }
  function render() {
    hide();
    if (ctx.busy || ctx.mode !== 'walk' || !ctx.world || ctx.portalDialogOpen?.()) return;
    if (!getMarkers().size) return;
    camera.updateWorldMatrix(true, false);
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projection);
    camera.getWorldPosition(position);
    let source = null,
      dest = null,
      nearest = 12;
    for (const entry of getMarkers().values()) {
      const to = destination(entry);
      if (!to || !frustum.intersectsObject(entry.panel)) continue;
      local.copy(position).applyMatrix4(inverse.copy(entry.node.matrixWorld).invert());
      const distance = local.length();
      if (local.z <= 0.03 || distance >= nearest) continue;
      ray.set(position, entry.node.position.clone().sub(position).normalize());
      ray.far = distance - 0.08;
      if (ray.intersectObjects([ctx.world, ctx.objectRoot], true).some((h) => h.object.visible))
        continue;
      nearest = distance;
      source = entry;
      dest = to;
    }
    if (!source) {
      // Release the one preview buffer when nothing can use it.
      if (target) {
        target.dispose();
        material.dispose();
        target = material = null;
      }
      return;
    }
    ensureTarget();
    transfer
      .copy(dest.node.matrixWorld)
      .multiply(turn)
      .multiply(inverse.copy(source.node.matrixWorld).invert());
    virtual.copy(camera, false);
    virtual.matrixWorld.multiplyMatrices(transfer, camera.matrixWorld);
    virtual.matrixWorld.decompose(virtual.position, virtual.quaternion, virtual.scale);
    virtual.updateMatrixWorld(true);
    normal.set(0, 0, 1).transformDirection(dest.node.matrixWorld);
    clip.setFromNormalAndCoplanarPoint(normal, dest.node.getWorldPosition(local));
    const oldTarget = renderer.getRenderTarget(),
      oldPlanes = renderer.clippingPlanes;
    const oldShadows = renderer.shadowMap.needsUpdate;
    const oldVisible = root.visible;
    try {
      root.visible = false;
      renderer.clippingPlanes = [clip];
      renderer.shadowMap.needsUpdate = false;
      renderer.setRenderTarget(target);
      renderer.render(ctx.scene, virtual);
    } finally {
      renderer.setRenderTarget(oldTarget);
      renderer.clippingPlanes = oldPlanes;
      renderer.shadowMap.needsUpdate = oldShadows;
      root.visible = oldVisible;
    }
    source.panel.material = material;
    displayed = source;
  }
  function crossing() {
    if (
      ctx.busy ||
      ctx.mode !== 'walk' ||
      ctx.portalDialogOpen?.() ||
      !ctx.player ||
      !getMarkers().size
    ) {
      previous = null;
      return;
    }
    const now = ctx.player.getCenter(new THREE.Vector3());
    if (previous && performance.now() >= cooldown) {
      for (const source of getMarkers().values()) {
        const dest = destination(source);
        if (!dest) continue;
        inverse.copy(source.node.matrixWorld).invert();
        const a = previous.clone().applyMatrix4(inverse),
          b = now.clone().applyMatrix4(inverse);
        if (a.z <= 0 || b.z > 0 || Math.abs(b.x) > 0.52 - ctx.player.radius || Math.abs(b.y) > 0.9)
          continue;
        try {
          const yaw = ctx.yaw + dest.portal.yaw - source.portal.yaw + Math.PI;
          ctx.arriveAt(dest.portal.position, yaw, { preserveKeys: true });
          cooldown = performance.now() + 600;
          previous = null;
          return;
        } catch (e) {
          ctx.status(e.message);
          cooldown = performance.now() + 600;
        }
      }
    }
    previous = now;
  }
  return { render, crossing, clear };
}
