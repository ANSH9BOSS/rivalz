import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type {
  LeaderboardCategory,
  LeaderboardPlayerEntry,
  LeaderboardTeamEntry,
  TeamBannerSpec,
  TeamMemberProfileRef,
} from '../../types/rivalzCore';
import {
  createMinecraftSkinRig,
  type CharacterPoseMode,
  type MinecraftSkinRigHandle,
} from '../../engine/minecraft/MinecraftSkinEngine';
import { getMinecraftBannerTexture } from '../../engine/minecraft/MinecraftBannerTexture';
import {
  computeTeamFormationLayout,
  type TeamFormationLayout,
} from '../../engine/minecraft/teamFormationLayout';
import { CinematicCameraDirector } from '../../engine/motion/CameraDirector';
import { StudioEnvironment } from '../../engine/rendering/StudioEnvironment';
import { WebGLErrorBoundary } from '../../engine/rendering/WebGLCanvasHost';
import { attachWebGLContextSafety } from '../../engine/rendering/webglContextSafety';
import { usePerformance } from '../../engine/performance/PerformanceContext';
import { formatNullableNumber } from '../../utils/security';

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
const SCRATCH_RAYCASTER = new THREE.Raycaster();
SCRATCH_RAYCASTER.layers.set(1);
const SCRATCH_NDC = new THREE.Vector2();
const SCRATCH_WORLD_VEC = new THREE.Vector3();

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

export function buildFallbackRosterFromTeamEntry(
  team: LeaderboardTeamEntry,
): TeamMemberProfileRef[] {
  const map = new Map<string, TeamMemberProfileRef>();

  if (team.leader.uuid) {
    map.set(team.leader.uuid, {
      uuid: team.leader.uuid,
      username: team.leader.username,
      role: 'OWNER',
      online: false,
      skin: team.leader.skin,
      joinedAtIso: null,
      playerElo: null,
      rankedPosition: null,
      contributionKills: null,
      contributionDeaths: null,
      contributionEloDelta: null,
      contributionActiveSeconds: null,
    });
  }

  for (const m of team.membersPreview) {
    if (!m.uuid) continue;
    const existing = map.get(m.uuid);
    map.set(m.uuid, {
      uuid: m.uuid,
      username: m.username || existing?.username || 'Member',
      role: m.role || existing?.role || 'MEMBER',
      online: m.online,
      skin: m.skin.hasSyncedSkin ? m.skin : existing?.skin ?? m.skin,
      joinedAtIso: null,
      playerElo: existing?.playerElo ?? null,
      rankedPosition: existing?.rankedPosition ?? null,
      contributionKills: null,
      contributionDeaths: null,
      contributionEloDelta: null,
      contributionActiveSeconds: null,
    });
  }

  return Array.from(map.values());
}

interface TeamBannerStandard3DProps {
  banner: TeamBannerSpec | null;
  posX: number;
  posZ: number;
  yaw: number;
  bannerScale: number;
  reducedMotion: boolean;
}

const TeamBannerStandard3D: React.FC<TeamBannerStandard3DProps> = ({
  banner,
  posX,
  posZ,
  yaw,
  bannerScale,
  reducedMotion,
}) => {
  const rootRef = useRef<THREE.Group>(null);
  const clothRef = useRef<THREE.Mesh>(null);
  const texture = useMemo(() => getMinecraftBannerTexture(banner), [banner]);

  useFrame((state, delta) => {
    const dt = Math.min(0.05, Math.max(0.001, delta));
    if (rootRef.current) {
      if (reducedMotion) {
        rootRef.current.position.set(posX, 0, posZ);
        rootRef.current.rotation.y = yaw;
        rootRef.current.scale.setScalar(bannerScale);
      } else {
        rootRef.current.position.x = THREE.MathUtils.damp(rootRef.current.position.x, posX, 7, dt);
        rootRef.current.position.z = THREE.MathUtils.damp(rootRef.current.position.z, posZ, 7, dt);
        rootRef.current.rotation.y = THREE.MathUtils.damp(rootRef.current.rotation.y, yaw, 7, dt);
        const s = THREE.MathUtils.damp(rootRef.current.scale.x, bannerScale, 7, dt);
        rootRef.current.scale.setScalar(s);
      }
    }
    if (clothRef.current && !reducedMotion) {
      clothRef.current.rotation.x = Math.sin(state.clock.elapsedTime * 1.45) * 0.028;
    }
  });

  return (
    <group ref={rootRef} position={[posX, 0, posZ]} rotation={[0, yaw, 0]} scale={bannerScale}>
      {/* Grounded matte obsidian base & upright pole (flush at y=0) */}
      <mesh position={[0, 0.02, 0]} receiveShadow>
        <cylinderGeometry args={[0.11, 0.13, 0.04, 8]} />
        <meshStandardMaterial color="#100F16" roughness={0.65} metalness={0.35} />
      </mesh>
      <mesh position={[0, 1.08, 0]} castShadow>
        <cylinderGeometry args={[0.024, 0.027, 2.12, 8]} />
        <meshStandardMaterial color="#1B1924" roughness={0.45} metalness={0.6} />
      </mesh>
      {/* Crossbar */}
      <mesh position={[0, 2.1, 0.02]} castShadow>
        <boxGeometry args={[0.68, 0.038, 0.038]} />
        <meshStandardMaterial color="#272434" roughness={0.4} metalness={0.65} />
      </mesh>
      {/* Woven Banner Cloth */}
      <mesh ref={clothRef} position={[0, 1.46, 0.038]} castShadow>
        <boxGeometry args={[0.6, 1.24, 0.02]} />
        <meshStandardMaterial map={texture} roughness={0.84} metalness={0.04} />
      </mesh>
    </group>
  );
};

