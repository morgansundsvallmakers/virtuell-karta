// storage subsystem. Dependencies are supplied by main.js through ctx.
export function init(ctx) {
  function modelMeta(m) {
    const { data, ...meta } = m;
    return { ...meta, size: data?.byteLength ?? meta.size ?? 0 };
  }
  async function db() {
    return new Promise((ok, no) => {
      const q = indexedDB.open('virtual-worlds', 3);
      q.onupgradeneeded = () => {
        const d = q.result;
        if (!d.objectStoreNames.contains('world')) d.createObjectStore('world');
        if (!d.objectStoreNames.contains('models'))
          d.createObjectStore('models', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('scenes'))
          d.createObjectStore('scenes', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('modelMeta')) {
          const meta = d.createObjectStore('modelMeta', { keyPath: 'id' });
          const cursor = q.transaction.objectStore('models').openCursor();
          cursor.onsuccess = () => {
            const c = cursor.result;
            if (c) {
              meta.put(modelMeta(c.value));
              c.continue();
            }
          };
        }
      };
      q.onsuccess = () => {
        q.result.onversionchange = () => q.result.close();
        ok(q.result);
      };
      q.onblocked = () => no(Error('Stäng andra flikar med Virtuell karta och ladda om.'));
      q.onerror = () => no(q.error);
    });
  }
  async function save(data) {
    const d = await db();
    await new Promise((ok, no) => {
      const t = d.transaction('world', 'readwrite');
      t.objectStore('world').put(data, 'latest');
      t.oncomplete = ok;
      t.onerror = () => no(t.error);
    });
    d.close();
  }

  function storeOp(store, mode, fn) {
    return db().then(
      (d) =>
        new Promise((ok, no) => {
          const t = d.transaction(store, mode),
            q = fn(t.objectStore(store));
          t.oncomplete = () => {
            d.close();
            ok(q.result);
          };
          t.onabort = t.onerror = () => {
            d.close();
            no(t.error || q.error);
          };
        })
    );
  }
  const getRecord = (s, k) => storeOp(s, 'readonly', (o) => o.get(k)),
    putRecord = (s, v) => (s === 'models' ? putModel(v) : storeOp(s, 'readwrite', (o) => o.put(v))),
    allRecords = (s) => storeOp(s, 'readonly', (o) => o.getAll());

  // Model payload and catalog entry are committed together.
  async function putModel(m) {
    if (!m.data) throw Error('Modelldata saknas.');
    const d = await db();
    return new Promise((ok, no) => {
      const t = d.transaction(['models', 'modelMeta'], 'readwrite');
      t.objectStore('models').put(m);
      t.objectStore('modelMeta').put(modelMeta(m));
      t.oncomplete = () => {
        d.close();
        ok(m.id);
      };
      t.onabort = t.onerror = () => {
        d.close();
        no(t.error || Error('Modellen kunde inte sparas.'));
      };
    });
  }
  async function setModelProperty(id, key, value) {
    const d = await db();
    return new Promise((ok, no) => {
      const t = d.transaction(['models', 'modelMeta'], 'readwrite'),
        store = t.objectStore('models'),
        q = store.get(id);
      q.onsuccess = () => {
        const m = q.result;
        if (!m) {
          t.abort();
          return;
        }
        m[key] = value;
        store.put(m);
        t.objectStore('modelMeta').put(modelMeta(m));
      };
      t.oncomplete = () => {
        d.close();
        ok();
      };
      t.onabort = t.onerror = () => {
        d.close();
        no(t.error || Error('Modellen saknas.'));
      };
    });
  }
  async function modelData(id) {
    const m = await getRecord('models', id);
    if (!m?.data) throw Error('Modell saknas: ' + id);
    return m.data;
  }
  // Recheck saved references in the same transaction as deletion.
  async function removeUnusedModels(ids, protectedIds = []) {
    const d = await db();
    return new Promise((ok, no) => {
      const t = d.transaction(['models', 'scenes', 'modelMeta'], 'readwrite'),
        models = t.objectStore('models'),
        scenes = t.objectStore('scenes');
      const removed = [],
        protectedSet = new Set(protectedIds);
      const q = scenes.getAll();
      q.onsuccess = () => {
        for (const scene of q.result) {
          if (scene.baseId) protectedSet.add(scene.baseId);
          for (const o of scene.objects || []) protectedSet.add(o.modelId);
        }
        for (const id of new Set(ids)) {
          if (protectedSet.has(id)) continue;
          models.delete(id);
          t.objectStore('modelMeta').delete(id);
          removed.push(id);
        }
      };
      t.oncomplete = () => {
        d.close();
        ok(removed);
      };
      t.onabort = t.onerror = () => {
        d.close();
        no(t.error || Error('Radering misslyckades.'));
      };
    });
  }
  Object.assign(ctx, {
    db,
    save,
    getRecord,
    putRecord,
    allRecords,
    removeUnusedModels,
    modelMeta,
    modelData,
    setHiddenInteraction: (id, value) => setModelProperty(id, 'hiddenInteraction', value),
    setPortable: (id, value) => setModelProperty(id, 'portable', value),
    setPlacementType: (id, value) => setModelProperty(id, 'placementType', value)
  });
}
