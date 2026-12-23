// Edit one library model atomically; all instances share its settings.
import { radiationProperties } from './radiation.js?v=radiation1';
export function init(ctx) {
  const $ = ctx.$,
    dialog = $('modelPropertiesDialog');
  let id = null;
  const showSource = () => {
    $('doseRateAt1m').disabled = !$('radiationSource').checked;
  };
  $('radiationSource').onchange = showSource;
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
      $('portable').checked = ctx.isPortable(model);
      $('hiddenInteraction').checked = model.hiddenInteraction === true;
      const radiation = radiationProperties(model);
      $('radiationSource').checked = radiation.radiationSource;
      $('doseRateAt1m').value = radiation.doseRateAt1m;
      $('toolType').value = radiation.toolType;
      showSource();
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
      const properties = {
        placementType: $('placementType').value,
        portable: $('portable').checked,
        hiddenInteraction: $('hiddenInteraction').checked,
        ...radiationProperties({
          radiationSource: $('radiationSource').checked,
          doseRateAt1m: rate,
          toolType: $('toolType').value
        })
      };
      $('saveProperties').disabled = true;
      $('propertiesError').textContent = '';
      try {
        await ctx.setModelProperties(id, properties);
        Object.assign(model, properties);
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
