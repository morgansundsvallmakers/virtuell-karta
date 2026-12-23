// Scene environment, step 1: purely visual background. No terrain, lighting
// or collision changes. Images are local and embedded in scene exports.
const MAX_IMPORT_BYTES = 24 * 1024 * 1024;
const MAX_EMBED_CHARS = 8 * 1024 * 1024;
const MAX_WIDTH = 4096;
const IMAGE_DATA = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;

export function normalizeEnvironment(value) {
  const validImage =
    typeof value?.panorama === 'string' &&
    value.panorama.length <= MAX_EMBED_CHARS &&
    IMAGE_DATA.test(value.panorama);
  let mode = ['gray', 'sky', 'night', 'panorama'].includes(value?.mode) ? value.mode : 'gray';
  if (mode === 'panorama' && !validImage) mode = 'gray';
  const rotation = Number.isFinite(value?.rotation)
    ? ((Math.round(value.rotation) % 360) + 360) % 360
    : 0;
  return { mode, rotation, ...(validImage ? { panorama: value.panorama } : {}) };
}

export function panoramaSize(width, height, maxWidth = MAX_WIDTH) {
  if (
    !Number.isFinite(width) || !Number.isFinite(height) ||
    width < 2 || height < 1 || Math.abs(width / height - 2) > 0.035
  ) throw Error('Välj en equirektangulär 360°-bild med proportionerna 2:1.');
  const w = Math.max(2, Math.floor(Math.min(width, height * 2, maxWidth) / 2) * 2);
  return [w, w / 2];
}

const mix = (a, b, t) => a + (b - a) * t;
const clamp = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };

// Original, tile-free procedural sky. Longitude is periodic, the poles are
// independent of longitude. The lower hemisphere is neutral distant haze.
export function skyPixels(width = 1024, height = 512) {
  const data = new Uint8Array(width * height * 4);
  const hash = (x, y) => {
    let n = Math.imul(x + 97, 374761393) ^ Math.imul(y + 59, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  function noise(u, v, f) {
    const x = u * f, y = v * f, ix = Math.floor(x), iy = Math.floor(y);
    const fx = smooth(x - ix), fy = smooth(y - iy);
    const a = ix % f, b = (ix + 1) % f;
    return mix(mix(hash(a, iy), hash(b, iy), fx), mix(hash(a, iy + 1), hash(b, iy + 1), fx), fy);
  }
  for (let y = 0; y < height; y++) {
    const v = y / (height - 1), alt = Math.cos(v * Math.PI);
    const above = Math.max(0, alt), below = Math.max(0, -alt);
    const t = Math.pow(above, .62);
    const base = alt >= 0
      ? [mix(189, 62, t), mix(215, 132, t), mix(235, 199, t)]
      : [mix(189, 139, below), mix(215, 143, below), mix(235, 137, below)];
    const cloudBand = smooth((alt - .035) / .16) * smooth((.92 - alt) / .24);
    for (let x = 0; x < width; x++) {
      const u = x / (width - 1);
      const n = .56 * noise(u, v * 2, 7) + .27 * noise(u, v * 2, 17)
        + .12 * noise(u, v * 2, 41) + .05 * noise(u, v * 2, 83);
      const cloud = cloudBand * smooth((n - .53) / .20) * .83;
      const i = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) data[i + c] = Math.round(mix(base[c], [245, 248, 250][c], cloud));
      data[i + 3] = 255;
    }
  }
  return data;
}

// Lightweight original night panorama: a blue-black sky, deterministic
// stars and two distant mountain silhouettes. No external image assets.
export function nightPixels(width = 1024, height = 512) {
  const data = new Uint8Array(width * height * 4);
  const tau = 2 * Math.PI;
  const period = width - 1;
  for (let x = 0; x < width; x++) {
    const a = tau * (x % period) / period;
    const distant = .034 + .013 * Math.sin(3 * a + .6)
      + .009 * Math.sin(7 * a + 1.8) + .005 * Math.sin(17 * a);
    const near = .015 + .009 * Math.sin(5 * a + 2.8)
      + .006 * Math.sin(11 * a) + .004 * Math.sin(23 * a + 1);
    for (let y = 0; y < height; y++) {
      const alt = Math.cos(Math.PI * y / (height - 1));
      const haze = Math.exp(-Math.max(0, alt) * 5);
      const farCover = smooth((distant - alt + .004) / .008);
      const nearCover = smooth((near - alt + .004) / .008);
      const lower = smooth((-alt - .04) / .4);
      const i = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) {
        const sky = mix([5, 9, 25][c], [43, 61, 93][c], haze);
        const ridge = mix(sky, [20, 29, 48][c], farCover);
        data[i + c] = Math.round(mix(mix(ridge, [8, 15, 27][c], nearCover), [5, 9, 15][c], lower));
      }
      data[i + 3] = 255;
    }
  }
  let seed = 0x4ab19c23;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const scale = width / 1024;
  const count = Math.round(680 * Math.min(1, scale * scale));
  for (let n = 0; n < count; n++) {
    const x = random() * period;
    // Uniform altitude distribution avoids clusters at the zenith.
    const altitude = .08 + random() * .91;
    const y = Math.acos(altitude) / Math.PI * (height - 1);
    const bright = random();
    const radius = Math.max(.65, (bright > .945 ? 2.2 : 1.15) * scale);
    const strength = 42 + Math.pow(bright, 2) * 193;
    const tint = random() < .18 ? [1, .84, .68] : [.83, .91, 1];
    for (let iy = Math.max(1, Math.floor(y - radius)); iy <= Math.min(height - 2, Math.ceil(y + radius)); iy++) {
      for (let ix = Math.floor(x - radius); ix <= Math.ceil(x + radius); ix++) {
        const d = Math.hypot(ix - x, iy - y) / radius;
        if (d >= 1) continue;
        const wrapped = ((ix % period) + period) % period;
        const i = (iy * width + wrapped) * 4;
        const amount = strength * (1 - smooth(d));
        for (let c = 0; c < 3; c++) data[i + c] = Math.min(255, data[i + c] + amount * tint[c]);
      }
    }
  }
  // Keep the 360° seam exactly continuous, including stars at the seam.
  for (let y = 0; y < height; y++) {
    const i = y * width * 4;
    data.copyWithin(i + period * 4, i, i + 4);
  }
  return data;
}

function readImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(Error('Panoramabilden kunde inte läsas.'));
    image.src = url;
  });
}

// Re-encode user input at a bounded size. Never keep external URLs or SVGs
// in the scene record; a scene is self-contained and cannot fetch remote images.
async function importPanorama(file) {
  if (!file || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
    throw Error('Välj en JPG-, PNG- eller WebP-bild.');
  if (file.size > MAX_IMPORT_BYTES) throw Error('Panoramabilden får vara högst 24 MB.');
  const url = URL.createObjectURL(file);
  try {
    const image = await readImage(url);
    const [w, h] = panoramaSize(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext('2d');
    if (!g) throw Error('Bilden kunde inte bearbetas.');
    g.fillStyle = '#a6b1bc';
    g.fillRect(0, 0, w, h);
    g.drawImage(image, 0, 0, w, h);
    const data = canvas.toDataURL('image/jpeg', .88);
    if (!normalizeEnvironment({ mode: 'panorama', panorama: data }).panorama)
      throw Error('Panoramabilden blev för stor.');
    return data;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function init(ctx) {
  const { THREE } = ctx;
  const modeSelect = ctx.$('environmentMode');
  const panoramaOption = ctx.$('environmentPanoramaOption');
  const fileInput = ctx.$('environmentFile');
  const fileButton = ctx.$('environmentChoose');
  const rotateRow = ctx.$('environmentRotateRow');
  const rotate = ctx.$('environmentRotation');
  const degrees = ctx.$('environmentDegrees');
  const remove = ctx.$('environmentRemove');
  const note = ctx.$('environmentNote');
  let settings = normalizeEnvironment();
  let activeTexture = null;

  function sync() {
    const disabled = !ctx.sceneRecord;
    modeSelect.disabled = disabled;
    fileButton.disabled = disabled;
    fileInput.disabled = disabled;
    panoramaOption.disabled = !settings.panorama;
    modeSelect.value = settings.mode;
    rotateRow.hidden = settings.mode !== 'panorama';
    rotate.disabled = disabled;
    rotate.value = String(settings.rotation);
    degrees.textContent = settings.rotation + '°';
    remove.hidden = !settings.panorama;
    remove.disabled = disabled;
  }

  async function loadTexture(next) {
    let texture;
    if (next.mode === 'sky' || next.mode === 'night') {
      // A DataTexture uses bottom-up UV rows, unlike a top-down HTML image.
      const source = next.mode === 'night' ? nightPixels() : skyPixels();
      const pixels = new Uint8Array(source.length), stride = 1024 * 4;
      for(let y=0;y<512;y++) pixels.set(source.subarray(y*stride,(y+1)*stride),(511-y)*stride);
      texture = new THREE.DataTexture(pixels, 1024, 512, THREE.RGBAFormat);
      texture.needsUpdate = true;
    } else {
      const image = await readImage(next.panorama);
      const [w, h] = panoramaSize(image.naturalWidth, image.naturalHeight);
      if (w !== image.naturalWidth || h !== image.naturalHeight)
        throw Error('Sparat panorama har ogiltig storlek.');
      texture = new THREE.Texture(image);
      texture.needsUpdate = true;
    }
    texture.mapping = THREE.EquirectangularReflectionMapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    return texture;
  }

  async function apply(value) {
    const next = normalizeEnvironment(value);
    const needsTexture = next.mode !== 'gray';
    const same = activeTexture && next.mode === settings.mode &&
      (next.mode !== 'panorama' || next.panorama === settings.panorama);
    const texture = needsTexture ? (same ? activeTexture : await loadTexture(next)) : null;
    const old = activeTexture;
    activeTexture = texture;
    settings = next;
    ctx.scene.background = texture || new THREE.Color(0xa6b1bc);
    ctx.scene.backgroundRotation.set(0, next.mode === 'panorama' ? next.rotation * Math.PI / 180 : 0, 0);
    if (old && old !== texture) old.dispose();
    sync();
    return next;
  }

  async function restoreEnvironment() {
    note.textContent = '';
    try {
      const next = await apply(ctx.sceneRecord?.environment);
      if (ctx.sceneRecord?.environment !== undefined) ctx.sceneRecord.environment = next;
    } catch (e) {
      await apply(undefined);
      if (ctx.sceneRecord) ctx.sceneRecord.environment = settings;
      note.textContent = 'Sparad bakgrund kunde inte läsas. Grå bakgrund används.';
    }
  }

  async function update(makeNext) {
    if (ctx.busy || !ctx.sceneRecord) {
      ctx.scene.backgroundRotation.set(0, settings.mode === 'panorama' ? settings.rotation * Math.PI / 180 : 0, 0);
      sync(); return;
    }
    await ctx.guard(async () => {
      const previous = settings;
      const saved = ctx.sceneRecord.environment;
      try {
        const requested = await makeNext(previous);
        const next = await apply(requested);
        ctx.sceneRecord.environment = next;
        await ctx.persist();
        note.textContent = 'Miljön sparad i den här scenen.';
      } catch (e) {
        if (saved === undefined) delete ctx.sceneRecord.environment;
        else ctx.sceneRecord.environment = saved;
        await apply(previous);
        note.textContent = e.message || String(e);
        throw e;
      }
    });
  }

  modeSelect.onchange = () => {
    const mode = modeSelect.value;
    return update((prev) => ({ ...prev, mode }));
  };
  fileButton.onclick = () => fileInput.click();
  fileInput.onchange = () => {
    const file = fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    return update(async () => ({ mode: 'panorama', rotation: 0, panorama: await importPanorama(file) }));
  };
  rotate.oninput = () => {
    if (ctx.busy || settings.mode !== 'panorama') { sync(); return; }
    const value = Number(rotate.value);
    degrees.textContent = value + '°';
    ctx.scene.backgroundRotation.set(0, value * Math.PI / 180, 0);
  };
  rotate.onchange = () => {
    const rotation = Number(rotate.value);
    return update((prev) => ({ ...prev, rotation }));
  };
  remove.onclick = () => update((prev) => ({ mode: prev.mode === 'panorama' ? 'gray' : prev.mode, rotation: 0 }));

  Object.assign(ctx, { restoreEnvironment, applyEnvironment: apply });
  sync();
}
