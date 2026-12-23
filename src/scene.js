import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  makeCheckerTexture,
  makeWoodTexture,
  makeBackgroundTexture,
  makeFloorTexture,
  makeSoftDotTexture,
} from './textures.js';

/**
 * Create the renderer, camera, lights, board and atmosphere.
 * @param {HTMLCanvasElement} canvas target canvas
 * @returns {{scene: THREE.Scene, camera: THREE.PerspectiveCamera, renderer: THREE.WebGLRenderer, plane: THREE.Mesh, render: () => void}}
 */
export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  scene.background = makeBackgroundTexture();
  scene.fog = new THREE.Fog(0x0a0603, 26, 72);

  // Soft studio reflections for the marble (subtle!).
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.32;

  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
  camera.position.set(0, 8.5, 9.5);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minDistance = 5;
  controls.maxDistance = 25;
  controls.autoRotateSpeed = 0.45;

  // --- Lighting: warm chandelier key + cool rim ---
  scene.add(new THREE.HemisphereLight(0xfff1dd, 0x241305, 0.4));

  const spot = new THREE.SpotLight(0xffd9a6, 340, 0, 0.72, 0.55, 2);
  spot.position.set(4.5, 14, 5.5);
  spot.target.position.set(0, 0, 0);
  spot.castShadow = true;
  spot.shadow.mapSize.set(2048, 2048);
  spot.shadow.bias = -0.0004;
  spot.shadow.normalBias = 0.02;
  spot.shadow.camera.near = 4;
  spot.shadow.camera.far = 40;
  scene.add(spot, spot.target);

  const rim = new THREE.DirectionalLight(0x8fb0ff, 0.55);
  rim.position.set(-7, 7, -7);
  scene.add(rim);

  const fill = new THREE.DirectionalLight(0xffe2b8, 0.3);
  fill.position.set(-3, 4, 8);
  scene.add(fill);

  // --- Floor (warm pool fading to black, catches shadows) ---
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(60, 48),
    new THREE.MeshStandardMaterial({ map: makeFloorTexture(), roughness: 0.92, metalness: 0 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.51;
  floor.receiveShadow = true;
  scene.add(floor);

  // --- Checkerboard ---
  const tex = makeCheckerTexture();

  // Polished board: mirror plane under a semi-transparent checker overlay.
  const mirror = new Reflector(new THREE.PlaneGeometry(8, 8), {
    clipBias: 0.003,
    textureWidth: 1024,
    textureHeight: 1024,
    color: 0x6f6f6f,
  });
  mirror.rotation.x = -Math.PI / 2;
  scene.add(mirror);

  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 8),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.05, transparent: true, opacity: 0.84 })
  );
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = 0.002;
  plane.receiveShadow = true;
  scene.add(plane);

  // --- Slab ---
  const slabTex = makeWoodTexture(true);
  slabTex.repeat.set(3, 3);
  const slab = new THREE.Mesh(
    new THREE.BoxGeometry(9.6, 0.5, 9.6),
    new THREE.MeshStandardMaterial({ map: slabTex, roughness: 0.6, metalness: 0.05 })
  );
  slab.position.y = -0.26;
  slab.receiveShadow = true;
  slab.castShadow = true;
  scene.add(slab);

  // --- Gold inlay frame around the playable area ---
  const shape = new THREE.Shape();
  shape.moveTo(-4.18, -4.18);
  shape.lineTo(4.18, -4.18);
  shape.lineTo(4.18, 4.18);
  shape.lineTo(-4.18, 4.18);
  shape.closePath();
  const hole = new THREE.Path();
  hole.moveTo(-4.03, -4.03);
  hole.lineTo(4.03, -4.03);
  hole.lineTo(4.03, 4.03);
  hole.lineTo(-4.03, 4.03);
  hole.closePath();
  shape.holes.push(hole);
  const trim = new THREE.Mesh(
    new THREE.ShapeGeometry(shape),
    new THREE.MeshStandardMaterial({ color: 0x9a7440, metalness: 1.0, roughness: 0.38, emissive: 0x1c1104, emissiveIntensity: 0.5 })
  );
  trim.rotation.x = -Math.PI / 2;
  trim.position.y = 0.004;
  scene.add(trim);

  // --- Dust motes ---
  const MOTES = 130;
  const moteGeo = new THREE.BufferGeometry();
  const motePos = new Float32Array(MOTES * 3);
  const moteSeed = [];
  for (let i = 0; i < MOTES; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 19;
    motePos[i * 3 + 1] = 0.3 + Math.random() * 6.5;
    motePos[i * 3 + 2] = (Math.random() - 0.5) * 19;
    moteSeed.push({
      x: motePos[i * 3],
      y: motePos[i * 3 + 1],
      z: motePos[i * 3 + 2],
      speed: 0.06 + Math.random() * 0.12,
      phase: Math.random() * Math.PI * 2,
      sway: 0.25 + Math.random() * 0.45,
    });
  }
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const motes = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({
      size: 0.085,
      map: makeSoftDotTexture(),
      color: 0xffd9a0,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    })
  );
  scene.add(motes);

  function updateMotes(t) {
    const pos = moteGeo.attributes.position;
    for (let i = 0; i < MOTES; i++) {
      const s = moteSeed[i];
      s.y += s.speed * 0.016;
      if (s.y > 7.2) s.y = 0.25;
      pos.array[i * 3] = s.x + Math.sin(t * 0.35 + s.phase) * s.sway;
      pos.array[i * 3 + 1] = s.y;
      pos.array[i * 3 + 2] = s.z + Math.cos(t * 0.28 + s.phase) * s.sway;
    }
    pos.needsUpdate = true;
  }

  /** Put the camera on the given side's view (black flips to -Z). */
  function orientFor(color) {
    camFlight = null;
    camera.position.set(0, 8.5, color === 'b' ? -9.5 : 9.5);
    controls.target.set(0, 0, 0);
    controls.update();
  }

  // Camera flight between viewpoints (2-player mode + intro).
  // Sweeps the azimuth around the board, interpolating radius/phi too.
  const CAM_VIEWS = {
    w: new THREE.Vector3(0, 8.5, 9.5),
    b: new THREE.Vector3(0, 8.5, -9.5),
  };
  let camFlight = null;

  /** Animate the camera to the given side's viewpoint. */
  function flyTo(color, dur = 900) {
    const toTarget = CAM_VIEWS[color].clone().sub(controls.target);
    const from = new THREE.Spherical().setFromVector3(
      camera.position.clone().sub(controls.target)
    );
    const to = new THREE.Spherical().setFromVector3(toTarget);
    // Shortest azimuth path (wrap into [-pi, pi]).
    let dTheta = to.theta - from.theta;
    dTheta = ((((dTheta + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
    camFlight = {
      fromR: from.radius,
      fromPhi: from.phi,
      fromTheta: from.theta,
      toR: to.radius,
      toPhi: to.phi,
      dTheta,
      start: performance.now(),
      dur,
    };
  }

  function updateCamera(now) {
    if (!camFlight) return;
    const t = Math.min((now - camFlight.start) / camFlight.dur, 1);
    const k = t * t * (3 - 2 * t); // smoothstep ease
    const s = new THREE.Spherical(
      THREE.MathUtils.lerp(camFlight.fromR, camFlight.toR, k),
      THREE.MathUtils.lerp(camFlight.fromPhi, camFlight.toPhi, k),
      camFlight.fromTheta + camFlight.dTheta * k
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
    const now = performance.now();
    updateCamera(now);
    updateMotes(now / 1000);
    controls.update();
    renderer.render(scene, camera);
  }

  return {
    scene,
    camera,
    renderer,
    controls,
    plane,
    orientFor,
    flyTo,
    setAutoRotate: (on) => {
      controls.autoRotate = on;
    },
    render,
  };
}
