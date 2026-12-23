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
  let mode = ['gray', 'sky', 'night', 'mediterranean', 'swedish', 'panorama'].includes(value?.mode) ? value.mode : 'gray';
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

// Lightweight original night panorama: a blue-black sky and distant mountain
// silhouettes. Stars are rendered separately at screen-space point size.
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
  return data;
}

// A small deterministic star field, on the unit celestial sphere.
// Point diameters are CSS pixels, never angular texels in a sky image.
// Every star is above the highest distant ridge in nightPixels().
export function starField(count = 680) {
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const brightness = new Float32Array(count);
  const tints = new Float32Array(count * 3);
  let seed = 0x4ab19c23;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    const a = random() * Math.PI * 2;
    const y = .085 + random() * .915;
    const r = Math.sqrt(1 - y * y);
    const b = random();
    positions.set([r * Math.cos(a), y, r * Math.sin(a)], i * 3);
    sizes[i] = 1.25 + .95 * Math.pow(b, 2);
    brightness[i] = .32 + .65 * Math.pow(b, 1.5);
    tints.set(random() < .18 ? [1, .84, .68] : [.83, .91, 1], i * 3);
  }
  return { positions, sizes, brightness, tints };
}

function createStars(THREE) {
  const { positions, sizes, brightness, tints } = starField();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('starSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('starBrightness', new THREE.BufferAttribute(brightness, 1));
  geometry.setAttribute('starTint', new THREE.BufferAttribute(tints, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: { pixelRatio: { value: 1 } },
    // Rotate the celestial directions with the view, ignoring translation.
    // Put them at the far depth plane, behind all opaque world geometry.
    vertexShader: `
      uniform float pixelRatio;
      attribute float starSize;
      attribute float starBrightness;
      attribute vec3 starTint;
      varying float vBrightness;
      varying vec3 vTint;
      void main() {
        vec3 direction = mat3(viewMatrix) * position;
        gl_Position = projectionMatrix * vec4(direction, 1.0);
        gl_Position.z = gl_Position.w;
        gl_PointSize = min(3.5, max(1.0, starSize * pixelRatio));
        vBrightness = starBrightness;
        vTint = starTint;
      }
    `,
    fragmentShader: `
      varying float vBrightness;
      varying vec3 vTint;
      void main() {
        float r = length(gl_PointCoord - vec2(0.5));
        float coverage = 1.0 - smoothstep(0.20, 0.5, r);
        if (coverage <= 0.0) discard;
        gl_FragColor = vec4(vTint, vBrightness * coverage);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    toneMapped: false
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'EnvironmentStars';
  points.frustumCulled = false;
  points.renderOrder = -1000;
  points.raycast = () => {};
  points.onBeforeRender = renderer => {
    material.uniforms.pixelRatio.value = Math.min(2, renderer.getPixelRatio());
  };
  return points;
}

// Original daylight landscapes. These are angular horizon illustrations,
// not terrain meshes or geographical reconstructions. The 360-degree
// profiles wrap at the seam, and the ground fades near the lower pole.
export function landscapePixels(mode, width = 1024, height = 512) {
  if (!['mediterranean', 'swedish'].includes(mode)) throw Error('Okänt landskap.');
  const data = skyPixels(width, height);
  const mediterranean = mode === 'mediterranean';
  const period = width - 1;
  const tau = 2 * Math.PI;
  const altitudes = Array.from({ length: height }, (_, y) => Math.cos(Math.PI * y / (height - 1)));
  function hash(x, y) {
    let n = Math.imul(x + 197, 374761393) ^ Math.imul(y + 83, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  }
  function noise(u, v, nx, ny, seed) {
    const x = u * nx, y = v * ny, ix = Math.floor(x), iy = Math.floor(y);
    const fx = smooth(x - ix), fy = smooth(y - iy);
    const a = ((ix % nx) + nx) % nx + seed, b = (((ix + 1) % nx) + nx) % nx + seed;
    return mix(mix(hash(a, iy), hash(b, iy), fx), mix(hash(a, iy + 1), hash(b, iy + 1), fx), fy);
  }
  const ridge = (u, n, seed) => noise(u, .3, n, 1, seed);
  const rough = (u, seed) => .58 * ridge(u, 17, seed) + .28 * ridge(u, 37, seed + 73) + .14 * ridge(u, 91, seed + 237);
  // Individual tree crowns along the nearest, irregular forest line.
  function trees(u, count, seed, conifer) {
    const pos = u * count, center = Math.floor(pos);
    let tallest = 0;
    for (let k = center - 1; k <= center + 1; k++) {
      const wrapped = ((k % count) + count) % count;
      const d = Math.abs(pos - (k + .15 + .7 * hash(wrapped, seed)));
      const span = .40 + .28 * hash(wrapped, seed + 1);
      const h = .010 + .045 * Math.pow(hash(wrapped, seed + 2), 1.4);
      const pine = conifer && hash(wrapped, seed + 3) > .27;
      const shape = clamp(1 - d / span);
      tallest = Math.max(tallest, h * (pine ? shape : Math.sqrt(shape)));
    }
    return tallest;
  }
  const groundColor = mediterranean ? [139, 131, 98] : [106, 124, 81];
  const layers = mediterranean ? [
    { top: [142, 159, 177], foot: [162, 175, 183], detail: 15 },
    { top: [136, 146, 136], foot: [167, 166, 139], detail: 22 },
    { top: [133, 139, 98], foot: [155, 150, 103], detail: 27 },
    { top: [120, 132, 83], foot: [158, 143, 100], detail: 28 }
  ] : [
    { top: [132, 159, 170], foot: [147, 174, 178], detail: 10 },
    { top: [92, 130, 126], foot: [119, 152, 140], detail: 17 },
    { top: [58, 95, 73], foot: [85, 121, 81], detail: 22 },
    { top: [123, 151, 81], foot: [135, 157, 92], detail: 22 }
  ];
  for (let x = 0; x < width; x++) {
    const u = (x % period) / period;
    const a = tau * u;
    // Mediterranean mountains vary between high craggy ridges and low hills.
    // The Swedish horizon is gentler with a detailed mixed forest edge.
    const profiles = mediterranean ? [
      .055 + .19 * Math.pow(.5 + .5 * Math.sin(2 * a + .8), 1.6)
        + .105 * rough(u, 31) + .023 * ridge(u, 43, 26),
      .023 + .11 * ridge(u, 9, 61) + .033 * rough(u, 17),
      -.008 + .085 * ridge(u, 7, 86) + .020 * rough(u, 41),
      -.060 + .055 * ridge(u, 5, 151)
    ] : [
      .047 + .043 * ridge(u, 6, 43) + .014 * rough(u, 8),
      .018 + .031 * ridge(u, 9, 53) + .018 * rough(u, 20),
      -.019 + .044 * ridge(u, 7, 33) + trees(u, 170, 172, true) * (.55 + .7 * ridge(u, 14, 16)) + .006 * ridge(u, 100, 19),
      -.049 + .035 * ridge(u, 6, 121)
    ];
    // Keep ridges visually separated, including when a nearby hill is higher
    // than a distant one. Tree and foliage colors vary even at the skyline.
    const grainX = ridge(u, 101, 57);
    const relief = (ridge(u, 28, 35) - ridge((u + .003) % 1, 28, 35)) * 40;
    for (let y = 0; y < height; y++) {
      const alt = altitudes[y], i = (y * width + x) * 4;
      if (alt > .40) continue;
      const v = y / (height - 1);
      const polar = smooth((-alt - .10) / .70);
      const patch = noise(u, v, 54, 35, 44);
      const crags = noise(u, v, 122, 57, 14);
      const broad = noise(u, v, 18, 19, 79);
      for (let l = 0; l < layers.length; l++) {
        const cover = smooth((profiles[l] - alt + .004) / .008);
        if (!cover) continue;
        const { top, foot, detail } = layers[l];
        const down = smooth((profiles[l] - alt) / (l === 3 ? .28 : .13));
        const texture = (patch - .5) * detail + (crags - .5) * detail * .55
          + (broad - .5) * detail * .75 + (grainX - .5) * detail * .25
          + (mediterranean && l < 2 ? relief * (1 - down) : 0);
        for (let c = 0; c < 3; c++) {
          const color = mix(top[c], foot[c], down) + texture;
          data[i + c] = Math.round(mix(data[i + c], color, cover));
        }
      }
      for (let c = 0; c < 3; c++) data[i + c] = Math.round(mix(data[i + c], groundColor[c], polar));
    }
  }
  // Seam and poles must be constant under longitude wrapping.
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

const rotatable = (mode) => ['panorama', 'mediterranean', 'swedish'].includes(mode);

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
  let activeStars = null;

  function syncStars(night) {
    if (night && !activeStars) {
      activeStars = createStars(THREE);
      ctx.scene.add(activeStars);
    } else if (!night && activeStars) {
      ctx.scene.remove(activeStars);
      activeStars.geometry.dispose();
      activeStars.material.dispose();
      activeStars = null;
    }
  }

  function sync() {
    const disabled = !ctx.sceneRecord;
    modeSelect.disabled = disabled;
    fileButton.disabled = disabled;
    fileInput.disabled = disabled;
    panoramaOption.disabled = !settings.panorama;
    modeSelect.value = settings.mode;
    rotateRow.hidden = !rotatable(settings.mode);
    rotate.disabled = disabled;
    rotate.value = String(settings.rotation);
    degrees.textContent = settings.rotation + '°';
    remove.hidden = !settings.panorama;
    remove.disabled = disabled;
  }

  async function loadTexture(next) {
    let texture;
    if (next.mode !== 'panorama') {
      // A DataTexture uses bottom-up UV rows, unlike a top-down HTML image.
      const source = next.mode === 'night' ? nightPixels()
        : next.mode === 'sky' ? skyPixels() : landscapePixels(next.mode);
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
    syncStars(next.mode === 'night');
    const old = activeTexture;
    activeTexture = texture;
    settings = next;
    ctx.scene.background = texture || new THREE.Color(0xa6b1bc);
    ctx.scene.backgroundRotation.set(0, rotatable(next.mode) ? next.rotation * Math.PI / 180 : 0, 0);
    if (old && old !== texture) old.dispose();
    ctx.setLightingBackground?.(next.mode);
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
    ctx.restoreLighting?.();
  }

  async function update(makeNext) {
    if (ctx.busy || !ctx.sceneRecord) {
      ctx.scene.backgroundRotation.set(0, rotatable(settings.mode) ? settings.rotation * Math.PI / 180 : 0, 0);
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
    if (ctx.busy || !rotatable(settings.mode)) { sync(); return; }
    const value = Number(rotate.value);
    degrees.textContent = value + '°';
    ctx.scene.backgroundRotation.set(0, value * Math.PI / 180, 0);
  };
  rotate.onchange = () => {
    const rotation = Number(rotate.value);
    return update((prev) => ({ ...prev, rotation }));
  };
  remove.onclick = () => update((prev) => ({
    mode: prev.mode === 'panorama' ? 'gray' : prev.mode,
    rotation: prev.mode === 'panorama' ? 0 : prev.rotation
  }));

  Object.assign(ctx, { restoreEnvironment, applyEnvironment: apply });
  sync();
}