interface MemberRigNode {
  uuid: string;
  rig: MinecraftSkinRigHandle;
  isLeader: boolean;
  targetX: number;
  targetZ: number;
  targetYaw: number;
  targetScale: number;
  currentX: number;
  currentZ: number;
  currentYaw: number;
  currentScale: number;
  rowIndex: number;
  phaseOffset: number;
  hoverAmount: number;
  contactShadowMesh: THREE.Mesh;
}

interface ActiveStageBundle {
  key: string;
  kind: 'player' | 'team';
  nodes: MemberRigNode[];
  progress: number;
  phase: 'entering' | 'active' | 'exiting';
  direction: 1 | -1;
}

export interface HoveredMemberCallout {
  member: TeamMemberProfileRef;
  isLeader: boolean;
  screenX: number;
  screenY: number;
}

function disposeBundle(bundle: ActiveStageBundle, parent: THREE.Group | null): void {
  for (const node of bundle.nodes) {
    parent?.remove(node.rig.root);
    parent?.remove(node.contactShadowMesh);
    node.rig.dispose();
  }
}

interface DominionSceneProps {
  activeEntry: DominionEntry;
  teamRosterMembers?: TeamMemberProfileRef[];
  direction: 1 | -1;
  inspecting: boolean;
  focusedMemberUuid: string | null;
  reducedMotion: boolean;
  resetYawSignal: number;
  pointerRef: React.MutableRefObject<{ x: number; y: number; inside: boolean }>;
  dragYawRef: React.MutableRefObject<number>;
  dragVelocityRef: React.MutableRefObject<number>;
  isDraggingRef: React.MutableRefObject<boolean>;
  clickPickQueueRef: React.MutableRefObject<{ ndcX: number; ndcY: number } | null>;
  onSelectTeamMember?: (uuid: string) => void;
  onToggleInspect: () => void;
  onRotatedChange: (rotated: boolean) => void;
  onHoverMemberChange: (callout: HoveredMemberCallout | null) => void;
}

const DEFAULT_HERO_YAW = 0.14;

