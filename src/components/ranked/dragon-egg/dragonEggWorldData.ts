export const DIORAMA_GRID_HALF = 5; // 11x11 coherent grid (-5..+5)
export const DIORAMA_BLOCK_SIZE = 0.46;

export type DioramaSurfaceKind = 'grass' | 'path' | 'stone' | 'cobble' | 'water';

export interface DioramaColumn {
  gx: number;
  gz: number;
  x: number;
  z: number;
  heightUnits: number; // integer height in blocks (1..6)
  surfaceKind: DioramaSurfaceKind;
  hasTree: boolean;
  treeTrunkHeight: number;
  revealDist: number; // radial distance from center for spatial reveal shader
}

export interface DioramaBlockInstance {
  x: number;
  y: number;
  z: number;
  scaleY: number;
  revealDist: number;
  tint: number;
}

export interface DragonEggPlayerDef {
  id: string;
  name: string;
  isCarrier: boolean;
  accentHex: string;
}

export const DRAGON_EGG_PLAYERS: readonly DragonEggPlayerDef[] = [
  { id: 'vex', name: 'Vex', isCarrier: true, accentHex: '#F2BC45' },
  { id: 'kael', name: 'Kael', isCarrier: false, accentHex: '#60A5FA' },
  { id: 'soren', name: 'Soren', isCarrier: false, accentHex: '#34D399' },
] as const;

// 11x11 curated elevation map (row = gz -5..+5, col = gx -5..+5)
// Back-left (-x,-z) rises into a stone mountain ridge (5..6 blocks tall)
// Center weaves a connected dirt pathway across stepped meadow terraces (2..3 blocks)
// Front-right (+x,+z) dips into a recessed pond basin (1 block tall with water at y=2*BS)
const HEIGHT_MAP: readonly (readonly number[])[] = [
  [5, 6, 5, 4, 3, 3, 2, 2, 2, 3, 3], // z = -5 (back mountain ridge)
  [5, 5, 4, 4, 3, 2, 2, 2, 2, 2, 3], // z = -4
  [4, 4, 3, 3, 2, 2, 2, 2, 2, 2, 2], // z = -3
  [3, 3, 3, 2, 2, 2, 2, 2, 2, 2, 2], // z = -2
  [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2], // z = -1
  [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2], // z =  0 (central terrace)
  [2, 2, 2, 2, 2, 2, 2, 1, 1, 2, 2], // z = +1
  [2, 2, 2, 2, 2, 2, 1, 1, 1, 1, 2], // z = +2 (pond bank)
  [2, 2, 2, 2, 2, 2, 1, 1, 1, 2, 2], // z = +3
  [3, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2], // z = +4
  [3, 3, 2, 2, 2, 2, 2, 2, 2, 2, 2], // z = +5
];

// Connected pathway coordinates (gx, gz) weaving seamlessly from (-5, 0) -> (0, 0) -> (2, +4) & (-1, -3)
const PATH_KEYS = new Set<string>([
  '-5,0', '-4,0', '-3,0', '-3,1', '-2,1', '-1,1', '0,1',
  '0,0', '1,0', '2,0', '3,0', '4,0', '4,-1', '5,-1',
  '0,-1', '0,-2', '-1,-2', '-1,-3',
  '-1,2', '-1,3', '0,3', '1,3', '1,4', '2,4',
]);

// Curated oak trees on stable grass banks (gx, gz, trunkBlocks)
const TREE_SPOTS = new Map<string, number>([
  ['-4,3', 2],
  ['3,-4', 3],
  ['4,3', 2],
]);

export const DIORAMA_COLUMNS: DioramaColumn[] = (() => {
  const cols: DioramaColumn[] = [];
  for (let r = 0; r < 11; r++) {
    const gz = r - DIORAMA_GRID_HALF;
    for (let c = 0; c < 11; c++) {
      const gx = c - DIORAMA_GRID_HALF;
      const h = HEIGHT_MAP[r][c];
      const key = `${gx},${gz}`;

      let surfaceKind: DioramaSurfaceKind = 'grass';
      if (h === 1) {
        surfaceKind = 'water';
      } else if (h >= 5) {
        surfaceKind = (gx + gz) % 2 === 0 ? 'stone' : 'cobble';
      } else if (h === 4) {
        surfaceKind = 'stone';
      } else if (PATH_KEYS.has(key)) {
        surfaceKind = 'path';
      }

      const trunk = TREE_SPOTS.get(key) ?? 0;
      const x = gx * DIORAMA_BLOCK_SIZE;
      const z = gz * DIORAMA_BLOCK_SIZE;
      const revealDist = Math.hypot(x, z);

      cols.push({
        gx,
        gz,
        x,
        z,
        heightUnits: h,
        surfaceKind,
        hasTree: trunk > 0 && surfaceKind === 'grass',
        treeTrunkHeight: trunk,
        revealDist,
      });
    }
  }
  return cols;
})();

