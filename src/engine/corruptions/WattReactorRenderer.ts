import * as THREE from 'three';
import type {
  CorruptionChoreographyKind,
  WattLevel,
} from '../../data/corruptionRegistry';
import { vanillaTextureManager } from '../recipes/VanillaTextureManager';
import type { WattDampedRuntime } from './WattTransformationEngine';

export interface WattReactorHandle {
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  coreGroup: THREE.Group;
  polarityLight: THREE.PointLight;
  setWattLevel: (level: WattLevel) => void;
  setCorruptionKind: (
    kind: CorruptionChoreographyKind,
    accentHex: string,
    secondaryHex: string,
  ) => void;
  update: (opts: {
    elapsed: number;
    dt: number;
    pointerNdc: { x: number; y: number };
    watt: WattDampedRuntime;
    hovered: boolean;
    reducedMotion: boolean;
    chamberExit: number;
    worldOrigin: THREE.Vector3;
  }) => void;
  dispose: () => void;
}

const CHANNEL_MOTE_COUNT = 8;
const _dummy = new THREE.Object3D();
const _colorA = new THREE.Color();
const _colorB = new THREE.Color();

const PLATFORM_TEXTURES_BY_CORRUPTION: Record<
  CorruptionChoreographyKind,
  { top: string; bottom: string; mcmeta?: string }
> = {
  clown: {
    top: '/assets/minecraft/textures/block/red_concrete.png',
    bottom: '/assets/minecraft/textures/block/purple_concrete.png',
  },
  darkness: {
    top: '/assets/minecraft/textures/block/crying_obsidian.png',
    bottom: '/assets/minecraft/textures/block/obsidian.png',
  },
  ender: {
    top: '/assets/minecraft/textures/block/purpur_block.png',
    bottom: '/assets/minecraft/textures/block/end_stone.png',
  },
  breeze: {
    top: '/assets/minecraft/textures/block/white_concrete.png',
    bottom: '/assets/minecraft/textures/block/iron_block.png',
  },
  fire: {
    top: '/assets/minecraft/textures/block/magma.png',
    bottom: '/assets/minecraft/textures/block/blackstone.png',
    mcmeta: '/assets/minecraft/textures/block/magma.png.mcmeta',
  },
  velocity: {
    top: '/assets/minecraft/textures/block/iron_block.png',
    bottom: '/assets/minecraft/textures/block/obsidian.png',
  },
  health: {
    top: '/assets/minecraft/textures/block/red_concrete.png',
    bottom: '/assets/minecraft/textures/block/obsidian.png',
  },
  invin: {
    top: '/assets/minecraft/textures/block/gold_block.png',
    bottom: '/assets/minecraft/textures/block/quartz_block_side.png',
  },
  ocean: {
    top: '/assets/minecraft/textures/block/prismarine.png',
    bottom: '/assets/minecraft/textures/block/dark_prismarine.png',
    mcmeta: '/assets/minecraft/textures/block/prismarine.png.mcmeta',
  },
};

/**
 * Compact floating 3D Watt Reactor (§07 exact composition):
 * - Two floating textured Minecraft platforms (top & bottom assemblies)
 * - Small central corruption-colored glowing energy core
 * - Four corner vertical energy channels & traveling vertical motes
 * - Subtle floating motion + controlled emissive illumination reacting in-place to Watt -3..+5
 */
