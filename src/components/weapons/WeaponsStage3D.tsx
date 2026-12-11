import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import {
  ARSENAL_PROFILES_BY_ID,
  type ArsenalWeaponProfile,
} from '../../data/arsenalProfilesRegistry';
import {
  WEAPONS_BY_ID,
  WEAPONS_SMP_REGISTRY,
  type WeaponsSmpEntry,
} from '../../data/weaponsSmpRegistry';
import {
  AdaptiveQualityManager,
  type ArsenalAdaptiveBudget,
} from '../../engine/arsenal/AdaptiveQualityManager';
import {
  ArsenalDirector,
  type ExperienceState,
} from '../../engine/arsenal/ArsenalDirector';
import { stepDynamicLightingDirector } from '../../engine/arsenal/DynamicLightingDirector';
import {
  applyExplodedInspectionState,
  resolveInspectionDistance,
} from '../../engine/arsenal/GeometryInspectionEngine';
import { createReactiveTypographyEngine } from '../../engine/arsenal/ReactiveTypographyEngine';
import { createRealityFractureEngine } from '../../engine/arsenal/RealityFractureEngine';
import {
  evaluateSpatialSlot,
  normalizeArchiveIndex,
  SpatialArchiveEngine,
} from '../../engine/arsenal/SpatialArchiveEngine';
import {
  weaponAssetManager,
  type ArsenalWeaponInstance,
} from '../../engine/arsenal/WeaponAssetManager';
import { interactionBus } from '../../engine/interaction/InteractionDirector';
import { stepPointerAccentLight } from '../../engine/interaction/PointerLightingController';
import { CinematicCameraDirector } from '../../engine/motion/CameraDirector';
import { globalMotionDirector } from '../../engine/motion/GlobalMotionDirector';
import { usePerformance } from '../../engine/performance/PerformanceContext';
import { StudioEnvironment } from '../../engine/rendering/StudioEnvironment';
import { ThreeRealmsPostProcessing } from '../../engine/rendering/ThreeRealmsPostProcessing';
import { WebGLErrorBoundary } from '../../engine/rendering/WebGLCanvasHost';

export interface WeaponsStage3DProps {
  director: ArsenalDirector;
  archiveEngine: SpatialArchiveEngine;
  activeWeapon: WeaponsSmpEntry;
  pointerNdc: { x: number; y: number };
  explosionSlider: number;
  inspectResetNonce: number;
  inspectZoomDelta: number;
  onStateSync: (state: ExperienceState, settledIndex: number) => void;
  onSelectWeaponById: (weaponId: string, enterInspectIfCentered?: boolean) => void;
}

const SCRATCH_VEC_A = new THREE.Vector3();
const SCRATCH_CAM_POS = new THREE.Vector3();

