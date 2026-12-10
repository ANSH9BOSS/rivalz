import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import {
  WEAPONS_RELICS,
  type WeaponsSmpEntry,
} from '../../data/weaponsSmpRegistry';
import {
  weaponsModelCache,
  type WeaponInstanceHandle,
} from '../../engine/minecraft/WeaponsModelCache';
import {
  type WeaponsAbilityEngine,
} from '../../engine/abilities/WeaponsAbilityEngine';
import { StudioEnvironment } from '../../engine/rendering/StudioEnvironment';
import { ThreeRealmsPostProcessing } from '../../engine/rendering/ThreeRealmsPostProcessing';
import { WebGLErrorBoundary } from '../../engine/rendering/WebGLCanvasHost';
import { usePerformance } from '../../engine/performance/PerformanceContext';
import {
  createArticulatedMinecraftRig,
  type ArticulatedMinecraftRig,
  type PlayerRigVariant,
} from './MinecraftPlayerRig';
import { createWeaponsBlockTextures } from './weaponsTerrainTextures';

export type WeaponsStageStateId =
  | 'arrival'
  | 'archive'
  | 'inspection'
  | 'ability'
  | 'progression'
  | 'relic';

export interface WeaponsStage3DProps {
  stageState: WeaponsStageStateId;
  activeWeapon: WeaponsSmpEntry;
  filteredWeapons: WeaponsSmpEntry[];
  filteredActiveIndex: number;
  arrivalProgress: number; // 0 (deep arrival) -> 1 (archive emerged)
  pointerNdc: { x: number; y: number };
  engine: WeaponsAbilityEngine;
  skinVariant: PlayerRigVariant;
  inspectResetNonce: number;
  inspectZoomDelta: number; // increments trigger smooth zoom step
  onSelectWeaponFromArchive?: (weaponId: string) => void;
}

// Pre-allocated scratch math objects (zero allocations inside useFrame)
const SCRATCH_VEC3_A = new THREE.Vector3();
const SCRATCH_VEC3_B = new THREE.Vector3();
const SCRATCH_COLOR_A = new THREE.Color();
const SCRATCH_OBJ = new THREE.Object3D();

const MAX_PARTICLES = 750;
const MAX_DEBRIS = 90;
const MAX_SIM_BLOCKS = 32;

/** Individual virtualized archive pedestal holding one lazily-loaded GLB weapon */
const ArchiveSlotModel: React.FC<{
  weapon: WeaponsSmpEntry;
  relOffset: number; // -3..+3 relative to active index
  isCenter: boolean;
  onSelect: (id: string) => void;
}> = ({ weapon, relOffset, isCenter, onSelect }) => {
  const groupRef = useRef<THREE.Group>(null);
  const modelHolderRef = useRef<THREE.Group>(null);
  const handleRef = useRef<WeaponInstanceHandle | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoaded(false);

    void weaponsModelCache.createInstance(weapon).then((handle) => {
      if (!alive) {
        handle?.dispose();
        return;
      }
      if (handleRef.current) {
        handleRef.current.dispose();
      }
      handleRef.current = handle;
      if (modelHolderRef.current) {
        modelHolderRef.current.clear();
        if (handle) {
          modelHolderRef.current.add(handle.group);
          setLoaded(true);
        }
      }
    });

    return () => {
      alive = false;
      if (modelHolderRef.current) {
        modelHolderRef.current.clear();
      }
      if (handleRef.current) {
        handleRef.current.dispose();
        handleRef.current = null;
      }
    };
  }, [weapon]);

  useFrame(({ clock }) => {
    const g = groupRef.current;
    if (!g) return;

    const absOff = Math.abs(relOffset);
    // Curved spatial arc geometry: center pops slightly closer, outer slots curve cleanly back
    const arcStepAngle = relOffset * 0.34;
    const radius = 6.2;
    const targetX = Math.sin(arcStepAngle) * radius;
    const targetZ = (Math.cos(arcStepAngle) - 1) * 4.4 - absOff * 0.45;
    const targetY =
      (isCenter ? 0.25 : 0.1 - absOff * 0.06) +
      Math.sin(clock.elapsedTime * 1.4 + weapon.index * 0.7) * (isCenter ? 0.055 : 0.025);
    const targetScale = isCenter ? 1.18 : Math.max(0.56, 0.88 - absOff * 0.14);

    g.position.x = THREE.MathUtils.lerp(g.position.x, targetX, 0.12);
    g.position.y = THREE.MathUtils.lerp(g.position.y, targetY, 0.12);
    g.position.z = THREE.MathUtils.lerp(g.position.z, targetZ, 0.12);

    const nextS = THREE.MathUtils.lerp(g.scale.x, targetScale, 0.12);
    g.scale.setScalar(nextS);

    if (modelHolderRef.current) {
      const ori = weapon.orientation;
      const idleRot = isCenter
        ? Math.sin(clock.elapsedTime * 0.75) * 0.18
        : -arcStepAngle * 0.35;
      modelHolderRef.current.rotation.set(
        ori.archivePitchRad,
        ori.archiveYawRad + idleRot,
        ori.archiveRollRad,
      );
    }

    if (handleRef.current) {
      const simTick = Math.floor(clock.elapsedTime * 20);
      handleRef.current.updateAnimation(
        clock.elapsedTime,
        simTick,
        weapon.visualFx.primaryHex,
      );
    }
  });

  return (
    <group
      ref={groupRef}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(weapon.id);
      }}
    >
      <group ref={modelHolderRef} />
      {!loaded && (
        <mesh>
          <boxGeometry args={[0.28, 1.1, 0.14]} />
          <meshStandardMaterial
            color="#1E1B24"
            roughness={0.6}
            metalness={0.3}
            wireframe
          />
        </mesh>
      )}
      {/* Subtle plinth disc beneath each weapon */}
      <mesh position={[0, -1.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.42, 0.45, 32]} />
        <meshBasicMaterial
          color={isCenter ? weapon.visualFx.primaryHex : '#2D2936'}
          transparent
          opacity={isCenter ? 0.65 : 0.24}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
};

