import React, { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { loadDragonEgg3D } from '../RankedAssetModels';
import {
  computeDragonEggLocatorState,
  type DragonEggLocatorFrame,
} from './dragonEggLocator';

function disposeGroupResources(group: THREE.Group): void {
  const mats = new Set<THREE.Material>();
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      const arr = Array.isArray(obj.material) ? obj.material : [obj.material];
      arr.forEach((m) => m && mats.add(m));
    }
  });
  mats.forEach((m) => m.dispose());
}

interface DragonEggChapter3DProps {
  active: boolean;
  enterWeight: number;
  targetYawDegRef: React.MutableRefObject<number>;
  resetSignal: number;
  pointerNdcRef: React.MutableRefObject<{ x: number; y: number }>;
  isMobile: boolean;
  reducedMotion: boolean;
  onLocatorFrame: (frame: DragonEggLocatorFrame) => void;
  desiredCamPosOut: THREE.Vector3;
  desiredLookOut: THREE.Vector3;
}

const SCRATCH_PURPLE = new THREE.Color('#9D5CFF');

export const DragonEggChapter3D: React.FC<DragonEggChapter3DProps> = ({
  active,
  enterWeight,
  targetYawDegRef,
  resetSignal,
  pointerNdcRef,
  isMobile,
  reducedMotion,
  onLocatorFrame,
  desiredCamPosOut,
  desiredLookOut,
}) => {
  const rootRef = useRef<THREE.Group>(null);
  const eggMountRef = useRef<THREE.Group>(null);
  const eggModelRef = useRef<THREE.Group | null>(null);

  const keyLightRef = useRef<THREE.DirectionalLight>(null);
  const rimLightRef = useRef<THREE.PointLight>(null);
  const underLightRef = useRef<THREE.PointLight>(null);
  const ambientRef = useRef<THREE.AmbientLight>(null);

  const prevActiveRef = useRef(false);
  const seqTimeRef = useRef(reducedMotion ? 3.0 : 0);
  const smoothedYawDegRef = useRef(0);
  const lastResetSignalRef = useRef(resetSignal);
  const lastHudEmitRef = useRef(-1);

  // Load authentic dragon_egg.glb once and dispose cleanly on unmount
  useEffect(() => {
    let alive = true;
    let builtEgg: THREE.Group | null = null;

    void loadDragonEgg3D().then(({ group }) => {
      if (!alive) {
        disposeGroupResources(group);
        return;
      }
      group.scale.setScalar(1.36);
      builtEgg = group;
      eggModelRef.current = group;
      if (eggMountRef.current) {
        eggMountRef.current.clear();
        eggMountRef.current.add(group);
      }
    });

    return () => {
      alive = false;
      eggMountRef.current?.clear();
      eggModelRef.current = null;
      if (builtEgg) disposeGroupResources(builtEgg);
    };
  }, []);

  // Trigger smooth damped reset to center view (0°)
  useEffect(() => {
    if (lastResetSignalRef.current !== resetSignal) {
      lastResetSignalRef.current = resetSignal;
      targetYawDegRef.current = 0;
    }
  }, [resetSignal, targetYawDegRef]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const w = THREE.MathUtils.clamp(enterWeight, 0, 1);

    if (active && !prevActiveRef.current) {
      seqTimeRef.current = reducedMotion ? 3.0 : 0;
    }
    prevActiveRef.current = active;

    const vis = active ? Math.min(1, w * 1.15) : 0;
    if (rootRef.current) {
      rootRef.current.visible = vis > 0.01;
    }
    if (vis <= 0.01) return;

    if (reducedMotion) {
      seqTimeRef.current = 3.0;
    } else {
      seqTimeRef.current = Math.min(4.0, seqTimeRef.current + dt);
    }
    const seqT = seqTimeRef.current;

    // Authored 7-stage Dragon Egg choreography
    const titleReveal = THREE.MathUtils.smoothstep(seqT, 0.0, 0.42) * vis;
    const eggEmergence = THREE.MathUtils.smoothstep(seqT, 0.22, 1.0) * vis;
    const camApproach = THREE.MathUtils.smoothstep(seqT, 0.42, 1.32);
    const locatorReveal = THREE.MathUtils.smoothstep(seqT, 0.92, 1.48) * vis;
    const indicatorReveal = THREE.MathUtils.smoothstep(seqT, 1.36, 1.84) * vis;
    const interactiveReady = seqT >= 1.72 && w > 0.55;

    // Smoothly damp observer viewing direction from horizontal drag or Reset View
    if (reducedMotion) {
      smoothedYawDegRef.current = targetYawDegRef.current;
    } else {
      smoothedYawDegRef.current = THREE.MathUtils.damp(
        smoothedYawDegRef.current,
        targetYawDegRef.current,
        9.2,
        dt,
      );
    }

    const yawRad = THREE.MathUtils.degToRad(smoothedYawDegRef.current);

    // Controlled subtle purple studio lighting around the Dragon Egg
    if (ambientRef.current) {
      ambientRef.current.intensity = 0.08 * eggEmergence;
    }
    if (keyLightRef.current) {
      keyLightRef.current.intensity = 1.65 * eggEmergence;
      keyLightRef.current.position.set(
        2.2 + pointerNdcRef.current.x * 1.2,
        3.2 + pointerNdcRef.current.y * 0.6,
        3.6,
      );
    }
    if (rimLightRef.current) {
      rimLightRef.current.color.copy(SCRATCH_PURPLE);
      rimLightRef.current.intensity = (6.8 + (reducedMotion ? 0 : Math.sin(t * 1.6) * 0.45)) * eggEmergence;
      // Rotate purple rim azimuth gently with viewing direction & cursor
      const rimAzimuth = -yawRad * 0.45 + pointerNdcRef.current.x * 0.4;
      rimLightRef.current.position.set(
        Math.sin(rimAzimuth) * 2.4,
        1.75 + pointerNdcRef.current.y * 0.45,
        -Math.cos(rimAzimuth) * 2.35,
      );
    }
    if (underLightRef.current) {
      underLightRef.current.intensity = 2.6 * eggEmergence;
    }

    // Centerpiece Dragon Egg placement & cursor-responsive rotation (zero platforms/rings)
    if (eggMountRef.current) {
      const floatY = reducedMotion ? 0 : Math.sin(t * 1.1) * 0.032;
      const emergeScale = THREE.MathUtils.lerp(0.88, 1.0, eggEmergence);
      eggMountRef.current.position.set(0, 0.96 + floatY, 0);
      eggMountRef.current.scale.setScalar(emergeScale);

      const targetEggRotY =
        -yawRad * 0.55 +
        pointerNdcRef.current.x * 0.24 +
        (reducedMotion ? 0 : Math.sin(t * 0.42) * 0.08);
      const targetEggRotX = -pointerNdcRef.current.y * 0.12;

      eggMountRef.current.rotation.y = THREE.MathUtils.damp(
        eggMountRef.current.rotation.y,
        targetEggRotY,
        7.2,
        dt,
      );
      eggMountRef.current.rotation.x = THREE.MathUtils.damp(
        eggMountRef.current.rotation.x,
        targetEggRotX,
        7.2,
        dt,
      );
    }

    // Smooth Stage 03 camera approach + subtle bearing parallax
    const settledZ = isMobile ? 5.15 : 4.25;
    const startZ = isMobile ? 6.95 : 6.25;
    const camZ = THREE.MathUtils.lerp(startZ, settledZ, camApproach);
    const camX = pointerNdcRef.current.x * 0.14;
    const camY = THREE.MathUtils.lerp(1.25, 1.06, camApproach) + pointerNdcRef.current.y * 0.08;

    desiredCamPosOut.set(camX, camY, camZ);
    desiredLookOut.set(0, 0.92, 0);

    // Emit synced locator bar & cinematic reveal state to HUD at ~60Hz during motion / 15Hz idle
    const nowMs = state.clock.elapsedTime;
    const shouldEmit =
      Math.abs(smoothedYawDegRef.current - targetYawDegRef.current) > 0.05 ||
      seqT < 2.1 ||
      nowMs - lastHudEmitRef.current > 0.065;

    if (shouldEmit) {
      lastHudEmitRef.current = nowMs;
      const baseState = computeDragonEggLocatorState(smoothedYawDegRef.current, 0);
      onLocatorFrame({
        ...baseState,
        titleReveal,
        eggEmergence,
        locatorReveal,
        indicatorReveal,
        interactiveReady,
      });
    }
  });

  return (
    <group ref={rootRef} name="DragonEggMinimalStage" visible={false}>
      <ambientLight ref={ambientRef} intensity={0} color="#C4B5FD" />

      <directionalLight
        ref={keyLightRef}
        position={[2.2, 3.2, 3.6]}
        intensity={0}
        color="#E9D5FF"
      />

      {/* Subtle Purple Rim & Under Illumination around Dragon Egg */}
      <pointLight
        ref={rimLightRef}
        position={[0, 1.75, -2.35]}
        intensity={0}
        distance={8.5}
        color="#9D5CFF"
      />
      <pointLight
        ref={underLightRef}
        position={[0, 0.18, 0.9]}
        intensity={0}
        distance={5.5}
        color="#6D28D9"
      />

      {/* Authentic Centered 3D Dragon Egg Model (zero platforms or rings) */}
      <group ref={eggMountRef} position={[0, 0.96, 0]} />
    </group>
  );
};