/** Lightweight wing slot for neighboring weapons curving into pure black depth */
const WingArchiveSlot: React.FC<{
  weapon: WeaponsSmpEntry;
  slotIndex: number;
  archiveEngine: SpatialArchiveEngine;
  director: ArsenalDirector;
  isMobile: boolean;
  onSelect: (weaponId: string) => void;
}> = ({ weapon, slotIndex, archiveEngine, director, isMobile, onSelect }) => {
  const rootRef = useRef<THREE.Group>(null);
  const orientRef = useRef<THREE.Group>(null);
  const instanceRef = useRef<ArsenalWeaponInstance | null>(null);

  useEffect(() => {
    let alive = true;
    void weaponAssetManager
      .createInstance(weapon, { enableExplodableParts: false, attachShader: true })
      .then((inst) => {
        if (!alive) {
          inst?.dispose();
          return;
        }
        if (instanceRef.current) instanceRef.current.dispose();
        instanceRef.current = inst;
        if (orientRef.current) {
          orientRef.current.clear();
          if (inst) orientRef.current.add(inst.group);
        }
      });

    return () => {
      alive = false;
      if (orientRef.current) orientRef.current.clear();
      if (instanceRef.current) {
        instanceRef.current.dispose();
        instanceRef.current = null;
      }
    };
  }, [weapon]);

  useFrame(({ clock }) => {
    const g = rootRef.current;
    if (!g) return;

    const inspectHide = 1 - THREE.MathUtils.smoothstep(director.inspectionBlend, 0.02, 0.55);
    const arrivalVis = director.arrivalCompleted
      ? 1
      : THREE.MathUtils.smoothstep(director.arrivalElapsed / 3.25, 0.62, 0.98);

    if (inspectHide <= 0.01 || arrivalVis <= 0.01) {
      g.visible = false;
      return;
    }

    const pose = evaluateSpatialSlot(
      slotIndex,
      archiveEngine.scrollPos,
      archiveEngine.config,
      isMobile,
    );

    if (!pose.visible) {
      g.visible = false;
      return;
    }

    g.visible = true;
    // Push wings outward smoothly as Inspection zooms in
    const spreadOut = 1 + director.inspectionBlend * 1.45;
    g.position.set(
      pose.worldX * spreadOut,
      pose.worldY + Math.sin(clock.elapsedTime * 1.15 + slotIndex * 0.6) * 0.03,
      pose.worldZ - director.inspectionBlend * 4.5,
    );

    const scaleMult = pose.scale * inspectHide * arrivalVis;
    g.scale.setScalar(Math.max(0.001, scaleMult));

    if (orientRef.current) {
      const ori = weapon.orientation;
      orientRef.current.rotation.set(
        ori.archivePitchRad,
        ori.archiveYawRad + pose.facingYaw,
        ori.archiveRollRad,
      );
    }

    if (instanceRef.current) {
      instanceRef.current.uniforms.uBrightness.value = pose.brightness * inspectHide * arrivalVis;
      const tick = Math.floor(clock.elapsedTime * 20);
      instanceRef.current.updateAnimation(
        clock.elapsedTime,
        tick,
        weapon.visualFx.primaryHex,
      );
    }
  });

  return (
    <group
      ref={rootRef}
      onPointerOver={(e) => {
        e.stopPropagation();
        interactionBus.setTransientInteraction({
          mode: 'weapon-selection',
          accentHex: weapon.visualFx.primaryHex,
          label: weapon.name,
          source: 'weapons-wing-hover',
        });
      }}
      onPointerOut={() => {
        interactionBus.clearTransientIfSource('weapons-wing-hover');
      }}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(weapon.id);
      }}
    >
      <group ref={orientRef} />
    </group>
  );
};