export function buildDioramaMeshData() {
  const bs = DIORAMA_BLOCK_SIZE;

  const grassBlocks: DioramaBlockInstance[] = [];
  const dirtBlocks: DioramaBlockInstance[] = [];
  const pathBlocks: DioramaBlockInstance[] = [];
  const stoneBlocks: DioramaBlockInstance[] = [];
  const cobbleBlocks: DioramaBlockInstance[] = [];
  const sandBlocks: DioramaBlockInstance[] = [];
  const logBlocks: DioramaBlockInstance[] = [];
  const leafBlocks: DioramaBlockInstance[] = [];
  const waterCells: Array<{ x: number; y: number; z: number; revealDist: number }> = [];

  for (const col of DIORAMA_COLUMNS) {
    const { x, z, heightUnits, surfaceKind, revealDist, hasTree, treeTrunkHeight } = col;

    // Base strata (from y=0 up to heightUnits - 1)
    for (let layer = 0; layer < heightUnits; layer++) {
      const isTop = layer === heightUnits - 1;
      const centerY = (layer + 0.5) * bs;

      if (surfaceKind === 'water') {
        // Pond basin floor is sand
        sandBlocks.push({
          x,
          y: centerY,
          z,
          scaleY: 1,
          revealDist,
          tint: 0.96,
        });
        // Water fills the 2nd layer cleanly slightly recessed (-0.08 * bs)
        waterCells.push({
          x,
          y: 2 * bs - bs * 0.14,
          z,
          revealDist,
        });
      } else if (surfaceKind === 'stone' || surfaceKind === 'cobble') {
        const useCobble =
          surfaceKind === 'cobble' || (!isTop && (col.gx + col.gz + layer) % 3 === 0);
        (useCobble ? cobbleBlocks : stoneBlocks).push({
          x,
          y: centerY,
          z,
          scaleY: 1,
          revealDist,
          tint: 0.94 + ((layer * 7 + Math.abs(col.gx)) % 3) * 0.04,
        });
      } else if (isTop) {
        if (surfaceKind === 'path') {
          pathBlocks.push({
            x,
            y: centerY - bs * 0.03,
            z,
            scaleY: 0.94,
            revealDist,
            tint: 1,
          });
        } else {
          grassBlocks.push({
            x,
            y: centerY,
            z,
            scaleY: 1,
            revealDist,
            tint: 0.94 + ((Math.abs(col.gx * 3 + col.gz * 5)) % 4) * 0.03,
          });
        }
      } else {
        // Exposed dirt or stone below top grass/path
        if (layer === 0 && heightUnits >= 3) {
          stoneBlocks.push({
            x,
            y: centerY,
            z,
            scaleY: 1,
            revealDist,
            tint: 0.92,
          });
        } else {
          dirtBlocks.push({
            x,
            y: centerY,
            z,
            scaleY: 1,
            revealDist,
            tint: 0.96,
          });
        }
      }
    }

    // Authentic Miniature Minecraft Oak Tree
    if (hasTree && treeTrunkHeight > 0) {
      const groundTop = heightUnits * bs;
      for (let t = 0; t < treeTrunkHeight; t++) {
        logBlocks.push({
          x,
          y: groundTop + (t + 0.5) * bs,
          z,
          scaleY: 1,
          revealDist,
          tint: 1,
        });
      }

      const canopyBaseY = groundTop + treeTrunkHeight * bs;
      // Lower 3x3 cross/square canopy
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dz === 0 && treeTrunkHeight >= 3) continue;
          if (Math.abs(dx) === 1 && Math.abs(dz) === 1 && (col.gx + col.gz) % 2 === 0) {
            continue; // natural irregular oak corner
          }
          leafBlocks.push({
            x: x + dx * bs,
            y: canopyBaseY + 0.5 * bs,
            z: z + dz * bs,
            scaleY: 1,
            revealDist,
            tint: 0.9 + (((dx + 2) * 3 + (dz + 2)) % 4) * 0.05,
          });
        }
      }
      // Upper plus-shaped crown cap
      const crownOffsets: readonly [number, number][] = [
        [0, 0],
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ];
      for (const [dx, dz] of crownOffsets) {
        leafBlocks.push({
          x: x + dx * bs,
          y: canopyBaseY + 1.5 * bs,
          z: z + dz * bs,
          scaleY: 1,
          revealDist,
          tint: dx === 0 && dz === 0 ? 1.06 : 0.95,
        });
      }
    }
  }

  return {
    grassBlocks,
    dirtBlocks,
    pathBlocks,
    stoneBlocks,
    cobbleBlocks,
    sandBlocks,
    logBlocks,
    leafBlocks,
    waterCells,
  };
}

