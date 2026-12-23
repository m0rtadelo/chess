import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { makeCheckerTexture, makeWoodTexture } from './textures.js';

/**
 * Create the renderer, camera, lights and checkerboard.
 * @param {HTMLCanvasElement} canvas target canvas
 * @returns {{scene: THREE.Scene, camera: THREE.PerspectiveCamera, renderer: THREE.WebGLRenderer, plane: THREE.Mesh, render: () => void}}
 */
export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a1614);

  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.set(0, 8.5, 9.5);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minDistance = 5;
  controls.maxDistance = 25;

  scene.add(new THREE.HemisphereLight(0xfff2e0, 0x2a1c12, 0.5));
  const sun = new THREE.DirectionalLight(0xffe6c4, 1.6);
  sun.position.set(6, 12, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 30 });
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0x8fb4ff, 0.35);
  fill.position.set(-6, 6, -6);
  scene.add(fill);

  const tex = makeCheckerTexture();

  // Polished board: mirror plane under a semi-transparent checker overlay.
  const mirror = new Reflector(new THREE.PlaneGeometry(8, 8), {
    clipBias: 0.003,
    textureWidth: 1024,
    textureHeight: 1024,
    color: 0x888888,
  });
  mirror.rotation.x = -Math.PI / 2;
  scene.add(mirror);

  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 8),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, transparent: true, opacity: 0.82 })
  );
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = 0.002;
  plane.receiveShadow = true;
  scene.add(plane);

  const slabTex = makeWoodTexture(true);
  const slab = new THREE.Mesh(
    new THREE.BoxGeometry(9.6, 0.5, 9.6),
    new THREE.MeshStandardMaterial({ map: slabTex, roughness: 0.7 })
  );
  slab.position.y = -0.26;
  slab.receiveShadow = true;
  scene.add(slab);

  /** Put the camera on the given side's view (black flips to -Z). */
  function orientFor(color) {
    camFlight = null;
    camera.position.set(0, 8.5, color === 'b' ? -9.5 : 9.5);
    controls.target.set(0, 0, 0);
    controls.update();
  }

  // Camera flight between the two player viewpoints (2-player mode).
  // The camera orbits around the board (azimuth sweep at constant radius
  // and elevation) instead of flying over the center.
  const CAM_VIEWS = {
    w: new THREE.Vector3(0, 8.5, 9.5),
    b: new THREE.Vector3(0, 8.5, -9.5),
  };
  let camFlight = null;

  /** Animate the camera around the board to the given side's viewpoint. */
  function flyTo(color, dur = 900) {
    const toTarget = CAM_VIEWS[color].clone().sub(controls.target);
    const from = new THREE.Spherical().setFromVector3(
      camera.position.clone().sub(controls.target)
    );
    const to = new THREE.Spherical().setFromVector3(toTarget);
    // Shortest azimuth path (wrap into [-pi, pi]).
    let dTheta = to.theta - from.theta;
    dTheta = ((((dTheta + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
    camFlight = { from, dTheta, start: performance.now(), dur };
  }

  function updateCamera(now) {
    if (!camFlight) return;
    const t = Math.min((now - camFlight.start) / camFlight.dur, 1);
    const k = t * t * (3 - 2 * t); // smoothstep ease
    const s = new THREE.Spherical(
      camFlight.from.radius,
      camFlight.from.phi,
      camFlight.from.theta + camFlight.dTheta * k
    );
    camera.position.setFromSpherical(s).add(controls.target);
    if (t >= 1) camFlight = null;
  }

  // A user drag cancels an in-flight camera move.
  controls.addEventListener('start', () => {
    camFlight = null;
  });

  function resize() {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  /** Render one frame (camera flight + controls damping included). */
  function render() {
    updateCamera(performance.now());
    controls.update();
    renderer.render(scene, camera);
  }

  return { scene, camera, renderer, controls, plane, orientFor, flyTo, render };
}