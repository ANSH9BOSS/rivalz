import * as THREE from 'three';
import type { CorruptionChoreographyKind } from '../../data/corruptionRegistry';
import { loadPixelExtrudedGeometry } from '../minecraft/PixelArtExtruder';
import type { WattDampedRuntime } from './WattTransformationEngine';

export const CORRUPTION_PEDESTAL_TOP_Y = -0.82;

export interface InteractivePropEntry {
  object: THREE.Object3D;
  basePosition: THREE.Vector3;
  baseRotation: THREE.Euler;
  baseScale: THREE.Vector3;
  phase: number;
  hoverAmount: number;
  clickRecoil: number;
  floating: boolean;
  kind:
    | 'card'
    | 'monolith'
    | 'pillar'
    | 'pearl'
    | 'wind_charge'
    | 'heart'
    | 'bastion'
    | 'coral'
    | 'trident'
    | 'shard';
}

export interface CorruptionEnvironmentInstance {
  kind: CorruptionChoreographyKind;
  group: THREE.Group;
  interactiveProps: InteractivePropEntry[];
  shaderMaterials: THREE.ShaderMaterial[];
  update: (opts: {
    elapsed: number;
    dt: number;
    pointerNdc: { x: number; y: number };
    pointerVelocity: { x: number; y: number };
    watt: WattDampedRuntime;
    hoveredObject: THREE.Object3D | null;
    transitionAlpha: number;
    transitionKind: 'enter' | 'exit' | 'idle';
    demoSuppression?: number;
    chamberExit: number;
    reducedMotion: boolean;
  }) => void;
  triggerPropReaction: (obj: THREE.Object3D) => void;
  dispose: () => void;
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

function createPixelPlayingCardTexture(variant: 0 | 1 | 2 | 3): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 24;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  ctx.fillStyle = '#0F0D14';
  ctx.fillRect(0, 0, 24, 32);
  ctx.fillStyle = variant === 3 ? '#1A1125' : '#F4F1EA';
  ctx.fillRect(2, 2, 20, 28);

  ctx.fillStyle =
    variant === 0 ? '#E11D48' : variant === 1 ? '#9333EA' : variant === 2 ? '#DC2626' : '#EAB308';
  ctx.fillRect(3, 3, 18, 1);
  ctx.fillRect(3, 28, 18, 1);

  if (variant === 0 || variant === 2) {
    const emblem = ['  X  ', ' XXX ', 'XXXXX', 'XXXXX', ' XXX ', '  X  '];
    ctx.fillStyle = '#E11D48';
    emblem.forEach((row, ry) => {
      for (let rx = 0; rx < row.length; rx++) {
        if (row[rx] === 'X') ctx.fillRect(9 + rx, 13 + ry, 1, 1);
      }
    });
  } else if (variant === 1) {
    ctx.fillStyle = '#7E22CE';
    for (let i = 0; i < 6; i++) {
      ctx.fillRect(9 + i, 13 + i, 1, 1);
      ctx.fillRect(14 - i, 13 + i, 1, 1);
    }
  } else {
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(7, 17, 10, 2);
    ctx.fillRect(7, 14, 2, 3);
    ctx.fillRect(11, 13, 2, 4);
    ctx.fillRect(15, 14, 2, 3);
    ctx.fillStyle = '#FF3647';
    ctx.fillRect(11, 15, 2, 1);
  }

  ctx.fillRect(4, 5, 2, 2);
  ctx.fillRect(18, 25, 2, 2);

  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createCorruptionEnvironment(
  kind: CorruptionChoreographyKind,
): CorruptionEnvironmentInstance {
  const group = new THREE.Group();
  group.name = `env-${kind}`;

  const interactiveProps: InteractivePropEntry[] = [];
  const shaderMaterials: THREE.ShaderMaterial[] = [];
  const ownedGeometries: THREE.BufferGeometry[] = [];
  const ownedMaterials: THREE.Material[] = [];
  const ownedTextures: THREE.Texture[] = [];

  let alive = true;
  const isAlive = () => alive;

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMaterials.push(m);
    return m;
  };

