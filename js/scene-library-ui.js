export function initSceneLibraryUI(ctx) {
  const dialog = ctx.$('sceneLibraryDialog');
  async function refresh() {
    const list = ctx.$('savedSceneList'),
      selected = list.value;
    list.replaceChildren();
    for (const scene of await ctx.allRecords('scenes')) {
      const o = document.createElement('option');
      o.value = scene.id;
      o.textContent =
        (scene.name || 'Min värld') + (scene.id === ctx.sceneRecord?.id ? ' (aktiv)' : '');
      list.append(o);
    }
    if ([...list.options].some((o) => o.value === selected)) list.value = selected;
    else if (ctx.sceneRecord) list.value = ctx.sceneRecord.id;
    ctx.$('sceneName').value = ctx.sceneRecord?.name || 'Min värld';
  }
  ctx.$('sceneLibrary').onclick = () =>
    ctx.guard(async () => {
      await ctx.libraryReady;
      await refresh();
      ctx.keys?.clear();
      document.exitPointerLock?.();
      dialog.showModal();
    });
  ctx.$('openSavedScene').onclick = () =>
    ctx.guard(async () => {
      await ctx.openSavedScene(ctx.$('savedSceneList').value);
      dialog.close();
    });
  const name = () => ctx.$('sceneName').value.trim().slice(0, 100) || 'Min värld';
  ctx.$('copySavedScene').onclick = () =>
    ctx.guard(async () => {
      await ctx.copyScene(name());
      await refresh();
      ctx.status('Scenkopia sparad. Gemensamma modeller återanvänds.');
    });
  ctx.$('renameSavedScene').onclick = () =>
    ctx.guard(async () => {
      await ctx.renameScene(name());
      await refresh();
    });
  ctx.$('deleteSavedScene').onclick = () =>
    ctx.guard(async () => {
      const id = ctx.$('savedSceneList').value;
      if (!id || id === ctx.sceneRecord?.id) throw Error('Välj en annan än den aktiva scenen.');
      if (!confirm('Radera vald scen? Portallänkar till den kommer att sakna destination.')) return;
      await ctx.deleteSavedScene(id, ctx.sceneRecord?.id);
      await refresh();
      ctx.status('Scenen raderad. Oanvända modeller kan rensas i modellbiblioteket.');
    });
  ctx.$('closeSceneLibrary').onclick = () => dialog.close();
}
