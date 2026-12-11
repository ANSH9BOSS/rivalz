import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { RotateCcw } from 'lucide-react';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { PlayerSkinContract, TeamMemberProfileRef } from '../../types/rivalzCore';
import {
  createMinecraftSkinRig,
  type CharacterPoseMode,
  type MinecraftSkinRigHandle,
} from '../../engine/minecraft/MinecraftSkinEngine';
import { computeTeamFormationLayout } from '../../engine/minecraft/teamFormationLayout';
import { StudioEnvironment } from '../../engine/rendering/StudioEnvironment';
import { WebGLErrorBoundary } from '../../engine/rendering/WebGLCanvasHost';
import { attachWebGLContextSafety } from '../../engine/rendering/webglContextSafety';
import { usePerformance } from '../../engine/performance/PerformanceContext';
import { MinecraftHeadAvatar } from './MinecraftHeadAvatar';

function createCompareShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 4, half, half, half);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
  grad.addColorStop(0.5, 'rgba(0, 0, 0, 0.36)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface DualComparePlayerSide {
  id: string;
  label: string;
  skin: PlayerSkinContract;
  accentHex?: string;
}

export interface DualCompareTeamSide {
  id: string;
  name: string;
  leaderUuid: string | null;
  roster: TeamMemberProfileRef[];
  accentHex?: string;
}

type DualCompareProps =
  | {
      mode: 'players';
      left: DualComparePlayerSide;
      right: DualComparePlayerSide;
      pose?: CharacterPoseMode;
      heightClassName?: string;
      onSelectMember?: (uuid: string) => void;
    }
  | {
      mode: 'teams';
      left: DualCompareTeamSide;
      right: DualCompareTeamSide;
      pose?: CharacterPoseMode;
      heightClassName?: string;
      onSelectMember?: (uuid: string) => void;
    };

interface CompareNode {
  uuid: string;
  rig: MinecraftSkinRigHandle;
  shadow: THREE.Mesh;
  phaseOffset: number;
  isLeader: boolean;
}

const SCRATCH_RAYCASTER = new THREE.Raycaster();
SCRATCH_RAYCASTER.layers.set(1);
const SCRATCH_NDC = new THREE.Vector2();

