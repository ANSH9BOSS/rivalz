import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type {
  LeaderboardCategory,
  LeaderboardPlayerEntry,
  LeaderboardTeamEntry,
  TeamMemberProfileRef,
} from '../../types/rivalzCore';
import {
  createMinecraftSkinRig,
  getSharedContactShadowTexture,
  type CharacterPoseMode,
  type MinecraftSkinRigHandle,
} from '../../engine/minecraft/MinecraftSkinEngine';
import {
  computeTeamFormationLayout,
  type TeamFormationLayout,
  type TeamFormationTierGroup,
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

export type StageCameraPreset = 'hero' | 'closeup' | 'full' | 'back' | 'overview';
export type StageLightingPreset = 'category' | 'noir' | 'monarch' | 'cryo';

export interface DominionStageHandle {
  captureScreenshot: (filename: string) => boolean;
  resetCamera: () => void;
}

export function getDominionRankAccent(rank: number): string {
  if (rank === 1) return '#F2BC45';
  if (rank === 2) return '#DCE4F0';
  if (rank === 3) return '#CD7F32';
  return '#8429E8';
}

export function getDominionCategoryLighting(
  category: LeaderboardCategory,
  rank: number,
  preset: StageLightingPreset,
): {
  rimColor: string;
  keyColor: string;
  fillColor: string;
  hemiSky: string;
  keyIntensity: number;
  rimIntensity: number;
  plinthAccent: string;
} {
  if (preset === 'noir') {
    return {
      rimColor: '#E2E8F0',
      keyColor: '#F8FAFC',
      fillColor: '#64748B',
      hemiSky: '#CBD5E1',
      keyIntensity: 1.85,
      rimIntensity: 2.6,
      plinthAccent: '#CBD5E1',
    };
  }
  if (preset === 'monarch') {
    return {
      rimColor: '#F2BC45',
      keyColor: '#FFFBEB',
      fillColor: '#DCE4F0',
      hemiSky: '#E2E8F0',
      keyIntensity: 2.15,
      rimIntensity: 3.3,
      plinthAccent: '#F2BC45',
    };
  }
  if (preset === 'cryo') {
    return {
      rimColor: '#60A5FA',
      keyColor: '#F0F9FF',
      fillColor: '#93C5FD',
      hemiSky: '#BAE6FD',
      keyIntensity: 2.0,
      rimIntensity: 3.1,
      plinthAccent: '#60A5FA',
    };
  }

  // Category-driven lighting identity
  if (category === 'ranked') {
    const isTopFive = rank >= 1 && rank <= 5;
    return {
      rimColor: isTopFive ? '#F2BC45' : '#DCE4F0',
      keyColor: '#F8FAFC',
      fillColor: '#CBD5E1',
      hemiSky: '#E2E8F0',
      keyIntensity: 2.1,
      rimIntensity: isTopFive ? 3.3 : 2.8,
      plinthAccent: isTopFive ? '#F2BC45' : '#DCE4F0',
    };
  }
  if (category === 'playtime') {
    return {
      rimColor: '#60A5FA',
      keyColor: '#F0F9FF',
      fillColor: '#93C5FD',
      hemiSky: '#BAE6FD',
      keyIntensity: 2.0,
      rimIntensity: 3.0,
      plinthAccent: '#60A5FA',
    };
  }
  if (category === 'team_elo') {
    const isCrown = rank === 1;
    return {
      rimColor: isCrown ? '#F2BC45' : '#9B4DFF',
      keyColor: '#F8FAFC',
      fillColor: '#C4B5FD',
      hemiSky: '#DDD6FE',
      keyIntensity: 2.05,
      rimIntensity: 3.1,
      plinthAccent: isCrown ? '#F2BC45' : '#8429E8',
    };
  }

  // Default: 'elo' (Ascension — purple & crisp white)
  return {
    rimColor: rank === 1 ? '#C084FC' : '#8429E8',
    keyColor: '#FFFFFF',
    fillColor: '#CBD5E1',
    hemiSky: '#E9D5FF',
    keyIntensity: 2.1,
    rimIntensity: 3.2,
    plinthAccent: '#A855F7',
  };
}

// Pre-allocated scratch objects to guarantee zero per-frame allocations inside useFrame
const SCRATCH_CAM_POS = new THREE.Vector3();
const SCRATCH_CAM_LOOK = new THREE.Vector3();
const SCRATCH_TARGET_COLOR = new THREE.Color();
const SCRATCH_KEY_COLOR = new THREE.Color();
const SCRATCH_FILL_COLOR = new THREE.Color();
const SCRATCH_RAYCASTER = new THREE.Raycaster();
SCRATCH_RAYCASTER.layers.set(1);
const SCRATCH_NDC = new THREE.Vector2();
const SCRATCH_WORLD_VEC = new THREE.Vector3();

function createStudioFloorGlowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 10, half, half, half);
  grad.addColorStop(0, 'rgba(26, 22, 36, 0.42)');
  grad.addColorStop(0.5, 'rgba(12, 10, 18, 0.18)');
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

