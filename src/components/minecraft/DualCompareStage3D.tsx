import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { FastForward, RotateCcw } from 'lucide-react';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { PlayerSkinContract, TeamMemberProfileRef } from '../../types/rivalzCore';
import {
  createMinecraftSkinRig,
  getSharedContactShadowTexture,
  type CharacterPoseMode,
  type MinecraftSkinRigHandle,
} from '../../engine/minecraft/MinecraftSkinEngine';
import {
  computeTeamFormationLayout,
  type TeamFormationTierGroup,
} from '../../engine/minecraft/teamFormationLayout';
import { StudioEnvironment } from '../../engine/rendering/StudioEnvironment';
import { WebGLErrorBoundary } from '../../engine/rendering/WebGLCanvasHost';
import { attachWebGLContextSafety } from '../../engine/rendering/webglContextSafety';
import { usePerformance } from '../../engine/performance/PerformanceContext';
import { MinecraftHeadAvatar } from './MinecraftHeadAvatar';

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

export interface DualCompareStageHandle {
  captureDataUrl: () => string | null;
  resetCamera: () => void;
  skipIntro: () => void;
}

type DualCompareProps = (
  | {
      mode: 'players';
      left: DualComparePlayerSide;
      right: DualComparePlayerSide;
    }
  | {
      mode: 'teams';
      left: DualCompareTeamSide;
      right: DualCompareTeamSide;
    }
) & {
  pose?: CharacterPoseMode;
  focusSide?: 'both' | 'left' | 'right';
  zoomFactor?: number;
  heightClassName?: string;
  isFullscreen?: boolean;
  onSelectMember?: (uuid: string) => void;
};

interface CompareNode {
  uuid: string;
  rig: MinecraftSkinRigHandle;
  shadow: THREE.Mesh;
  targetX: number;
  targetZ: number;
  targetYaw: number;
  targetScale: number;
  phaseOffset: number;
  isLeader: boolean;
  tierGroup: TeamFormationTierGroup;
}

const SCRATCH_RAYCASTER = new THREE.Raycaster();
SCRATCH_RAYCASTER.layers.set(1);
const SCRATCH_NDC = new THREE.Vector2();

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

