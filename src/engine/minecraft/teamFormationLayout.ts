import * as THREE from 'three';
import type { TeamMemberProfileRef } from '../../types/rivalzCore';

export type TeamFormationTierGroup = 'owner' | 'admin' | 'member';

export interface TeamFormationSlot {
  member: TeamMemberProfileRef;
  isLeader: boolean;
  tierGroup: TeamFormationTierGroup;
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
  plinthRadius: number;
}

function deterministicPhase(uuid: string, idx: number): number {
  let h = 0;
  for (let i = 0; i < uuid.length; i++) {
    h = (h * 31 + uuid.charCodeAt(i)) | 0;
  }
  return (Math.abs(h) % 628) / 100 + idx * 0.45;
}

function isAdminRole(role: string | null | undefined): boolean {
  const norm = (role || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  return (
    norm === 'ADMIN' ||
    norm === 'CO_LEADER' ||
    norm === 'CO_OWNER' ||
    norm === 'OFFICER' ||
    norm === 'MODERATOR' ||
    norm === 'MOD' ||
    norm === 'CAPTAIN' ||
    norm === 'ELDER'
  );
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
    const r = m.role.trim().toUpperCase();
    return r === 'OWNER' || r === 'LEADER';
  });
  return byRole ?? members[0];
}

/**
 * Dynamically arranges an unrestricted number of team members into a strict
 * hierarchical ceremonial formation:
 * - Row 0 (front center): Team Owner / Leader
 * - Row 1+: Admins / Officers symmetrically flanking behind the Owner
 * - Subsequent rows: Remaining Members (online + offline) symmetrically behind Admins
 */
export function computeTeamFormationLayout(
  members: TeamMemberProfileRef[],
  leaderUuid: string | null | undefined,
  isMobile: boolean,
): TeamFormationLayout {
  if (members.length === 0) {
    return {
      slots: [],
      bounds: {
        minX: -0.5,
        maxX: 0.5,
        minZ: -0.5,
        maxZ: 0.5,
        halfWidth: 0.5,
        depth: 1,
        radius: 0.8,
      },
      plinthRadius: 1.05,
    };
  }

  const leader = resolveLeaderMember(members, leaderUuid)!;
  const nonLeaders = members.filter((m) => m.uuid !== leader.uuid);

  const sortDeterministic = (list: TeamMemberProfileRef[]) =>
    [...list].sort((a, b) => {
      if (a.online !== b.online) return a.online ? -1 : 1;
      const nameCmp = a.username.localeCompare(b.username);
      if (nameCmp !== 0) return nameCmp;
      return a.uuid.localeCompare(b.uuid);
    });

  const admins = sortDeterministic(
    nonLeaders.filter((m) => isAdminRole(m.role)),
  );
  const regularMembers = sortDeterministic(
    nonLeaders.filter((m) => !isAdminRole(m.role)),
  );

  const slots: TeamFormationSlot[] = [
    {
      member: leader,
      isLeader: true,
      tierGroup: 'owner',
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
      scale: 0.95,
      rowIndex: 0,
      phaseOffset: deterministicPhase(leader.uuid, 0),
    },
  ];

  // Adaptive spacing tightens gently on very large rosters while preserving collision margin
  const totalCount = members.length;
  const crowdCompression = totalCount > 18 ? Math.max(0.86, 1 - (totalCount - 18) * 0.005) : 1;
  const spacingX = (isMobile ? 0.94 : 1.06) * crowdCompression;
  const rowGapZ = (isMobile ? 0.92 : 1.02) * crowdCompression;

  let currentRowIndex = 1;

  const layoutTierRows = (
    groupMembers: TeamMemberProfileRef[],
    tierGroup: TeamFormationTierGroup,
    leaveCenterCorridorOnFirstRow: boolean,
  ) => {
    let cursor = 0;
    while (cursor < groupMembers.length) {
      const maxForRow =
        currentRowIndex === 1
          ? groupMembers.length <= 2
            ? 2
            : 4
          : Math.min(10, 2 + currentRowIndex * 2);
      const count = Math.min(maxForRow, groupMembers.length - cursor);
      const rowSlice = groupMembers.slice(cursor, cursor + count);
      cursor += count;

      const baseZ = -(0.76 + (currentRowIndex - 1) * rowGapZ);
      const scale =
        currentRowIndex === 1
          ? 0.91
          : Math.max(0.8, 0.9 - (currentRowIndex - 1) * 0.022);

      if (leaveCenterCorridorOnFirstRow && currentRowIndex === 1 && count % 2 === 0) {
        for (let i = 0; i < count; i++) {
          const isLeft = i % 2 === 0;
          const pairStep = Math.floor(i / 2) + 1;
          const x = (isLeft ? -1 : 1) * (pairStep * spacingX * 0.98);
          const z = baseZ - Math.abs(x) * 0.16;
          const yaw = THREE.MathUtils.clamp(-x * 0.08, -0.24, 0.24);
          slots.push({
            member: rowSlice[i],
            isLeader: false,
            tierGroup,
            x,
            y: 0,
            z,
            yaw,
            scale,
            rowIndex: currentRowIndex,
            phaseOffset: deterministicPhase(rowSlice[i].uuid, slots.length),
          });
        }
      } else {
        const centerOffset = (count - 1) / 2;
        for (let i = 0; i < count; i++) {
          const rawOffset = i - centerOffset;
          const x = rawOffset * spacingX;
          const z = baseZ - Math.abs(x) * 0.14;
          const yaw = THREE.MathUtils.clamp(-x * 0.07, -0.22, 0.22);
          slots.push({
            member: rowSlice[i],
            isLeader: false,
            tierGroup,
            x,
            y: 0,
            z,
            yaw,
            scale,
            rowIndex: currentRowIndex,
            phaseOffset: deterministicPhase(rowSlice[i].uuid, slots.length),
          });
        }
      }

      currentRowIndex++;
    }
  };

  if (admins.length > 0) {
    layoutTierRows(admins, 'admin', true);
  }
  if (regularMembers.length > 0) {
    layoutTierRows(regularMembers, 'member', admins.length === 0);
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
  const plinthRadius = Math.max(1.02, maxRadius + 0.34);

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
    plinthRadius,
  };
}