/** Persistent Master Scene Controller inside WebGL Canvas */
const ArsenalSceneContent: React.FC<{
  director: ArsenalDirector;
  archiveEngine: SpatialArchiveEngine;
  activeWeapon: WeaponsSmpEntry;
  pointerNdc: { x: number; y: number };
  explosionSlider: number;
  inspectResetNonce: number;
  inspectZoomDelta: number;
  qualityManager: AdaptiveQualityManager;
  budget: ArsenalAdaptiveBudget;
  onStateSync: (state: ExperienceState, settledIndex: number) => void;
  onSelectWeaponById: (weaponId: string, enterInspectIfCentered?: boolean) => void;
}> = ({
  director,
  archiveEngine,
  activeWeapon,
  pointerNdc,
  explosionSlider,
  inspectResetNonce,
  inspectZoomDelta,
  qualityManager,
  budget,
  onStateSync,
  onSelectWeaponById,
}) => {
  const { camera, scene, size } = useThree();
  const isMobile = size.width < 768;

  // Centerpiece active & outgoing weapon handles
  const centerGroupRef = useRef<THREE.Group>(null);
  const centerOrientRef = useRef<THREE.Group>(null);
  const incomingHolderRef = useRef<THREE.Group>(null);
  const outgoingHolderRef = useRef<THREE.Group>(null);

  const activeInstRef = useRef<ArsenalWeaponInstance | null>(null);
  const outgoingInstRef = useRef<ArsenalWeaponInstance | null>(null);
  const loadedActiveIdRef = useRef<string>('');
  const lastFractureKeyRef = useRef<string>('');

  // Lighting refs
  const keyLightRef = useRef<THREE.DirectionalLight>(null);
  const fillLightRef = useRef<THREE.DirectionalLight>(null);
  const rimLightRef = useRef<THREE.DirectionalLight>(null);
  const accentLightRef = useRef<THREE.PointLight>(null);
  const arrivalSpotRef = useRef<THREE.SpotLight>(null);
  const ambientLightRef = useRef<THREE.AmbientLight>(null);
  const arrivalSpotTargetRef = useRef<THREE.Object3D>(new THREE.Object3D());

  // OrbitControls for Inspection 360° orbit
  const orbitRef = useRef<OrbitControlsImpl | null>(null);
  const prevInspectionActiveRef = useRef<boolean>(false);

  // Curved 3D Typography & GPU Reality Fracture Pool + Quaternion Camera Director
  const typography = useMemo(() => createReactiveTypographyEngine(), []);
  const fractureEngine = useMemo(() => createRealityFractureEngine(), []);
  const cameraDirector = useMemo(() => new CinematicCameraDirector(), []);
  const typoMeshRef = useRef<THREE.Mesh>(null);

  // React state only updates when the rounded virtual center index shifts
  const [slotWindowCenter, setSlotWindowCenter] = useState(() =>
    normalizeArchiveIndex(activeWeapon.index - 1, WEAPONS_SMP_REGISTRY.length),
  );
  const lastUiSyncStateRef = useRef<{ state: ExperienceState; idx: number }>({
    state: director.experienceState,
    idx: slotWindowCenter,
  });

  // Respond smoothly when leaving ARSENAL X via route navigation
  useEffect(() => {
    return globalMotionDirector.subscribeSceneExit((impulse) => {
      cameraDirector.triggerExitImpulse(
        impulse.directionX,
        impulse.directionY,
        impulse.directionZ,
        0.65,
      );
    });
  }, [cameraDirector]);

  // Dispose engines on unmount
  useEffect(() => {
    const spotTarget = arrivalSpotTargetRef.current;
    scene.add(spotTarget);
    return () => {
      scene.remove(spotTarget);
      typography.dispose();
      fractureEngine.dispose();
      activeInstRef.current?.dispose();
      outgoingInstRef.current?.dispose();
    };
  }, [scene, typography, fractureEngine]);

  // Sync explosion slider target smoothly into director
  useEffect(() => {
    director.setExplosionTarget(explosionSlider);
  }, [director, explosionSlider]);

  // Reset camera & orbit on entering Inspection or clicking Reset View
  useEffect(() => {
    const inInspect = director.inspectionTarget > 0.5;
    if (inInspect) {
      const dist = resolveInspectionDistance(
        activeWeapon.orientation.inspectCameraDist,
        isMobile,
      );
      camera.position.set(0.18, 0.24, dist);
      if (orbitRef.current) {
        orbitRef.current.target.set(0, activeWeapon.orientation.inspectOffsetY, 0);
        orbitRef.current.update();
      }
    }
  }, [
    inspectResetNonce,
    activeWeapon.id,
    activeWeapon.orientation.inspectCameraDist,
    activeWeapon.orientation.inspectOffsetY,
    director.inspectionTarget,
    isMobile,
    camera,
  ]);

  // Incremental zoom buttons inside Inspection
  useEffect(() => {
    if (inspectZoomDelta === 0 || director.inspectionTarget < 0.5) return;
    const dist = camera.position.length();
    const minD = activeWeapon.orientation.inspectMinDist;
    const maxD = activeWeapon.orientation.inspectMaxDist;
    const factor = inspectZoomDelta > 0 ? 0.84 : 1.18;
    const nextD = THREE.MathUtils.clamp(dist * factor, minD, maxD);
    camera.position.normalize().multiplyScalar(nextD);
    orbitRef.current?.update();
  }, [inspectZoomDelta, director.inspectionTarget, activeWeapon, camera]);

  // Load/swap centerpiece weapon & optional outgoing weapon for Reality Fracture
  useEffect(() => {
    let alive = true;
    const previousInst = activeInstRef.current;

    void weaponAssetManager
      .createInstance(activeWeapon, { enableExplodableParts: true, attachShader: true })
      .then((nextInst) => {
        if (!alive) {
          nextInst?.dispose();
          return;
        }

        // Preserve outgoing instance briefly if transitioning between two distinct weapons
        if (
          previousInst &&
          previousInst.id !== activeWeapon.id &&
          director.transition.active
        ) {
          outgoingInstRef.current?.dispose();
          outgoingInstRef.current = previousInst;
          if (outgoingHolderRef.current) {
            outgoingHolderRef.current.clear();
            outgoingHolderRef.current.add(previousInst.group);
          }
        } else {
          previousInst?.dispose();
          outgoingInstRef.current?.dispose();
          outgoingInstRef.current = null;
          outgoingHolderRef.current?.clear();
        }

        activeInstRef.current = nextInst;
        loadedActiveIdRef.current = activeWeapon.id;

        if (incomingHolderRef.current) {
          incomingHolderRef.current.clear();
          if (nextInst) {
            incomingHolderRef.current.add(nextInst.group);
          }
        }
      });

    return () => {
      alive = false;
    };
  }, [activeWeapon, director.transition.active]);

  // Compute virtualized ±radius neighbor slots (excluding center slot 0, which Centerpiece handles)
  const wingSlots = useMemo(() => {
    const total = WEAPONS_SMP_REGISTRY.length;
    const halfSpan = Math.max(2, Math.floor((budget.maxArchiveVisible - 1) / 2));
    const list: Array<{ slotIndex: number; weapon: WeaponsSmpEntry }> = [];

    for (let offset = -halfSpan; offset <= halfSpan; offset++) {
      if (offset === 0) continue;
      const idx = normalizeArchiveIndex(slotWindowCenter + offset, total);
      const weapon = WEAPONS_SMP_REGISTRY[idx];
      if (weapon) {
        list.push({ slotIndex: idx, weapon });
      }
    }
    return list;
  }, [slotWindowCenter, budget.maxArchiveVisible]);

  useFrame(({ clock }, delta) => {
    qualityManager.recordFrameDelta(delta);

    const archiveTick = archiveEngine.tick(delta);
    const snap = director.step(delta);
    const elapsed = clock.elapsedTime;
    const activeIdx = activeWeapon.index - 1;
    const profile: ArsenalWeaponProfile =
      ARSENAL_PROFILES_BY_ID[activeWeapon.id];

    // Sync React window when scroll crosses integer slot boundary
    const roundedCenter = normalizeArchiveIndex(
      Math.round(archiveTick.scrollPos),
      WEAPONS_SMP_REGISTRY.length,
    );
    if (roundedCenter !== slotWindowCenter) {
      setSlotWindowCenter(roundedCenter);
    }

    if (
      lastUiSyncStateRef.current.state !== snap.experienceState ||
      lastUiSyncStateRef.current.idx !== archiveTick.activeIndex
    ) {
      lastUiSyncStateRef.current = {
        state: snap.experienceState,
        idx: archiveTick.activeIndex,
      };
      onStateSync(snap.experienceState, archiveTick.activeIndex);
    }

    // 1. Dynamic Lighting Director + Reusable PointerLightingController accent sweep
    stepDynamicLightingDirector(
      {
        keyLight: keyLightRef.current,
        fillLight: fillLightRef.current,
        rimLight: rimLightRef.current,
        accentLight: accentLightRef.current,
        arrivalSpot: arrivalSpotRef.current,
        ambientLight: ambientLightRef.current,
      },
      profile.lighting,
      delta,
      {
        inArrival: !director.arrivalCompleted,
        arrivalProgress: snap.arrivalProgress,
        pointerX: pointerNdc.x,
        pointerY: pointerNdc.y,
        elapsedSec: elapsed,
      },
    );

    if (director.arrivalCompleted && accentLightRef.current) {
      stepPointerAccentLight(
        accentLightRef.current,
        pointerNdc.x,
        pointerNdc.y,
        delta,
        {
          basePosition: [0, 1.05, 2.55],
          spanX: 1.9,
          spanY: 1.1,
          baseIntensity: 1.35 + snap.explosionAmount * 0.45,
          hoverBoostIntensity: 0.9,
          targetColorHex: activeWeapon.visualFx.primaryHex,
          reducedMotion: director.reducedMotion,
          lambdaPos: 8.0,
        },
      );
    }

    if (arrivalSpotRef.current) {
      arrivalSpotTargetRef.current.position.set(
        pointerNdc.x * 0.85,
        0.1 + pointerNdc.y * 0.45,
        3.2,
      );
      arrivalSpotRef.current.target = arrivalSpotTargetRef.current;
    }

    // 2. Quaternion Camera Choreography across ARRIVAL -> ARCHIVE -> INSPECTION
    const inInspectNow = director.inspectionTarget > 0.5;
    if (!inInspectNow) {
      if (!director.arrivalCompleted) {
        // Arrival: Start at z=7.35 looking at ARSENAL X, then smoothly glide into Archive
        const glideT = THREE.MathUtils.smoothstep(snap.arrivalProgress, 0.64, 1.0);
        const camZ = THREE.MathUtils.lerp(7.35, isMobile ? 5.25 : 4.55, glideT);
        const camX = pointerNdc.x * (0.28 - glideT * 0.08);
        const camY = THREE.MathUtils.lerp(0.24, 0.1, glideT) + pointerNdc.y * 0.14;
        SCRATCH_CAM_POS.set(camX, camY, camZ);
        SCRATCH_VEC_A.set(0, 0.06, 0.25);
        cameraDirector.snapTo(camera, SCRATCH_CAM_POS, SCRATCH_VEC_A);
      } else if (snap.inspectionBlend < 0.02) {
        const archiveZ = isMobile ? 5.25 : 4.55;
        SCRATCH_CAM_POS.set(
          pointerNdc.x * 0.24,
          0.1 + pointerNdc.y * 0.14,
          archiveZ,
        );
        SCRATCH_VEC_A.set(0, 0.06, 0.1);
        cameraDirector.stepCameraRig(
          camera,
          delta,
          {
            position: SCRATCH_CAM_POS,
            lookAt: SCRATCH_VEC_A,
            bankRadians: -archiveTick.velocity * 0.006,
            positionLambda: 6.0,
            orientationLambda: 7.2,
          },
          director.reducedMotion,
        );
      } else {
        const archiveZ = isMobile ? 5.25 : 4.55;
        SCRATCH_CAM_POS.set(0, 0.1, archiveZ);
        SCRATCH_VEC_A.set(0, 0.06, 0.1);
        cameraDirector.stepCameraRig(
          camera,
          delta,
          {
            position: SCRATCH_CAM_POS,
            lookAt: SCRATCH_VEC_A,
            positionLambda: 6.5,
            orientationLambda: 7.5,
          },
          director.reducedMotion,
        );
      }
    }
    prevInspectionActiveRef.current = inInspectNow;

    // 3. Living 3D Curved Typography behind Weapon (or ARSENAL X during Arrival)
    const typoMesh = typoMeshRef.current;
    if (typoMesh) {
      if (!director.arrivalCompleted) {
        typography.setLabel('ARSENAL X', 'WEAPONS SMP');
        const reveal = THREE.MathUtils.smoothstep(snap.arrivalProgress, 0.04, 0.56);
        const passThroughFade =
          1 - THREE.MathUtils.smoothstep(snap.arrivalProgress, 0.72, 0.98);
        typoMesh.position.set(0, 0.08, 2.35);
        typoMesh.scale.setScalar(isMobile ? 0.68 : 0.92);
        typography.updateUniforms({
          elapsedSec: elapsed,
          velocity: 0,
          pointerX: pointerNdc.x,
          pointerY: pointerNdc.y,
          transitionProgress: reveal,
          accentHex: '#E0A45B',
          opacity: reveal * passThroughFade * 0.92,
          depthBend: -0.35,
        });
      } else {
        typography.setLabel(activeWeapon.name);
        // Placed at z = -2.05 directly behind active weapon (z = +0.42) so weapon genuinely occludes typography!
        const inspBack = snap.inspectionBlend * 1.15;
        typoMesh.position.set(0, 0.1, -2.05 - inspBack);
        typoMesh.scale.setScalar(isMobile ? 0.88 : 1.14);

        const transProgress = snap.transition.active
          ? THREE.MathUtils.smoothstep(snap.transition.progress, 0.25, 0.92)
          : 1;
        const typoOpacity = THREE.MathUtils.lerp(0.86, 0.16, snap.inspectionBlend);

        typography.updateUniforms({
          elapsedSec: elapsed,
          velocity: archiveTick.velocity,
          pointerX: pointerNdc.x,
          pointerY: pointerNdc.y,
          transitionProgress: transProgress,
          accentHex: activeWeapon.visualFx.primaryHex,
          opacity: typoOpacity,
          depthBend: -0.25 + Math.min(0.45, Math.abs(archiveTick.velocity) * 0.05),
        });
      }
    }

    // 4. Centerpiece Weapon Pose, Exploded View & Shader Sync
    const cGroup = centerGroupRef.current;
    if (cGroup) {
      const arrivalScale = director.arrivalCompleted
        ? 1
        : THREE.MathUtils.smoothstep(snap.arrivalProgress, 0.62, 0.98);

      if (arrivalScale <= 0.01) {
        cGroup.visible = false;
      } else {
        cGroup.visible = true;
        const slotPose = evaluateSpatialSlot(
          activeIdx,
          archiveTick.scrollPos,
          archiveEngine.config,
          isMobile,
        );

        // Blend smoothly between curved archive slot and centered inspection origin
        const wx = THREE.MathUtils.lerp(slotPose.worldX, 0, snap.inspectionBlend);
        const wy = THREE.MathUtils.lerp(
          slotPose.worldY + Math.sin(elapsed * 1.35) * 0.035,
          activeWeapon.orientation.inspectOffsetY,
          snap.inspectionBlend,
        );
        const wz = THREE.MathUtils.lerp(slotPose.worldZ, 0, snap.inspectionBlend);
        cGroup.position.set(wx, wy, wz);

        const targetScale =
          THREE.MathUtils.lerp(
            slotPose.scale,
            activeWeapon.orientation.inspectTargetHeight / 1.65,
            snap.inspectionBlend,
          ) * arrivalScale;
        cGroup.scale.setScalar(Math.max(0.001, targetScale));

        if (centerOrientRef.current) {
          const ori = activeWeapon.orientation;
          const idleTurn =
            inInspectNow || director.dragging
              ? 0
              : Math.sin(elapsed * 0.62) * 0.16;
          centerOrientRef.current.rotation.set(
            ori.archivePitchRad * (1 - snap.inspectionBlend * 0.4) + pointerNdc.y * 0.06 * (1 - snap.inspectionBlend),
            ori.archiveYawRad + idleTurn + pointerNdc.x * 0.12 * (1 - snap.inspectionBlend),
            ori.archiveRollRad * (1 - snap.inspectionBlend * 0.5),
          );
        }
      }
    }

    // Sync active & outgoing erosion uniforms + explosion offsets
    const inst = activeInstRef.current;
    const outInst = outgoingInstRef.current;
    const simTick = Math.floor(elapsed * 20);

    if (inst) {
      const isReconstructing = snap.transition.active;
      const reconstructErosion = isReconstructing
        ? 1 - THREE.MathUtils.smoothstep(snap.transition.progress, 0.36, 0.94)
        : 0;
      inst.uniforms.uErosionProgress.value = reconstructErosion;
      inst.uniforms.uBrightness.value = 1;
      inst.group.visible = !isReconstructing || snap.transition.progress > 0.32;

      applyExplodedInspectionState(
        inst,
        snap.explosionAmount,
        profile.explodeMaxOffset,
      );
      inst.updateAnimation(elapsed, simTick, activeWeapon.visualFx.primaryHex);
    }

    if (outInst) {
      if (snap.transition.active && snap.transition.progress < 0.62) {
        outInst.group.visible = true;
        outInst.uniforms.uErosionProgress.value = THREE.MathUtils.smoothstep(
          snap.transition.progress,
          0.02,
          0.54,
        );
        outInst.updateAnimation(elapsed, simTick);
      } else {
        outInst.group.visible = false;
      }
    }

    // 5. GPU Reality Fracture Engine (Weapon -> Weapon Transition only; idle & arrival stay crystal clear)
    if (director.arrivalCompleted && snap.transition.active) {
      const pairKey = `${snap.transition.fromId}->${snap.transition.toId}`;
      const fromCloud = weaponAssetManager.getCachedCloud(snap.transition.fromId);
      const toCloud = weaponAssetManager.getCachedCloud(snap.transition.toId);

      if (pairKey !== lastFractureKeyRef.current && (fromCloud || toCloud)) {
        fractureEngine.configureWeaponTransition(
          fromCloud,
          toCloud,
          budget.fractureFragments,
        );
        lastFractureKeyRef.current = pairKey;
      }

      if (centerGroupRef.current && centerOrientRef.current) {
        fractureEngine.mesh.position.copy(centerGroupRef.current.position);
        fractureEngine.mesh.rotation.copy(centerOrientRef.current.rotation);
        fractureEngine.mesh.scale.copy(centerGroupRef.current.scale);
      }

      const toEntry = WEAPONS_BY_ID[snap.transition.toId] ?? activeWeapon;
      const toProfile = ARSENAL_PROFILES_BY_ID[toEntry.id] ?? profile;

      fractureEngine.updateFrame({
        active: true,
        progress: snap.transition.progress,
        elapsedSec: elapsed,
        fracture: toProfile.fracture,
        accentHex: toEntry.visualFx.primaryHex,
        glowHex: toEntry.visualFx.glowHex,
        isArrivalMode: false,
        isArrivalShatter: false,
      });
    } else {
      lastFractureKeyRef.current = '';
      fractureEngine.updateFrame({
        active: false,
        progress: 1,
        elapsedSec: elapsed,
        fracture: profile.fracture,
        accentHex: activeWeapon.visualFx.primaryHex,
        glowHex: activeWeapon.visualFx.glowHex,
        isArrivalMode: false,
        isArrivalShatter: false,
      });
    }
  });

  return (
    <>
      <color attach="background" args={['#000000']} />
      <fog attach="fog" args={['#000000', 9.2, 23]} />

      <StudioEnvironment />

      {/* Dynamic Multi-Rig Weapon Lighting */}
      <directionalLight
        ref={keyLightRef}
        position={[3.4, 5.4, 4.6]}
        intensity={2.2}
        castShadow={budget.enableShadows}
        shadow-mapSize-width={budget.shadowMapSize}
        shadow-mapSize-height={budget.shadowMapSize}
      />
      <directionalLight
        ref={fillLightRef}
        position={[-4.5, 2.2, 2.8]}
        intensity={0.95}
      />
      <directionalLight
        ref={rimLightRef}
        position={[-2.8, 4.2, -4.6]}
        intensity={2.2}
      />
      <pointLight ref={accentLightRef} position={[0, 1.2, 2.4]} intensity={1.4} distance={10} />
      <spotLight
        ref={arrivalSpotRef}
        position={[1.5, 3.8, 5.6]}
        angle={0.44}
        penumbra={0.72}
        distance={16}
        color="#E0A45B"
        intensity={0}
      />
      <ambientLight ref={ambientLightRef} intensity={0.14} />

      {/* Living 3D Curved Background Typography behind Weapons */}
      <mesh
        ref={typoMeshRef}
        geometry={typography.geometry}
        material={typography.material}
        position={[0, 0.1, -2.05]}
      />

      {/* Neighboring Archive Weapons curving smoothly into black depth */}
      <group>
        {wingSlots.map((slot) => (
          <WingArchiveSlot
            key={slot.weapon.id}
            weapon={slot.weapon}
            slotIndex={slot.slotIndex}
            archiveEngine={archiveEngine}
            director={director}
            isMobile={isMobile}
            onSelect={(id) => onSelectWeaponById(id, false)}
          />
        ))}
      </group>

      {/* Active Centerpiece Weapon (Archive Center + Inspection + Exploded View) */}
      <group
        ref={centerGroupRef}
        onPointerOver={(e) => {
          e.stopPropagation();
          if (director.arrivalCompleted) {
            interactionBus.setTransientInteraction({
              mode:
                director.inspectionTarget > 0.5
                  ? explosionSlider > 0.02
                    ? 'exploded-inspection'
                    : 'model-rotation'
                  : 'weapon-selection',
              accentHex: activeWeapon.visualFx.primaryHex,
              label:
                director.inspectionTarget > 0.5
                  ? null
                  : 'Inspect',
              source: 'weapons-center-hover',
            });
          }
        }}
        onPointerOut={() => {
          interactionBus.clearTransientIfSource('weapons-center-hover');
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (director.arrivalCompleted && director.inspectionTarget < 0.5) {
            onSelectWeaponById(activeWeapon.id, true);
          }
        }}
      >
        <group ref={centerOrientRef}>
          <group ref={incomingHolderRef} />
          <group ref={outgoingHolderRef} />
        </group>
      </group>

      {/* Pooled GPU Reality Fracture InstancedMesh (idle = hidden, zero permanent cubes) */}
      <primitive object={fractureEngine.mesh} />

      {/* 360° Free Orbit Controls exclusively during Inspection */}
      {director.inspectionTarget > 0.5 && (
        <OrbitControls
          ref={orbitRef}
          enableDamping
          dampingFactor={0.075}
          enablePan={false}
          minDistance={activeWeapon.orientation.inspectMinDist}
          maxDistance={activeWeapon.orientation.inspectMaxDist}
          minPolarAngle={0.08}
          maxPolarAngle={Math.PI - 0.08}
          onStart={() => {
            interactionBus.setTransientInteraction({
              mode:
                explosionSlider > 0.02 ? 'exploded-inspection' : 'model-rotation',
              accentHex: activeWeapon.visualFx.primaryHex,
              source: 'weapons-orbit',
            });
          }}
          onEnd={() => {
            interactionBus.clearTransientIfSource('weapons-orbit');
          }}
        />
      )}
    </>
  );
};

