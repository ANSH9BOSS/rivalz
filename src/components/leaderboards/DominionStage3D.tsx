import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type {
  LeaderboardCategory,
  LeaderboardPlayerEntry,
  LeaderboardTeamEntry,
  PlayerSkinContract,
  TeamBannerSpec,
} from '../../types/rivalzCore';
import {
  createMinecraftSkinRig,
  type CharacterPoseMode,
  type MinecraftSkinRigHandle,
} from '../../engine/minecraft/MinecraftSkinEngine';
import { getMinecraftBannerTexture } from '../../engine/minecraft/MinecraftBannerTexture';
import { CinematicCameraDirector } from '../../engine/motion/CameraDirector';
import { StudioEnvironment } from '../../engine/rendering/StudioEnvironment';
import { WebGLErrorBoundary } from '../../engine/rendering/WebGLCanvasHost';
import { attachWebGLContextSafety } from '../../engine/rendering/webglContextSafety';
import { usePerformance } from '../../engine/performance/PerformanceContext';

export type DominionEntry =
  | {
      kind: 'player';
      key: string;
      rank: number;
      entry: LeaderboardPlayerEntry;
    }
  | {
      kind: 'team';
      key: string;
      rank: number;
      entry: LeaderboardTeamEntry;
    };

export function getDominionRankAccent(rank: number): string {
  if (rank === 1) return '#F2BC45';
  if (rank === 2) return '#DCE4F0';
  if (rank === 3) return '#CD7F32';
  return '#8429E8';
}