/**
 * Exact continuous world terrain height at any (worldX, worldZ) so walking
 * Minecraft players step smoothly across connected pathways & gentle elevations.
 */
export function getTerrainSurfaceY(worldX: number, worldZ: number): number {
  const bs = DIORAMA_BLOCK_SIZE;
  const fx = worldX / bs + DIORAMA_GRID_HALF;
  const fz = worldZ / bs + DIORAMA_GRID_HALF;
  const c = Math.max(0, Math.min(10, Math.round(fx)));
  const r = Math.max(0, Math.min(10, Math.round(fz)));
  const h = HEIGHT_MAP[r][c];
  const gx = c - DIORAMA_GRID_HALF;
  const gz = r - DIORAMA_GRID_HALF;
  const isPath = PATH_KEYS.has(`${gx},${gz}`);
  if (h === 1) return bs * 1.15; // shallow water wading height
  return h * bs - (isPath ? bs * 0.06 : 0);
}

/**
 * Three closed smooth waypoints loops strictly following connected pathways & open meadows
 * (avoiding mountain cliff walls, water pond, and tree trunks).
 */
const PLAYER_PATROL_LOOPS: readonly (readonly [number, number][])[] = [
  // Player 0 (Vex — Dragon Egg Holder): continuous scenic figure-loop along connected paths
  [
    [-3.1, 0.0],
    [-1.1, 1.0],
    [0.0, 1.0],
    [1.1, 0.0],
    [3.8, 0.0],
    [4.1, -1.0],
    [2.0, -2.0],
    [0.0, -2.0],
    [-1.0, -2.8],
    [-2.5, -1.2],
  ],
  // Player 1 (Kael — Northern Meadow & Mountain Base patrol)
  [
    [-2.0, -1.5],
    [0.2, -1.8],
    [2.8, -2.5],
    [4.0, -1.8],
    [3.0, -0.5],
    [0.6, -0.2],
    [-1.8, -0.3],
  ],
  // Player 2 (Soren — Southern Terrace & Pond Bank patrol, cleanly skirts water & tree trunks)
  [
    [-2.8, 1.4],
    [-1.0, 2.4],
    [-0.2, 3.4],
    [1.2, 4.2],
    [3.0, 4.2],
    [0.2, 4.4],
    [-2.2, 4.0],
    [-2.8, 2.6],
  ],
];

export interface SimulatedPlayerPose {
  index: number;
  x: number;
  y: number;
  z: number;
  yaw: number; // Three.js Y rotation (radians, +Z forward)
  walkPhase: number;
  isCarrier: boolean;
}