export function createWattReactor(
  initialCorruption: CorruptionChoreographyKind,
  initialLevel: WattLevel,
  initialAccentHex: string,
  initialSecondaryHex: string,
): WattReactorHandle {
  const group = new THREE.Group();
  group.name = 'integrated-watt-reactor';

  const coreGroup = new THREE.Group();
  group.add(coreGroup);

  const ownedGeometries: THREE.BufferGeometry[] = [];
  const ownedMaterials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMaterials.push(m);
    return m;
  };

  // Hit proxy snugly enclosing the compact reactor (prevents overlapping center click)
  const hitGeo = trackGeo(new THREE.BoxGeometry(0.84, 1.18, 0.84));
  const hitMat = trackMat(
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  const hitProxy = new THREE.Mesh(hitGeo, hitMat);
  hitProxy.userData = { interactiveRole: 'watt-reactor' };
  coreGroup.add(hitProxy);

  const topPlatformMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#D8D4E2',
      roughness: 0.44,
      metalness: 0.28,
      envMapIntensity: 0.8,
    }),
  );
  const bottomPlatformMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#9F9AB0',
      roughness: 0.5,
      metalness: 0.25,
      envMapIntensity: 0.75,
    }),
  );

  // Two floating textured platforms (non-intersecting stacked square Minecraft plates)
  const topPlatform = new THREE.Group();
  const topOuter = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.62, 0.1, 0.62)),
    topPlatformMat,
  );
  const topInner = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.4, 0.06, 0.4)),
    bottomPlatformMat,
  );
  topInner.position.set(0, -0.082, 0);
  topOuter.userData = { interactiveRole: 'watt-reactor' };
  topInner.userData = { interactiveRole: 'watt-reactor' };
  topPlatform.add(topOuter, topInner);
  topPlatform.position.set(0, 0.44, 0);
  coreGroup.add(topPlatform);

  const bottomPlatform = new THREE.Group();
  const botOuter = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.62, 0.1, 0.62)),
    bottomPlatformMat,
  );
  const botInner = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.4, 0.06, 0.4)),
    topPlatformMat,
  );
  botInner.position.set(0, 0.082, 0);
  botOuter.userData = { interactiveRole: 'watt-reactor' };
  botInner.userData = { interactiveRole: 'watt-reactor' };
  bottomPlatform.add(botOuter, botInner);
  bottomPlatform.position.set(0, -0.44, 0);
  coreGroup.add(bottomPlatform);

  // Small central corruption-colored energy core (compact voxel cube + outer trim cube)
  const coreMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initialAccentHex,
      emissive: new THREE.Color(initialAccentHex),
      emissiveIntensity: 1.05,
      roughness: 0.22,
      metalness: 0.18,
    }),
  );
  const coreCube = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.22, 0.22, 0.22)),
    coreMat,
  );
  coreCube.userData = { interactiveRole: 'watt-reactor' };
  coreGroup.add(coreCube);

  // Vertical energy channels (4 slender vertical corner struts + central beam axis)
  const channelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initialAccentHex,
      emissive: new THREE.Color(initialAccentHex),
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.72,
      roughness: 0.3,
      depthWrite: true,
    }),
  );
  const channelGeo = trackGeo(new THREE.BoxGeometry(0.032, 0.76, 0.032));
  const channelOffsets: Array<[number, number]> = [
    [-0.21, -0.21],
    [0.21, -0.21],
    [-0.21, 0.21],
    [0.21, 0.21],
  ];
  for (const [cx, cz] of channelOffsets) {
    const rod = new THREE.Mesh(channelGeo, channelMat);
    rod.position.set(cx, 0, cz);
    rod.userData = { interactiveRole: 'watt-reactor' };
    coreGroup.add(rod);
  }

  // Thin central vertical energy column between platforms (never bright solid beam blocking text)
  const axisGeo = trackGeo(new THREE.BoxGeometry(0.048, 0.72, 0.048));
  const axisColumn = new THREE.Mesh(axisGeo, channelMat);
  axisColumn.userData = { interactiveRole: 'watt-reactor' };
  coreGroup.add(axisColumn);

  // Vertical energy channel motes flowing strictly inside the reactor
  const moteGeo = trackGeo(new THREE.BoxGeometry(0.045, 0.065, 0.045));
  const moteMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.85,
    }),
  );
  const channelMotes = new THREE.InstancedMesh(moteGeo, moteMat, CHANNEL_MOTE_COUNT);
  channelMotes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  channelMotes.frustumCulled = false;
  coreGroup.add(channelMotes);

  // Subtle awakening pulse ring triggered cleanly upon reaching +2 Watts
  const wakeRingGeo = trackGeo(new THREE.RingGeometry(0.18, 0.23, 8));
  const wakeRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: initialAccentHex,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const wakeRing = new THREE.Mesh(wakeRingGeo, wakeRingMat);
  wakeRing.visible = false;
  coreGroup.add(wakeRing);

  const polarityLight = new THREE.PointLight(
    new THREE.Color(initialAccentHex),
    1.5,
    3.2,
    1.8,
  );
  polarityLight.position.set(0, 0.0, 0.36);
  coreGroup.add(polarityLight);

  let currentAccent = initialAccentHex;
  let currentSecondary = initialSecondaryHex;
  let currentWatt: WattLevel = initialLevel;
  let texRequestVersion = 0;
  let disposed = false;

  const setCorruptionKind = (
    kind: CorruptionChoreographyKind,
    accentHex: string,
    secondaryHex: string,
  ) => {
    currentAccent = accentHex;
    currentSecondary = secondaryHex;

    const spec = PLATFORM_TEXTURES_BY_CORRUPTION[kind];
    const req = ++texRequestVersion;

    void Promise.all([
      vanillaTextureManager.loadTexture(spec.top, spec.mcmeta),
      vanillaTextureManager.loadTexture(spec.bottom),
    ])
      .then(([topTex, botTex]) => {
        if (disposed || req !== texRequestVersion) return;
        topPlatformMat.map = topTex.texture;
        topPlatformMat.color.set('#FFFFFF');
        topPlatformMat.needsUpdate = true;

        bottomPlatformMat.map = botTex.texture;
        bottomPlatformMat.color.set('#FFFFFF');
        bottomPlatformMat.needsUpdate = true;
      })
      .catch(() => {
        if (disposed || req !== texRequestVersion) return;
        topPlatformMat.map = null;
        topPlatformMat.color.set(accentHex);
        bottomPlatformMat.map = null;
        bottomPlatformMat.color.set(secondaryHex);
      });
  };

  const setWattLevel = (level: WattLevel) => {
    currentWatt = level;
  };

  setCorruptionKind(initialCorruption, initialAccentHex, initialSecondaryHex);

  const update: WattReactorHandle['update'] = ({
    elapsed,
    dt,
    pointerNdc,
    watt,
    hovered,
    reducedMotion,
    chamberExit,
    worldOrigin,
  }) => {
    group.position.copy(worldOrigin);

    const exitScale = Math.max(0.001, 1 - chamberExit * 0.45);
    const hoverLift = hovered ? 1.07 : 1.0;
    const pulseScale =
      1 + watt.killBurst * 0.14 + watt.unlockShock * 0.16 - watt.deathDrop * 0.08;
    coreGroup.scale.setScalar(hoverLift * pulseScale * exitScale);

    // Polarity color transitions smoothly in-place without recreating geometry/scene
    if (watt.negativeDistortion > 0.55) {
      _colorA.set('#EF4444').lerp(_colorB.set(currentAccent), 0.28);
    } else if (currentWatt === 0) {
      _colorA.set('#E2E8F0').lerp(_colorB.set(currentAccent), 0.35);
    } else {
      _colorA.set(currentAccent);
    }

    polarityLight.color.copy(_colorA);
    polarityLight.intensity =
      (1.0 + watt.normalizedEnergy * 1.65 + watt.killBurst * 1.4) * (1 - chamberExit);

    coreMat.color.copy(_colorA);
    coreMat.emissive.copy(_colorA);
    coreMat.emissiveIntensity =
      (0.45 + watt.emissiveStrength * 0.82 + watt.killBurst * 0.75 + watt.unlockShock * 0.9) *
      (1 - chamberExit);

    channelMat.color.copy(_colorA);
    channelMat.emissive.copy(_colorA);
    channelMat.emissiveIntensity =
      (0.25 + watt.normalizedEnergy * 0.72 + watt.unlockShock * 0.8) * (1 - chamberExit);
    channelMat.opacity = 0.28 + watt.normalizedEnergy * 0.52;

    const coreScale = 0.84 + watt.normalizedEnergy * 0.28 + watt.unlockShock * 0.18;
    coreCube.scale.setScalar(coreScale);

    if (watt.unlockShock > 0.02) {
      wakeRing.visible = true;
      const expand = 1 + (1 - watt.unlockShock) * 2.1;
      wakeRing.scale.setScalar(expand);
      wakeRing.rotation.z = elapsed * 1.4;
      wakeRingMat.color.copy(_colorA);
      wakeRingMat.opacity = watt.unlockShock * 0.78 * (1 - chamberExit);
    } else {
      wakeRing.visible = false;
    }

    if (!reducedMotion) {
      const clampedDt = Math.min(0.05, Math.max(0.001, dt));
      // Subtle floating motion
      const floatY = Math.sin(elapsed * 1.75 + 0.8) * 0.055;
      coreGroup.position.set(0, floatY, 0);

      // Gentle breathing separation between upper and lower textured platforms
      const platBreath = Math.sin(elapsed * 2.0) * (0.018 + watt.normalizedEnergy * 0.015);
      topPlatform.position.y = 0.44 + platBreath;
      bottomPlatform.position.y = -0.44 - platBreath;

      coreGroup.rotation.y = THREE.MathUtils.lerp(
        coreGroup.rotation.y,
        pointerNdc.x * 0.28 - 0.22,
        1 - Math.exp(-clampedDt * 5.5),
      );
      coreCube.rotation.y += clampedDt * (0.45 + watt.reactorSpinRate * 0.65);
      coreCube.rotation.x = Math.sin(elapsed * 1.1) * 0.18;

      // Subtle vertical energy motes moving strictly inside the 4 corner vertical channels
      moteMat.color.copy(_colorA).lerp(_colorB.set(currentSecondary), 0.25);
      moteMat.opacity = (0.35 + watt.normalizedEnergy * 0.55) * (1 - chamberExit);
      for (let i = 0; i < CHANNEL_MOTE_COUNT; i++) {
        const [cx, cz] = channelOffsets[i % 4];
        const dir = watt.negativeDistortion > 0.6 ? -1 : 1;
        const t = ((elapsed * (0.55 + watt.normalizedEnergy * 0.85) * dir + i / CHANNEL_MOTE_COUNT) % 1 + 1) % 1;
        const y = -0.34 + t * 0.68;
        _dummy.position.set(cx, y, cz);
        _dummy.scale.setScalar(0.65 + watt.normalizedEnergy * 0.45);
        _dummy.rotation.set(0, elapsed * 1.2 + i, 0);
        _dummy.updateMatrix();
        channelMotes.setMatrixAt(i, _dummy.matrix);
      }
      channelMotes.instanceMatrix.needsUpdate = true;
    } else {
      coreGroup.position.set(0, 0, 0);
      topPlatform.position.y = 0.44;
      bottomPlatform.position.y = -0.44;
      coreCube.rotation.set(0.3, Math.PI / 4, 0);
      channelMotes.visible = false;
    }
  };

  return {
    group,
    hitProxy,
    coreGroup,
    polarityLight,
    setWattLevel,
    setCorruptionKind,
    update,
    dispose: () => {
      disposed = true;
      for (const g of ownedGeometries) g.dispose();
      for (const m of ownedMaterials) m.dispose();
    },
  };
}
