// renderer subsystem. Dependencies are supplied by main.js through ctx.
export function init(ctx) {
  const scene = new ctx.THREE.Scene();
  scene.background = new ctx.THREE.Color(0xa6b1bc);
  const ambient = new ctx.THREE.AmbientLight(0xffffff, 1.5);
  scene.add(ambient);
  const hemi = new ctx.THREE.HemisphereLight(0xffffff, 0xcac5bb, 1.5);
  scene.add(hemi);
  const sun = new ctx.THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(6, 12, 4);
  scene.add(sun);
  sun.intensity = 1;
  const camera = new ctx.THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.03, 1000);
  camera.rotation.order = 'YXZ';
  const fill = new ctx.THREE.PointLight(0xfff4e3, 3, 12, 1);
  camera.add(fill);
  scene.add(camera);
  ctx.$('brightness').oninput = () => {
    const v = Number(ctx.$('brightness').value);
    ambient.intensity = v;
    hemi.intensity = v;
    fill.intensity = 2 * v;
  };
  const renderer = new ctx.THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  document.body.append(renderer.domElement);
  const canvas = renderer.domElement,
    orbit = new ctx.OrbitControls(camera, canvas);
  orbit.enabled = false;
  orbit.enableDamping = true;

  Object.assign(ctx, { scene, camera, renderer, canvas, orbit });
}
