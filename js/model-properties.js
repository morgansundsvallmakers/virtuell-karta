import { normalizeCollisionType } from './collision-shapes.js?v=collision1';
import { normalizeLight, embeddedLight, editLightGroup } from './local-lights.js?v=local-lights5';
// Edit one library model atomically; all instances share its settings.
import { radiationProperties } from './radiation.js?v=radiation1';
export function init(ctx) {
  const $ = ctx.$,
    dialog = $('modelPropertiesDialog');
  let id = null,
    originalLight = null,
    groupDraft = null;
  const showSource = () => {
    $('doseRateAt1m').disabled = !$('radiationSource').checked;
  };
  $('radiationSource').onchange = showSource;
  const lightIds = [
    'lightColor',
    'lightIntensity',
    'lightRange',
    'lightX',
    'lightY',
    'lightZ',
    'lightDefaultOn'
  ];
  const spotIds = ['lightDX', 'lightDY', 'lightDZ', 'lightAngle'];
  function showLight() {
    const type = $('lightType').value,
      active = type !== 'none',
      group = type === 'group',
      spot = type === 'spot';
    $('lightFields').hidden = !active;
    $('lightPositionFields').hidden = !active || group;
    $('spotFields').hidden = !spot;
    for (const key of lightIds)
      $(key).disabled = !active || (group && ['lightX', 'lightY', 'lightZ'].includes(key));
    for (const key of spotIds) $(key).disabled = !spot;
  }
  function loadLight(value) {
    const config = normalizeLight(value);
    const l =
      config?.type === 'group' ? config.sources[0] : config || normalizeLight({ type: 'point' });
    if (config?.type === 'group') groupDraft = config;
    $('lightType').querySelector('[value="group"]').disabled =
      !groupDraft && originalLight?.type !== 'group';
    $('lightType').value = config?.type === 'group' ? 'group' : config?.type || 'none';
    $('lightColor').value = l.color;
    $('lightIntensity').value = l.intensity;
    $('lightRange').value = l.range;
    ['lightX', 'lightY', 'lightZ'].forEach((key, i) => ($(key).value = l.position[i]));
    ['lightDX', 'lightDY', 'lightDZ'].forEach((key, i) => ($(key).value = l.direction[i]));
    $('lightAngle').value = l.angle;
    $('lightDefaultOn').checked = config?.defaultOn ?? l.defaultOn;
    showLight();
  }
  function readLight(model) {
    const type = $('lightType').value;
    if (type === 'none') return null;
    const number = (key) => $(key).valueAsNumber;
    const intensity = number('lightIntensity'),
      range = number('lightRange');
    if (type === 'group') {
      if (
        !groupDraft ||
        !Number.isFinite(intensity) ||
        intensity < 0 ||
        intensity > 2000 ||
        !Number.isFinite(range) ||
        range < 0.1 ||
        range > 50
      )
        throw Error('Kontrollera ljuskällornas värden.');
      return editLightGroup(groupDraft, {
        color: $('lightColor').value,
        intensity,
        range,
        defaultOn: $('lightDefaultOn').checked
      });
    }
    const position = ['lightX', 'lightY', 'lightZ'].map(number);
    const direction = type === 'spot' ? ['lightDX', 'lightDY', 'lightDZ'].map(number) : [0, -1, 0];
    const angle = type === 'spot' ? number('lightAngle') : 45;
    if (
      ![intensity, range, angle, ...position, ...direction].every(Number.isFinite) ||
      intensity < 0 ||
      intensity > 2000 ||
      range < 0.1 ||
      range > 50 ||
      position.some((n) => Math.abs(n) > 100) ||
      Math.hypot(...direction) < 1e-8 ||
      angle < 5 ||
      angle > 85
    )
      throw Error('Kontrollera ljuskällans värden och riktning.');
    return normalizeLight({
      type,
      color: $('lightColor').value,
      intensity,
      range,
      position,
      direction,
      angle,
      penumbra: normalizeLight(model.light)?.penumbra ?? 0.35,
      defaultOn: $('lightDefaultOn').checked
    });
  }
  $('lightType').onchange = () => {
    if ($('lightType').value === 'group') loadLight(groupDraft || originalLight);
    else showLight();
  };
  $('resetLight').onclick = () => {
    if (originalLight) loadLight(originalLight);
  };
  $('modelProperties').onclick = () =>
    ctx.guard(async () => {
      if (!ctx.building) throw Error('Välj Byggläge först.');
      if (ctx.pending) throw Error('Ställ ned eller avbryt först.');
      const model = ctx.models.get($('modelList').value);
      if (!model || model.kind !== 'object') throw Error('Välj en modell först.');
      id = model.id;
      $('propertiesModelName').textContent = model.name;
      $('propertiesError').textContent = '';
      $('placementType').value = ctx.placementType(model);
      $('collisionType').value = normalizeCollisionType(model.collisionType);
      $('portable').checked = ctx.isPortable(model);
      $('hiddenInteraction').checked = model.hiddenInteraction === true;
      const radiation = radiationProperties(model);
      $('radiationSource').checked = radiation.radiationSource;
      $('doseRateAt1m').value = radiation.doseRateAt1m;
      $('toolType').value = radiation.toolType;
      showSource();
      originalLight = embeddedLight(await ctx.modelData(id));
      groupDraft =
        normalizeLight(model.light)?.type === 'group'
          ? normalizeLight(model.light)
          : originalLight?.type === 'group'
            ? originalLight
            : null;
      $('resetLight').hidden = !originalLight;
      loadLight(model.light === undefined ? originalLight : model.light);
      document.exitPointerLock?.();
      dialog.showModal();
    });
  // Prevent movement/action shortcuts while editing a form.
  dialog.addEventListener('keydown', (e) => e.stopPropagation());
  dialog.addEventListener('cancel', (e) => {
    if (ctx.busy) e.preventDefault();
  });
  $('cancelProperties').onclick = () => {
    if (!ctx.busy) dialog.close();
  };
  $('modelPropertiesForm').onsubmit = (e) => {
    e.preventDefault();
    return ctx.guard(async () => {
      const model = ctx.models.get(id);
      if (!ctx.building || !model || ctx.pending) return;
      const rate = $('doseRateAt1m').valueAsNumber;
      if ($('radiationSource').checked && (!Number.isFinite(rate) || rate < 0 || rate > 1000000)) {
        $('propertiesError').textContent =
          'Ange ett giltigt simulerat värde mellan 0 och 1 000 000.';
        return;
      }
      let light;
      try {
        light = readLight(model);
      } catch (e) {
        $('propertiesError').textContent = e.message;
        return;
      }
      const properties = {
        placementType: $('placementType').value,
        collisionType: normalizeCollisionType($('collisionType').value),
        portable: $('portable').checked,
        hiddenInteraction: $('hiddenInteraction').checked,
        ...(light || model.light ? { light } : {}),
        ...radiationProperties({
          radiationSource: $('radiationSource').checked,
          doseRateAt1m: rate,
          toolType: $('toolType').value
        })
      };
      $('saveProperties').disabled = true;
      $('propertiesError').textContent = '';
      try {
        const applyCollision =
          normalizeCollisionType(model.collisionType) === properties.collisionType
            ? null
            : ctx.prepareModelCollision(id, properties.collisionType);
        await ctx.setModelProperties(id, properties);
        Object.assign(model, properties);
        applyCollision?.();
        ctx.syncLocalLightsForModel?.(id);
        ctx.syncPortable();
        dialog.close();
        ctx.status('Modellegenskaper sparade.');
      } catch (error) {
        $('propertiesError').textContent = error.message || String(error);
      } finally {
        $('saveProperties').disabled = false;
      }
    });
  };
}
