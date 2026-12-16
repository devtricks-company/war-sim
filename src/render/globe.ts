import * as THREE from "three";
import { EARTH_RADIUS_M } from "../shared";

/**
 * Draws the Earth. Step 1: a sphere with a latitude/longitude grid that rotates slowly.
 * Step 2 adds coastlines, borders, zoom and the distance tool.
 *
 * Scene units: 1 unit = 1 Earth radius. Positions stay in metres (64-bit) in the simulation
 * and are converted here, relative to the camera, to avoid 32-bit jitter (see ROADMAP).
 */
export const METRES_PER_UNIT = EARTH_RADIUS_M;

export interface GlobeView {
  dispose(): void;
}

const GRID_STEP_DEG = 15;
const ROTATION_RAD_PER_S = 0.05;

export function mountGlobe(container: HTMLElement): GlobeView {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 100);
  camera.position.set(0, 0.35, 4.2);
  camera.lookAt(0, 0, 0);

  const earth = new THREE.Group();
  earth.rotation.z = THREE.MathUtils.degToRad(-12);
  scene.add(earth);

  const ocean = new THREE.Mesh(
    new THREE.SphereGeometry(1, 96, 64),
    new THREE.MeshStandardMaterial({ color: 0x0d2233, roughness: 0.9, metalness: 0 }),
  );
  earth.add(ocean);

  const grid = buildGrid();
  earth.add(grid);

  scene.add(buildAtmosphere());

  scene.add(new THREE.AmbientLight(0x8fb3c9, 0.55));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(-3, 2, 4);
  scene.add(sun);

  const resize = (): void => {
    const { clientWidth: w, clientHeight: h } = container;
    if (w === 0 || h === 0) return;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  const clock = new THREE.Timer();
  renderer.setAnimationLoop((time) => {
    clock.update(time);
    earth.rotation.y += ROTATION_RAD_PER_S * clock.getDelta();
    renderer.render(scene, camera);
  });

  return {
    dispose(): void {
      renderer.setAnimationLoop(null);
      observer.disconnect();
      scene.traverse((obj) => {
        const mesh = obj as Partial<THREE.Mesh>;
        mesh.geometry?.dispose();
        const mat = mesh.material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else mat?.dispose();
      });
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

/** Latitude and longitude lines, slightly above the surface. Equator and prime meridian are brighter. */
function buildGrid(): THREE.Group {
  const group = new THREE.Group();
  const r = 1.001;
  const faint = new THREE.LineBasicMaterial({ color: 0x3d6b85, transparent: true, opacity: 0.45 });
  const strong = new THREE.LineBasicMaterial({ color: 0x7fc4e0, transparent: true, opacity: 0.8 });

  for (let lat = -75; lat <= 75; lat += GRID_STEP_DEG) {
    const pts: THREE.Vector3[] = [];
    for (let lon = -180; lon <= 180; lon += 2) pts.push(latLonToVec(lat, lon, r));
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lat === 0 ? strong : faint));
  }
  for (let lon = -180; lon < 180; lon += GRID_STEP_DEG) {
    const pts: THREE.Vector3[] = [];
    for (let lat = -90; lat <= 90; lat += 2) pts.push(latLonToVec(lat, lon, r));
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lon === 0 ? strong : faint));
  }
  return group;
}

/** A soft glow around the edge of the Earth. */
function buildAtmosphere(): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { color: { value: new THREE.Color(0x4fa8d8) } },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 color;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        float rim = 1.0 - abs(dot(vNormal, vView));
        gl_FragColor = vec4(color, pow(rim, 4.0) * 0.7);
      }`,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(1.035, 64, 48), material);
}

/** Display-only conversion. Not deterministic across browsers, so never use it in the simulation. */
export function latLonToVec(latDeg: number, lonDeg: number, radius: number): THREE.Vector3 {
  const lat = THREE.MathUtils.degToRad(latDeg);
  const lon = THREE.MathUtils.degToRad(lonDeg);
  return new THREE.Vector3(
    radius * Math.cos(lat) * Math.sin(lon),
    radius * Math.sin(lat),
    radius * Math.cos(lat) * Math.cos(lon),
  );
}
