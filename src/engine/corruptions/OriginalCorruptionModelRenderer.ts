import * as THREE from 'three';
import type { CorruptionEntry } from '../../data/corruptionRegistry';
import {
  loadPixelExtrudedGeometry,
  type ExtrudedPixelResult,
} from '../minecraft/PixelArtExtruder';
import type { WattDampedRuntime } from './WattTransformationEngine';

export interface CorruptionSculptureHandle {
  group: THREE.Group;
  modelPivot: THREE.Group;
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  rimLight: THREE.PointLight;
  accentHex: string;
  worldHalfHeight: number;
  dispose: () => void;
}

const _tmpColor = new THREE.Color();
const _box = new THREE.Box3();
const _size = new THREE.Vector3();

/**
 * Builds the centerpiece original 3D Corruption model directly from its verified
 * 24x24 pixel sprite, normalized via Box3 so width and height always fit cleanly
 * above the Minecraft ground pedestal without intersection or Z-fighting.
 */
export async function createCorruptionSculpture(
  entry: CorruptionEntry,
  targetMaxWorldDim = 1.9,
): Promise<CorruptionSculptureHandle> {
  const extruded: ExtrudedPixelResult = await loadPixelExtrudedGeometry(
    entry.iconPath,
    2.0,
  );

  // Compute exact geometry bounds to normalize uniformly inside target framing
  _box.setFromBufferAttribute(
    extruded.geometry.attributes.position as THREE.BufferAttribute,
  );
  _box.getSize(_size);
  const maxDim = Math.max(0.001, _size.x, _size.y, _size.z);
  const normScale = targetMaxWorldDim / maxDim;
  const worldHalfHeight = (_size.y * normScale) * 0.5;

  const group = new THREE.Group();
  group.name = `corruption-sculpture-${entry.id}`;

  const modelPivot = new THREE.Group();
  modelPivot.scale.setScalar(normScale);
  group.add(modelPivot);

  const material = new THREE.MeshStandardMaterial({
    map: extruded.texture,
    emissiveMap: extruded.emissiveTexture,
    emissive: new THREE.Color(entry.decorativeVisual.glowHex),
    emissiveIntensity: 0.65,
    vertexColors: true,
    transparent: false,
    depthWrite: true,
    roughness: 0.34,
    metalness: 0.14,
    envMapIntensity: 0.9,
  });

  const mesh = new THREE.Mesh(extruded.geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData = {
    interactiveRole: 'corruption-model',
    corruptionId: entry.id,
  };
  modelPivot.add(mesh);

  // Subtle rear edge-separation light so dark silhouettes (Darkness, Ender) stay distinct against #000000
  const rimLight = new THREE.PointLight(
    new THREE.Color(entry.decorativeVisual.accentHex),
    2.2,
    5.8,
    1.7,
  );
  rimLight.position.set(0.0, 0.25, -1.12);
  group.add(rimLight);

  return {
    group,
    modelPivot,
    mesh,
    rimLight,
    accentHex: entry.decorativeVisual.accentHex,
    worldHalfHeight,
    dispose: () => {
      material.dispose();
    },
  };
}

export function updateCorruptionSculptureFrame(
  handle: CorruptionSculptureHandle,
  opts: {
    elapsed: number;
    dt: number;
    pointerNdc: { x: number; y: number };
    watt: WattDampedRuntime;
    inspectMode: boolean;
    reducedMotion: boolean;
    transitionWeight: number;
    chamberExit: number;
  },
): void {
  const {
    elapsed,
    dt,
    pointerNdc,
    watt,
    inspectMode,
    reducedMotion,
    transitionWeight,
    chamberExit,
  } = opts;

  const { group, modelPivot, mesh, rimLight } = handle;
  const mat = mesh.material;

  const clampedDt = Math.min(0.05, Math.max(0.001, dt));
  const exitScale = Math.max(0.001, 1 - chamberExit * 0.28);
  const weightScale = Math.max(0.001, transitionWeight);
  const pulseBoost =
    1 + watt.killBurst * 0.12 + watt.unlockShock * 0.14 - watt.deathDrop * 0.08;
  const scaleTarget = Math.max(
    0.001,
    watt.corruptionScaleGain * pulseBoost * exitScale * weightScale,
  );
  group.scale.setScalar(scaleTarget);

  // Selective emissive intensity reflects -3 depletion vs +2..+5 awakening
  mat.emissiveIntensity =
    (watt.emissiveStrength * 0.68 + watt.killBurst * 0.72 + watt.unlockShock * 0.95) *
    transitionWeight *
    (1 - chamberExit * 0.85);

  if (watt.negativeDistortion > 0.55) {
    _tmpColor
      .set('#EF4444')
      .lerp(new THREE.Color(handle.accentHex), 1 - watt.negativeDistortion * 0.52);
    rimLight.color.copy(_tmpColor);
  } else {
    rimLight.color.set(handle.accentHex);
  }
  rimLight.intensity =
    (1.6 + watt.emissiveStrength * 1.5 + watt.unlockShock * 1.8) *
    transitionWeight *
    (1 - chamberExit);

  if (reducedMotion || inspectMode) {
    if (reducedMotion) {
      modelPivot.position.set(0, 0, 0);
      modelPivot.rotation.set(0, 0, 0);
    }
    return;
  }

  // Smooth grounded levitation (strictly non-negative lower float amplitude so model never clips pedestal)
  const floatAmp = 0.042 + watt.normalizedEnergy * 0.025;
  const floatY = (Math.sin(elapsed * 1.6) * 0.5 + 0.5) * floatAmp;

  // Low-frequency unstable tilt pulse at -3/-2 Watts (never erratic high-frequency shake)
  const unstableTiltZ =
    watt.instabilityAmplitude > 0.1
      ? Math.sin(elapsed * 4.2) * watt.instabilityAmplitude * 0.045
      : 0;

  modelPivot.position.set(0, floatY, 0);

  const targetRotY = pointerNdc.x * 0.36 + Math.sin(elapsed * 0.6) * 0.09;
  const targetRotX = -pointerNdc.y * 0.18 + Math.cos(elapsed * 0.5) * 0.03;
  const rotAlpha = 1 - Math.exp(-clampedDt * 6.0);
  modelPivot.rotation.y = THREE.MathUtils.lerp(modelPivot.rotation.y, targetRotY, rotAlpha);
  modelPivot.rotation.x = THREE.MathUtils.lerp(modelPivot.rotation.x, targetRotX, rotAlpha);
  modelPivot.rotation.z = THREE.MathUtils.lerp(
    modelPivot.rotation.z,
    -pointerNdc.x * 0.045 + unstableTiltZ,
    rotAlpha,
  );
}