/** Inspection & Relic single centerpiece GLB viewer */
const CenterpieceWeaponModel: React.FC<{
  weapon: WeaponsSmpEntry;
  mode: 'inspection' | 'relic';
}> = ({ weapon, mode }) => {
  const rootRef = useRef<THREE.Group>(null);
  const holderRef = useRef<THREE.Group>(null);
  const handleRef = useRef<WeaponInstanceHandle | null>(null);

  useEffect(() => {
    let alive = true;
    void weaponsModelCache.createInstance(weapon).then((handle) => {
      if (!alive) {
        handle?.dispose();
        return;
      }
      if (handleRef.current) handleRef.current.dispose();
      handleRef.current = handle;
      if (holderRef.current) {
        holderRef.current.clear();
        if (handle) {
          holderRef.current.add(handle.group);
        }
      }
    });

    return () => {
      alive = false;
      if (holderRef.current) holderRef.current.clear();
      if (handleRef.current) {
        handleRef.current.dispose();
        handleRef.current = null;
      }
    };
  }, [weapon]);

  useFrame(({ clock }) => {
    if (!rootRef.current || !holderRef.current) return;
    const ori = weapon.orientation;
    const scaleNorm = ori.inspectTargetHeight / 1.65;
    rootRef.current.scale.setScalar(scaleNorm);
    rootRef.current.position.y =
      ori.inspectOffsetY +
      (mode === 'relic' ? 0.34 : 0.14) +
      Math.sin(clock.elapsedTime * 1.45) * 0.045;

    const slowTurn = mode === 'relic' ? clock.elapsedTime * 0.28 : Math.sin(clock.elapsedTime * 0.45) * 0.14;
    holderRef.current.rotation.set(
      ori.archivePitchRad,
      ori.archiveYawRad + slowTurn,
      ori.archiveRollRad,
    );

    if (handleRef.current) {
      const simTick = Math.floor(clock.elapsedTime * 20);
      handleRef.current.updateAnimation(
        clock.elapsedTime,
        simTick,
        weapon.visualFx.primaryHex,
      );
    }
  });

  return (
    <group>
      <group ref={rootRef}>
        <group ref={holderRef} />
      </group>

      {/* Architectural basalt & weapon-accent plinth */}
      <mesh position={[0, -1.06, 0]} receiveShadow>
        <cylinderGeometry args={[1.15, 1.32, 0.16, 48]} />
        <meshStandardMaterial color="#121118" roughness={0.55} metalness={0.52} />
      </mesh>
      <mesh position={[0, -0.97, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.1, 1.15, 64]} />
        <meshBasicMaterial
          color={weapon.visualFx.primaryHex}
          transparent
          opacity={mode === 'relic' ? 0.72 : 0.44}
          side={THREE.DoubleSide}
        />
      </mesh>
      {mode === 'relic' && (
        <mesh position={[0, -0.96, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.65, 1.68, 64]} />
          <meshBasicMaterial
            color={weapon.visualFx.glowHex}
            transparent
            opacity={0.3}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}
    </group>
  );
};

/** Full 3D Ability & Progression Combat Arena driven by WeaponsAbilityEngine */
const AbilityArenaScene: React.FC<{
  weapon: WeaponsSmpEntry;
  engine: WeaponsAbilityEngine;
  skinVariant: PlayerRigVariant;
}> = ({ weapon, engine, skinVariant }) => {
  const groupRef = useRef<THREE.Group>(null);
  const attackerRigRef = useRef<ArticulatedMinecraftRig | null>(null);
  const equippedHandleRef = useRef<WeaponInstanceHandle | null>(null);
  const targetRigsRef = useRef<
    Array<{
      rig: ArticulatedMinecraftRig;
      cobwebMesh: THREE.Mesh;
      frostMesh: THREE.Mesh;
      omenRing: THREE.Mesh;
    }>
  >([]);

  const particlesMeshRef = useRef<THREE.InstancedMesh>(null);
  const debrisMeshRef = useRef<THREE.InstancedMesh>(null);
  const simBlocksMeshRef = useRef<THREE.InstancedMesh>(null);
  const waveMeshRef = useRef<THREE.Mesh>(null);
  const ringsGroupRef = useRef<THREE.Group>(null);
  const boltsGroupRef = useRef<THREE.Group>(null);
  const tethersGroupRef = useRef<THREE.Group>(null);

  const textures = useMemo(() => createWeaponsBlockTextures(), []);

  useEffect(() => {
    return () => {
      textures.dispose();
    };
  }, [textures]);

  // Build caster & 4 target player rigs once
  useEffect(() => {
    const parent = groupRef.current;
    if (!parent) return;

    const casterRig = createArticulatedMinecraftRig(
      {
        primaryColor: '#191A22',
        trimColor: '#D69E4E',
        eyeColor: '#F5E0A8',
        variant: skinVariant,
      },
      1.0,
    );
    casterRig.root.position.set(-2.4, 0, 0);
    parent.add(casterRig.root);
    attackerRigRef.current = casterRig;

    const cobwebGeo = new THREE.BoxGeometry(1.05, 1.95, 1.05);
    const cobwebMat = new THREE.MeshBasicMaterial({
      map: textures.cobweb,
      transparent: true,
      alphaTest: 0.15,
      side: THREE.DoubleSide,
    });
    const frostGeo = new THREE.BoxGeometry(0.95, 2.02, 0.95);
    const frostMat = new THREE.MeshStandardMaterial({
      map: textures.ice,
      transparent: true,
      opacity: 0.45,
      roughness: 0.15,
      metalness: 0.1,
    });
    const omenGeo = new THREE.RingGeometry(0.45, 0.58, 24);
    const omenMat = new THREE.MeshBasicMaterial({
      color: '#3FD89B',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });

    const createdTargets: Array<{
      rig: ArticulatedMinecraftRig;
      cobwebMesh: THREE.Mesh;
      frostMesh: THREE.Mesh;
      omenRing: THREE.Mesh;
    }> = [];

    for (let i = 0; i < 4; i++) {
      const tRig = createArticulatedMinecraftRig(
        {
          primaryColor: '#252630',
          trimColor: '#767D8F',
          eyeColor: '#C4C8D4',
          variant: 'classic',
        },
        1.0,
      );
      tRig.root.visible = false;
      const cobwebMesh = new THREE.Mesh(cobwebGeo, cobwebMat);
      cobwebMesh.position.y = 0.98;
      cobwebMesh.visible = false;
      tRig.root.add(cobwebMesh);

      const frostMesh = new THREE.Mesh(frostGeo, frostMat);
      frostMesh.position.y = 1.01;
      frostMesh.visible = false;
      tRig.root.add(frostMesh);

      const omenRing = new THREE.Mesh(omenGeo, omenMat);
      omenRing.position.y = 2.35;
      omenRing.rotation.x = Math.PI / 2;
      omenRing.visible = false;
      tRig.root.add(omenRing);

      parent.add(tRig.root);
      createdTargets.push({ rig: tRig, cobwebMesh, frostMesh, omenRing });
    }
    targetRigsRef.current = createdTargets;

    return () => {
      parent.remove(casterRig.root);
      casterRig.dispose();
      attackerRigRef.current = null;

      for (const item of createdTargets) {
        parent.remove(item.rig.root);
        item.rig.dispose();
      }
      targetRigsRef.current = [];
      cobwebGeo.dispose();
      cobwebMat.dispose();
      frostGeo.dispose();
      frostMat.dispose();
      omenGeo.dispose();
      omenMat.dispose();
    };
  }, [textures]);

  useEffect(() => {
    if (attackerRigRef.current) {
      attackerRigRef.current.setSkinVariant(skinVariant);
    }
  }, [skinVariant]);

  // Mount actual active GLB onto player's rightHand, leftHand (shield), or headMount (crown)
  useEffect(() => {
    const rig = attackerRigRef.current;
    if (!rig) return;

    let alive = true;
    void weaponsModelCache.createInstance(weapon).then((handle) => {
      if (!alive || !attackerRigRef.current) {
        handle?.dispose();
        return;
      }

      // Clear previous mount
      rig.rightHandMount.clear();
      rig.leftHandMount.clear();
      rig.headMount.clear();
      if (equippedHandleRef.current) {
        equippedHandleRef.current.dispose();
      }

      equippedHandleRef.current = handle;
      if (!handle) return;

      const ori = weapon.orientation;
      const mountGroup =
        ori.mountSlot === 'leftHand'
          ? rig.leftHandMount
          : ori.mountSlot === 'head'
            ? rig.headMount
            : rig.rightHandMount;

      handle.group.position.set(...ori.inHandPos);
      handle.group.rotation.set(...ori.inHandRot);
      handle.group.scale.setScalar(ori.inHandScale);
      mountGroup.add(handle.group);
    });

    return () => {
      alive = false;
      rig.rightHandMount.clear();
      rig.leftHandMount.clear();
      rig.headMount.clear();
      if (equippedHandleRef.current) {
        equippedHandleRef.current.dispose();
        equippedHandleRef.current = null;
      }
    };
  }, [weapon]);

  // Pre-build reusable ring, bolt, tether pool meshes
  const ringGeos = useMemo(() => new THREE.RingGeometry(0.92, 1.0, 40), []);
  const boxBlockGeo = useMemo(() => new THREE.BoxGeometry(0.88, 0.88, 0.88), []);
  const unitParticleGeo = useMemo(() => new THREE.BoxGeometry(0.11, 0.11, 0.11), []);
  const unitDebrisGeo = useMemo(() => new THREE.BoxGeometry(0.85, 0.85, 0.85), []);

  useEffect(() => {
    return () => {
      ringGeos.dispose();
      boxBlockGeo.dispose();
      unitParticleGeo.dispose();
      unitDebrisGeo.dispose();
    };
  }, [ringGeos, boxBlockGeo, unitParticleGeo, unitDebrisGeo]);

  // Advance deterministic 20 TPS engine and update all 3D rigs + instanced VFX at 60fps
  useFrame(({ clock }, delta) => {
    const alpha = engine.advanceFrame(delta);
    const caster = engine.caster;

    // 1. Update equipped GLB animated layers
    if (equippedHandleRef.current) {
      equippedHandleRef.current.updateAnimation(
        clock.elapsedTime,
        engine.tick,
        weapon.visualFx.primaryHex,
      );
    }

    // 2. Caster rig interpolation & pose
    const cRig = attackerRigRef.current;
    if (cRig) {
      const cx = THREE.MathUtils.lerp(caster.prevX, caster.x, alpha);
      const cy = THREE.MathUtils.lerp(caster.prevY, caster.y, alpha);
      const cz = THREE.MathUtils.lerp(caster.prevZ, caster.z, alpha);
      cRig.root.position.set(cx, cy, cz);
      cRig.root.rotation.y = caster.yaw;

      const moveSpeed = Math.hypot(caster.vx, caster.vz) * 4.5;
      cRig.setPoseState({
        elapsedSec: clock.elapsedTime,
        moveSpeedNorm: moveSpeed,
        airborne: cy > 0.08,
        swingRatio: caster.swingTicks / 10,
        heavySwing: caster.heavySwing,
        blocking: caster.blockingTicks > 0,
        bowDrawRatio: caster.bowDrawTicks > 0 ? caster.bowDrawTicks / 12 : 0,
        tridentRaise: caster.tridentRaiseTicks > 0,
        hurtFlash: caster.hurtFlashTicks > 0,
        invisible: caster.invisibleTicks > 0,
        auraHex: caster.auraHex,
        pitchRad: THREE.MathUtils.degToRad(caster.pitchDeg),
      });
    }

    // 3. Target rigs interpolation
    for (let i = 0; i < targetRigsRef.current.length; i++) {
      const item = targetRigsRef.current[i];
      const simT = engine.targets[i];
      if (!simT || simT.healthHp <= 0 || simT.respawnTicks > 0) {
        item.rig.root.visible = false;
        continue;
      }

      item.rig.root.visible = true;
      const tx = THREE.MathUtils.lerp(simT.prevX, simT.x, alpha);
      const ty = THREE.MathUtils.lerp(simT.prevY, simT.y, alpha);
      const tz = THREE.MathUtils.lerp(simT.prevZ, simT.z, alpha);
      item.rig.root.position.set(tx, ty, tz);
      item.rig.root.rotation.y = Math.atan2(caster.x - tx, caster.z - tz);

      item.cobwebMesh.visible = simT.cobwebTicks > 0;
      item.frostMesh.visible = simT.frozenTicks > 0;
      item.omenRing.visible = simT.omenMarkedTicks > 0;
      if (simT.omenMarkedTicks > 0) {
        item.omenRing.rotation.z = clock.elapsedTime * 2.2;
      }

      const aura =
        simT.infectedTicks > 0
          ? '#43E88D'
          : simT.fireTicks > 0
            ? '#FF6C24'
            : simT.omenMarkedTicks > 0
              ? '#3FD89B'
              : null;

      item.rig.setPoseState({
        elapsedSec: clock.elapsedTime + i * 0.9,
        moveSpeedNorm: Math.hypot(simT.vx, simT.vz) * 3.5,
        airborne: ty > 0.08,
        swingRatio: 0,
        hurtFlash: simT.hurtFlashTicks > 0,
        invisible: false,
        auraHex: aura,
      });
    }

    // 4. Instanced particles
    const pMesh = particlesMeshRef.current;
    if (pMesh) {
      const count = Math.min(MAX_PARTICLES, engine.particles.length);
      pMesh.count = count;
      for (let i = 0; i < count; i++) {
        const p = engine.particles[i];
        const px = THREE.MathUtils.lerp(p.prevX, p.x, alpha);
        const py = THREE.MathUtils.lerp(p.prevY, p.y, alpha);
        const pz = THREE.MathUtils.lerp(p.prevZ, p.z, alpha);
        const life = 1 - p.ageTicks / Math.max(1, p.maxAgeTicks);
        SCRATCH_OBJ.position.set(px, py, pz);
        SCRATCH_OBJ.rotation.set(p.id * 0.3, clock.elapsedTime * 2, 0);
        SCRATCH_OBJ.scale.setScalar(Math.max(0.05, p.size * life));
        SCRATCH_OBJ.updateMatrix();
        pMesh.setMatrixAt(i, SCRATCH_OBJ.matrix);
        SCRATCH_COLOR_A.setRGB(p.r, p.g, p.b);
        pMesh.setColorAt(i, SCRATCH_COLOR_A);
      }
      pMesh.instanceMatrix.needsUpdate = true;
      if (pMesh.instanceColor) pMesh.instanceColor.needsUpdate = true;
    }

    // 5. Instanced debris blocks
    const dMesh = debrisMeshRef.current;
    if (dMesh) {
      const count = Math.min(MAX_DEBRIS, engine.debris.length);
      dMesh.count = count;
      for (let i = 0; i < count; i++) {
        const d = engine.debris[i];
        const dx = THREE.MathUtils.lerp(d.prevX, d.x, alpha);
        const dy = THREE.MathUtils.lerp(d.prevY, d.y, alpha);
        const dz = THREE.MathUtils.lerp(d.prevZ, d.z, alpha);
        const fadeScale =
          d.scale * Math.max(0.05, 1 - Math.max(0, d.ageTicks / d.maxAgeTicks - 0.55) / 0.45);
        SCRATCH_OBJ.position.set(dx, dy, dz);
        SCRATCH_OBJ.rotation.set(d.rotX, d.rotY, d.rotZ);
        SCRATCH_OBJ.scale.setScalar(fadeScale);
        SCRATCH_OBJ.updateMatrix();
        dMesh.setMatrixAt(i, SCRATCH_OBJ.matrix);

        const colorHex =
          d.kind === 'gold_ore' || d.kind === 'gold_block'
            ? '#F6CD3F'
            : d.kind === 'diamond_ore'
              ? '#4BE8E5'
              : d.kind === 'iron_ore' || d.kind === 'iron_block'
                ? '#D2D6DC'
                : d.kind === 'oak_log'
                  ? '#755838'
                  : d.kind === 'oak_leaves'
                    ? '#43732D'
                    : '#787C82';
        SCRATCH_COLOR_A.set(colorHex);
        dMesh.setColorAt(i, SCRATCH_COLOR_A);
      }
      dMesh.instanceMatrix.needsUpdate = true;
      if (dMesh.instanceColor) dMesh.instanceColor.needsUpdate = true;
    }

    // 6. Interactive Minecraft terrain blocks (mining, smelting, timber tree)
    const bMesh = simBlocksMeshRef.current;
    if (bMesh) {
      const activeBlocks = engine.interactiveBlocks.filter((b) => !b.broken);
      const count = Math.min(MAX_SIM_BLOCKS, activeBlocks.length);
      bMesh.count = count;
      for (let i = 0; i < count; i++) {
        const b = activeBlocks[i];
        SCRATCH_OBJ.position.set(b.x, b.y, b.z);
        SCRATCH_OBJ.rotation.set(0, 0, 0);
        SCRATCH_OBJ.scale.setScalar(1);
        SCRATCH_OBJ.updateMatrix();
        bMesh.setMatrixAt(i, SCRATCH_OBJ.matrix);
        const hex =
          b.kind === 'gold_block'
            ? '#FFE05C'
            : b.kind === 'iron_block'
              ? '#E2E6EC'
              : b.kind === 'gold_ore'
                ? '#C89B2E'
                : b.kind === 'diamond_ore'
                  ? '#2ED4D8'
                  : b.kind === 'iron_ore'
                    ? '#AE8E7A'
                    : b.kind === 'oak_log'
                      ? '#6B5133'
                      : b.kind === 'oak_leaves'
                        ? '#3E6D28'
                        : '#767980';
        SCRATCH_COLOR_A.set(hex);
        bMesh.setColorAt(i, SCRATCH_COLOR_A);
      }
      bMesh.instanceMatrix.needsUpdate = true;
      if (bMesh.instanceColor) bMesh.instanceColor.needsUpdate = true;
    }

    // 7. Rising Tide advancing water wave mesh
    const wMesh = waveMeshRef.current;
    if (wMesh) {
      const wave = engine.waves[0];
      if (wave) {
        wMesh.visible = true;
        const wx = THREE.MathUtils.lerp(wave.prevX, wave.x, alpha);
        const wz = THREE.MathUtils.lerp(wave.prevZ, wave.z, alpha);
        wMesh.position.set(wx, wave.y, wz);
        wMesh.scale.set(0.75, 1.35, wave.width);
      } else {
        wMesh.visible = false;
      }
    }

    // 8. Ground rings pool update
    const rGroup = ringsGroupRef.current;
    if (rGroup) {
      const children = rGroup.children as THREE.Mesh[];
      for (let i = 0; i < children.length; i++) {
        const mesh = children[i];
        const simR = engine.rings[i];
        if (!simR) {
          mesh.visible = false;
          continue;
        }
        mesh.visible = true;
        const rad = simR.radius + alpha * simR.expandPerTick;
        mesh.position.set(simR.x, simR.y, simR.z);
        mesh.scale.setScalar(Math.max(0.1, rad));
        const mat = mesh.material as THREE.MeshBasicMaterial;
        mat.color.setRGB(simR.r, simR.g, simR.b);
        mat.opacity = Math.max(0, (1 - simR.ageTicks / simR.maxAgeTicks) * 0.78);
      }
    }

    // 9. Lightning bolts pool update
    const lGroup = boltsGroupRef.current;
    if (lGroup) {
      const children = lGroup.children as THREE.Mesh[];
      for (let i = 0; i < children.length; i++) {
        const mesh = children[i];
        const bolt = engine.bolts[i];
        if (!bolt) {
          mesh.visible = false;
          continue;
        }
        mesh.visible = true;
        mesh.position.set(bolt.x, bolt.height * 0.5, bolt.z);
        mesh.scale.set(1, bolt.height, 1);
        mesh.rotation.y = bolt.seed * 0.7 + clock.elapsedTime * 18;
        const mat = mesh.material as THREE.MeshBasicMaterial;
        mat.color.set(bolt.colorHex);
        mat.opacity = Math.max(0, 1 - bolt.ageTicks / bolt.maxAgeTicks);
      }
    }

    // 10. Grapple / Void Tether beams
    const tGroup = tethersGroupRef.current;
    if (tGroup) {
      const children = tGroup.children as THREE.Mesh[];
      for (let i = 0; i < children.length; i++) {
        const mesh = children[i];
        const tether = engine.tethers[i];
        if (!tether) {
          mesh.visible = false;
          continue;
        }
        mesh.visible = true;
        SCRATCH_VEC3_A.set(tether.x1, tether.y1, tether.z1);
        SCRATCH_VEC3_B.set(tether.x2, tether.y2, tether.z2);
        const dist = SCRATCH_VEC3_A.distanceTo(SCRATCH_VEC3_B);
        mesh.position.copy(SCRATCH_VEC3_A).lerp(SCRATCH_VEC3_B, 0.5);
        mesh.lookAt(SCRATCH_VEC3_B);
        mesh.scale.set(1, 1, Math.max(0.05, dist));
        const mat = mesh.material as THREE.MeshBasicMaterial;
        mat.color.set(tether.colorHex);
        mat.opacity = Math.max(0, (1 - tether.ageTicks / tether.maxAgeTicks) * 0.9);
      }
    }
  });

  // Floor color & texture adapted cleanly to weapon environmentMode
  const floorConfig = useMemo(() => {
    switch (weapon.environmentMode) {
      case 'sculk':
        return { tex: textures.sculk, color: '#8AEFFF', rim: '#1EC9D6' };
      case 'water':
        return { tex: textures.deepslate, color: '#4E8FBE', rim: '#42A8FF' };
      case 'fire':
        return { tex: textures.deepslate, color: '#784836', rim: '#FF7033' };
      case 'forest':
        return { tex: textures.oak_leaves, color: '#4D7840', rim: '#76D164' };
      case 'mining':
        return { tex: textures.stone, color: '#7A7D82', rim: '#E8A844' };
      default:
        return { tex: textures.deepslate, color: '#5A5B6B', rim: weapon.visualFx.primaryHex };
    }
  }, [weapon.environmentMode, weapon.visualFx.primaryHex, textures]);

  floorConfig.tex.repeat.set(10, 8);

  return (
    <group ref={groupRef}>
      {/* Adaptive Minecraft block-styled arena floor */}
      <mesh position={[0.4, -0.06, 0]} receiveShadow>
        <boxGeometry args={[12.5, 0.12, 9.6]} />
        <meshStandardMaterial
          map={floorConfig.tex}
          color={floorConfig.color}
          roughness={weapon.environmentMode === 'water' ? 0.25 : 0.85}
          metalness={weapon.environmentMode === 'water' ? 0.35 : 0.08}
        />
      </mesh>

      {/* Water surface sheen if Tidebreaker */}
      {weapon.environmentMode === 'water' && (
        <mesh position={[0.4, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[11.8, 8.8]} />
          <meshPhysicalMaterial
            color="#1E6DA8"
            transparent
            opacity={0.45}
            roughness={0.14}
            metalness={0.15}
            clearcoat={0.7}
          />
        </mesh>
      )}

      {/* Clean perimeter hairline */}
      <mesh position={[0.4, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[5.2, 5.26, 64]} />
        <meshBasicMaterial
          color={floorConfig.rim}
          transparent
          opacity={0.4}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Instanced particles */}
      <instancedMesh
        ref={particlesMeshRef}
        args={[unitParticleGeo, undefined, MAX_PARTICLES]}
        frustumCulled={false}
      >
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>

      {/* Instanced block debris */}
      <instancedMesh
        ref={debrisMeshRef}
        args={[unitDebrisGeo, undefined, MAX_DEBRIS]}
        frustumCulled={false}
        castShadow
      >
        <meshStandardMaterial map={textures.stone} roughness={0.85} />
      </instancedMesh>

      {/* Instanced interactive blocks (mining/smelter/forest) */}
      <instancedMesh
        ref={simBlocksMeshRef}
        args={[boxBlockGeo, undefined, MAX_SIM_BLOCKS]}
        frustumCulled={false}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial roughness={0.82} metalness={0.12} />
      </instancedMesh>

      {/* Advancing Rising Tide water wall */}
      <mesh ref={waveMeshRef} visible={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshPhysicalMaterial
          color="#3AB5FF"
          transparent
          opacity={0.72}
          roughness={0.15}
          clearcoat={0.8}
        />
      </mesh>

      {/* Pre-allocated Shockwave Rings Pool */}
      <group ref={ringsGroupRef}>
        {Array.from({ length: 8 }).map((_, i) => (
          <mesh
            key={`ring-${i}`}
            geometry={ringGeos}
            rotation={[-Math.PI / 2, 0, 0]}
            visible={false}
          >
            <meshBasicMaterial
              transparent
              opacity={0.7}
              side={THREE.DoubleSide}
              toneMapped={false}
            />
          </mesh>
        ))}
      </group>

      {/* Pre-allocated Lightning Bolts Pool */}
      <group ref={boltsGroupRef}>
        {Array.from({ length: 6 }).map((_, i) => (
          <mesh key={`bolt-${i}`} visible={false}>
            <cylinderGeometry args={[0.04, 0.11, 1, 5]} />
            <meshBasicMaterial transparent opacity={0.92} toneMapped={false} />
          </mesh>
        ))}
      </group>

      {/* Pre-allocated Tether Beams Pool */}
      <group ref={tethersGroupRef}>
        {Array.from({ length: 4 }).map((_, i) => (
          <mesh key={`tether-${i}`} visible={false}>
            <boxGeometry args={[0.05, 0.05, 1]} />
            <meshBasicMaterial transparent opacity={0.9} toneMapped={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
};

/** Coordinated Camera & Lighting Rig across all 6 cinematic states */
const WeaponsCameraRig: React.FC<{
  stageState: WeaponsStageStateId;
  activeWeapon: WeaponsSmpEntry;
  arrivalProgress: number;
  pointerNdc: { x: number; y: number };
  inspectResetNonce: number;
  inspectZoomDelta: number;
}> = ({
  stageState,
  activeWeapon,
  arrivalProgress,
  pointerNdc,
  inspectResetNonce,
  inspectZoomDelta,
}) => {
  const { camera } = useThree();
  const orbitRef = useRef<OrbitControlsImpl | null>(null);
  const prevStateRef = useRef<WeaponsStageStateId>(stageState);
  const spotlightRef = useRef<THREE.SpotLight>(null);
  const spotTargetRef = useRef<THREE.Object3D>(new THREE.Object3D());

  const { scene } = useThree();
  useEffect(() => {
    const t = spotTargetRef.current;
    scene.add(t);
    return () => {
      scene.remove(t);
    };
  }, [scene]);

  // Reset camera & OrbitControls when entering inspection / ability / relic or reset button pressed
  useEffect(() => {
    const controls = orbitRef.current;
    if (stageState === 'inspection' || stageState === 'relic') {
      const dist = activeWeapon.orientation.inspectCameraDist;
      camera.position.set(0.35, 0.42, dist);
      if (controls) {
        controls.target.set(0, activeWeapon.orientation.inspectOffsetY, 0);
        controls.update();
      }
    } else if (stageState === 'ability' || stageState === 'progression') {
      camera.position.set(0.3, 3.35, 6.45);
      if (controls) {
        controls.target.set(0.15, 0.95, 0);
        controls.update();
      }
    }
    prevStateRef.current = stageState;
  }, [stageState, activeWeapon.id, inspectResetNonce, camera]);

  // Zoom delta step for +/- zoom UI buttons in inspection
  useEffect(() => {
    if (inspectZoomDelta === 0) return;
    if (stageState !== 'inspection' && stageState !== 'relic') return;
    const dist = camera.position.length();
    const minD = activeWeapon.orientation.inspectMinDist;
    const maxD = activeWeapon.orientation.inspectMaxDist;
    const factor = inspectZoomDelta > 0 ? 0.84 : 1.18;
    const nextD = THREE.MathUtils.clamp(dist * factor, minD, maxD);
    camera.position.normalize().multiplyScalar(nextD);
    orbitRef.current?.update();
  }, [inspectZoomDelta, stageState, activeWeapon, camera]);

  useFrame(({ clock }) => {
    // Sweeping directional spotlight for Arrival state
    if (spotlightRef.current) {
      const sweepX =
        stageState === 'arrival'
          ? pointerNdc.x * 2.2 + Math.sin(clock.elapsedTime * 0.45) * 0.65
          : 0.8;
      const sweepY =
        stageState === 'arrival' ? pointerNdc.y * 1.4 + 0.35 : 0.4;
      spotTargetRef.current.position.set(sweepX, sweepY, 0);
      spotlightRef.current.target = spotTargetRef.current;
      spotlightRef.current.intensity =
        stageState === 'arrival' ? 28 + arrivalProgress * 18 : 16;
    }

    if (stageState === 'arrival') {
      const z = THREE.MathUtils.lerp(7.6, 5.1, arrivalProgress);
      const y = THREE.MathUtils.lerp(0.65, 0.32, arrivalProgress);
      camera.position.x = THREE.MathUtils.lerp(camera.position.x, pointerNdc.x * 0.48, 0.08);
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, y + pointerNdc.y * 0.25, 0.08);
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, z, 0.08);
      camera.lookAt(0, 0.1, 0);
    } else if (stageState === 'archive') {
      camera.position.x = THREE.MathUtils.lerp(camera.position.x, pointerNdc.x * 0.28, 0.08);
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, 0.32 + pointerNdc.y * 0.14, 0.08);
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, 4.7, 0.08);
      camera.lookAt(0, 0.06, 0);
    }
  });

  const orbitEnabled =
    stageState === 'inspection' ||
    stageState === 'relic' ||
    stageState === 'ability' ||
    stageState === 'progression';

  return (
    <>
      <spotLight
        ref={spotlightRef}
        position={[1.8, 4.6, 5.5]}
        angle={0.42}
        penumbra={0.65}
        distance={18}
        color={stageState === 'arrival' ? '#F0B44E' : activeWeapon.visualFx.primaryHex}
        castShadow
      />
      <directionalLight
        position={[-4.5, 5.2, -3.5]}
        intensity={stageState === 'arrival' ? 0.35 : 1.15}
        color={activeWeapon.visualFx.secondaryHex}
      />
      <pointLight
        position={[0, 1.4, 2.2]}
        intensity={stageState === 'arrival' ? 0.6 : 1.8}
        distance={9}
        color={activeWeapon.visualFx.glowHex}
      />
      <ambientLight intensity={stageState === 'arrival' ? 0.06 : 0.24} />

      {orbitEnabled && (
        <OrbitControls
          ref={orbitRef}
          enableDamping
          dampingFactor={0.075}
          enablePan={false}
          minDistance={
            stageState === 'ability' || stageState === 'progression'
              ? 3.8
              : activeWeapon.orientation.inspectMinDist
          }
          maxDistance={
            stageState === 'ability' || stageState === 'progression'
              ? 10.5
              : activeWeapon.orientation.inspectMaxDist
          }
          maxPolarAngle={Math.PI * 0.49}
          minPolarAngle={0.22}
        />
      )}
    </>
  );
};

export const WeaponsStage3D: React.FC<WeaponsStage3DProps> = ({
  stageState,
  activeWeapon,
  filteredWeapons,
  filteredActiveIndex,
  arrivalProgress,
  pointerNdc,
  engine,
  skinVariant,
  inspectResetNonce,
  inspectZoomDelta,
  onSelectWeaponFromArchive,
}) => {
  const { capabilities, profile, isPageVisible } = usePerformance();
  const [contextLost, setContextLost] = useState(false);

  // Virtualize archive: show only center ±3 (7 models max)
  const visibleArchiveSlots = useMemo(() => {
    if (filteredWeapons.length === 0) return [];
    const slots: Array<{ weapon: WeaponsSmpEntry; relOffset: number }> = [];
    const maxRadius = Math.min(3, Math.floor((filteredWeapons.length - 1) / 2));

    for (let offset = -maxRadius; offset <= maxRadius; offset++) {
      const idx =
        ((filteredActiveIndex + offset) % filteredWeapons.length +
          filteredWeapons.length) %
        filteredWeapons.length;
      const item = filteredWeapons[idx];
      if (item && !slots.some((s) => s.weapon.id === item.id)) {
        slots.push({ weapon: item, relOffset: offset });
      }
    }
    return slots;
  }, [filteredWeapons, filteredActiveIndex]);

  // Orbital halo of other 4 relics in Relic Exhibition state
  const satelliteRelics = useMemo(
    () => WEAPONS_RELICS.filter((r) => r.id !== activeWeapon.id),
    [activeWeapon.id],
  );

  if (contextLost) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#060609] text-xs font-mono uppercase tracking-[0.2em] text-[#8E8799]">
        WebGL context paused — restore viewport to resume 3D stage.
      </div>
    );
  }

  return (
    <WebGLErrorBoundary
      fallback={
        <div className="w-full h-full flex items-center justify-center bg-[#060609] text-xs font-mono uppercase tracking-[0.2em] text-[#8E8799]">
          3D Exhibition requires WebGL hardware acceleration.
        </div>
      }
    >
      <Canvas
        frameloop={isPageVisible ? 'always' : 'never'}
        shadows={profile.shadows}
        dpr={capabilities.isSoftwareGl ? 1 : profile.dpr}
        gl={{
          antialias: !capabilities.isSoftwareGl,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: profile.toneMappingExposure,
        }}
        camera={{ fov: 40, near: 0.1, far: 60, position: [0, 0.35, 5.2] }}
        onCreated={({ gl }) => {
          const canvas = gl.domElement;
          canvas.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            setContextLost(true);
          });
          canvas.addEventListener('webglcontextrestored', () => {
            setContextLost(false);
          });
        }}
      >
        <color attach="background" args={['#050508']} />
        <fog attach="fog" args={['#050508', 9.5, 24]} />

        <StudioEnvironment />

        <WeaponsCameraRig
          stageState={stageState}
          activeWeapon={activeWeapon}
          arrivalProgress={arrivalProgress}
          pointerNdc={pointerNdc}
          inspectResetNonce={inspectResetNonce}
          inspectZoomDelta={inspectZoomDelta}
        />

        {/* STATE 01 + 02: Arrival spatial preview & Infinite Spatial Archive */}
        {(stageState === 'arrival' || stageState === 'archive') && (
          <group
            position={[0, stageState === 'arrival' ? -0.35 * (1 - arrivalProgress) : 0, stageState === 'arrival' ? -4.2 * (1 - arrivalProgress) : 0]}
          >
            {visibleArchiveSlots.map((slot) => (
              <ArchiveSlotModel
                key={slot.weapon.id}
                weapon={slot.weapon}
                relOffset={slot.relOffset}
                isCenter={slot.relOffset === 0}
                onSelect={(id) => onSelectWeaponFromArchive?.(id)}
              />
            ))}
          </group>
        )}

        {/* STATE 03: Weapon Inspection */}
        {stageState === 'inspection' && (
          <CenterpieceWeaponModel weapon={activeWeapon} mode="inspection" />
        )}

        {/* STATE 06: Relic Exhibition */}
        {stageState === 'relic' && (
          <group>
            <CenterpieceWeaponModel weapon={activeWeapon} mode="relic" />
            {satelliteRelics.map((relic, idx) => {
              const ang = (idx / Math.max(1, satelliteRelics.length)) * Math.PI * 2 + 0.65;
              const rx = Math.cos(ang) * 3.85;
              const rz = Math.sin(ang) * 2.45 - 2.4;
              return (
                <group key={relic.id} position={[rx, -0.15 + (idx % 2) * 0.25, rz]} scale={0.44}>
                  <ArchiveSlotModel
                    weapon={relic}
                    relOffset={idx - 1.5}
                    isCenter={false}
                    onSelect={(id) => onSelectWeaponFromArchive?.(id)}
                  />
                </group>
              );
            })}
          </group>
        )}

        {/* STATE 04 + 05: Ability Experience & Progression Arena */}
        {(stageState === 'ability' || stageState === 'progression') && (
          <AbilityArenaScene
            weapon={activeWeapon}
            engine={engine}
            skinVariant={skinVariant}
          />
        )}

        {profile.bloom && !capabilities.isSoftwareGl && (
          <ThreeRealmsPostProcessing
            profile={profile}
            isSoftwareGl={capabilities.isSoftwareGl}
          />
        )}
      </Canvas>
    </WebGLErrorBoundary>
  );
};