const DualCompareScene: React.FC<{
  props: DualCompareProps;
  reducedMotion: boolean;
  resetSignal: number;
  skipSignal: number;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  captureCallbackRef: React.MutableRefObject<(() => string | null) | null>;
  onIntroActiveChange: (active: boolean) => void;
  onMovedChange: (moved: boolean) => void;
  onHoverInfo: (
    info: { uuid: string; username: string; role: string; side: 'left' | 'right' } | null,
  ) => void;
  onClickMember: (uuid: string) => void;
}> = ({
  props,
  reducedMotion,
  resetSignal,
  skipSignal,
  pointerRef,
  captureCallbackRef,
  onIntroActiveChange,
  onMovedChange,
  onHoverInfo,
  onClickMember,
}) => {
  const { gl, scene, size, camera } = useThree();
  const mountRef = useRef<THREE.Group>(null);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const leftRimRef = useRef<THREE.PointLight | null>(null);
  const rightRimRef = useRef<THREE.PointLight | null>(null);
  const nodesRef = useRef<{
    left: CompareNode[];
    right: CompareNode[];
    memberMeta: Map<string, { uuid: string; username: string; role: string; side: 'left' | 'right' }>;
  }>({ left: [], right: [], memberMeta: new Map() });
  const movedReportedRef = useRef(false);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);

  const introElapsedRef = useRef(0);
  const introDoneRef = useRef(reducedMotion);
  const lastPairKeyRef = useRef('');

  const shadowTex = useMemo(() => getSharedContactShadowTexture(), []);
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
    };
  }, [shadowGeo, shadowMat]);

  useEffect(() => {
    captureCallbackRef.current = () => {
      try {
        gl.render(scene, camera);
        return gl.domElement.toDataURL('image/png');
      } catch {
        return null;
      }
    };
    return () => {
      captureCallbackRef.current = null;
    };
  }, [gl, scene, camera, captureCallbackRef]);

  const isMobile = size.width < 900;
  const zoomFactor = THREE.MathUtils.clamp(props.zoomFactor ?? 1, 0.65, 1.55);
  const focusSide = props.focusSide ?? 'both';

  // Compute layouts for teams or dual players
  const scenePlan = useMemo(() => {
    const invZoom = 1 / zoomFactor;
    if (props.mode === 'players') {
      const wingX = isMobile ? 0.92 : 1.24;
      const baseZ = (isMobile ? 5.05 : 4.55) * invZoom;
      const focusX =
        focusSide === 'left' ? -wingX : focusSide === 'right' ? wingX : 0;
      return {
        wingOffsetX: wingX,
        leftPlinthRadius: 0.84,
        rightPlinthRadius: 0.84,
        camPos: [focusX, 0.34, focusSide === 'both' ? baseZ : baseZ * 0.72] as [
          number,
          number,
          number,
        ],
        camLook: [focusX, 0.08, 0] as [number, number, number],
        leftSlots: [
          {
            uuid: props.left.id,
            username: props.left.label,
            role: 'Contender A',
            tierGroup: 'owner' as TeamFormationTierGroup,
            skin: props.left.skin,
            x: -wingX,
            z: 0,
            yaw: 0.32,
            scale: 0.94,
            isLeader: true,
            phaseOffset: 0,
          },
        ],
        rightSlots: [
          {
            uuid: props.right.id,
            username: props.right.label,
            role: 'Contender B',
            tierGroup: 'owner' as TeamFormationTierGroup,
            skin: props.right.skin,
            x: wingX,
            z: 0,
            yaw: -0.32,
            scale: 0.94,
            isLeader: true,
            phaseOffset: 0.7,
          },
        ],
      };
    }

    const leftLayout = computeTeamFormationLayout(
      props.left.roster,
      props.left.leaderUuid,
      isMobile,
    );
    const rightLayout = computeTeamFormationLayout(
      props.right.roster,
      props.right.leaderUuid,
      isMobile,
    );

    const maxHalfW = Math.max(
      leftLayout.bounds.halfWidth,
      rightLayout.bounds.halfWidth,
      1.2,
    );
    const wingGap = maxHalfW + 0.92;
    const maxDepth = Math.max(leftLayout.bounds.depth, rightLayout.bounds.depth, 1.2);
    const totalHalfSpan = wingGap + maxHalfW;

    const focusedHalfW =
      focusSide === 'left'
        ? leftLayout.bounds.halfWidth
        : focusSide === 'right'
          ? rightLayout.bounds.halfWidth
          : totalHalfSpan;

    const focusOffsetX =
      focusSide === 'left' ? -wingGap : focusSide === 'right' ? wingGap : 0;

    const camZ =
      Math.max(
        focusSide === 'both' ? 6.4 : 4.2,
        focusedHalfW * (isMobile ? 2.1 : 1.62) + maxDepth * 0.45,
      ) * invZoom;
    const camY = THREE.MathUtils.clamp(1.05 + (camZ - 6.0) * 0.14, 0.95, 3.0);

    return {
      wingOffsetX: wingGap,
      leftPlinthRadius: leftLayout.plinthRadius,
      rightPlinthRadius: rightLayout.plinthRadius,
      camPos: [focusOffsetX, camY, camZ] as [number, number, number],
      camLook: [focusOffsetX, 0.2, -maxDepth * 0.25] as [number, number, number],
      leftSlots: leftLayout.slots.map((s) => ({
        uuid: s.member.uuid,
        username: s.member.username,
        role: s.member.role,
        tierGroup: s.tierGroup,
        skin: s.member.skin,
        x: s.x - wingGap,
        z: s.z,
        yaw: s.yaw + 0.18,
        scale: s.scale * 0.88,
        isLeader: s.isLeader,
        phaseOffset: s.phaseOffset,
      })),
      rightSlots: rightLayout.slots.map((s) => ({
        uuid: s.member.uuid,
        username: s.member.username,
        role: s.member.role,
        tierGroup: s.tierGroup,
        skin: s.member.skin,
        x: s.x + wingGap,
        z: s.z,
        yaw: s.yaw - 0.18,
        scale: s.scale * 0.88,
        isLeader: s.isLeader,
        phaseOffset: s.phaseOffset,
      })),
    };
  }, [props, isMobile, zoomFactor, focusSide]);

  // Trigger intro sequence ONLY when compared entity IDs or mode changes
  const pairKey = `${props.mode}|${props.left.id}|${props.right.id}`;
  useEffect(() => {
    if (lastPairKeyRef.current !== pairKey) {
      lastPairKeyRef.current = pairKey;
      if (reducedMotion) {
        introElapsedRef.current = 99;
        introDoneRef.current = true;
        onIntroActiveChange(false);
      } else {
        introElapsedRef.current = 0;
        introDoneRef.current = false;
        onIntroActiveChange(true);
      }
    }
  }, [pairKey, reducedMotion, onIntroActiveChange]);

  useEffect(() => {
    if (skipSignal > 0) {
      introElapsedRef.current = 99;
      introDoneRef.current = true;
      onIntroActiveChange(false);
    }
  }, [skipSignal, onIntroActiveChange]);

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

    const meta = new Map<
      string,
      { uuid: string; username: string; role: string; side: 'left' | 'right' }
    >();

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

        meta.set(s.uuid, {
          uuid: s.uuid,
          username: s.username,
          role: s.role,
          side,
        });

        return {
          uuid: s.uuid,
          rig,
          shadow,
          targetX: s.x,
          targetZ: s.z,
          targetYaw: s.yaw,
          targetScale: s.scale,
          phaseOffset: s.phaseOffset,
          isLeader: s.isLeader,
          tierGroup: s.tierGroup,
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

  // Handle pointer click-to-inspect cleanly vs drag-orbit
  useEffect(() => {
    const dom = gl.domElement;
    const onPointerDown = (e: PointerEvent) => {
      pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      const start = pointerDownPosRef.current;
      pointerDownPosRef.current = null;
      if (!start) return;
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 7) return;
      const rect = dom.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      SCRATCH_NDC.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -(((e.clientY - rect.top) / rect.height) * 2 - 1),
      );
      SCRATCH_RAYCASTER.setFromCamera(SCRATCH_NDC, camera);
      const hitboxes = [...nodesRef.current.left, ...nodesRef.current.right].map(
        (n) => n.rig.hitboxMesh,
      );
      const hits = SCRATCH_RAYCASTER.intersectObjects(hitboxes, false);
      const hitUuid =
        (hits[0]?.object?.userData?.memberUuid as string | undefined) ?? null;
      if (hitUuid) {
        onClickMember(hitUuid);
      }
    };
    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointerup', onPointerUp);
    return () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointerup', onPointerUp);
    };
  }, [gl, camera, onClickMember]);

  const leftAccent = props.left.accentHex || '#8429E8';
  const rightAccent = props.right.accentHex || '#F2BC45';

  useFrame((state, delta) => {
    const elapsed = reducedMotion ? 0 : state.clock.elapsedTime;
    const pose: CharacterPoseMode = props.pose ?? 'combat_pose';
    const introDuration = props.mode === 'players' ? 1.45 : 1.35;

    if (!introDoneRef.current) {
      introElapsedRef.current += Math.min(0.05, delta);
      if (introElapsedRef.current >= introDuration) {
        introDoneRef.current = true;
        onIntroActiveChange(false);
      }
    }

    const introT = introElapsedRef.current;

    const animateSide = (nodes: CompareNode[], sideDir: -1 | 1) => {
      for (const n of nodes) {
        let posX = n.targetX;
        let posY = -0.92;
        let posZ = n.targetZ;
        let yaw = n.targetYaw;
        let nodePose: CharacterPoseMode = n.isLeader ? pose : 'standing_idle';

        if (!introDoneRef.current && !reducedMotion) {
          if (props.mode === 'players') {
            if (introT < 0.55) {
              const e = easeOutCubic(introT / 0.55);
              posX = n.targetX + sideDir * (1.75 * (1 - e));
              yaw = n.targetYaw * e;
              nodePose = 'walk';
            } else if (introT < 1.15) {
              const e = easeOutCubic((introT - 0.55) / 0.6);
              yaw = n.targetYaw + -sideDir * 0.14 * e;
              nodePose = 'combat_pose';
            } else {
              const e = easeOutCubic((introT - 1.15) / 0.3);
              yaw = THREE.MathUtils.lerp(
                n.targetYaw + -sideDir * 0.14,
                n.targetYaw,
                e,
              );
            }
          } else {
            const tierStart =
              n.tierGroup === 'owner'
                ? 0
                : n.tierGroup === 'admin'
                  ? 0.25
                  : 0.48;
            const localT = easeOutCubic((introT - tierStart) / 0.58);
            posX = n.targetX + sideDir * (1.15 * (1 - localT));
            posZ = n.targetZ - 0.85 * (1 - localT);
            posY = -0.92 + (1 - localT) * 0.08;
            if (localT < 0.88) nodePose = 'walk';
          }
        }

        n.rig.root.position.set(posX, posY, posZ);
        n.rig.root.rotation.y = yaw;
        n.shadow.position.set(posX, -0.918, posZ);

        n.rig.updateAnimation({
          elapsedSec: elapsed,
          dt: delta,
          pose: nodePose,
          pointerX: reducedMotion ? 0 : pointerRef.current.x * 0.7,
          pointerY: reducedMotion ? 0 : pointerRef.current.y * 0.7,
          phaseOffset: n.phaseOffset,
        });
      }
    };

    animateSide(nodesRef.current.left, -1);
    animateSide(nodesRef.current.right, 1);

    // Subtle rim light emphasis during intro peak
    if (leftRimRef.current && rightRimRef.current) {
      const peak =
        !introDoneRef.current && !reducedMotion
          ? Math.sin(Math.min(1, introT / introDuration) * Math.PI) * 1.4
          : 0;
      leftRimRef.current.intensity = 2.9 + peak;
      rightRimRef.current.intensity = 2.9 + peak;
    }

    // Raycast hover inspection
    SCRATCH_NDC.set(pointerRef.current.x, pointerRef.current.y);
    SCRATCH_RAYCASTER.setFromCamera(SCRATCH_NDC, camera);
    const hitboxes = [...nodesRef.current.left, ...nodesRef.current.right].map(
      (n) => n.rig.hitboxMesh,
    );
    const hits = SCRATCH_RAYCASTER.intersectObjects(hitboxes, false);
    const hitUuid =
      (hits[0]?.object?.userData?.memberUuid as string | undefined) ?? null;
    if (hitUuid) {
      onHoverInfo(nodesRef.current.memberMeta.get(hitUuid) ?? null);
    } else {
      onHoverInfo(null);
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
        ref={leftRimRef}
        position={[-scenePlan.wingOffsetX - 1.5, 2.0, -2.0]}
        intensity={2.9}
        distance={12}
        decay={2}
        color={leftAccent}
      />
      <pointLight
        ref={rightRimRef}
        position={[scenePlan.wingOffsetX + 1.5, 2.0, -2.0]}
        intensity={2.9}
        distance={12}
        decay={2}
        color={rightAccent}
      />

      <group ref={mountRef} />

      {/* Left Wing Plinth */}
      <mesh
        position={[
          -scenePlan.wingOffsetX,
          -0.96,
          props.mode === 'teams' ? -0.45 : 0,
        ]}
        scale={[scenePlan.leftPlinthRadius, 1, scenePlan.leftPlinthRadius]}
        receiveShadow
      >
        <cylinderGeometry args={[1, 1.08, 0.08, 8]} />
        <meshStandardMaterial color="#0B0A0F" roughness={0.78} metalness={0.22} />
      </mesh>
      <mesh
        position={[
          -scenePlan.wingOffsetX,
          -0.919,
          props.mode === 'teams' ? -0.45 : 0,
        ]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[scenePlan.leftPlinthRadius, scenePlan.leftPlinthRadius, 1]}
      >
        <ringGeometry args={[0.978, 0.996, 8]} />
        <meshBasicMaterial color={leftAccent} transparent opacity={0.26} />
      </mesh>

      {/* Right Wing Plinth */}
      <mesh
        position={[
          scenePlan.wingOffsetX,
          -0.96,
          props.mode === 'teams' ? -0.45 : 0,
        ]}
        scale={[scenePlan.rightPlinthRadius, 1, scenePlan.rightPlinthRadius]}
        receiveShadow
      >
        <cylinderGeometry args={[1, 1.08, 0.08, 8]} />
        <meshStandardMaterial color="#0B0A0F" roughness={0.78} metalness={0.22} />
      </mesh>
      <mesh
        position={[
          scenePlan.wingOffsetX,
          -0.919,
          props.mode === 'teams' ? -0.45 : 0,
        ]}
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
        minDistance={2.2}
        maxDistance={18}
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

export const DualCompareStage3D = forwardRef<
  DualCompareStageHandle,
  DualCompareProps
>(function DualCompareStage3D(props, ref) {
  const { capabilities, isPageVisible } = usePerformance();
  const containerRef = useRef<HTMLDivElement>(null);
  const [isInView, setIsInView] = useState(true);
  const [contextLost, setContextLost] = useState(false);
  const [moved, setMoved] = useState(false);
  const [introActive, setIntroActive] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [skipSignal, setSkipSignal] = useState(0);
  const [hoverInfo, setHoverInfo] = useState<{
    uuid: string;
    username: string;
    role: string;
    side: 'left' | 'right';
  } | null>(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const captureCallbackRef = useRef<(() => string | null) | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      ([entry]) => setIsInView(entry.isIntersecting),
      { rootMargin: '120px' },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      captureDataUrl: () =>
        captureCallbackRef.current ? captureCallbackRef.current() : null,
      resetCamera: () => setResetSignal((n) => n + 1),
      skipIntro: () => setSkipSignal((n) => n + 1),
    }),
    [],
  );

  const heightClass = props.heightClassName ?? 'h-[320px] sm:h-[400px] lg:h-[460px]';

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
      ref={containerRef}
      className={`relative w-full touch-pan-y overflow-hidden border border-white/10 bg-[#040308] ${heightClass}`}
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
          frameloop={isPageVisible && isInView ? 'always' : 'never'}
          camera={{ fov: 35, near: 0.1, far: 48, position: [0, 0.35, 4.8] }}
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
            skipSignal={skipSignal}
            pointerRef={pointerRef}
            captureCallbackRef={captureCallbackRef}
            onIntroActiveChange={setIntroActive}
            onMovedChange={setMoved}
            onHoverInfo={setHoverInfo}
            onClickMember={(uuid) => props.onSelectMember?.(uuid)}
          />
        </Canvas>
      </WebGLErrorBoundary>

      <div className="pointer-events-none absolute top-3 left-4 font-mono text-[10px] uppercase tracking-[0.2em] text-[#8E8B98]">
        {props.mode === 'players'
          ? 'Dual Contender Stage · Drag to Orbit · Click Character'
          : 'Dual Dominion Formations · Click Any Member'}
      </div>

      {hoverInfo && (
        <div className="pointer-events-none absolute top-3 right-4 border border-white/15 bg-[#000000]/92 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-white">
          {hoverInfo.username} · {hoverInfo.role}
        </div>
      )}

      <div className="absolute right-3 bottom-3 z-10 flex items-center gap-2">
        {introActive && (
          <button
            type="button"
            onClick={() => setSkipSignal((n) => n + 1)}
            className="inline-flex min-h-[36px] items-center gap-1.5 border border-[#A855F7]/50 bg-[#000000]/90 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-white transition-colors hover:border-[#A855F7]"
          >
            <FastForward className="h-3 w-3 text-[#A855F7]" />
            Skip Intro
          </button>
        )}

        {moved && (
          <button
            type="button"
            onClick={() => setResetSignal((n) => n + 1)}
            className="inline-flex min-h-[36px] items-center gap-1.5 border border-white/15 bg-[#000000]/85 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#A4A0AC] transition-colors hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
            Reset Camera
          </button>
        )}
      </div>
    </div>
  );
});
