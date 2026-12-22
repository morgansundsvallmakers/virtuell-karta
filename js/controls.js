// controls subsystem. Dependencies are supplied by main.js through ctx.
const mouseSettingsKey = 'virtuell-karta.mouseSettings';

function mouseSettings(ctx) {
  const sensitivity = ctx.$('mouseSensitivity');
  const value = ctx.$('mouseSensitivityValue');
  const invert = ctx.$('invertMouseY');
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(mouseSettingsKey));
  } catch {
    // The browser may block storage; the controls still work in this session.
  }
  sensitivity.value = Number.isFinite(saved?.sensitivity)
    ? Math.max(50, Math.min(250, saved.sensitivity))
    : 100;
  invert.checked = saved?.invertY === true;
  function refresh() {
    value.textContent = sensitivity.value + ' %';
  }
  function save() {
    refresh();
    try {
      localStorage.setItem(
        mouseSettingsKey,
        JSON.stringify({ sensitivity: Number(sensitivity.value), invertY: invert.checked })
      );
    } catch {}
  }
  sensitivity.oninput = save;
  invert.onchange = save;
  refresh();
  return () => ({ scale: Number(sensitivity.value) / 100, invertY: invert.checked });
}

export function init(ctx) {
  const getMouseSettings = mouseSettings(ctx);
  const moveKeys = [
    'KeyW',
    'KeyA',
    'KeyS',
    'KeyD',
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'ShiftLeft',
    'ShiftRight',
    'Space',
    'KeyQ',
    'KeyT'
  ];
  addEventListener('keydown', (e) => {
    if (
      ctx.mode === 'walk' &&
      !['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target?.tagName) &&
      moveKeys.includes(e.code)
    ) {
      e.preventDefault();
      if (e.code === 'Space' && !e.repeat) ctx.jumpQueued = true;
      ctx.keys.add(e.code);
    }
  });
  addEventListener('keyup', (e) => ctx.keys.delete(e.code));
  addEventListener('blur', () => {
    ctx.keys.clear();
    ctx.jumpQueued = false;
    ctx.setZoom(false);
  });
  ctx.$('pad').oncontextmenu = (e) => e.preventDefault();
  ctx.$('pad').onselectstart = (e) => e.preventDefault();
  for (const b of document.querySelectorAll('[data-key]')) {
    b.onpointerdown = (e) => {
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      ctx.keys.add(b.dataset.key);
      if (b.dataset.key === 'Space') ctx.jumpQueued = true;
    };
    b.onpointerup =
      b.onpointercancel =
      b.onlostpointercapture =
        () => ctx.keys.delete(b.dataset.key);
  }
  addEventListener('keydown', (e) => {
    if (
      e.code === 'KeyC' &&
      !e.repeat &&
      ctx.mode === 'walk' &&
      !['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target?.tagName)
    ) {
      e.preventDefault();
      ctx.toggleCrouch();
    }
  });
  ctx.$('crouchAction').onclick = ctx.toggleCrouch;
  ctx.$('proneAction').onclick = ctx.toggleProne;
  addEventListener('keydown', (e) => {
    if (
      e.code === 'KeyZ' &&
      !e.repeat &&
      ctx.mode === 'walk' &&
      !['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target?.tagName)
    ) {
      e.preventDefault();
      ctx.toggleProne();
    }
  });
  const zoom = ctx.$('zoomAction');
  zoom.onpointerdown = (e) => {
    e.preventDefault();
    zoom.setPointerCapture(e.pointerId);
    ctx.setZoom(true);
  };
  zoom.onpointerup = zoom.onpointercancel = zoom.onlostpointercapture = () => ctx.setZoom(false);
  ctx.canvas.addEventListener('contextmenu', (e) => {
    if (ctx.mode === 'walk') e.preventDefault();
  });
  addEventListener('mousedown', (e) => {
    if (
      e.button === 2 &&
      ctx.mode === 'walk' &&
      (e.target === ctx.canvas || document.pointerLockElement === ctx.canvas)
    ) {
      e.preventDefault();
      ctx.setZoom(true);
    }
  });
  addEventListener('mouseup', (e) => {
    if (e.button === 2) ctx.setZoom(false);
  });
  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement) {
      ctx.setZoom(false);
      ctx.keys.delete('KeyQ');
      ctx.keys.delete('KeyT');
    }
  });
  function look(dx, dy, mouse = false) {
    const { scale, invertY } = mouse ? getMouseSettings() : { scale: 1, invertY: false };
    const speed = 0.003 * scale;
    ctx.yaw -= dx * speed;
    ctx.pitch = ctx.THREE.MathUtils.clamp(ctx.pitch - dy * speed * (invertY ? -1 : 1), -1.45, 1.45);
    ctx.camera.rotation.set(ctx.pitch, ctx.yaw, ctx.camera.rotation.z, 'YXZ');
  }
  let drag = null;
  ctx.canvas.addEventListener('pointerdown', (e) => {
    if (ctx.mode !== 'walk' || !ctx.world) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.pointerType === 'mouse' && document.pointerLockElement === ctx.canvas) {
      ctx.useHeld?.();
      return;
    }
    if (e.pointerType === 'mouse' && ctx.canvas.requestPointerLock) {
      try {
        ctx.canvas.requestPointerLock()?.catch?.(() => {});
      } catch {}
    } else {
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      ctx.canvas.setPointerCapture(e.pointerId);
    }
  });
  ctx.canvas.addEventListener('pointermove', (e) => {
    if (ctx.mode === 'walk' && drag?.id === e.pointerId) {
      look(e.clientX - drag.x, e.clientY - drag.y);
      drag.x = e.clientX;
      drag.y = e.clientY;
    }
  });
  ctx.canvas.addEventListener('pointerup', () => (drag = null));
  ctx.canvas.addEventListener('pointercancel', () => (drag = null));
  document.addEventListener('mousemove', (e) => {
    if (ctx.mode === 'walk' && document.pointerLockElement === ctx.canvas)
      look(e.movementX, e.movementY, true);
  });

  Object.assign(ctx, {});
}