export function sampleSimulatedPlayerPose(
  playerIdx: number,
  simTimeSec: number,
): SimulatedPlayerPose {
  const loop = PLAYER_PATROL_LOOPS[playerIdx] ?? PLAYER_PATROL_LOOPS[0];
  const speeds = [0.16, 0.14, 0.15];
  const offsets = [0.05, 0.38, 0.68];
  const bs = DIORAMA_BLOCK_SIZE;

  const u = ((simTimeSec * speeds[playerIdx] + offsets[playerIdx]) % 1 + 1) % 1;
  const n = loop.length;
  const scaled = u * n;
  const i0 = Math.floor(scaled) % n;
  const t = scaled - Math.floor(scaled);
  const pPrev = loop[(i0 - 1 + n) % n];
  const p0 = loop[i0];
  const p1 = loop[(i0 + 1) % n];
  const p2 = loop[(i0 + 2) % n];

  // Catmull-Rom smooth spline interpolation on XZ grid coords
  const t2 = t * t;
  const t3 = t2 * t;
  const catmull = (a: number, b: number, c: number, d: number) =>
    0.5 *
    (2 * b +
      (-a + c) * t +
      (2 * a - 5 * b + 4 * c - d) * t2 +
      (-a + 3 * b - 3 * c + d) * t3);

  const gx = catmull(pPrev[0], p0[0], p1[0], p2[0]);
  const gz = catmull(pPrev[1], p0[1], p1[1], p2[1]);

  // Finite difference forward tangent for natural facing yaw (+Z forward in Three.js)
  const dt = 0.015;
  const tf = t + dt;
  const tf2 = tf * tf;
  const tf3 = tf2 * tf;
  const catmullF = (a: number, b: number, c: number, d: number) =>
    0.5 *
    (2 * b +
      (-a + c) * tf +
      (2 * a - 5 * b + 4 * c - d) * tf2 +
      (-a + 3 * b - 3 * c + d) * tf3);
  const fgx = catmullF(pPrev[0], p0[0], p1[0], p2[0]);
  const fgz = catmullF(pPrev[1], p0[1], p1[1], p2[1]);

  const x = gx * bs;
  const z = gz * bs;
  const y = getTerrainSurfaceY(x, z);
  const yaw = Math.atan2(fgx - gx, fgz - gz);

  return {
    index: playerIdx,
    x,
    y,
    z,
    yaw,
    walkPhase: simTimeSec * (4.6 + playerIdx * 0.45),
    isCarrier: DRAGON_EGG_PLAYERS[playerIdx]?.isCarrier ?? false,
  };
}

export interface LocatorMarkerState {
  playerIndex: number;
  name: string;
  isCarrier: boolean;
  accentHex: string;
  barPercent: number; // 4..96
  visible: boolean;
  isBehind: boolean;
}

/**
 * Computes live Minecraft-style directional Locator Bar positions relative to
 * the currently selected observer player's facing yaw — zero coordinates leaked.
 */
export function computeLocatorMarkers(
  poses: readonly SimulatedPlayerPose[],
  selectedPlayerIdx: number,
  hideNonCarriers: boolean,
): LocatorMarkerState[] {
  const observer = poses[selectedPlayerIdx] ?? poses[0];
  const forwardX = Math.sin(observer.yaw);
  const forwardZ = Math.cos(observer.yaw);
  // Screen-right unit vector = forward x up(0,1,0) = (forwardZ, 0, -forwardX)
  const rightX = forwardZ;
  const rightZ = -forwardX;

  return poses.map((target, idx) => {
    const def = DRAGON_EGG_PLAYERS[idx];
    const isCarrier = def.isCarrier;
    const isSelf = idx === selectedPlayerIdx;

    if (isSelf) {
      return {
        playerIndex: idx,
        name: def.name,
        isCarrier,
        accentHex: def.accentHex,
        barPercent: 50,
        visible: isCarrier,
        isBehind: false,
      };
    }

    if (!isCarrier && hideNonCarriers) {
      return {
        playerIndex: idx,
        name: def.name,
        isCarrier: false,
        accentHex: def.accentHex,
        barPercent: 50,
        visible: false,
        isBehind: false,
      };
    }

    const dx = target.x - observer.x;
    const dz = target.z - observer.z;
    const fwdDot = dx * forwardX + dz * forwardZ;
    const rightDot = dx * rightX + dz * rightZ;
    const signedAngle = Math.atan2(rightDot, fwdDot); // + = screen right, - = screen left

    const maxFovHalf = Math.PI * 0.68;
    const clampedNorm = Math.max(-1, Math.min(1, signedAngle / maxFovHalf));
    const barPercent = 50 + clampedNorm * 46;

    return {
      playerIndex: idx,
      name: def.name,
      isCarrier,
      accentHex: def.accentHex,
      barPercent,
      visible: true,
      isBehind: Math.abs(signedAngle) > maxFovHalf,
    };
  });
}