// Pre-allocated scratch objects to guarantee zero per-frame allocations inside useFrame
const SCRATCH_CAM_POS = new THREE.Vector3();
const SCRATCH_CAM_LOOK = new THREE.Vector3();
const SCRATCH_TARGET_COLOR = new THREE.Color();

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 8, half, half, half);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.88)');
  grad.addColorStop(0.42, 'rgba(0, 0, 0, 0.45)');
  grad.addColorStop(0.76, 'rgba(0, 0, 0, 0.12)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createStudioFloorGlowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 10, half, half, half);
  grad.addColorStop(0, 'rgba(26, 22, 36, 0.45)');
  grad.addColorStop(0.5, 'rgba(12, 10, 18, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface TeamBannerStandard3DProps {
  banner: TeamBannerSpec | null;
  reducedMotion: boolean;
}

const TeamBannerStandard3D: React.FC<TeamBannerStandard3DProps> = ({
  banner,
  reducedMotion,
}) => {
  const clothRef = useRef<THREE.Mesh>(null);
  const texture = useMemo(() => getMinecraftBannerTexture(banner), [banner]);

  useFrame((state) => {
    if (!clothRef.current || reducedMotion) return;
    clothRef.current.rotation.x = Math.sin(state.clock.elapsedTime * 1.45) * 0.028;
  });

  return (
    <group position={[-0.78, 0, -0.42]} rotation={[0, 0.28, 0]}>
      {/* Grounded matte obsidian base & upright pole (flush at y=0) */}
      <mesh position={[0, 0.02, 0]} receiveShadow>
        <cylinderGeometry args={[0.1, 0.12, 0.04, 8]} />
        <meshStandardMaterial color="#100F16" roughness={0.65} metalness={0.35} />
      </mesh>
      <mesh position={[0, 1.02, 0]} castShadow>
        <cylinderGeometry args={[0.022, 0.025, 2.0, 8]} />
        <meshStandardMaterial color="#1B1924" roughness={0.45} metalness={0.6} />
      </mesh>
      {/* Crossbar */}
      <mesh position={[0, 1.98, 0.02]} castShadow>
        <boxGeometry args={[0.62, 0.036, 0.036]} />
        <meshStandardMaterial color="#272434" roughness={0.4} metalness={0.65} />
      </mesh>
      {/* Woven Banner Cloth */}
      <mesh ref={clothRef} position={[0, 1.38, 0.036]} castShadow>
        <boxGeometry args={[0.54, 1.12, 0.018]} />
        <meshStandardMaterial
          map={texture}
          roughness={0.84}
          metalness={0.04}
        />
      </mesh>
    </group>
  );
};

interface ActiveStageRigEntry {
  key: string;
  primaryRig: MinecraftSkinRigHandle;
  flankers: Array<{
    rig: MinecraftSkinRigHandle;
    x: number;
    z: number;
    yaw: number;
  }>;
  progress: number;
  phase: 'entering' | 'active' | 'exiting';
  direction: 1 | -1;
}

function buildEntryRigBundle(
  entry: DominionEntry,
  focusedMemberUuid?: string | null,
): {
  primaryRig: MinecraftSkinRigHandle;
  flankers: Array<{
    rig: MinecraftSkinRigHandle;
    x: number;
    z: number;
    yaw: number;
  }>;
} {
  if (entry.kind === 'player') {
    const primaryRig = createMinecraftSkinRig({
      skin: entry.entry.skin,
      blockUnit: 0.92,
      initialPose: 'standing_idle',
    });
    return { primaryRig, flankers: [] };
  }

  const team = entry.entry;
  const membersPool = team.membersPreview;
  const focusedMember = focusedMemberUuid
    ? membersPool.find((m) => m.uuid === focusedMemberUuid)
    : null;

  const primarySkin: PlayerSkinContract =
    focusedMember?.skin ?? team.leader.skin;
  const primaryUuid = focusedMember?.uuid ?? team.leader.uuid;

  const primaryRig = createMinecraftSkinRig({
    skin: primarySkin,
    blockUnit: 0.92,
    initialPose: 'standing_idle',
  });

  // Up to 2 flanking teammates grounded beside the focal character
  const flankSkins: PlayerSkinContract[] = [];
  if (primaryUuid !== team.leader.uuid) {
    flankSkins.push(team.leader.skin);
  }
  for (const m of membersPool) {
    if (m.uuid !== primaryUuid && m.uuid !== team.leader.uuid) {
      flankSkins.push(m.skin);
    }
    if (flankSkins.length >= 2) break;
  }

  const offsets = [
    { x: -0.78, z: -0.52, yaw: 0.22 },
    { x: 0.78, z: -0.52, yaw: -0.22 },
  ];

  const flankers = flankSkins.map((skin, idx) => {
    const pos = offsets[idx] ?? { x: 0.85, z: -0.6, yaw: -0.2 };
    const rig = createMinecraftSkinRig({
      skin,
      blockUnit: 0.82,
      initialPose: 'standing_idle',
    });
    rig.root.position.set(pos.x, 0, pos.z);
    rig.root.rotation.y = pos.yaw;
    return { rig, x: pos.x, z: pos.z, yaw: pos.yaw };
  });

  return { primaryRig, flankers };
}

function disposeBundle(bundle: ActiveStageRigEntry, parent: THREE.Group | null): void {
  parent?.remove(bundle.primaryRig.root);
  bundle.primaryRig.dispose();
  bundle.flankers.forEach((f) => {
    parent?.remove(f.rig.root);
    f.rig.dispose();
  });
}

interface DominionSceneProps {
  activeEntry: DominionEntry;
  direction: 1 | -1;
  inspecting: boolean;
  focusedMemberUuid: string | null;
  reducedMotion: boolean;
  resetYawSignal: number;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  dragYawRef: React.MutableRefObject<number>;
  dragVelocityRef: React.MutableRefObject<number>;
  isDraggingRef: React.MutableRefObject<boolean>;
  onRotatedChange: (rotated: boolean) => void;
}

const DEFAULT_HERO_YAW = 0.16;

const DominionScene: React.FC<DominionSceneProps> = ({
  activeEntry,
  direction,
  inspecting,
  focusedMemberUuid,
  reducedMotion,
  resetYawSignal,
  pointerRef,
  dragYawRef,
  dragVelocityRef,
  isDraggingRef,
  onRotatedChange,
}) => {
  const { camera, size } = useThree();
  const showcasePivotRef = useRef<THREE.Group>(null);
  const rigMountRef = useRef<THREE.Group>(null);
  const rimLightRef = useRef<THREE.PointLight>(null);
  const plinthEdgeMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const cameraDirectorRef = useRef(new CinematicCameraDirector());
  const bundlesRef = useRef<ActiveStageRigEntry[]>([]);
  const lastRotatedReportedRef = useRef(false);
  const resettingYawRef = useRef(false);

  const contactShadowTex = useMemo(() => createContactShadowTexture(), []);
  const floorGlowTex = useMemo(() => createStudioFloorGlowTexture(), []);

  useEffect(() => {
    return () => {
      contactShadowTex.dispose();
      floorGlowTex.dispose();
    };
  }, [contactShadowTex, floorGlowTex]);

  useEffect(() => {
    if (resetYawSignal > 0) {
      resettingYawRef.current = true;
      dragVelocityRef.current = 0;
    }
  }, [resetYawSignal, dragVelocityRef]);

  const targetAccent = useMemo(
    () => getDominionRankAccent(activeEntry.rank),
    [activeEntry.rank],
  );

  // Coordinated Character Swap Timeline (prev exits smoothly, new enters smoothly, zero teleportation)
  const bundleIdentityKey = `${activeEntry.key}::${activeEntry.kind === 'team' ? focusedMemberUuid ?? 'leader' : 'self'}`;

  useEffect(() => {
    const mount = rigMountRef.current;
    if (!mount) return;

    const existing = bundlesRef.current;
    // Mark current active as exiting; immediately clean up any older already-exiting rigs
    const nextList: ActiveStageRigEntry[] = [];
    for (const item of existing) {
      if (item.key === bundleIdentityKey && item.phase !== 'exiting') {
        item.phase = 'active';
        return;
      }
      if (item.phase === 'exiting') {
        disposeBundle(item, mount);
      } else {
        item.phase = 'exiting';
        item.progress = 0;
        item.direction = direction;
        nextList.push(item);
      }
    }

    const built = buildEntryRigBundle(activeEntry, focusedMemberUuid);
    const hasOutgoing = nextList.length > 0;
    const startOffset = hasOutgoing ? 0.36 * direction : 0;

    built.primaryRig.root.position.set(startOffset, 0, hasOutgoing ? 0.34 : 0);
    built.primaryRig.root.scale.setScalar(hasOutgoing ? 0.94 : 1);
    mount.add(built.primaryRig.root);
    built.flankers.forEach((f) => {
      f.rig.root.position.set(f.x + startOffset * 0.6, 0, f.z);
      f.rig.root.scale.setScalar(hasOutgoing ? 0.92 : 1);
      mount.add(f.rig.root);
    });

    nextList.push({
      key: bundleIdentityKey,
      primaryRig: built.primaryRig,
      flankers: built.flankers,
      progress: hasOutgoing ? 0 : 1,
      phase: hasOutgoing ? 'entering' : 'active',
      direction,
    });

    bundlesRef.current = nextList;
  }, [bundleIdentityKey, activeEntry, focusedMemberUuid, direction]);

  // Cleanup all bundles on unmount
  useEffect(() => {
    const mount = rigMountRef.current;
    return () => {
      bundlesRef.current.forEach((b) => disposeBundle(b, mount));
      bundlesRef.current = [];
    };
  }, []);

  useFrame((state, delta) => {
    const dt = Math.min(0.05, Math.max(0.001, delta));
    const elapsed = reducedMotion ? 0 : state.clock.elapsedTime;
    const mount = rigMountRef.current;

    // 1. Damped rim accent light & plinth hairline tint
    SCRATCH_TARGET_COLOR.set(targetAccent);
    if (rimLightRef.current) {
      rimLightRef.current.color.lerp(SCRATCH_TARGET_COLOR, Math.min(1, dt * 6));
    }
    if (plinthEdgeMatRef.current) {
      plinthEdgeMatRef.current.color.lerp(SCRATCH_TARGET_COLOR, Math.min(1, dt * 6));
    }

    // 2. Smooth user rotation inertia + reset back to DEFAULT_HERO_YAW
    if (resettingYawRef.current) {
      dragYawRef.current = THREE.MathUtils.damp(dragYawRef.current, DEFAULT_HERO_YAW, 9, dt);
      if (Math.abs(dragYawRef.current - DEFAULT_HERO_YAW) < 0.004) {
        dragYawRef.current = DEFAULT_HERO_YAW;
        resettingYawRef.current = false;
      }
    } else if (!isDraggingRef.current && Math.abs(dragVelocityRef.current) > 0.0001) {
      dragYawRef.current += dragVelocityRef.current * dt * 60;
      dragVelocityRef.current *= Math.pow(0.88, dt * 60);
    }

    if (showcasePivotRef.current) {
      showcasePivotRef.current.rotation.y = THREE.MathUtils.damp(
        showcasePivotRef.current.rotation.y,
        dragYawRef.current,
        12,
        dt,
      );
    }

    const normalizedDelta = Math.abs(
      ((dragYawRef.current - DEFAULT_HERO_YAW + Math.PI) % (Math.PI * 2)) - Math.PI,
    );
    const rotated = normalizedDelta > 0.08;
    if (rotated !== lastRotatedReportedRef.current) {
      lastRotatedReportedRef.current = rotated;
      onRotatedChange(rotated);
    }

    // 3. Coordinated Character Swap Transitions + Articulated Animation
    const poseMode: CharacterPoseMode = inspecting ? 'selected_inspect' : 'standing_idle';
    const remaining: ActiveStageRigEntry[] = [];

    for (const bundle of bundlesRef.current) {
      if (bundle.phase === 'entering') {
        bundle.progress = reducedMotion
          ? 1
          : Math.min(1, bundle.progress + dt * 3.8);
        const ease = 1 - Math.pow(1 - bundle.progress, 3);
        const offset = (1 - ease) * 0.36 * bundle.direction;
        const zOff = (1 - ease) * 0.34;
        const sc = 0.94 + 0.06 * ease;
        bundle.primaryRig.root.position.set(offset, 0, zOff);
        bundle.primaryRig.root.scale.setScalar(sc);
        bundle.flankers.forEach((f) => {
          f.rig.root.position.set(f.x + offset * 0.65, 0, f.z + zOff * 0.5);
          f.rig.root.scale.setScalar(0.92 + 0.08 * ease);
        });
        if (bundle.progress >= 1) {
          bundle.phase = 'active';
        }
      } else if (bundle.phase === 'exiting') {
        bundle.progress = reducedMotion
          ? 1
          : Math.min(1, bundle.progress + dt * 4.6);
        const ease = Math.pow(bundle.progress, 2);
        const offset = -ease * 0.36 * bundle.direction;
        const zOff = -ease * 0.45;
        const sc = 1 - 0.1 * ease;
        bundle.primaryRig.root.position.set(offset, -ease * 0.04, zOff);
        bundle.primaryRig.root.scale.setScalar(sc);
        bundle.flankers.forEach((f) => {
          f.rig.root.position.set(f.x + offset * 0.65, -ease * 0.04, f.z + zOff * 0.5);
          f.rig.root.scale.setScalar(1 - 0.12 * ease);
        });
        if (bundle.progress >= 1) {
          disposeBundle(bundle, mount);
          continue;
        }
      } else {
        bundle.primaryRig.root.position.set(0, 0, 0);
        bundle.primaryRig.root.scale.setScalar(1);
      }

      bundle.primaryRig.updateAnimation({
        elapsedSec: elapsed,
        dt,
        pose: poseMode,
        pointerX: pointerRef.current.x,
        pointerY: pointerRef.current.y,
        subdued: bundle.phase === 'exiting',
      });

      bundle.flankers.forEach((f, idx) => {
        f.rig.updateAnimation({
          elapsedSec: elapsed + idx * 1.4,
          dt,
          pose: 'standing_idle',
          pointerX: pointerRef.current.x * 0.35,
          pointerY: pointerRef.current.y * 0.35,
          subdued: true,
        });
      });

      remaining.push(bundle);
    }
    bundlesRef.current = remaining;

    // 4. Camera Framing & Smooth Inspection Zoom
    const isDesktop = size.width >= 1024;
    const isTeam = activeEntry.kind === 'team';

    if (inspecting) {
      if (isDesktop) {
        // Shift camera target right so character sits gracefully left-of-center while inspection panel opens right
        SCRATCH_CAM_POS.set(0.55, 1.15, isTeam ? 3.85 : 3.25);
        SCRATCH_CAM_LOOK.set(0.58, 0.96, 0);
      } else {
        SCRATCH_CAM_POS.set(0.28, 1.14, isTeam ? 4.3 : 3.75);
        SCRATCH_CAM_LOOK.set(0, 0.62, 0);
      }
    } else if (isDesktop) {
      SCRATCH_CAM_POS.set(0.36, 1.2, isTeam ? 4.85 : 4.25);
      SCRATCH_CAM_LOOK.set(0, 0.92, 0);
    } else {
      SCRATCH_CAM_POS.set(0.26, 1.15, isTeam ? 5.1 : 4.55);
      SCRATCH_CAM_LOOK.set(0, 0.7, 0);
    }

    cameraDirectorRef.current.stepCameraRig(
      camera,
      dt,
      {
        position: SCRATCH_CAM_POS,
        lookAt: SCRATCH_CAM_LOOK,
        parallaxX: reducedMotion || inspecting ? 0 : pointerRef.current.x * 0.08,
        parallaxY: reducedMotion || inspecting ? 0 : pointerRef.current.y * 0.045,
        positionLambda: 6.4,
        orientationLambda: 7.2,
        fov: inspecting ? 32 : 35,
        fovLambda: 6.0,
      },
      reducedMotion,
    );
  });

  return (
    <>
      <color attach="background" args={['#000000']} />
      <StudioEnvironment />

      {/* Controlled studio 3-point lighting: crisp neutral key + soft fill + restrained rank rim */}
      <hemisphereLight args={['#D8DCE8', '#040407', 0.42]} />
      <directionalLight
        position={[2.4, 4.2, 3.6]}
        intensity={2.05}
        color="#F8FAFC"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={0.5}
        shadow-camera-far={12}
        shadow-camera-left={-2.2}
        shadow-camera-right={2.2}
        shadow-camera-top={2.4}
        shadow-camera-bottom={-2.2}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[-2.6, 1.8, 2.2]} intensity={0.52} color="#CBD5E1" />
      <pointLight
        ref={rimLightRef}
        position={[-2.1, 2.1, -2.0]}
        intensity={2.8}
        distance={8.5}
        decay={2}
        color={targetAccent}
      />

      {/* Interactive Showcase Root centered at (0,0,0) */}
      <group ref={showcasePivotRef} rotation={[0, DEFAULT_HERO_YAW, 0]}>
        {/* Matte dark studio floor vignette fading into pure black */}
        <mesh position={[0, -0.089, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[7.2, 7.2]} />
          <meshBasicMaterial
            map={floorGlowTex}
            transparent
            depthWrite={false}
          />
        </mesh>

        {/* Minimal grounded matte plinth (top surface sits flush at y = 0.000) */}
        <mesh position={[0, -0.045, 0]} receiveShadow>
          <cylinderGeometry
            args={[
              activeEntry.kind === 'team' ? 1.45 : 0.92,
              activeEntry.kind === 'team' ? 1.56 : 1.02,
              0.09,
              8,
            ]}
          />
          <meshStandardMaterial
            color="#0B0A0F"
            roughness={0.78}
            metalness={0.22}
            envMapIntensity={0.45}
          />
        </mesh>

        {/* Restrained chamfer hairline on plinth edge (subtle, never neon) */}
        <mesh position={[0, 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry
            args={[
              activeEntry.kind === 'team' ? 1.42 : 0.89,
              activeEntry.kind === 'team' ? 1.445 : 0.915,
              8,
            ]}
          />
          <meshBasicMaterial
            ref={plinthEdgeMatRef}
            color={targetAccent}
            transparent
            opacity={0.26}
          />
        </mesh>

        {/* Soft radial contact shadow directly under focal character feet */}
        <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1.35, 1.35]} />
          <meshBasicMaterial
            map={contactShadowTex}
            transparent
            depthWrite={false}
          />
        </mesh>

        {/* Team Banner Standard when viewing Team ELO */}
        {activeEntry.kind === 'team' && (
          <TeamBannerStandard3D
            banner={activeEntry.entry.banner}
            reducedMotion={reducedMotion}
          />
        )}

        {/* Articulated Character Mount */}
        <group ref={rigMountRef} />
      </group>
    </>
  );
};

interface DominionStage3DProps {
  category: LeaderboardCategory;
  activeEntry: DominionEntry;
  direction: 1 | -1;
  inspecting: boolean;
  focusedMemberUuid?: string | null;
  resetYawSignal: number;
  onToggleInspect: () => void;
  onRotatedChange: (rotated: boolean) => void;
  fallback: React.ReactNode;
}

export const DominionStage3D: React.FC<DominionStage3DProps> = ({
  category,
  activeEntry,
  direction,
  inspecting,
  focusedMemberUuid = null,
  resetYawSignal,
  onToggleInspect,
  onRotatedChange,
  fallback,
}) => {
  const { capabilities, isPageVisible } = usePerformance();
  const [contextLost, setContextLost] = useState(false);

  const pointerRef = useRef({ x: 0, y: 0 });
  const dragYawRef = useRef(DEFAULT_HERO_YAW);
  const dragVelocityRef = useRef(0);
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef({ x: 0, lastX: 0, movedPx: 0 });

  // Reset rotation smoothly whenever category switches
  useEffect(() => {
    dragYawRef.current = DEFAULT_HERO_YAW;
    dragVelocityRef.current = 0;
  }, [category]);

  if (!capabilities.webglSupported || contextLost) {
    return <>{fallback}</>;
  }

  return (
    <div
      className="relative h-full w-full touch-pan-y select-none cursor-grab active:cursor-grabbing"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        isDraggingRef.current = true;
        dragVelocityRef.current = 0;
        dragStartRef.current = { x: e.clientX, lastX: e.clientX, movedPx: 0 };
      }}
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          pointerRef.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          pointerRef.current.y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
        }
        if (isDraggingRef.current) {
          const dx = e.clientX - dragStartRef.current.lastX;
          dragStartRef.current.lastX = e.clientX;
          dragStartRef.current.movedPx += Math.abs(dx);
          const radDelta = dx * 0.0085;
          dragYawRef.current += radDelta;
          dragVelocityRef.current = radDelta * 0.65;
        }
      }}
      onPointerUp={() => {
        const wasClick = dragStartRef.current.movedPx < 6;
        isDraggingRef.current = false;
        if (wasClick) {
          onToggleInspect();
        }
      }}
      onPointerCancel={() => {
        isDraggingRef.current = false;
      }}
      onPointerLeave={() => {
        isDraggingRef.current = false;
        pointerRef.current.x = 0;
        pointerRef.current.y = 0;
      }}
      aria-label={`Interactive 3D showcase for ${
        activeEntry.kind === 'player'
          ? activeEntry.entry.username
          : activeEntry.entry.name
      }`}
    >
      <WebGLErrorBoundary fallback={<>{fallback}</>}>
        <Canvas
          shadows
          dpr={
            capabilities.isSoftwareGl
              ? 1
              : capabilities.isMobileViewport
                ? [1, 1.35]
                : [1, 1.75]
          }
          frameloop={isPageVisible ? 'always' : 'never'}
          camera={{ fov: 35, near: 0.1, far: 30, position: [0.36, 1.2, 4.25] }}
          gl={{
            antialias: !capabilities.isSoftwareGl,
            alpha: false,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.05,
          }}
          onCreated={({ gl }) => {
            attachWebGLContextSafety(
              gl.domElement,
              () => setContextLost(true),
              () => setContextLost(false),
            );
          }}
        >
          <DominionScene
            activeEntry={activeEntry}
            direction={direction}
            inspecting={inspecting}
            focusedMemberUuid={focusedMemberUuid}
            reducedMotion={capabilities.reducedMotion}
            resetYawSignal={resetYawSignal}
            pointerRef={pointerRef}
            dragYawRef={dragYawRef}
            dragVelocityRef={dragVelocityRef}
            isDraggingRef={isDraggingRef}
            onRotatedChange={onRotatedChange}
          />
        </Canvas>
      </WebGLErrorBoundary>
    </div>
  );
};