const DominionScene: React.FC<DominionSceneProps> = ({
  activeEntry,
  teamRosterMembers,
  direction,
  inspecting,
  focusedMemberUuid,
  reducedMotion,
  resetYawSignal,
  pointerRef,
  dragYawRef,
  dragVelocityRef,
  isDraggingRef,
  clickPickQueueRef,
  onSelectTeamMember,
  onToggleInspect,
  onRotatedChange,
  onHoverMemberChange,
}) => {
  const { camera, size } = useThree();
  const showcasePivotRef = useRef<THREE.Group>(null);
  const rigMountRef = useRef<THREE.Group>(null);
  const plinthMeshRef = useRef<THREE.Mesh>(null);
  const plinthEdgeRef = useRef<THREE.Mesh>(null);
  const floorGlowRef = useRef<THREE.Mesh>(null);
  const rimLightRef = useRef<THREE.PointLight>(null);
  const plinthEdgeMatRef = useRef<THREE.MeshBasicMaterial>(null);

  const cameraDirectorRef = useRef(new CinematicCameraDirector());
  const bundlesRef = useRef<ActiveStageBundle[]>([]);
  const lastRotatedReportedRef = useRef(false);
  const resettingYawRef = useRef(false);
  const hoveredUuidRef = useRef<string | null>(null);
  const lastHoverScreenRef = useRef<{ uuid: string | null; x: number; y: number; ts: number }>({
    uuid: null,
    x: 0,
    y: 0,
    ts: 0,
  });

  const contactShadowTex = useMemo(() => createContactShadowTexture(), []);
  const floorGlowTex = useMemo(() => createStudioFloorGlowTexture(), []);
  const sharedContactShadowGeo = useMemo(() => new THREE.PlaneGeometry(1.18, 1.18), []);
  const sharedContactShadowMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        depthWrite: false,
      }),
    [contactShadowTex],
  );

  useEffect(() => {
    return () => {
      sharedContactShadowGeo.dispose();
      sharedContactShadowMat.dispose();
      contactShadowTex.dispose();
      floorGlowTex.dispose();
    };
  }, [contactShadowTex, floorGlowTex, sharedContactShadowGeo, sharedContactShadowMat]);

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

  const isMobile = size.width < 1024;

  // Full ordered team roster for active Team entry (unrestricted member count)
  const resolvedTeamRoster = useMemo<TeamMemberProfileRef[]>(() => {
    if (activeEntry.kind !== 'team') return [];
    if (teamRosterMembers && teamRosterMembers.length > 0) {
      return teamRosterMembers;
    }
    return buildFallbackRosterFromTeamEntry(activeEntry.entry);
  }, [activeEntry, teamRosterMembers]);

  const memberLookup = useMemo(() => {
    const map = new Map<string, TeamMemberProfileRef>();
    for (const m of resolvedTeamRoster) {
      map.set(m.uuid, m);
    }
    return map;
  }, [resolvedTeamRoster]);

  const teamLayout = useMemo<TeamFormationLayout | null>(() => {
    if (activeEntry.kind !== 'team') return null;
    return computeTeamFormationLayout(
      resolvedTeamRoster,
      activeEntry.entry.leader.uuid,
      isMobile,
    );
  }, [activeEntry, resolvedTeamRoster, isMobile]);

  const targetPlinthRadius =
    activeEntry.kind === 'team' ? (teamLayout?.plinthRadius ?? 1.55) : 0.92;

  // Key changes ONLY when entry itself changes (NOT when focused member or skin updates)
  const bundleIdentityKey = `${activeEntry.kind}::${activeEntry.key}`;

  // Sync / reconcile active stage bundle with current entry + dynamic team roster
  useEffect(() => {
    const mount = rigMountRef.current;
    if (!mount) return;

    const createShadowPlane = (x: number, z: number) => {
      const m = new THREE.Mesh(sharedContactShadowGeo, sharedContactShadowMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.002, z);
      mount.add(m);
      return m;
    };

    const activeExisting = bundlesRef.current.find(
      (b) => b.key === bundleIdentityKey && b.phase !== 'exiting',
    );

    if (activeExisting && activeEntry.kind === 'team' && teamLayout) {
      // Reconcile existing team bundle in-place (updates skins, capes, positions, adds hydrated members)
      const existingByUuid = new Map(activeExisting.nodes.map((n) => [n.uuid, n]));
      const nextNodes: MemberRigNode[] = [];
      const seen = new Set<string>();

      teamLayout.slots.forEach((slot, idx) => {
        seen.add(slot.member.uuid);
        const existingNode = existingByUuid.get(slot.member.uuid);
        const castShadow = idx < 12;
        if (existingNode && existingNode.rig) {
          existingNode.rig.setSkin(slot.member.skin);
          existingNode.rig.setCastShadow(castShadow);
          existingNode.rig.setHitboxMemberUuid(slot.member.uuid);
          existingNode.isLeader = slot.isLeader;
          existingNode.targetX = slot.x;
          existingNode.targetZ = slot.z;
          existingNode.targetYaw = slot.yaw;
          existingNode.targetScale = slot.scale;
          existingNode.rowIndex = slot.rowIndex;
          existingNode.phaseOffset = slot.phaseOffset;
          nextNodes.push(existingNode);
        } else {
          const rig = createMinecraftSkinRig({
            skin: slot.member.skin,
            blockUnit: slot.scale,
            initialPose: 'standing_idle',
            castShadow,
            memberUuid: slot.member.uuid,
          });
          rig.root.position.set(slot.x, 0, slot.z - 0.16);
          rig.root.rotation.y = slot.yaw;
          mount.add(rig.root);
          const shadowPlane = createShadowPlane(slot.x, slot.z);
          nextNodes.push({
            uuid: slot.member.uuid,
            rig,
            isLeader: slot.isLeader,
            targetX: slot.x,
            targetZ: slot.z,
            targetYaw: slot.yaw,
            targetScale: slot.scale,
            currentX: slot.x,
            currentZ: slot.z - 0.16,
            currentYaw: slot.yaw,
            currentScale: slot.scale,
            rowIndex: slot.rowIndex,
            phaseOffset: slot.phaseOffset,
            hoverAmount: 0,
            contactShadowMesh: shadowPlane,
          });
        }
      });

      // Dispose any nodes no longer in roster
      for (const oldNode of activeExisting.nodes) {
        if (!seen.has(oldNode.uuid)) {
          mount.remove(oldNode.rig.root);
          mount.remove(oldNode.contactShadowMesh);
          oldNode.rig.dispose();
        }
      }

      activeExisting.nodes = nextNodes;
      return;
    }

    if (activeExisting && activeEntry.kind === 'player') {
      const node = activeExisting.nodes[0];
      if (node) {
        node.rig.setSkin(activeEntry.entry.skin);
      }
      return;
    }

    // Switching to a brand-new entry: mark existing as exiting, build new bundle
    const nextList: ActiveStageBundle[] = [];
    for (const item of bundlesRef.current) {
      if (item.phase === 'exiting') {
        disposeBundle(item, mount);
      } else {
        item.phase = 'exiting';
        item.progress = 0;
        item.direction = direction;
        nextList.push(item);
      }
    }

    const hasOutgoing = nextList.length > 0;
    const startOffset = hasOutgoing ? 0.42 * direction : 0;
    const newNodes: MemberRigNode[] = [];

    if (activeEntry.kind === 'player') {
      const rig = createMinecraftSkinRig({
        skin: activeEntry.entry.skin,
        blockUnit: 0.92,
        initialPose: 'standing_idle',
        castShadow: true,
        memberUuid: activeEntry.entry.uuid,
      });
      rig.root.position.set(startOffset, 0, hasOutgoing ? 0.32 : 0);
      mount.add(rig.root);
      const shadowPlane = createShadowPlane(startOffset, 0);
      newNodes.push({
        uuid: activeEntry.entry.uuid,
        rig,
        isLeader: true,
        targetX: 0,
        targetZ: 0,
        targetYaw: 0,
        targetScale: 0.92,
        currentX: startOffset,
        currentZ: hasOutgoing ? 0.32 : 0,
        currentYaw: 0,
        currentScale: 0.92,
        rowIndex: 0,
        phaseOffset: 0,
        hoverAmount: 0,
        contactShadowMesh: shadowPlane,
      });
    } else if (teamLayout) {
      teamLayout.slots.forEach((slot, idx) => {
        const rig = createMinecraftSkinRig({
          skin: slot.member.skin,
          blockUnit: slot.scale,
          initialPose: 'standing_idle',
          castShadow: idx < 12,
          memberUuid: slot.member.uuid,
        });
        const initX = slot.x + startOffset * (slot.isLeader ? 1 : 0.72);
        const initZ = slot.z + (hasOutgoing ? 0.34 : 0);
        rig.root.position.set(initX, 0, initZ);
        rig.root.rotation.y = slot.yaw;
        mount.add(rig.root);
        const shadowPlane = createShadowPlane(initX, initZ);
        newNodes.push({
          uuid: slot.member.uuid,
          rig,
          isLeader: slot.isLeader,
          targetX: slot.x,
          targetZ: slot.z,
          targetYaw: slot.yaw,
          targetScale: slot.scale,
          currentX: initX,
          currentZ: initZ,
          currentYaw: slot.yaw,
          currentScale: slot.scale,
          rowIndex: slot.rowIndex,
          phaseOffset: slot.phaseOffset,
          hoverAmount: 0,
          contactShadowMesh: shadowPlane,
        });
      });
    }

    nextList.push({
      key: bundleIdentityKey,
      kind: activeEntry.kind,
      nodes: newNodes,
      progress: hasOutgoing ? 0 : 1,
      phase: hasOutgoing ? 'entering' : 'active',
      direction,
    });

    bundlesRef.current = nextList;
  }, [
    bundleIdentityKey,
    activeEntry,
    teamLayout,
    direction,
    sharedContactShadowGeo,
    sharedContactShadowMat,
  ]);

  // Clear hover callout on entry switch
  useEffect(() => {
    hoveredUuidRef.current = null;
    lastHoverScreenRef.current.uuid = null;
    onHoverMemberChange(null);
  }, [bundleIdentityKey, onHoverMemberChange]);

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

    // 1. Damped rim accent light, plinth edge tint & adaptive plinth sizing
    SCRATCH_TARGET_COLOR.set(targetAccent);
    if (rimLightRef.current) {
      rimLightRef.current.color.lerp(SCRATCH_TARGET_COLOR, Math.min(1, dt * 6));
    }
    if (plinthEdgeMatRef.current) {
      plinthEdgeMatRef.current.color.lerp(SCRATCH_TARGET_COLOR, Math.min(1, dt * 6));
    }

    if (plinthMeshRef.current && plinthEdgeRef.current && floorGlowRef.current) {
      const nextR = reducedMotion
        ? targetPlinthRadius
        : THREE.MathUtils.damp(plinthMeshRef.current.scale.x, targetPlinthRadius, 6.5, dt);
      plinthMeshRef.current.scale.set(nextR, 1, nextR);
      plinthEdgeRef.current.scale.set(nextR, nextR, 1);
      const glowScale = Math.max(7.2, nextR * 3.6);
      floorGlowRef.current.scale.set(glowScale, glowScale, 1);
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
      showcasePivotRef.current.updateMatrixWorld();
    }

    const normalizedDelta = Math.abs(
      ((dragYawRef.current - DEFAULT_HERO_YAW + Math.PI) % (Math.PI * 2)) - Math.PI,
    );
    const rotated = normalizedDelta > 0.08;
    if (rotated !== lastRotatedReportedRef.current) {
      lastRotatedReportedRef.current = rotated;
      onRotatedChange(rotated);
    }

    // 3. Process click/tap raycast queue (if user clicked without dragging)
    const activeBundle =
      bundlesRef.current.find((b) => b.key === bundleIdentityKey && b.phase !== 'exiting') ??
      null;

    if (clickPickQueueRef.current) {
      const clickNdc = clickPickQueueRef.current;
      clickPickQueueRef.current = null;
      if (activeEntry.kind === 'team' && activeBundle) {
        SCRATCH_NDC.set(clickNdc.ndcX, clickNdc.ndcY);
        SCRATCH_RAYCASTER.setFromCamera(SCRATCH_NDC, camera);
        const hitboxes = activeBundle.nodes.map((n) => n.rig.hitboxMesh);
        const hits = SCRATCH_RAYCASTER.intersectObjects(hitboxes, false);
        const pickedUuid = hits[0]?.object?.userData?.memberUuid as string | undefined;
        if (pickedUuid) {
          onSelectTeamMember?.(pickedUuid);
        } else {
          onToggleInspect();
        }
      } else {
        onToggleInspect();
      }
    }

    // 4. Hover Raycast for Team Formations (throttled ~32ms, zero allocations)
    const nowPerf = performance.now();
    if (
      activeEntry.kind === 'team' &&
      activeBundle &&
      pointerRef.current.inside &&
      !isDraggingRef.current
    ) {
      if (nowPerf - lastHoverScreenRef.current.ts >= 32) {
        SCRATCH_NDC.set(pointerRef.current.x, pointerRef.current.y);
        SCRATCH_RAYCASTER.setFromCamera(SCRATCH_NDC, camera);
        const hitboxes = activeBundle.nodes.map((n) => n.rig.hitboxMesh);
        const hits = SCRATCH_RAYCASTER.intersectObjects(hitboxes, false);
        const hitUuid = (hits[0]?.object?.userData?.memberUuid as string | undefined) ?? null;
        hoveredUuidRef.current = hitUuid;

        if (hitUuid) {
          const hitNode = activeBundle.nodes.find((n) => n.uuid === hitUuid);
          const member = memberLookup.get(hitUuid);
          if (hitNode && member) {
            SCRATCH_WORLD_VEC.set(
              hitNode.currentX,
              hitNode.currentScale * 2.15,
              hitNode.currentZ,
            );
            if (showcasePivotRef.current) {
              SCRATCH_WORLD_VEC.applyMatrix4(showcasePivotRef.current.matrixWorld);
            }
            SCRATCH_WORLD_VEC.project(camera);
            const sx = (SCRATCH_WORLD_VEC.x * 0.5 + 0.5) * size.width;
            const sy = (-SCRATCH_WORLD_VEC.y * 0.5 + 0.5) * size.height;

            if (
              lastHoverScreenRef.current.uuid !== hitUuid ||
              Math.abs(lastHoverScreenRef.current.x - sx) > 2 ||
              Math.abs(lastHoverScreenRef.current.y - sy) > 2
            ) {
              lastHoverScreenRef.current = { uuid: hitUuid, x: sx, y: sy, ts: nowPerf };
              onHoverMemberChange({
                member,
                isLeader: hitNode.isLeader,
                screenX: sx,
                screenY: sy,
              });
            } else {
              lastHoverScreenRef.current.ts = nowPerf;
            }
          }
        } else if (lastHoverScreenRef.current.uuid !== null) {
          lastHoverScreenRef.current = { uuid: null, x: 0, y: 0, ts: nowPerf };
          onHoverMemberChange(null);
        } else {
          lastHoverScreenRef.current.ts = nowPerf;
        }
      }
    } else if (hoveredUuidRef.current !== null) {
      hoveredUuidRef.current = null;
      lastHoverScreenRef.current.uuid = null;
      onHoverMemberChange(null);
    }

    // 5. Coordinated Character Transitions + Staggered Entrance + Articulated Animation
    const remaining: ActiveStageBundle[] = [];
    let focusedNode: MemberRigNode | null = null;

    for (const bundle of bundlesRef.current) {
      if (bundle.phase === 'entering') {
        bundle.progress = reducedMotion
          ? 1
          : Math.min(1, bundle.progress + dt * 3.4);
        if (bundle.progress >= 1) {
          bundle.phase = 'active';
        }
      } else if (bundle.phase === 'exiting') {
        bundle.progress = reducedMotion
          ? 1
          : Math.min(1, bundle.progress + dt * 4.8);
        if (bundle.progress >= 1) {
          disposeBundle(bundle, mount);
          continue;
        }
      }

      const easeIn = 1 - Math.pow(1 - bundle.progress, 3);
      const easeOut = Math.pow(bundle.progress, 2);

      for (const node of bundle.nodes) {
        if (bundle.phase === 'active' && bundle.kind === 'team' && focusedMemberUuid === node.uuid) {
          focusedNode = node;
        }

        if (bundle.phase === 'entering') {
          const staggerDelay = Math.min(0.28, node.rowIndex * 0.08);
          const localP = THREE.MathUtils.clamp(
            (bundle.progress - staggerDelay) / Math.max(0.2, 1 - staggerDelay),
            0,
            1,
          );
          const localEase = 1 - Math.pow(1 - localP, 3);
          const xOffset = (1 - localEase) * 0.38 * bundle.direction;
          const zOffset = (1 - localEase) * 0.3;
          node.currentX = node.targetX + xOffset;
          node.currentZ = node.targetZ + zOffset;
          node.currentScale = node.targetScale * (0.9 + 0.1 * localEase);
          node.currentYaw = node.targetYaw;
          node.rig.root.position.set(node.currentX, 0, node.currentZ);
        } else if (bundle.phase === 'exiting') {
          const xOffset = -easeOut * 0.42 * bundle.direction;
          const zOffset = -easeOut * 0.45;
          node.currentX = node.targetX + xOffset;
          node.currentZ = node.targetZ + zOffset;
          node.currentScale = node.targetScale * (1 - 0.12 * easeOut);
          node.rig.root.position.set(node.currentX, -easeOut * 0.04, node.currentZ);
        } else {
          // Active state smoothly damps to formation targets (handles dynamic hydration cleanly)
          if (reducedMotion) {
            node.currentX = node.targetX;
            node.currentZ = node.targetZ;
            node.currentYaw = node.targetYaw;
            node.currentScale = node.targetScale;
          } else {
            node.currentX = THREE.MathUtils.damp(node.currentX, node.targetX, 7.5, dt);
            node.currentZ = THREE.MathUtils.damp(node.currentZ, node.targetZ, 7.5, dt);
            node.currentYaw = THREE.MathUtils.damp(node.currentYaw, node.targetYaw, 7.5, dt);
            node.currentScale = THREE.MathUtils.damp(node.currentScale, node.targetScale, 7.5, dt);
          }
          node.rig.root.position.set(node.currentX, 0, node.currentZ);
        }

        node.rig.root.rotation.y = node.currentYaw;
        node.rig.root.scale.setScalar(node.currentScale);
        node.contactShadowMesh.position.set(node.currentX, 0.002, node.currentZ);
        const shadowScale = node.currentScale / 0.92;
        node.contactShadowMesh.scale.set(shadowScale, shadowScale, 1);

        const isFocused =
          bundle.kind === 'player'
            ? inspecting
            : focusedMemberUuid === node.uuid;
        const hasFocusedMember =
          bundle.kind === 'team' && Boolean(focusedMemberUuid);
        const isHovered =
          bundle.kind === 'team' && hoveredUuidRef.current === node.uuid;

        node.hoverAmount = reducedMotion
          ? isHovered
            ? 1
            : 0
          : THREE.MathUtils.damp(node.hoverAmount, isHovered ? 1 : 0, 10, dt);

        const poseMode: CharacterPoseMode = isFocused
          ? 'selected_inspect'
          : 'standing_idle';

        const subdued =
          bundle.phase === 'exiting' ||
          (hasFocusedMember && !isFocused && !isHovered);

        // Cursor head tracking strongest for solo/leader/hovered/focused members
        const headWeight =
          bundle.kind === 'player' || isFocused || isHovered
            ? 1.0
            : node.isLeader
              ? 0.85
              : 0.45;

        node.rig.updateAnimation({
          elapsedSec: elapsed,
          dt,
          pose: poseMode,
          pointerX: pointerRef.current.x * headWeight,
          pointerY: pointerRef.current.y * headWeight,
          subdued,
          highlightBoost: node.hoverAmount + (isFocused && hasFocusedMember ? 0.35 : 0),
          phaseOffset: node.phaseOffset,
        });
      }

      void easeIn;
      remaining.push(bundle);
    }
    bundlesRef.current = remaining;

    // 6. Adaptive Camera Framing: solo player, full dynamic team formation, OR zoomed member focus
    const isDesktop = size.width >= 1024;
    const isTeam = activeEntry.kind === 'team';

    if (isTeam && focusedNode && showcasePivotRef.current) {
      // Transform focused member local coordinates by current showcase rotation
      SCRATCH_WORLD_VEC.set(focusedNode.currentX, 0, focusedNode.currentZ);
      const pivotYaw = showcasePivotRef.current.rotation.y;
      const cosY = Math.cos(pivotYaw);
      const sinY = Math.sin(pivotYaw);
      const wx = SCRATCH_WORLD_VEC.x * cosY + SCRATCH_WORLD_VEC.z * sinY;
      const wz = -SCRATCH_WORLD_VEC.x * sinY + SCRATCH_WORLD_VEC.z * cosY;

      if (isDesktop) {
        SCRATCH_CAM_POS.set(wx + 0.42, 1.18, wz + 3.15);
        SCRATCH_CAM_LOOK.set(wx + 0.44, 0.96, wz);
      } else {
        SCRATCH_CAM_POS.set(wx + 0.16, 1.15, wz + 3.55);
        SCRATCH_CAM_LOOK.set(wx, 0.68, wz);
      }
    } else if (isTeam && teamLayout) {
      const aspect = Math.max(0.55, size.width / Math.max(1, size.height));
      const vFovRad = THREE.MathUtils.degToRad(35);
      const tanHalfV = Math.tan(vFovRad / 2);
      const tanHalfH = tanHalfV * aspect;

      // Span across all members + banner width/depth
      const requiredHalfW = Math.max(1.25, teamLayout.bounds.halfWidth + 0.72);
      const fitHorizontalDist = requiredHalfW / Math.max(0.28, tanHalfH * (isDesktop ? 0.56 : 0.88));
      const baseDist = Math.max(4.75, fitHorizontalDist + Math.abs(teamLayout.bounds.minZ) * 0.42);
      const centerZ = (teamLayout.bounds.maxZ + teamLayout.bounds.minZ) * 0.38;
      const camHeight = THREE.MathUtils.clamp(1.22 + (baseDist - 4.75) * 0.16, 1.22, 2.75);

      if (inspecting) {
        if (isDesktop) {
          SCRATCH_CAM_POS.set(0.58, camHeight, baseDist - 0.35);
          SCRATCH_CAM_LOOK.set(0.54, 0.95, centerZ);
        } else {
          SCRATCH_CAM_POS.set(0.24, camHeight, baseDist + 0.25);
          SCRATCH_CAM_LOOK.set(0, 0.65, centerZ);
        }
      } else if (isDesktop) {
        SCRATCH_CAM_POS.set(0.32, camHeight, baseDist);
        SCRATCH_CAM_LOOK.set(0, 0.92, centerZ);
      } else {
        SCRATCH_CAM_POS.set(0.22, camHeight + 0.1, baseDist + 0.45);
        SCRATCH_CAM_LOOK.set(0, 0.72, centerZ);
      }
    } else if (inspecting) {
      if (isDesktop) {
        SCRATCH_CAM_POS.set(0.55, 1.15, 3.25);
        SCRATCH_CAM_LOOK.set(0.58, 0.96, 0);
      } else {
        SCRATCH_CAM_POS.set(0.28, 1.14, 3.75);
        SCRATCH_CAM_LOOK.set(0, 0.62, 0);
      }
    } else if (isDesktop) {
      SCRATCH_CAM_POS.set(0.36, 1.2, 4.25);
      SCRATCH_CAM_LOOK.set(0, 0.92, 0);
    } else {
      SCRATCH_CAM_POS.set(0.26, 1.15, 4.55);
      SCRATCH_CAM_LOOK.set(0, 0.7, 0);
    }

    cameraDirectorRef.current.stepCameraRig(
      camera,
      dt,
      {
        position: SCRATCH_CAM_POS,
        lookAt: SCRATCH_CAM_LOOK,
        parallaxX: reducedMotion || inspecting || Boolean(focusedMemberUuid) ? 0 : pointerRef.current.x * 0.08,
        parallaxY: reducedMotion || inspecting || Boolean(focusedMemberUuid) ? 0 : pointerRef.current.y * 0.045,
        positionLambda: 6.2,
        orientationLambda: 7.0,
        fov: focusedNode ? 31 : inspecting ? 32 : 35,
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
      <hemisphereLight args={['#D8DCE8', '#040407', 0.44]} />
      <directionalLight
        position={[2.8, 4.8, 4.2]}
        intensity={2.05}
        color="#F8FAFC"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={0.5}
        shadow-camera-far={18}
        shadow-camera-left={-5.5}
        shadow-camera-right={5.5}
        shadow-camera-top={4.5}
        shadow-camera-bottom={-4.5}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[-3.0, 2.0, 2.4]} intensity={0.54} color="#CBD5E1" />
      <pointLight
        ref={rimLightRef}
        position={[-2.4, 2.5, -2.6]}
        intensity={3.0}
        distance={14}
        decay={2}
        color={targetAccent}
      />

      {/* Interactive Showcase Root centered at (0,0,0) */}
      <group ref={showcasePivotRef} rotation={[0, DEFAULT_HERO_YAW, 0]}>
        {/* Matte dark studio floor vignette fading into pure black */}
        <mesh
          ref={floorGlowRef}
          position={[0, -0.089, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[7.2, 7.2, 1]}
          receiveShadow
        >
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial map={floorGlowTex} transparent depthWrite={false} />
        </mesh>

        {/* Minimal grounded matte octagonal plinth scaled smoothly via transform (top at y = 0.000) */}
        <mesh
          ref={plinthMeshRef}
          position={[0, -0.045, 0]}
          scale={[targetPlinthRadius, 1, targetPlinthRadius]}
          receiveShadow
        >
          <cylinderGeometry args={[1, 1.08, 0.09, 8]} />
          <meshStandardMaterial
            color="#0B0A0F"
            roughness={0.78}
            metalness={0.22}
            envMapIntensity={0.45}
          />
        </mesh>

        {/* Restrained chamfer hairline on plinth edge (subtle, never neon) */}
        <mesh
          ref={plinthEdgeRef}
          position={[0, 0.001, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[targetPlinthRadius, targetPlinthRadius, 1]}
        >
          <ringGeometry args={[0.978, 0.996, 8]} />
          <meshBasicMaterial
            ref={plinthEdgeMatRef}
            color={targetAccent}
            transparent
            opacity={0.26}
          />
        </mesh>

        {/* Team Banner Standard heroically behind formation when viewing Team ELO */}
        {activeEntry.kind === 'team' && teamLayout && (
          <TeamBannerStandard3D
            banner={activeEntry.entry.banner}
            posX={teamLayout.bannerPos.x}
            posZ={teamLayout.bannerPos.z}
            yaw={teamLayout.bannerPos.yaw}
            bannerScale={teamLayout.bannerPos.scale}
            reducedMotion={reducedMotion}
          />
        )}

        {/* Articulated Character Formation Mount */}
        <group ref={rigMountRef} />
      </group>
    </>
  );
};

interface DominionStage3DProps {
  category: LeaderboardCategory;
  activeEntry: DominionEntry;
  teamRosterMembers?: TeamMemberProfileRef[];
  direction: 1 | -1;
  inspecting: boolean;
  focusedMemberUuid?: string | null;
  resetYawSignal: number;
  onSelectTeamMember?: (uuid: string) => void;
  onToggleInspect: () => void;
  onRotatedChange: (rotated: boolean) => void;
  fallback: React.ReactNode;
}

export const DominionStage3D: React.FC<DominionStage3DProps> = ({
  category,
  activeEntry,
  teamRosterMembers,
  direction,
  inspecting,
  focusedMemberUuid = null,
  resetYawSignal,
  onSelectTeamMember,
  onToggleInspect,
  onRotatedChange,
  fallback,
}) => {
  const { capabilities, isPageVisible } = usePerformance();
  const [contextLost, setContextLost] = useState(false);
  const [hoveredCallout, setHoveredCallout] = useState<HoveredMemberCallout | null>(null);

  const pointerRef = useRef({ x: 0, y: 0, inside: false });
  const dragYawRef = useRef(DEFAULT_HERO_YAW);
  const dragVelocityRef = useRef(0);
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef({ x: 0, lastX: 0, movedPx: 0 });
  const clickPickQueueRef = useRef<{ ndcX: number; ndcY: number } | null>(null);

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
      className={`relative h-full w-full touch-pan-y select-none ${
        hoveredCallout ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'
      }`}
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
          pointerRef.current.inside = true;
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
      onPointerUp={(e) => {
        const wasClick = dragStartRef.current.movedPx < 6;
        isDraggingRef.current = false;
        if (wasClick) {
          const rect = e.currentTarget.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
            const ndcY = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
            clickPickQueueRef.current = { ndcX, ndcY };
          } else {
            onToggleInspect();
          }
        }
      }}
      onPointerCancel={() => {
        isDraggingRef.current = false;
      }}
      onPointerLeave={() => {
        isDraggingRef.current = false;
        pointerRef.current.x = 0;
        pointerRef.current.y = 0;
        pointerRef.current.inside = false;
        setHoveredCallout(null);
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
          camera={{ fov: 35, near: 0.1, far: 45, position: [0.36, 1.2, 4.25] }}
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
            teamRosterMembers={teamRosterMembers}
            direction={direction}
            inspecting={inspecting}
            focusedMemberUuid={focusedMemberUuid}
            reducedMotion={capabilities.reducedMotion}
            resetYawSignal={resetYawSignal}
            pointerRef={pointerRef}
            dragYawRef={dragYawRef}
            dragVelocityRef={dragVelocityRef}
            isDraggingRef={isDraggingRef}
            clickPickQueueRef={clickPickQueueRef}
            onSelectTeamMember={onSelectTeamMember}
            onToggleInspect={onToggleInspect}
            onRotatedChange={onRotatedChange}
            onHoverMemberChange={setHoveredCallout}
          />
        </Canvas>
      </WebGLErrorBoundary>

      {/* Projected Minimal Member Hover Callout (zero pills, zero glass blur) */}
      {activeEntry.kind === 'team' && hoveredCallout && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full border border-white/20 bg-[#050409]/94 px-3 py-2 text-left text-[#F4F2F7] tabular-nums"
          style={{
            left: `${Math.round(hoveredCallout.screenX)}px`,
            top: `${Math.max(78, Math.round(hoveredCallout.screenY - 12))}px`,
            borderTop: `1.5px solid ${hoveredCallout.isLeader ? '#F2BC45' : '#8429E8'}`,
          }}
        >
          <div className="flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.18em] text-[#8E8B98]">
            <span className={hoveredCallout.isLeader ? 'text-[#F2BC45]' : 'text-[#A855F7]'}>
              {hoveredCallout.isLeader
                ? `Leader · ${hoveredCallout.member.role}`
                : hoveredCallout.member.role}
            </span>
            <span>·</span>
            <span className={hoveredCallout.member.online ? 'text-emerald-400' : 'text-[#8E8B98]'}>
              {hoveredCallout.member.online ? 'Online' : 'Offline'}
            </span>
          </div>
          <div className="mt-0.5 font-display text-sm font-bold tracking-tight text-white">
            {hoveredCallout.member.username}
          </div>
          {(hoveredCallout.member.playerElo !== null ||
            (hoveredCallout.member.rankedPosition !== null &&
              hoveredCallout.member.rankedPosition !== undefined &&
              hoveredCallout.member.rankedPosition > 0)) && (
            <div className="mt-1 flex items-center gap-2.5 font-mono text-[10px] text-[#C8C4D0]">
              {hoveredCallout.member.playerElo !== null && (
                <span>{formatNullableNumber(hoveredCallout.member.playerElo)} ELO</span>
              )}
              {hoveredCallout.member.rankedPosition !== null &&
                hoveredCallout.member.rankedPosition !== undefined &&
                hoveredCallout.member.rankedPosition > 0 && (
                  <span className="text-amber-300">
                    RankedSMPX #{hoveredCallout.member.rankedPosition}
                  </span>
                )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