export const WeaponsStage3D: React.FC<WeaponsStage3DProps> = (props) => {
  const { capabilities, profile, isPageVisible } = usePerformance();
  const [contextLost, setContextLost] = useState(false);
  const [isInView, setIsInView] = useState(true);
  const stageContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = stageContainerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.target === el) {
            setIsInView(entry.isIntersecting);
          }
        }
      },
      { threshold: 0.02 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const qualityManager = useMemo(() => new AdaptiveQualityManager(), []);
  const budget = useMemo(
    () => qualityManager.resolveBudget(capabilities, profile),
    [qualityManager, capabilities, profile],
  );

  if (contextLost) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#000000] text-xs font-mono-tech uppercase tracking-[0.22em] text-[#8E8A96]">
        WebGL context interrupted — restore viewport to resume Arsenal X.
      </div>
    );
  }

  return (
    <div ref={stageContainerRef} className="relative w-full h-full">
      <WebGLErrorBoundary
        fallback={
          <div className="w-full h-full flex items-center justify-center bg-[#000000] text-xs font-mono-tech uppercase tracking-[0.22em] text-[#8E8A96]">
            Arsenal X requires WebGL hardware acceleration.
          </div>
        }
      >
        <Canvas
          frameloop={isPageVisible && isInView ? 'always' : 'never'}
          shadows={budget.enableShadows}
          dpr={budget.dpr}
          gl={{
            antialias: !budget.isSoftwareGl,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: profile.toneMappingExposure,
          }}
          camera={{ fov: 38, near: 0.1, far: 60, position: [0, 0.24, 7.35] }}
          onCreated={({ gl }) => {
            gl.setClearColor('#000000', 1);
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
          <ArsenalSceneContent
            {...props}
            qualityManager={qualityManager}
            budget={budget}
          />

          {budget.enableBloom && !budget.isSoftwareGl && (
            <ThreeRealmsPostProcessing
              profile={profile}
              isSoftwareGl={budget.isSoftwareGl}
            />
          )}
        </Canvas>
      </WebGLErrorBoundary>
    </div>
  );
};