interface MemberRigNode {
  uuid: string;
  rig: MinecraftSkinRigHandle;
  isLeader: boolean;
  tierGroup: TeamFormationTierGroup;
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
  tierGroup: TeamFormationTierGroup;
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
  category: LeaderboardCategory;
  activeEntry: DominionEntry;
  teamRosterMembers?: TeamMemberProfileRef[];
  direction: 1 | -1;
  inspecting: boolean;
  focusedMemberUuid: string | null;
  reducedMotion: boolean;
  resetYawSignal: number;
  cameraPreset: StageCameraPreset;
  lightingPreset: StageLightingPreset;
  zoomFactor: number;
  outerLayersVisible: boolean;
  poseOverride: CharacterPoseMode | null;
  centeredFraming: boolean;
  pointerRef: React.MutableRefObject<{ x: number; y: number; inside: boolean }>;
  dragYawRef: React.MutableRefObject<number>;
  dragVelocityRef: React.MutableRefObject<number>;
  isDraggingRef: React.MutableRefObject<boolean>;
  clickPickQueueRef: React.MutableRefObject<{ ndcX: number; ndcY: number } | null>;
  captureCallbackRef: React.MutableRefObject<((filename: string) => boolean) | null>;
  onSelectTeamMember?: (uuid: string) => void;
  onToggleInspect: () => void;
  onRotatedChange: (rotated: boolean) => void;
  onHoverMemberChange: (callout: HoveredMemberCallout | null) => void;
}

const DEFAULT_HERO_YAW = 0.14;