  const registerProp = (
    obj: THREE.Object3D,
    propKind: InteractivePropEntry['kind'],
    phase: number,
    floating = true,
  ): InteractivePropEntry => {
    obj.traverse((child) => {
      child.userData = {
        ...child.userData,
        interactiveRole: 'env-prop',
        propOwner: obj,
      };
    });
    const entry: InteractivePropEntry = {
      object: obj,
      basePosition: obj.position.clone(),
      baseRotation: obj.rotation.clone(),
      baseScale: obj.scale.clone(),
      phase,
      hoverAmount: 0,
      clickRecoil: 0,
      floating,
      kind: propKind,
    };
    interactiveProps.push(entry);
    return entry;
  };

  let instancedVoxels: THREE.InstancedMesh | null = null;
  let voxelCount = 0;
  let voxelSeeds: Float32Array = new Float32Array(0);
  let customUpdater:
    | ((
        elapsed: number,
        dt: number,
        watt: WattDampedRuntime,
        reducedMotion: boolean,
        pVel: { x: number; y: number },
      ) => void)
    | null = null;

  // =========================================================================
  // Pure Black Minimalist Stage — Zero 3D Minecraft block environment behind models
  // =========================================================================
  if (kind === 'clown') {
    const cardGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.6, 0.028));
    const cardCoords: Array<[number, number, number, number, number]> = [
      [-1.38, 0.72, 0.28, 0.22, 0.16],
      [1.34, 0.8, 0.22, -0.24, -0.14],
      [-1.68, -0.15, -0.2, 0.34, 0.22],
      [1.62, -0.1, -0.18, -0.32, -0.18],
    ];
    cardCoords.forEach(([x, y, z, ry, rz], i) => {
      const tex = createPixelPlayingCardTexture((i % 4) as 0 | 1 | 2 | 3);
      ownedTextures.push(tex);
      const cardMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.34,
          metalness: 0.12,
          emissive: new THREE.Color(i % 2 === 0 ? '#FF3647' : '#C718FF'),
          emissiveIntensity: 0.16,
        }),
      );
      const card = new THREE.Mesh(cardGeo, cardMat);
      card.position.set(x, y, z);
      card.rotation.set(0.06, ry, rz);
      group.add(card);
      registerProp(card, 'card', i * 1.15, true);
    });
  } else if (kind === 'ender') {
    void loadPixelExtrudedGeometry('/assets/minecraft/textures/item/ender_pearl.png', 0.52)
      .then((pearlRes) => {
        if (!isAlive()) return;
        const pearlMat = trackMat(
          new THREE.MeshStandardMaterial({
            map: pearlRes.texture,
            emissiveMap: pearlRes.emissiveTexture,
            emissive: new THREE.Color('#2DD4BF'),
            emissiveIntensity: 0.55,
            vertexColors: true,
            roughness: 0.28,
            metalness: 0.22,
          }),
        );
        const pearlPositions: Array<[number, number, number]> = [
          [-1.34, 0.45, 0.28],
          [1.32, 0.62, 0.18],
          [-1.12, -0.58, 0.4],
        ];
        pearlPositions.forEach(([x, y, z], idx) => {
          const pMesh = new THREE.Mesh(pearlRes.geometry, pearlMat);
          pMesh.position.set(x, y, z);
          group.add(pMesh);
          registerProp(pMesh, 'pearl', idx * 1.6, true);
        });
      })
      .catch(() => {});

    voxelCount = 22;
    const vGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.08, 0.08));
    const vMat = trackMat(new THREE.MeshBasicMaterial({ color: '#FFFFFF' }));
    instancedVoxels = new THREE.InstancedMesh(vGeo, vMat, voxelCount);
    instancedVoxels.frustumCulled = false;
    voxelSeeds = new Float32Array(voxelCount * 3);
    for (let i = 0; i < voxelCount; i++) {
      voxelSeeds[i * 3] = (Math.random() - 0.5) * 4.4;
      voxelSeeds[i * 3 + 1] = (Math.random() - 0.5) * 2.4;
      voxelSeeds[i * 3 + 2] = -0.3 - Math.random() * 1.5;
      _color.set(i % 2 === 0 ? '#A855F7' : '#2DD4BF');
      instancedVoxels.setColorAt(i, _color);
    }
    group.add(instancedVoxels);

    customUpdater = (elapsed, _dt, watt, reducedMotion) => {
      if (!instancedVoxels || reducedMotion) return;
      for (let i = 0; i < voxelCount; i++) {
        const stepBucket = Math.floor(elapsed * (0.65 + watt.normalizedEnergy * 0.85) + i * 0.37);
        const hopX = Math.sin(stepBucket * 12.9898 + i) * 2.2;
        const hopY = Math.cos(stepBucket * 78.233 + i * 2) * 1.3;
        const hopZ = -0.35 - (Math.sin(stepBucket * 43.12 + i) * 0.5 + 0.5) * 1.4;
        const safeX = Math.abs(hopX) < 1.05 ? (hopX >= 0 ? 1.15 : -1.15) : hopX;
        const blink = Math.abs(Math.sin(elapsed * 2.6 + i * 0.8));
        _dummy.position.set(safeX, hopY, hopZ);
        _dummy.scale.setScalar((0.6 + watt.environmentEnergy * 0.6) * blink);
        _dummy.rotation.set(elapsed + i, elapsed * 0.6, 0);
        _dummy.updateMatrix();
        instancedVoxels.setMatrixAt(i, _dummy.matrix);
      }
      instancedVoxels.instanceMatrix.needsUpdate = true;
    };
  } else if (kind === 'breeze') {
    void loadPixelExtrudedGeometry('/assets/minecraft/textures/item/wind_charge.png', 0.46)
      .then((wcRes) => {
        if (!isAlive()) return;
        const wcMat = trackMat(
          new THREE.MeshStandardMaterial({
            map: wcRes.texture,
            emissiveMap: wcRes.emissiveTexture,
            emissive: new THREE.Color('#5EEAD4'),
            emissiveIntensity: 0.65,
            vertexColors: true,
            roughness: 0.28,
          }),
        );
        const wcPos: Array<[number, number, number]> = [
          [-1.4, 0.52, 0.22],
          [1.42, -0.22, 0.28],
          [-1.18, -0.7, -0.25],
        ];
        wcPos.forEach(([x, y, z], idx) => {
          const m = new THREE.Mesh(wcRes.geometry, wcMat);
          m.position.set(x, y, z);
          group.add(m);
          registerProp(m, 'wind_charge', idx * 1.4, true);
        });
      })
      .catch(() => {});

    voxelCount = 24;
    const wGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.036, 0.036));
    const wMat = trackMat(new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.72 }));
    instancedVoxels = new THREE.InstancedMesh(wGeo, wMat, voxelCount);
    instancedVoxels.frustumCulled = false;
    voxelSeeds = new Float32Array(voxelCount * 3);
    for (let i = 0; i < voxelCount; i++) {
      voxelSeeds[i * 3] = (Math.random() - 0.5) * 5.6;
      voxelSeeds[i * 3 + 1] = -0.8 + Math.random() * 2.5;
      voxelSeeds[i * 3 + 2] = -0.35 - Math.random() * 1.4;
      _color.set(i % 2 === 0 ? '#99F6E4' : '#E2E8F0');
      instancedVoxels.setColorAt(i, _color);
    }
    group.add(instancedVoxels);

    customUpdater = (elapsed, _dt, watt, reducedMotion, pVel) => {
      if (!instancedVoxels || reducedMotion) return;
      const windSpeed = 1.5 + watt.normalizedEnergy * 2.2 + Math.min(2.0, Math.hypot(pVel.x, pVel.y) * 0.7);
      for (let i = 0; i < voxelCount; i++) {
        const bx = voxelSeeds[i * 3];
        const by = voxelSeeds[i * 3 + 1];
        const bz = voxelSeeds[i * 3 + 2];
        const span = 6.8;
        const x = (((bx + elapsed * windSpeed) % span) + span) % span - span * 0.5;
        const y = by + Math.sin(elapsed * 2.3 + i) * 0.12;
        _dummy.position.set(x, y, bz);
        _dummy.scale.set(0.75 + watt.normalizedEnergy * 0.65, 1, 1);
        _dummy.rotation.set(0, 0, 0.08);
        _dummy.updateMatrix();
        instancedVoxels.setMatrixAt(i, _dummy.matrix);
      }
      instancedVoxels.instanceMatrix.needsUpdate = true;
    };
  } else if (kind === 'fire') {
    voxelCount = 30;
    const eGeo = trackGeo(new THREE.BoxGeometry(0.068, 0.068, 0.068));
    const eMat = trackMat(new THREE.MeshBasicMaterial({ color: '#FFFFFF' }));
    instancedVoxels = new THREE.InstancedMesh(eGeo, eMat, voxelCount);
    instancedVoxels.frustumCulled = false;
    voxelSeeds = new Float32Array(voxelCount * 3);
    for (let i = 0; i < voxelCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      voxelSeeds[i * 3] = side * (0.95 + Math.random() * 1.7);
      voxelSeeds[i * 3 + 1] = -1.2 + Math.random() * 2.8;
      voxelSeeds[i * 3 + 2] = -0.25 - Math.random() * 1.45;
      _color.set(i % 3 === 0 ? '#FDBA74' : i % 2 === 0 ? '#FF6B1A' : '#EF4444');
      instancedVoxels.setColorAt(i, _color);
    }
    group.add(instancedVoxels);

    customUpdater = (elapsed, _dt, watt, reducedMotion) => {
      if (!instancedVoxels || reducedMotion) return;
      const riseSpeed = 0.65 + watt.normalizedEnergy * 1.15;
      for (let i = 0; i < voxelCount; i++) {
        const bx = voxelSeeds[i * 3];
        const by = voxelSeeds[i * 3 + 1];
        const bz = voxelSeeds[i * 3 + 2];
        const span = 3.2;
        const y = (((by + elapsed * riseSpeed) % span) + span) % span - 1.35;
        const swayX = bx + Math.sin(elapsed * 2.2 + i) * 0.12;
        const fade = Math.max(0.15, 1 - (y + 1.35) / span);
        _dummy.position.set(swayX, y, bz);
        _dummy.scale.setScalar((0.72 + watt.normalizedEnergy * 0.6) * fade);
        _dummy.rotation.set(elapsed + i, elapsed * 0.7, 0);
        _dummy.updateMatrix();
        instancedVoxels.setMatrixAt(i, _dummy.matrix);
      }
      instancedVoxels.instanceMatrix.needsUpdate = true;
    };
  } else if (kind === 'velocity') {
    voxelCount = 26;
    const kGeo = trackGeo(new THREE.BoxGeometry(0.038, 0.038, 0.3));
    const kMat = trackMat(new THREE.MeshBasicMaterial({ color: '#FFFFFF' }));
    instancedVoxels = new THREE.InstancedMesh(kGeo, kMat, voxelCount);
    instancedVoxels.frustumCulled = false;
    voxelSeeds = new Float32Array(voxelCount * 3);
    for (let i = 0; i < voxelCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      voxelSeeds[i * 3] = side * (1.05 + Math.random() * 1.75);
      voxelSeeds[i * 3 + 1] = -0.7 + Math.random() * 2.2;
      voxelSeeds[i * 3 + 2] = -2.8 + Math.random() * 3.8;
      _color.set(i % 3 === 0 ? '#A5F3FC' : i % 2 === 0 ? '#22D3EE' : '#38BDF8');
      instancedVoxels.setColorAt(i, _color);
    }
    group.add(instancedVoxels);

    customUpdater = (elapsed, _dt, watt, reducedMotion, pVel) => {
      if (!instancedVoxels || reducedMotion) return;
      const velBoost = Math.min(3.5, Math.hypot(pVel.x, pVel.y) * 1.2);
      const speed = 2.4 + watt.normalizedEnergy * 3.1 + velBoost;
      for (let i = 0; i < voxelCount; i++) {
        const bx = voxelSeeds[i * 3];
        const by = voxelSeeds[i * 3 + 1];
        const bz = voxelSeeds[i * 3 + 2];
        const span = 4.6;
        const z = (((bz + elapsed * speed) % span) + span) % span - 3.3;
        _dummy.position.set(bx, by, z);
        _dummy.scale.set(1, 1, 0.7 + watt.normalizedEnergy * 0.95 + velBoost * 0.22);
        _dummy.rotation.set(0, 0, 0);
        _dummy.updateMatrix();
        instancedVoxels.setMatrixAt(i, _dummy.matrix);
      }
      instancedVoxels.instanceMatrix.needsUpdate = true;
    };
  } else if (kind === 'health') {
    void Promise.all([
      loadPixelExtrudedGeometry('/assets/minecraft/textures/gui/sprites/hud/heart/full.png', 0.48),
      loadPixelExtrudedGeometry('/assets/minecraft/textures/gui/sprites/hud/heart/container.png', 0.44),
    ])
      .then(([fullHeart, emptyHeart]) => {
        if (!isAlive()) return;
        const fullMat = trackMat(
          new THREE.MeshStandardMaterial({
            map: fullHeart.texture,
            emissiveMap: fullHeart.emissiveTexture,
            emissive: new THREE.Color('#F43F5E'),
            emissiveIntensity: 0.52,
            vertexColors: true,
            roughness: 0.25,
          }),
        );
        const containerMat = trackMat(
          new THREE.MeshStandardMaterial({
            map: emptyHeart.texture,
            vertexColors: true,
            roughness: 0.48,
          }),
        );

        const heartCoords: Array<[number, number, number, boolean]> = [
          [-1.34, 0.62, 0.22, true],
          [1.34, 0.62, 0.22, true],
          [-1.18, -0.45, 0.3, false],
          [1.18, -0.45, 0.3, true],
        ];
        heartCoords.forEach(([x, y, z, full], idx) => {
          const hMesh = new THREE.Mesh(
            full ? fullHeart.geometry : emptyHeart.geometry,
            full ? fullMat : containerMat,
          );
          hMesh.position.set(x, y, z);
          group.add(hMesh);
          registerProp(hMesh, 'heart', idx * 0.9, true);
        });
      })
      .catch(() => {});

    customUpdater = (elapsed, _dt, watt, reducedMotion) => {
      const bpmFreq = 1.0 + watt.normalizedEnergy * 0.55;
      const phase = ((elapsed * bpmFreq) % 1 + 1) % 1;
      const pulse =
        Math.exp(-Math.pow((phase - 0.14) * 16, 2)) +
        0.65 * Math.exp(-Math.pow((phase - 0.32) * 18, 2));

      if (!reducedMotion) {
        for (const p of interactiveProps) {
          if (p.kind === 'heart') {
            p.object.scale.setScalar(1 + pulse * (0.12 + watt.normalizedEnergy * 0.08));
          }
        }
      }
    };
  } else if (kind === 'ocean') {
    void loadPixelExtrudedGeometry('/assets/minecraft/textures/item/trident.png', 1.65)
      .then((tridentRes) => {
        if (!isAlive()) return;
        const tridentMat = trackMat(
          new THREE.MeshStandardMaterial({
            map: tridentRes.texture,
            emissiveMap: tridentRes.emissiveTexture,
            emissive: new THREE.Color('#38BDF8'),
            emissiveIntensity: 0.45,
            vertexColors: true,
            roughness: 0.28,
            metalness: 0.42,
          }),
        );
        const tridentMesh = new THREE.Mesh(tridentRes.geometry, tridentMat);
        tridentMesh.position.set(-1.38, 0.22, -0.35);
        tridentMesh.rotation.set(0.05, 0.24, -0.2);
        group.add(tridentMesh);
        registerProp(tridentMesh, 'trident', 0.4, true);
      })
      .catch(() => {});

    voxelCount = 24;
    const bGeo = trackGeo(new THREE.BoxGeometry(0.062, 0.062, 0.062));
    const bMat = trackMat(new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.72 }));
    instancedVoxels = new THREE.InstancedMesh(bGeo, bMat, voxelCount);
    instancedVoxels.frustumCulled = false;
    voxelSeeds = new Float32Array(voxelCount * 3);
    for (let i = 0; i < voxelCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      voxelSeeds[i * 3] = side * (1.0 + Math.random() * 1.75);
      voxelSeeds[i * 3 + 1] = -1.35 + Math.random() * 2.8;
      voxelSeeds[i * 3 + 2] = -0.2 - Math.random() * 1.5;
      _color.set(i % 2 === 0 ? '#7DD3FC' : '#BAE6FD');
      instancedVoxels.setColorAt(i, _color);
    }
    group.add(instancedVoxels);

    customUpdater = (elapsed, _dt, watt, reducedMotion) => {
      if (!instancedVoxels || reducedMotion) return;
      const bubbleSpeed = 0.45 + watt.normalizedEnergy * 0.65;
      for (let i = 0; i < voxelCount; i++) {
        const bx = voxelSeeds[i * 3];
        const by = voxelSeeds[i * 3 + 1];
        const bz = voxelSeeds[i * 3 + 2];
        const span = 3.2;
        const y = (((by + elapsed * bubbleSpeed) % span) + span) % span - 1.4;
        const wobbleX = bx + Math.sin(elapsed * 2.1 + i) * 0.09;
        _dummy.position.set(wobbleX, y, bz);
        _dummy.scale.setScalar(0.75 + Math.sin(elapsed * 3 + i) * 0.22);
        _dummy.rotation.set(0, elapsed * 0.5, 0);
        _dummy.updateMatrix();
        instancedVoxels.setMatrixAt(i, _dummy.matrix);
      }
      instancedVoxels.instanceMatrix.needsUpdate = true;
    };
  }

  const update: CorruptionEnvironmentInstance['update'] = ({
    elapsed,
    dt,
    pointerNdc,
    pointerVelocity,
    watt,
    hoveredObject,
    transitionAlpha,
    transitionKind,
    demoSuppression = 0,
    chamberExit,
    reducedMotion,
  }) => {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    const demoAlpha = Math.max(0, 1 - demoSuppression);
    const visFactor = Math.max(0.001, transitionAlpha * (1 - chamberExit * 1.1) * demoAlpha);
    const shaderAlpha = Math.max(0, transitionAlpha * (1 - chamberExit * 1.15) * (1 - demoSuppression * 0.45));

    for (const sMat of shaderMaterials) {
      sMat.uniforms.uTime.value = elapsed;
      sMat.uniforms.uIntensity.value = watt.environmentEnergy;
      sMat.uniforms.uOpacity.value = shaderAlpha;
      sMat.uniforms.uPointer.value.set(pointerNdc.x, pointerNdc.y);
    }

    const decay = Math.exp(-safeDt * 7.5);
    for (const prop of interactiveProps) {
      const isHovered =
        hoveredObject !== null &&
        (hoveredObject === prop.object || hoveredObject.userData?.propOwner === prop.object);

      prop.hoverAmount = THREE.MathUtils.lerp(
        prop.hoverAmount,
        isHovered ? 1 : 0,
        1 - Math.exp(-safeDt * 11),
      );
      prop.clickRecoil *= decay;

      const hoverBoost = prop.hoverAmount * 0.12 + prop.clickRecoil * 0.2;

      if (reducedMotion || !prop.floating) {
        prop.object.position.set(
          prop.basePosition.x,
          prop.basePosition.y + hoverBoost * 0.12,
          prop.basePosition.z,
        );
        prop.object.rotation.copy(prop.baseRotation);
        prop.object.scale.copy(prop.baseScale).multiplyScalar(visFactor);
        continue;
      }

      let floatY = Math.sin(elapsed * 1.3 + prop.phase) * 0.065;
      let floatX = 0;
      let rotBoostY = prop.hoverAmount * 0.28 + prop.clickRecoil * 0.45;
      let rotBoostX = 0;

      if (prop.kind === 'card') {
        floatY = Math.sin(elapsed * (1.6 + watt.normalizedEnergy * 1.2) + prop.phase) * 0.095;
        floatX = Math.cos(elapsed * 1.1 + prop.phase) * 0.035;
        rotBoostY += Math.sin(elapsed * 0.85 + prop.phase) * 0.2 + pointerNdc.x * 0.15;
        rotBoostX = pointerNdc.y * 0.12;
      } else if (prop.kind === 'wind_charge' || prop.kind === 'pearl') {
        floatY = Math.sin(elapsed * 2.0 + prop.phase) * 0.1;
        rotBoostY += elapsed * 0.42;
      } else if (prop.kind === 'trident') {
        floatY = Math.sin(elapsed * 1.2) * 0.055;
        rotBoostY += Math.sin(elapsed * 0.65) * 0.07 + pointerNdc.x * 0.1;
      }

      const scatterRatio =
        (transitionKind === 'idle' ? 0 : 1 - transitionAlpha) + chamberExit * 1.1;
      const dirX = prop.basePosition.x >= 0 ? 1 : -1;
      const scatterX = dirX * scatterRatio * 1.9;
      const scatterY = scatterRatio * 0.6;

      prop.object.position.set(
        prop.basePosition.x + floatX + scatterX + pointerNdc.x * 0.06,
        prop.basePosition.y + floatY + hoverBoost * 0.35 + scatterY - pointerNdc.y * 0.04,
        prop.basePosition.z + hoverBoost * 0.5,
      );
      prop.object.rotation.set(
        prop.baseRotation.x + rotBoostX,
        prop.baseRotation.y + rotBoostY,
        prop.baseRotation.z,
      );

      if (prop.kind !== 'heart') {
        prop.object.scale
          .copy(prop.baseScale)
          .multiplyScalar((1 + prop.hoverAmount * 0.08) * visFactor);
      } else {
        prop.object.visible = visFactor > 0.04;
      }
    }

    if (customUpdater) {
      customUpdater(elapsed, safeDt, watt, reducedMotion, pointerVelocity);
    }

    if (instancedVoxels) {
      instancedVoxels.visible = visFactor > 0.04;
    }
  };

  return {
    kind,
    group,
    interactiveProps,
    shaderMaterials,
    update,
    triggerPropReaction: (obj) => {
      const target = interactiveProps.find(
        (p) => p.object === obj || obj.userData?.propOwner === p.object,
      );
      if (target) {
        target.clickRecoil = 1.0;
      }
    },
    dispose: () => {
      alive = false;
      for (const g of ownedGeometries) g.dispose();
      for (const m of ownedMaterials) m.dispose();
      for (const t of ownedTextures) t.dispose();
    },
  };
}
