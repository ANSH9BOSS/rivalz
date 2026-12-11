import * as THREE from 'three';
import type { TeamMemberProfileRef } from '../../types/rivalzCore';

export interface TeamFormationSlot {
  member: TeamMemberProfileRef;
  isLeader: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
  rowIndex: number;
  phaseOffset: number;
}

export interface TeamFormationLayout {
  slots: TeamFormationSlot[];
  bounds: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    halfWidth: number;
    depth: number;
    radius: number;
  };
  bannerPos: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    scale: number;
  };
  plinthRadius: number;
}

function deterministicPhase(uuid: string, idx: number): number {
  let h = 0;
  for (let i = 0; i < uuid.length; i++) {
    h = (h * 31 + uuid.charCodeAt(i)) | 0;
  }
  return ((Math.abs(h) % 628) / 100) + idx * 0.45;
}

export function resolveLeaderMember(
  members: TeamMemberProfileRef[],
  leaderUuid?: string | null,
): TeamMemberProfileRef | null {
  if (members.length === 0) return null;
  if (leaderUuid) {
    const byUuid = members.find((m) => m.uuid === leaderUuid);
    if (byUuid) return byUuid;
  }
  const byRole = members.find((m) => {
    const r = m.role.toUpperCase();
    return r === 'OWNER' || r === 'LEADER';
  });
  return byRole ?? members[0];
}

/**
 * Dynamically arranges an unrestricted number of team members into a balanced,
 * non-overlapping ceremonial formation with the team leader centered upfront
 * and teammates arranged in symmetrical chevron arcs behind the leader.
 */
export function computeTeamFormationLayout(
  members: TeamMemberProfileRef[],
  leaderUuid: string | null | undefined,
  isMobile: boolean,
): TeamFormationLayout {
  if (members.length === 0) {
    return {
      slots: [],
      bounds: { minX: -0.5, maxX: 0.5, minZ: -0.5, maxZ: 0.5, halfWidth: 0.5, depth: 1, radius: 0.8 },
      bannerPos: { x: 0, y: 0, z: -1.0, yaw: 0, scale: 1.05 },
      plinthRadius: 1.45,
    };
  }

  const leader = resolveLeaderMember(members, leaderUuid)!;
  const rest = members.filter((m) => m.uuid !== leader.uuid);

  const slots: TeamFormationSlot[] = [
    {
      member: leader,
      isLeader: true,
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
      scale: 0.94,
      rowIndex: 0,
      phaseOffset: deterministicPhase(leader.uuid, 0),
    },
  ];

  // Partition remaining members into symmetrical concentric rows behind leader.
  // Row capacities grow outward: row 1 seats up to 4 flankers, row 2 up to 6, row 3 up to 8...
  const spacingX = isMobile ? 0.96 : 1.06;
  const rowGapZ = isMobile ? 0.94 : 1.02;

  let cursor = 0;
  let rowIndex = 1;
  while (cursor < rest.length) {
    const maxForRow = rowIndex === 1 ? (rest.length <= 2 ? 2 : 4) : 2 + rowIndex * 2;
    const count = Math.min(maxForRow, rest.length - cursor);
    const rowSlice = rest.slice(cursor, cursor + count);
    cursor += count;

    const baseZ = -(0.72 + (rowIndex - 1) * rowGapZ);
    const scale = rowIndex === 1 ? 0.9 : Math.max(0.84, 0.9 - (rowIndex - 1) * 0.025);

    if (rowIndex === 1 && count % 2 === 0) {
      // Leave clean central corridor behind leader on row 1 for even counts
      const halfPairs = count / 2;
      for (let i = 0; i < count; i++) {
        const isLeft = i % 2 === 0;
        const pairStep = Math.floor(i / 2) + 1; // 1, 2...
        const x = (isLeft ? -1 : 1) * (pairStep * spacingX * 0.98);
        const z = baseZ - Math.abs(x) * 0.16;
        const yaw = THREE.MathUtils.clamp(-x * 0.08, -0.24, 0.24);
        slots.push({
          member: rowSlice[i],
          isLeader: false,
          x,
          y: 0,
          z,
          yaw,
          scale,
          rowIndex,
          phaseOffset: deterministicPhase(rowSlice[i].uuid, slots.length),
        });
      }
      void halfPairs;
    } else {
      // Symmetrical arc row
      const centerOffset = (count - 1) / 2;
      for (let i = 0; i < count; i++) {
        const rawOffset = i - centerOffset;
        const x = rawOffset * spacingX;
        const z = baseZ - Math.abs(x) * 0.14;
        const yaw = THREE.MathUtils.clamp(-x * 0.07, -0.22, 0.22);
        slots.push({
          member: rowSlice[i],
          isLeader: false,
          x,
          y: 0,
          z,
          yaw,
          scale,
          rowIndex,
          phaseOffset: deterministicPhase(rowSlice[i].uuid, slots.length),
        });
      }
    }

    rowIndex++;
  }

  let minX = 0;
  let maxX = 0;
  let minZ = 0;
  let maxZ = 0;
  let maxRadius = 0.65;

  for (const s of slots) {
    if (s.x - 0.45 < minX) minX = s.x - 0.45;
    if (s.x + 0.45 > maxX) maxX = s.x + 0.45;
    if (s.z - 0.45 < minZ) minZ = s.z - 0.45;
    if (s.z + 0.45 > maxZ) maxZ = s.z + 0.45;
    const r = Math.hypot(s.x, s.z) + 0.55;
    if (r > maxRadius) maxRadius = r;
  }

  const halfWidth = Math.max(Math.abs(minX), Math.abs(maxX));
  const depth = Math.max(1.0, maxZ - minZ);
  const soloMember = slots.length === 1;

  const bannerPos = soloMember
    ? { x: -0.84, y: 0, z: -0.54, yaw: 0.26, scale: 1.0 }
    : {
        x: 0,
        y: 0,
        z: minZ - 0.92,
        yaw: 0,
        scale: slots.length >= 5 ? 1.24 : 1.12,
      };

  const bannerDistance = Math.hypot(bannerPos.x, bannerPos.z) + 0.45;
  const plinthRadius = Math.max(1.48, maxRadius + 0.42, bannerDistance + 0.2);

  return {
    slots,
    bounds: {
      minX,
      maxX,
      minZ,
      maxZ,
      halfWidth,
      depth,
      radius: maxRadius,
    },
    bannerPos,
    plinthRadius,
  };
}
