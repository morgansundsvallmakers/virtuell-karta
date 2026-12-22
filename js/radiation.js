// Fictional point-source training mechanic; not a radiation calculation tool.
const MAX_RATE = 1000000;
export function radiationProperties(model = {}) {
  const rate = model.doseRateAt1m;
  return {
    radiationSource: model.radiationSource === true,
    doseRateAt1m: Number.isFinite(rate) && rate >= 0 && rate <= MAX_RATE ? rate : 1,
    toolType: model.toolType === 'dose-rate-meter' ? 'dose-rate-meter' : 'none'
  };
}
export function simulatedRate(rateAt1m, distanceM) {
  if (!Number.isFinite(rateAt1m) || rateAt1m < 0 || !Number.isFinite(distanceM)) return 0;
  return rateAt1m / Math.max(0.1, distanceM) ** 2;
}

export function init(ctx) {
  const T = ctx.THREE,
    hud = ctx.$('radiationHud');
  const center = new T.Vector3(),
    meter = new T.Vector3(),
    box = new T.Box3();
  let active = null,
    last = -Infinity;
  function heldToolAvailable() {
    return !!ctx.pending && ctx.models.get(ctx.pending.modelId)?.toolType === 'dose-rate-meter';
  }
  function displayFor(p) {
    const mesh = p.hand.getObjectByName('instrument_display');
    if (!mesh?.isMesh || !mesh.geometry.attributes.uv) return null;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const g = canvas.getContext('2d');
    if (!g) return null;
    const texture = new T.CanvasTexture(canvas);
    texture.flipY = false;
    texture.colorSpace = T.SRGBColorSpace;
    const material = new T.MeshBasicMaterial({ map: texture });
    const original = mesh.material;
    mesh.material = material;
    return { mesh, original, material, texture, g };
  }
  function releaseHeldTool(p) {
    if (!active || active.pending !== p) return;
    if (active.display) {
      const d = active.display;
      d.mesh.material = d.original;
      d.material.dispose();
      d.texture.dispose();
    }
    active = null;
    hud.hidden = true;
    last = -Infinity;
  }
  function ensure(p) {
    if (active?.pending === p) return active;
    if (active) releaseHeldTool(active.pending);
    active = { pending: p, on: false, display: displayFor(p) };
    last = -Infinity;
    return active;
  }
  function readRate(p) {
    p.hand.updateWorldMatrix(true, true);
    box.setFromObject(p.hand).getCenter(meter);
    let sum = 0;
    for (const item of ctx.placed.values()) {
      if (item === p.original || !item.node.visible) continue;
      const model = ctx.models.get(item.modelId);
      if (!model?.radiationSource) continue;
      box.setFromObject(item.node).getCenter(center);
      sum += simulatedRate(radiationProperties(model).doseRateAt1m, meter.distanceTo(center));
    }
    return sum;
  }
  function render(s, value) {
    const number = value.toLocaleString('sv-SE', {
      maximumFractionDigits: 2,
      minimumFractionDigits: 2
    });
    const d = s.display;
    if (d) {
      d.g.fillStyle = '#b7c8a4';
      d.g.fillRect(0, 0, 512, 256);
      d.g.fillStyle = '#17251a';
      d.g.textAlign = 'center';
      d.g.font = '29px sans-serif';
      d.g.fillText('SIMULERAD', 256, 37);
      d.g.font = 'bold 138px monospace';
      if (s.on) {
        // Limit visible text length, including sums from many sources.
        const text = value >= 100000 ? value.toExponential(2) : number;
        d.g.fillText(text, 256, 164, 490);
        d.g.font = '38px sans-serif';
        d.g.fillText('µSv/h', 256, 229);
      } else d.g.fillText('AV', 256, 164);
      d.texture.needsUpdate = true;
      hud.hidden = true;
    } else {
      hud.hidden = false;
      hud.textContent = s.on ? 'Simulerad dosrat\n' + number + ' µSv/h' : 'Dosratsmätare: av';
    }
  }
  function updateRadiation(now) {
    if (!heldToolAvailable() || ctx.mode !== 'walk') {
      if (active) releaseHeldTool(active.pending);
      return;
    }
    const p = ctx.pending,
      s = ensure(p);
    if (s.display) {
      // The display faces the player, independent of placement rotation.
      p.hand.rotation.y = 0;
      p.hand.position.set(0.15, -0.17, -0.38);
    }
    if (now - last < 100) return;
    last = now;
    render(s, s.on ? readRate(p) : 0);
  }
  function useHeldTool(p) {
    if (!heldToolAvailable() || ctx.pending !== p) return false;
    const s = ensure(p);
    s.on = !s.on;
    last = -Infinity;
    ctx.status(s.on ? 'Simulerad dosratsmätare på.' : 'Dosratsmätare av.');
    return true;
  }
  Object.assign(ctx, { heldToolAvailable, useHeldTool, releaseHeldTool, updateRadiation });
}