const DominionScene: React.FC<DominionSceneProps> = ({
  category,
  activeEntry,
  teamRosterMembers,
  direction,
  inspecting,
  focusedMemberUuid,
  reducedMotion,
  resetYawSignal,
  cameraPreset,
  lightingPreset,
  zoomFactor,
  outerLayersVisible,
  poseOverride,
  centeredFraming,
  pointerRef,
  dragYawRef,
  dragVelocityRef,
  isDraggingRef,
  clickPickQueueRef,
  captureCallbackRef,
  onSelectTeamMember,
  onToggleInspect,
  onRotatedChange,
  onHoverMemberChange,
}) => {
  const { gl, scene, camera, size } = useThree();
  const showcasePivotRef = useRef<THREE.Group>(null);
  const rigMountRef = useRef<THREE.Group>(null);
  const plinthMeshRef = useRef<THREE.Mesh>(null);
  const plinthEdgeRef = useRef<THREE.Mesh>(null);
  const floorGlowRef = useRef<THREE.Mesh>(null);
  const rimLightRef = useRef<THREE.PointLight>(null);
  const keyLightRef = useRef<THREE.DirectionalLight>(null);
  const fillLightRef = useRef<THREE.DirectionalLight>(null);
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

  // Register reliable synchronous PNG screenshot exporter compositing studio black backdrop
  useEffect(() => {
    captureCallbackRef.current = (filename: string) => {
      try {
        gl.render(scene, camera);
        const src = gl.domElement;
        const out = document.createElement('canvas');
        out.width = src.width;
        out.height = src.height;
        const ctx = out.getContext('2d');
        if (!ctx) return false;
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, out.width, out.height);
        ctx.drawImage(src, 0, 0);
        const dataUrl = out.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = dataUrl;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        return true;
      } catch {
        return false;
      }
    };
    return () => {
      captureCallbackRef.current = null;
    };
  }, [gl, scene, camera, captureCallbackRef]);

  const contactShadowTex = useMemo(() => getSharedContactShadowTexture(), []);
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
      floorGlowTex.dispose();
    };
  }, [floorGlowTex, sharedContactShadowGeo, sharedContactShadowMat]);

  useEffect(() => {
    if (resetYawSignal > 0) {
      resettingYawRef.current = true;
      dragVelocityRef.current = 0;
    }
  }, [resetYawSignal, dragVelocityRef]);

  // Turn showcase cleanly when cameraPreset switches to 'back' (and restore when leaving 'back')
  const prevPresetRef = useRef<StageCameraPreset>(cameraPreset);
  useEffect(() => {
    if (prevPresetRef.current !== cameraPreset) {
      if (cameraPreset === 'back') {
        dragYawRef.current = Math.PI + 0.14;
        dragVelocityRef.current = 0;
      } else if (prevPresetRef.current === 'back') {
        dragYawRef.current = DEFAULT_HERO_YAW;
        dragVelocityRef.current = 0;
      }
      prevPresetRef.current = cameraPreset;
    }
  }, [cameraPreset, dragYawRef, dragVelocityRef]);

  const lightingConfig = useMemo(
    () => getDominionCategoryLighting(category, activeEntry.rank, lightingPreset),
    [category, activeEntry.rank, lightingPreset],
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

  const slotTierLookup = useMemo(() => {
    const map = new Map<string, TeamFormationTierGroup>();
    if (teamLayout) {
      for (const s of teamLayout.slots) {
        map.set(s.member.uuid, s.tierGroup);
      }
    }
    return map;
  }, [teamLayout]);

  const targetPlinthRadius =
    activeEntry.kind === 'team' ? (teamLayout?.plinthRadius ?? 1.55) : 0.92;

  const bundleIdentityKey = `${activeEntry.kind}::${activeEntry.key}`;

  // Propagate outer-layer visibility toggle to active rigs
  useEffect(() => {
    for (const bundle of bundlesRef.current) {
      for (const node of bundle.nodes) {
        node.rig.setOuterLayersVisible(outerLayersVisible);
      }
    }
  }, [outerLayersVisible]);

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
      const existingByUuid = new Map(activeExisting.nodes.map((n) => [n.uuid, n]));
      const nextNodes: MemberRigNode[] = [];
      const seen = new Set<string>();

      teamLayout.slots.forEach((slot, idx) => {
        seen.add(slot.member.uuid);
        const existingNode = existingByUuid.get(slot.member.uuid);
        const castShadow = idx < 12;
        if (existingNode && existingNode.rig) {
          existingNode.rig.setSkin(slot.member.skin);
          existingNode.rig.setOuterLayersVisible(outerLayersVisible);
          existingNode.rig.setCastShadow(castShadow);
          existingNode.rig.setHitboxMemberUuid(slot.member.uuid);
          existingNode.isLeader = slot.isLeader;
          existingNode.tierGroup = slot.tierGroup;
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
          rig.setOuterLayersVisible(outerLayersVisible);
          rig.root.position.set(slot.x, 0, slot.z - 0.16);
          rig.root.rotation.y = slot.yaw;
          mount.add(rig.root);
          const shadowPlane = createShadowPlane(slot.x, slot.z);
          nextNodes.push({
            uuid: slot.member.uuid,
            rig,
            isLeader: slot.isLeader,
            tierGroup: slot.tierGroup,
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
        node.rig.setOuterLayersVisible(outerLayersVisible);
      }
      return;
    }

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
    const startOffset = hasOutgoing ? 0.56 * direction : 0;
    const newNodes: MemberRigNode[] = [];

    if (activeEntry.kind === 'player') {
      const rig = createMinecraftSkinRig({
        skin: activeEntry.entry.skin,
        blockUnit: 0.92,
        initialPose: hasOutgoing ? 'walk' : 'standing_idle',
        castShadow: true,
        memberUuid: activeEntry.entry.uuid,
      });
      rig.setOuterLayersVisible(outerLayersVisible);
      rig.root.position.set(startOffset, 0, hasOutgoing ? 0.34 : 0);
      mount.add(rig.root);
      const shadowPlane = createShadowPlane(startOffset, 0);
      newNodes.push({
        uuid: activeEntry.entry.uuid,
        rig,
        isLeader: true,
        tierGroup: 'owner',
        targetX: 0,
        targetZ: 0,
        targetYaw: 0,
        targetScale: 0.92,
        currentX: startOffset,
        currentZ: hasOutgoing ? 0.34 : 0,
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
          initialPose: hasOutgoing ? 'walk' : 'standing_idle',
          castShadow: idx < 12,
          memberUuid: slot.member.uuid,
        });
        rig.setOuterLayersVisible(outerLayersVisible);
        const initX = slot.x + startOffset * (slot.isLeader ? 1 : 0.72);
        const initZ = slot.z + (hasOutgoing ? 0.36 : 0);
        rig.root.position.set(initX, 0, initZ);
        rig.root.rotation.y = slot.yaw;
        mount.add(rig.root);
        const shadowPlane = createShadowPlane(initX, initZ);
        newNodes.push({
          uuid: slot.member.uuid,
          rig,
          isLeader: slot.isLeader,
          tierGroup: slot.tierGroup,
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
    outerLayersVisible,
    sharedContactShadowGeo,
    sharedContactShadowMat,
  ]);

  useEffect(() => {
    hoveredUuidRef.current = null;
    lastHoverScreenRef.current.uuid = null;
    onHoverMemberChange(null);
  }, [bundleIdentityKey, onHoverMemberChange]);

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

    // 1. Damped category/preset studio lighting & plinth sizing
    SCRATCH_TARGET_COLOR.set(lightingConfig.rimColor);
    SCRATCH_KEY_COLOR.set(lightingConfig.keyColor);
    SCRATCH_FILL_COLOR.set(lightingConfig.fillColor);

    if (rimLightRef.current) {
      rimLightRef.current.color.lerp(SCRATCH_TARGET_COLOR, Math.min(1, dt * 6));
      rimLightRef.current.intensity = THREE.MathUtils.damp(
        rimLightRef.current.intensity,
        lightingConfig.rimIntensity,
        6,
        dt,
      );
    }
    if (keyLightRef.current) {
      keyLightRef.current.color.lerp(SCRATCH_KEY_COLOR, Math.min(1, dt * 6));
      keyLightRef.current.intensity = THREE.MathUtils.damp(
        keyLightRef.current.intensity,
        lightingConfig.keyIntensity,
        6,
        dt,
      );
    }
    if (fillLightRef.current) {
      fillLightRef.current.color.lerp(SCRATCH_FILL_COLOR, Math.min(1, dt * 6));
    }
    if (plinthEdgeMatRef.current) {
      SCRATCH_TARGET_COLOR.set(lightingConfig.plinthAccent);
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
                tierGroup: slotTierLookup.get(hitUuid) ?? hitNode.tierGroup,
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

    // 5. Coordinated Character Transitions + Staggered Walking Entrance + Articulated Animation
    const remaining: ActiveStageBundle[] = [];
    let focusedNode: MemberRigNode | null = null;

    for (const bundle of bundlesRef.current) {
      if (bundle.phase === 'entering') {
        bundle.progress = reducedMotion
          ? 1
          : Math.min(1, bundle.progress + dt * 2.5);
        if (bundle.progress >= 1) {
          bundle.phase = 'active';
        }
      } else if (bundle.phase === 'exiting') {
        bundle.progress = reducedMotion
          ? 1
          : Math.min(1, bundle.progress + dt * 4.5);
        if (bundle.progress >= 1) {
          disposeBundle(bundle, mount);
          continue;
        }
      }

      const easeOut = Math.pow(bundle.progress, 2);

      for (const node of bundle.nodes) {
        if (bundle.phase === 'active' && bundle.kind === 'team' && focusedMemberUuid === node.uuid) {
          focusedNode = node;
        }

        let isWalkingStep = false;

        if (bundle.phase === 'entering') {
          const staggerDelay = Math.min(0.28, node.rowIndex * 0.08);
          const localP = THREE.MathUtils.clamp(
            (bundle.progress - staggerDelay) / Math.max(0.2, 1 - staggerDelay),
            0,
            1,
          );
          const localEase = 1 - Math.pow(1 - localP, 3);
          const xOffset = (1 - localEase) * 0.56 * bundle.direction;
          const zOffset = (1 - localEase) * 0.34;
          node.currentX = node.targetX + xOffset;
          node.currentZ = node.targetZ + zOffset;
          node.currentScale = node.targetScale * (0.92 + 0.08 * localEase);
          node.currentYaw = node.targetYaw;
          node.rig.root.position.set(node.currentX, 0, node.currentZ);
          isWalkingStep = localP < 0.88 && !reducedMotion;
        } else if (bundle.phase === 'exiting') {
          const xOffset = -easeOut * 0.45 * bundle.direction;
          const zOffset = -easeOut * 0.45;
          node.currentX = node.targetX + xOffset;
          node.currentZ = node.targetZ + zOffset;
          node.currentScale = node.targetScale * (1 - 0.12 * easeOut);
          node.rig.root.position.set(node.currentX, -easeOut * 0.04, node.currentZ);
        } else {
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

        const poseMode: CharacterPoseMode =
          poseOverride && (bundle.kind === 'player' || node.isLeader || isFocused)
            ? poseOverride
            : isWalkingStep
              ? 'walk'
              : isFocused
                ? 'selected_inspect'
                : 'standing_idle';

        const subdued =
          bundle.phase === 'exiting' ||
          (hasFocusedMember && !isFocused && !isHovered);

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
          walkSpeed: 1.15,
        });
      }

      remaining.push(bundle);
    }
    bundlesRef.current = remaining;

    // 6. Adaptive Camera Framing + Zoom + Presets
    const isDesktop = size.width >= 1024;
    const isTeam = activeEntry.kind === 'team';
    const invZoom = 1 / THREE.MathUtils.clamp(zoomFactor, 0.55, 1.65);

    if (isTeam && focusedNode && showcasePivotRef.current) {
      SCRATCH_WORLD_VEC.set(focusedNode.currentX, 0, focusedNode.currentZ);
      const pivotYaw = showcasePivotRef.current.rotation.y;
      const cosY = Math.cos(pivotYaw);
      const sinY = Math.sin(pivotYaw);
      const wx = SCRATCH_WORLD_VEC.x * cosY + SCRATCH_WORLD_VEC.z * sinY;
      const wz = -SCRATCH_WORLD_VEC.x * sinY + SCRATCH_WORLD_VEC.z * cosY;

      if (isDesktop && !centeredFraming) {
        SCRATCH_CAM_POS.set(wx + 0.36, 1.24, wz + 2.95 * invZoom);
        SCRATCH_CAM_LOOK.set(wx + 0.34, 1.04, wz);
      } else {
        SCRATCH_CAM_POS.set(wx + 0.14, 1.2, wz + 3.35 * invZoom);
        SCRATCH_CAM_LOOK.set(wx, 0.82, wz);
      }
    } else if (isTeam && teamLayout) {
      const aspect = Math.max(0.55, size.width / Math.max(1, size.height));
      const vFovRad = THREE.MathUtils.degToRad(35);
      const tanHalfV = Math.tan(vFovRad / 2);
      const tanHalfH = tanHalfV * aspect;

      const requiredHalfW = Math.max(1.25, teamLayout.bounds.halfWidth + 0.72);
      const fitHorizontalDist =
        requiredHalfW / Math.max(0.28, tanHalfH * (isDesktop ? 0.56 : 0.86));
      const baseDist =
        Math.max(4.7, fitHorizontalDist + Math.abs(teamLayout.bounds.minZ) * 0.44) * invZoom;
      const centerZ = (teamLayout.bounds.maxZ + teamLayout.bounds.minZ) * 0.38;
      const camHeight = THREE.MathUtils.clamp(
        1.22 + (baseDist - 4.7) * 0.16,
        1.2,
        3.15,
      );

      if (cameraPreset === 'overview') {
        SCRATCH_CAM_POS.set(0.15, camHeight + 1.35, baseDist * 1.18);
        SCRATCH_CAM_LOOK.set(0, 0.78, centerZ);
      } else if (cameraPreset === 'closeup') {
        SCRATCH_CAM_POS.set(centeredFraming ? 0.16 : 0.38, 1.48, 2.75 * invZoom);
        SCRATCH_CAM_LOOK.set(0, 1.24, 0);
      } else if (inspecting) {
        if (isDesktop && !centeredFraming) {
          SCRATCH_CAM_POS.set(0.52, camHeight, baseDist - 0.35);
          SCRATCH_CAM_LOOK.set(0.46, 0.94, centerZ);
        } else {
          SCRATCH_CAM_POS.set(0.18, camHeight, baseDist + 0.15);
          SCRATCH_CAM_LOOK.set(0, 0.76, centerZ);
        }
      } else if (isDesktop && !centeredFraming) {
        SCRATCH_CAM_POS.set(0.3, camHeight, baseDist);
        SCRATCH_CAM_LOOK.set(0, 0.9, centerZ);
      } else {
        SCRATCH_CAM_POS.set(0.18, camHeight + 0.08, baseDist + 0.35);
        SCRATCH_CAM_LOOK.set(0, 0.76, centerZ);
      }
    } else {
      // Single Player Framing + Presets
      if (cameraPreset === 'closeup') {
        SCRATCH_CAM_POS.set(centeredFraming ? 0.14 : 0.22, 1.56, 2.05 * invZoom);
        SCRATCH_CAM_LOOK.set(0, 1.44, 0);
      } else if (cameraPreset === 'full') {
        SCRATCH_CAM_POS.set(centeredFraming ? 0.18 : 0.28, 1.05, 4.45 * invZoom);
        SCRATCH_CAM_LOOK.set(0, 0.9, 0);
      } else if (cameraPreset === 'overview') {
        SCRATCH_CAM_POS.set(0.3, 2.25, 4.8 * invZoom);
        SCRATCH_CAM_LOOK.set(0, 0.85, 0);
      } else if (inspecting) {
        if (isDesktop && !centeredFraming) {
          SCRATCH_CAM_POS.set(0.48, 1.18, 3.18 * invZoom);
          SCRATCH_CAM_LOOK.set(0.42, 0.96, 0);
        } else {
          SCRATCH_CAM_POS.set(0.24, 1.14, 3.65 * invZoom);
          SCRATCH_CAM_LOOK.set(0, 0.74, 0);
        }
      } else if (isDesktop && !centeredFraming) {
        SCRATCH_CAM_POS.set(0.32, 1.2, 4.18 * invZoom);
        SCRATCH_CAM_LOOK.set(0, 0.92, 0);
      } else {
        SCRATCH_CAM_POS.set(0.22, 1.15, 4.45 * invZoom);
        SCRATCH_CAM_LOOK.set(0, 0.76, 0);
      }
    }

    cameraDirectorRef.current.stepCameraRig(
      camera,
      dt,
      {
        position: SCRATCH_CAM_POS,
        lookAt: SCRATCH_CAM_LOOK,
        parallaxX:
          reducedMotion || inspecting || Boolean(focusedMemberUuid) || cameraPreset === 'closeup'
            ? 0
            : pointerRef.current.x * 0.08,
        parallaxY:
          reducedMotion || inspecting || Boolean(focusedMemberUuid) || cameraPreset === 'closeup'
            ? 0
            : pointerRef.current.y * 0.045,
        positionLambda: 6.4,
        orientationLambda: 7.2,
        fov: focusedNode ? 31 : cameraPreset === 'closeup' ? 29 : inspecting ? 32 : 35,
        fovLambda: 6.0,
      },
      reducedMotion,
    );
  });

  return (
    <>
      <StudioEnvironment />

      {/* Controlled studio 3-point lighting tuned per category/preset */}
      <hemisphereLight args={[lightingConfig.hemiSky, '#040407', 0.44]} />
      <directionalLight
        ref={keyLightRef}
        position={[2.8, 4.8, 4.2]}
        intensity={lightingConfig.keyIntensity}
        color={lightingConfig.keyColor}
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
      <directionalLight
        ref={fillLightRef}
        position={[-3.0, 2.0, 2.4]}
        intensity={0.54}
        color={lightingConfig.fillColor}
      />
      <pointLight
        ref={rimLightRef}
        position={[-2.4, 2.5, -2.6]}
        intensity={lightingConfig.rimIntensity}
        distance={14}
        decay={2}
        color={lightingConfig.rimColor}
      />

      {/* Interactive Showcase Root centered at (0,0,0) */}
      <group ref={showcasePivotRef} rotation={[0, DEFAULT_HERO_YAW, 0]}>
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

        {/* Grounded octagonal plinth */}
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
            metalness={0.24}
            envMapIntensity={0.45}
          />
        </mesh>

        <mesh
          ref={plinthEdgeRef}
          position={[0, 0.001, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[targetPlinthRadius, targetPlinthRadius, 1]}
        >
          <ringGeometry args={[0.978, 0.996, 8]} />
          <meshBasicMaterial
            ref={plinthEdgeMatRef}
            color={lightingConfig.plinthAccent}
            transparent
            opacity={0.28}
          />
        </mesh>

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
  cameraPreset?: StageCameraPreset;
  lightingPreset?: StageLightingPreset;
  zoomFactor?: number;
  outerLayersVisible?: boolean;
  poseOverride?: CharacterPoseMode | null;
  centeredFraming?: boolean;
  allowWheelZoom?: boolean;
  onZoomChange?: (nextZoom: number) => void;
  onSelectTeamMember?: (uuid: string) => void;
  onToggleInspect: () => void;
  onRotatedChange: (rotated: boolean) => void;
  fallback: React.ReactNode;
}

export const DominionStage3D = forwardRef<DominionStageHandle, DominionStage3DProps>(
  function DominionStage3D(
    {
      category,
      activeEntry,
      teamRosterMembers,
      direction,
      inspecting,
      focusedMemberUuid = null,
      resetYawSignal,
      cameraPreset = 'hero',
      lightingPreset = 'category',
      zoomFactor = 1,
      outerLayersVisible = true,
      poseOverride = null,
      centeredFraming = false,
      allowWheelZoom = false,
      onZoomChange,
      onSelectTeamMember,
      onToggleInspect,
      onRotatedChange,
      fallback,
    },
    ref,
  ) {
    const { capabilities, isPageVisible } = usePerformance();
    const [contextLost, setContextLost] = useState(false);
    const [hoveredCallout, setHoveredCallout] = useState<HoveredMemberCallout | null>(null);
    const [isInView, setIsInView] = useState(true);

    const containerRef = useRef<HTMLDivElement>(null);
    const pointerRef = useRef({ x: 0, y: 0, inside: false });
    const dragYawRef = useRef(DEFAULT_HERO_YAW);
    const dragVelocityRef = useRef(0);
    const isDraggingRef = useRef(false);
    const dragStartRef = useRef<{
      x: number;
      y: number;
      lastX: number;
      movedPx: number;
      axisLocked: 'none' | 'horizontal' | 'vertical';
    }>({ x: 0, y: 0, lastX: 0, movedPx: 0, axisLocked: 'none' });
    const clickPickQueueRef = useRef<{ ndcX: number; ndcY: number } | null>(null);
    const captureCallbackRef = useRef<((filename: string) => boolean) | null>(null);
    const pinchDistRef = useRef<number | null>(null);

    useEffect(() => {
      const el = containerRef.current;
      if (!el || typeof IntersectionObserver === 'undefined') return;
      const obs = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (entry) {
            setIsInView(entry.isIntersecting);
          }
        },
        { rootMargin: '120px' },
      );
      obs.observe(el);
      return () => obs.disconnect();
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        captureScreenshot: (filename: string) => {
          return captureCallbackRef.current ? captureCallbackRef.current(filename) : false;
        },
        resetCamera: () => {
          dragYawRef.current = DEFAULT_HERO_YAW;
          dragVelocityRef.current = 0;
          onZoomChange?.(1);
        },
      }),
      [onZoomChange],
    );

    useEffect(() => {
      dragYawRef.current = DEFAULT_HERO_YAW;
      dragVelocityRef.current = 0;
    }, [category]);

    if (!capabilities.webglSupported || contextLost) {
      return <>{fallback}</>;
    }

    return (
      <div
        ref={containerRef}
        className={`relative h-full w-full touch-pan-y select-none ${
          hoveredCallout ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'
        }`}
        onWheel={(e) => {
          if (!onZoomChange || (!inspecting && !allowWheelZoom && !e.ctrlKey)) return;
          e.preventDefault();
          const delta = -e.deltaY * 0.0012;
          const next = THREE.MathUtils.clamp(Number((zoomFactor + delta).toFixed(2)), 0.6, 1.55);
          onZoomChange(next);
        }}
        onTouchStart={(e) => {
          if (e.touches.length === 2) {
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            pinchDistRef.current = Math.hypot(dx, dy);
          }
        }}
        onTouchMove={(e) => {
          if (e.touches.length === 2 && pinchDistRef.current !== null && onZoomChange) {
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            const nextDist = Math.hypot(dx, dy);
            const ratio = nextDist / Math.max(20, pinchDistRef.current);
            pinchDistRef.current = nextDist;
            const nextZoom = THREE.MathUtils.clamp(
              Number((zoomFactor * ratio).toFixed(2)),
              0.6,
              1.55,
            );
            onZoomChange(nextZoom);
          }
        }}
        onTouchEnd={() => {
          pinchDistRef.current = null;
        }}
        onPointerDown={(e) => {
          if (e.button !== 0 && e.pointerType === 'mouse') return;
          isDraggingRef.current = true;
          dragVelocityRef.current = 0;
          dragStartRef.current = {
            x: e.clientX,
            y: e.clientY,
            lastX: e.clientX,
            movedPx: 0,
            axisLocked: e.pointerType === 'mouse' ? 'horizontal' : 'none',
          };
        }}
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            pointerRef.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
            pointerRef.current.y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
            pointerRef.current.inside = true;
          }
          if (isDraggingRef.current) {
            if (dragStartRef.current.axisLocked === 'none') {
              const dxTotal = Math.abs(e.clientX - dragStartRef.current.x);
              const dyTotal = Math.abs(e.clientY - dragStartRef.current.y);
              if (dyTotal > dxTotal + 6) {
                dragStartRef.current.axisLocked = 'vertical';
                isDraggingRef.current = false;
                return;
              }
              if (dxTotal > dyTotal + 4) {
                dragStartRef.current.axisLocked = 'horizontal';
              }
            }
            if (dragStartRef.current.axisLocked === 'vertical') return;
            const dx = e.clientX - dragStartRef.current.lastX;
            dragStartRef.current.lastX = e.clientX;
            dragStartRef.current.movedPx += Math.abs(dx);
            const radDelta = dx * 0.0085;
            dragYawRef.current += radDelta;
            dragVelocityRef.current = radDelta * 0.65;
          }
        }}
        onPointerUp={(e) => {
          const wasClick =
            dragStartRef.current.movedPx < 6 &&
            dragStartRef.current.axisLocked !== 'vertical';
          isDraggingRef.current = false;
          dragStartRef.current.axisLocked = 'none';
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
          dragStartRef.current.axisLocked = 'none';
        }}
        onPointerLeave={() => {
          isDraggingRef.current = false;
          dragStartRef.current.axisLocked = 'none';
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
            frameloop={isPageVisible && isInView ? 'always' : 'never'}
            camera={{ fov: 35, near: 0.1, far: 45, position: [0.32, 1.2, 4.18] }}
            gl={{
              antialias: !capabilities.isSoftwareGl,
              alpha: true,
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
            <DominionScene
              category={category}
              activeEntry={activeEntry}
              teamRosterMembers={teamRosterMembers}
              direction={direction}
              inspecting={inspecting}
              focusedMemberUuid={focusedMemberUuid}
              reducedMotion={capabilities.reducedMotion}
              resetYawSignal={resetYawSignal}
              cameraPreset={cameraPreset}
              lightingPreset={lightingPreset}
              zoomFactor={zoomFactor}
              outerLayersVisible={outerLayersVisible}
              poseOverride={poseOverride}
              centeredFraming={centeredFraming}
              pointerRef={pointerRef}
              dragYawRef={dragYawRef}
              dragVelocityRef={dragVelocityRef}
              isDraggingRef={isDraggingRef}
              clickPickQueueRef={clickPickQueueRef}
              captureCallbackRef={captureCallbackRef}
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
            className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full border border-white/20 bg-[#050409]/95 px-3 py-2 text-left text-[#F4F2F7] tabular-nums"
            style={{
              left: `${Math.round(hoveredCallout.screenX)}px`,
              top: `${Math.max(78, Math.round(hoveredCallout.screenY - 12))}px`,
              borderTop: `1.5px solid ${
                hoveredCallout.tierGroup === 'owner'
                  ? '#F2BC45'
                  : hoveredCallout.tierGroup === 'admin'
                    ? '#A855F7'
                    : '#94A3B8'
              }`,
            }}
          >
            <div className="flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.18em] text-[#8E8B98]">
              <span
                className={
                  hoveredCallout.tierGroup === 'owner'
                    ? 'text-[#F2BC45]'
                    : hoveredCallout.tierGroup === 'admin'
                      ? 'text-[#A855F7]'
                      : 'text-[#CBD5E1]'
                }
              >
                {hoveredCallout.tierGroup === 'owner'
                  ? `Owner · ${hoveredCallout.member.role}`
                  : hoveredCallout.tierGroup === 'admin'
                    ? `Command · ${hoveredCallout.member.role}`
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
  },
);