const DualCompareScene: React.FC<{
  props: DualCompareProps;
  reducedMotion: boolean;
  resetSignal: number;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  onMovedChange: (moved: boolean) => void;
  onHoverInfo: (info: { username: string; role: string; side: 'left' | 'right' } | null) => void;
}> = ({ props, reducedMotion, resetSignal, pointerRef, onMovedChange, onHoverInfo }) => {
  const { size, camera } = useThree();
  const mountRef = useRef<THREE.Group>(null);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const nodesRef = useRef<{
    left: CompareNode[];
    right: CompareNode[];
    memberMeta: Map<string, { username: string; role: string; side: 'left' | 'right' }>;
  }>({ left: [], right: [], memberMeta: new Map() });
  const movedReportedRef = useRef(false);

  const shadowTex = useMemo(() => createCompareShadowTexture(), []);
  const shadowGeo = useMemo(() => new THREE.PlaneGeometry(1.16, 1.16), []);
  const shadowMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
      }),
    [shadowTex],
  );

  useEffect(() => {
    return () => {
      shadowGeo.dispose();
      shadowMat.dispose();
      shadowTex.dispose();
    };
  }, [shadowGeo, shadowMat, shadowTex]);

  const isMobile = size.width < 900;

  // Compute layouts for teams or dual players
  const scenePlan = useMemo(() => {
    if (props.mode === 'players') {
      const wingX = isMobile ? 0.9 : 1.18;
      return {
        wingOffsetX: wingX,
        leftPlinthRadius: 0.84,
        rightPlinthRadius: 0.84,
        camPos: [0, 0.35, isMobile ? 5.2 : 4.65] as [number, number, number],
        camLook: [0, 0.08, 0] as [number, number, number],
        leftSlots: [
          {
            uuid: props.left.id,
            username: props.left.label,
            role: 'Contender A',
            skin: props.left.skin,
            x: -wingX,
            z: 0,
            yaw: 0.28,
            scale: 0.92,
            isLeader: true,
            phaseOffset: 0,
          },
        ],
        rightSlots: [
          {
            uuid: props.right.id,
            username: props.right.label,
            role: 'Contender B',
            skin: props.right.skin,
            x: wingX,
            z: 0,
            yaw: -0.28,
            scale: 0.92,
            isLeader: true,
            phaseOffset: 0.7,
          },
        ],
      };
    }

    const leftLayout = computeTeamFormationLayout(
      props.left.roster,
      props.left.leaderUuid,
      true,
    );
    const rightLayout = computeTeamFormationLayout(
      props.right.roster,
      props.right.leaderUuid,
      true,
    );

    const maxHalfW = Math.max(
      leftLayout.bounds.halfWidth,
      rightLayout.bounds.halfWidth,
      1.2,
    );
    const wingGap = maxHalfW + 0.85;
    const maxDepth = Math.max(leftLayout.bounds.depth, rightLayout.bounds.depth, 1.2);
    const totalHalfSpan = wingGap + maxHalfW;
    const camZ = Math.max(6.2, totalHalfSpan * (isMobile ? 2.1 : 1.65) + maxDepth * 0.45);
    const camY = THREE.MathUtils.clamp(1.1 + (camZ - 6.2) * 0.14, 1.1, 2.8);

    return {
      wingOffsetX: wingGap,
      leftPlinthRadius: leftLayout.plinthRadius,
      rightPlinthRadius: rightLayout.plinthRadius,
      camPos: [0, camY, camZ] as [number, number, number],
      camLook: [0, 0.2, -maxDepth * 0.25] as [number, number, number],
      leftSlots: leftLayout.slots.map((s) => ({
        uuid: s.member.uuid,
        username: s.member.username,
        role: s.member.role,
        skin: s.member.skin,
        x: s.x - wingGap,
        z: s.z,
        yaw: s.yaw + 0.2,
        scale: s.scale * 0.88,
        isLeader: s.isLeader,
        phaseOffset: s.phaseOffset,
      })),
      rightSlots: rightLayout.slots.map((s) => ({
        uuid: s.member.uuid,
        username: s.member.username,
        role: s.member.role,
        skin: s.member.skin,
        x: s.x + wingGap,
        z: s.z,
        yaw: s.yaw - 0.2,
        scale: s.scale * 0.88,
        isLeader: s.isLeader,
        phaseOffset: s.phaseOffset,
      })),
    };
  }, [props, isMobile]);

  useEffect(() => {
    camera.position.set(...scenePlan.camPos);
    if (controlsRef.current) {
      controlsRef.current.target.set(...scenePlan.camLook);
      controlsRef.current.update();
    } else {
      camera.lookAt(...scenePlan.camLook);
    }
  }, [camera, scenePlan.camPos, scenePlan.camLook]);

  useEffect(() => {
    if (resetSignal > 0 && controlsRef.current) {
      controlsRef.current.reset();
      controlsRef.current.target.set(...scenePlan.camLook);
      camera.position.set(...scenePlan.camPos);
      controlsRef.current.update();
      movedReportedRef.current = false;
      onMovedChange(false);
    }
  }, [resetSignal, camera, scenePlan.camPos, scenePlan.camLook, onMovedChange]);

  // Mount rigs cleanly & dispose previous
  const rigsKey = useMemo(() => {
    const l = scenePlan.leftSlots.map((s) => `${s.uuid}:${s.skin.model}`).join(',');
    const r = scenePlan.rightSlots.map((s) => `${s.uuid}:${s.skin.model}`).join(',');
    return `${props.mode}|${l}|${r}`;
  }, [props.mode, scenePlan.leftSlots, scenePlan.rightSlots]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const cleanupCurrent = () => {
      for (const n of [...nodesRef.current.left, ...nodesRef.current.right]) {
        mount.remove(n.rig.root);
        mount.remove(n.shadow);
        n.rig.dispose();
      }
      nodesRef.current = { left: [], right: [], memberMeta: new Map() };
    };
    cleanupCurrent();

    const meta = new Map<string, { username: string; role: string; side: 'left' | 'right' }>();

    const buildSide = (
      slots: typeof scenePlan.leftSlots,
      side: 'left' | 'right',
    ): CompareNode[] => {
      return slots.map((s, idx) => {
        const rig = createMinecraftSkinRig({
          skin: s.skin,
          blockUnit: s.scale,
          initialPose: props.pose ?? (s.isLeader ? 'combat_pose' : 'standing_idle'),
          castShadow: idx < 10,
          memberUuid: s.uuid,
        });
        rig.root.position.set(s.x, -0.92, s.z);
        rig.root.rotation.y = s.yaw;
        mount.add(rig.root);

        const shadow = new THREE.Mesh(shadowGeo, shadowMat);
        shadow.rotation.x = -Math.PI / 2;
        shadow.position.set(s.x, -0.918, s.z);
        const sScale = s.scale / 0.92;
        shadow.scale.set(sScale, sScale, 1);
        mount.add(shadow);

        meta.set(s.uuid, { username: s.username, role: s.role, side });

        return {
          uuid: s.uuid,
          rig,
          shadow,
          phaseOffset: s.phaseOffset,
          isLeader: s.isLeader,
        };
      });
    };

    nodesRef.current = {
      left: buildSide(scenePlan.leftSlots, 'left'),
      right: buildSide(scenePlan.rightSlots, 'right'),
      memberMeta: meta,
    };

    return cleanupCurrent;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rigsKey]);

  const leftAccent = props.left.accentHex || '#8429E8';
  const rightAccent = props.right.accentHex || '#F2BC45';

  useFrame((state, delta) => {
    const elapsed = reducedMotion ? 0 : state.clock.elapsedTime;
    const pose: CharacterPoseMode = props.pose ?? 'combat_pose';

    for (const n of nodesRef.current.left) {
      n.rig.updateAnimation({
        elapsedSec: elapsed,
        dt: delta,
        pose: n.isLeader ? pose : 'standing_idle',
        pointerX: reducedMotion ? 0 : pointerRef.current.x * 0.7,
        pointerY: reducedMotion ? 0 : pointerRef.current.y * 0.7,
        phaseOffset: n.phaseOffset,
      });
    }
    for (const n of nodesRef.current.right) {
      n.rig.updateAnimation({
        elapsedSec: elapsed,
        dt: delta,
        pose: n.isLeader ? pose : 'standing_idle',
        pointerX: reducedMotion ? 0 : pointerRef.current.x * 0.7,
        pointerY: reducedMotion ? 0 : pointerRef.current.y * 0.7,
        phaseOffset: n.phaseOffset,
      });
    }

    // Hover pick for teams
    if (props.mode === 'teams') {
      SCRATCH_NDC.set(pointerRef.current.x, pointerRef.current.y);
      SCRATCH_RAYCASTER.setFromCamera(SCRATCH_NDC, camera);
      const hitboxes = [...nodesRef.current.left, ...nodesRef.current.right].map(
        (n) => n.rig.hitboxMesh,
      );
      const hits = SCRATCH_RAYCASTER.intersectObjects(hitboxes, false);
      const hitUuid = (hits[0]?.object?.userData?.memberUuid as string | undefined) ?? null;
      if (hitUuid) {
        onHoverInfo(nodesRef.current.memberMeta.get(hitUuid) ?? null);
      } else {
        onHoverInfo(null);
      }
    }
  });

  return (
    <>
      <StudioEnvironment />
      <hemisphereLight args={['#D8DCE8', '#040407', 0.48]} />
      <directionalLight
        position={[0, 5.2, 4.4]}
        intensity={2.1}
        color="#F8FAFC"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
      />
      <pointLight
        position={[-scenePlan.wingOffsetX - 1.5, 2.0, -2.0]}
        intensity={2.8}
        distance={12}
        decay={2}
        color={leftAccent}
      />
      <pointLight
        position={[scenePlan.wingOffsetX + 1.5, 2.0, -2.0]}
        intensity={2.8}
        distance={12}
        decay={2}
        color={rightAccent}
      />

      <group ref={mountRef} />

      {/* Left Wing Plinth */}
      <mesh
        position={[-scenePlan.wingOffsetX, -0.96, props.mode === 'teams' ? -0.45 : 0]}
        scale={[scenePlan.leftPlinthRadius, 1, scenePlan.leftPlinthRadius]}
        receiveShadow
      >
        <cylinderGeometry args={[1, 1.08, 0.08, 8]} />
        <meshStandardMaterial color="#0B0A0F" roughness={0.78} metalness={0.22} />
      </mesh>
      <mesh
        position={[-scenePlan.wingOffsetX, -0.919, props.mode === 'teams' ? -0.45 : 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[scenePlan.leftPlinthRadius, scenePlan.leftPlinthRadius, 1]}
      >
        <ringGeometry args={[0.978, 0.996, 8]} />
        <meshBasicMaterial color={leftAccent} transparent opacity={0.26} />
      </mesh>

      {/* Right Wing Plinth */}
      <mesh
        position={[scenePlan.wingOffsetX, -0.96, props.mode === 'teams' ? -0.45 : 0]}
        scale={[scenePlan.rightPlinthRadius, 1, scenePlan.rightPlinthRadius]}
        receiveShadow
      >
        <cylinderGeometry args={[1, 1.08, 0.08, 8]} />
        <meshStandardMaterial color="#0B0A0F" roughness={0.78} metalness={0.22} />
      </mesh>
      <mesh
        position={[scenePlan.wingOffsetX, -0.919, props.mode === 'teams' ? -0.45 : 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[scenePlan.rightPlinthRadius, scenePlan.rightPlinthRadius, 1]}
      >
        <ringGeometry args={[0.978, 0.996, 8]} />
        <meshBasicMaterial color={rightAccent} transparent opacity={0.26} />
      </mesh>

      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        enableZoom
        minDistance={2.5}
        maxDistance={16}
        enableDamping
        dampingFactor={0.08}
        minPolarAngle={Math.PI * 0.22}
        maxPolarAngle={Math.PI * 0.62}
        onChange={() => {
          if (!movedReportedRef.current) {
            movedReportedRef.current = true;
            onMovedChange(true);
          }
        }}
      />
    </>
  );
};

export const DualCompareStage3D: React.FC<DualCompareProps> = (props) => {
  const { capabilities, isPageVisible } = usePerformance();
  const [contextLost, setContextLost] = useState(false);
  const [moved, setMoved] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [hoverInfo, setHoverInfo] = useState<{
    username: string;
    role: string;
    side: 'left' | 'right';
  } | null>(null);
  const pointerRef = useRef({ x: 0, y: 0 });

  const heightClass = props.heightClassName ?? 'h-[340px] sm:h-[400px]';

  if (!capabilities.webglSupported || contextLost) {
    const leftSkin =
      props.mode === 'players' ? props.left.skin : props.left.roster[0]?.skin;
    const rightSkin =
      props.mode === 'players' ? props.right.skin : props.right.roster[0]?.skin;
    return (
      <div className={`grid grid-cols-2 items-center gap-6 bg-[#050409] p-8 ${heightClass}`}>
        <div className="flex flex-col items-center">
          {leftSkin && <MinecraftHeadAvatar skin={leftSkin} size={64} />}
          <span className="mt-2 font-display text-lg font-bold text-white">
            {props.mode === 'players' ? props.left.label : props.left.name}
          </span>
        </div>
        <div className="flex flex-col items-center">
          {rightSkin && <MinecraftHeadAvatar skin={rightSkin} size={64} />}
          <span className="mt-2 font-display text-lg font-bold text-white">
            {props.mode === 'players' ? props.right.label : props.right.name}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative w-full overflow-hidden border border-white/10 bg-[#040308] ${heightClass}`}
      onDoubleClick={() => setResetSignal((n) => n + 1)}
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          pointerRef.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          pointerRef.current.y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
        }
      }}
      onPointerLeave={() => {
        pointerRef.current.x = 0;
        pointerRef.current.y = 0;
        setHoverInfo(null);
      }}
    >
      <WebGLErrorBoundary
        fallback={
          <div className="flex h-full items-center justify-center font-mono text-xs text-[#8E8B98]">
            3D Compare Stage Unavailable
          </div>
        }
      >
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
          camera={{ fov: 35, near: 0.1, far: 45, position: [0, 0.35, 4.8] }}
          gl={{
            alpha: true,
            antialias: !capabilities.isSoftwareGl,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.05,
          }}
          onCreated={({ gl }) => {
            gl.setClearColor(0x000000, 0);
            attachWebGLContextSafety(
              gl.domElement,
              () => setContextLost(true),
              () => setContextLost(false),
            );
          }}
        >
          <DualCompareScene
            props={props}
            reducedMotion={capabilities.reducedMotion}
            resetSignal={resetSignal}
            pointerRef={pointerRef}
            onMovedChange={setMoved}
            onHoverInfo={setHoverInfo}
          />
        </Canvas>
      </WebGLErrorBoundary>

      <div className="pointer-events-none absolute top-3 left-4 font-mono text-[10px] uppercase tracking-[0.2em] text-[#8E8B98]">
        {props.mode === 'players' ? 'Dual Contender Stage' : 'Dual Dominion Formations'}
      </div>

      {hoverInfo && (
        <div className="pointer-events-none absolute top-3 right-4 border border-white/15 bg-[#000000]/90 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-white">
          {hoverInfo.username} · {hoverInfo.role}
        </div>
      )}

      {moved && (
        <button
          type="button"
          onClick={() => setResetSignal((n) => n + 1)}
          className="absolute right-3 bottom-3 z-10 inline-flex items-center gap-1.5 border border-white/15 bg-[#000000]/85 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#A4A0AC] transition-colors hover:text-white"
        >
          <RotateCcw className="h-3 w-3" />
          Reset
        </button>
      )}
    </div>
  );
};
