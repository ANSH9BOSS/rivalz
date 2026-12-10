import {
  getSlotStackCount,
  type CraftingGridSlots,
  type RecipeDefinition,
  type VanillaItemId,
} from '../../data/recipes.data';

/** Local offset (X, Z) relative to top center of 1x1x1 Crafting Table matching vanilla 3x3 top cell centers */
const CELL_COORDS: ReadonlyArray<{ row: number; col: number; x: number; z: number }> = [
  { row: 0, col: 0, x: -0.255, z: -0.255 },
  { row: 0, col: 1, x: 0.0, z: -0.255 },
  { row: 0, col: 2, x: 0.255, z: -0.255 },
  { row: 1, col: 0, x: -0.255, z: 0.0 },
  { row: 1, col: 1, x: 0.0, z: 0.0 },
  { row: 1, col: 2, x: 0.255, z: 0.0 },
  { row: 2, col: 0, x: -0.255, z: 0.255 },
  { row: 2, col: 1, x: 0.0, z: 0.255 },
  { row: 2, col: 2, x: 0.255, z: 0.255 },
];

export function getSlotLocalCoords(slotIndex: number): {
  row: number;
  col: number;
  x: number;
  z: number;
} {
  return CELL_COORDS[Math.max(0, Math.min(8, slotIndex))];
}

export type SlotTransitionKind = 'retained' | 'migrated' | 'entering';

export interface ActiveSlotTransitionItem {
  slotIndex: number;
  itemId: VanillaItemId;
  stackCount: number;
  kind: SlotTransitionKind;
  fromSlotIndex: number;
}

export interface DissolvingSlotItem {
  fromSlotIndex: number;
  itemId: VanillaItemId;
}

export interface RecipeSlotDiff {
  activeItems: ActiveSlotTransitionItem[];
  dissolvingItems: DissolvingSlotItem[];
}

/**
 * Shared-element transition planner between two 3x3 crafting grids:
 * 1) Keeps matching item IDs that occupy the exact same slot index (`retained`).
 * 2) Migrates matching item IDs across slot coordinates (`migrated`, nearest grid distance).
 * 3) Marks removed items as `dissolving` (texture pixel scatter) and new items as `entering` (pixel reconstruction).
 */
export function computeRecipeSlotDiff(
  prevSlots: CraftingGridSlots | null,
  nextRecipe: RecipeDefinition,
): RecipeSlotDiff {
  const nextSlots = nextRecipe.slots;
  const activeItems: ActiveSlotTransitionItem[] = [];
  const dissolvingItems: DissolvingSlotItem[] = [];

  if (!prevSlots) {
    for (let i = 0; i < 9; i++) {
      const id = nextSlots[i];
      if (id) {
        activeItems.push({
          slotIndex: i,
          itemId: id,
          stackCount: getSlotStackCount(nextRecipe, i),
          kind: 'entering',
          fromSlotIndex: i,
        });
      }
    }
    return { activeItems, dissolvingItems };
  }

  const prevUsed = new Array<boolean>(9).fill(false);
  const nextAssigned = new Array<ActiveSlotTransitionItem | null>(9).fill(null);

  // Pass 1: exact same index & same item ID
  for (let i = 0; i < 9; i++) {
    const p = prevSlots[i];
    const n = nextSlots[i];
    if (p && n && p === n) {
      prevUsed[i] = true;
      nextAssigned[i] = {
        slotIndex: i,
        itemId: n,
        stackCount: getSlotStackCount(nextRecipe, i),
        kind: 'retained',
        fromSlotIndex: i,
      };
    }
  }

  // Pass 2: greedy nearest-neighbor migration for matching item IDs across different slots
  for (let nextIdx = 0; nextIdx < 9; nextIdx++) {
    if (nextAssigned[nextIdx]) continue;
    const n = nextSlots[nextIdx];
    if (!n) continue;

    let bestPrevIdx = -1;
    let bestDist = Infinity;
    const nextCoord = getSlotLocalCoords(nextIdx);

    for (let prevIdx = 0; prevIdx < 9; prevIdx++) {
      if (prevUsed[prevIdx] || prevSlots[prevIdx] !== n) continue;
      const prevCoord = getSlotLocalCoords(prevIdx);
      const dx = nextCoord.x - prevCoord.x;
      const dz = nextCoord.z - prevCoord.z;
      const dist = dx * dx + dz * dz;
      if (dist < bestDist) {
        bestDist = dist;
        bestPrevIdx = prevIdx;
      }
    }

    if (bestPrevIdx >= 0) {
      prevUsed[bestPrevIdx] = true;
      nextAssigned[nextIdx] = {
        slotIndex: nextIdx,
        itemId: n,
        stackCount: getSlotStackCount(nextRecipe, nextIdx),
        kind: 'migrated',
        fromSlotIndex: bestPrevIdx,
      };
    } else {
      nextAssigned[nextIdx] = {
        slotIndex: nextIdx,
        itemId: n,
        stackCount: getSlotStackCount(nextRecipe, nextIdx),
        kind: 'entering',
        fromSlotIndex: nextIdx,
      };
    }
  }

  for (let i = 0; i < 9; i++) {
    const a = nextAssigned[i];
    if (a) activeItems.push(a);
    const p = prevSlots[i];
    if (p && !prevUsed[i]) {
      dissolvingItems.push({ fromSlotIndex: i, itemId: p });
    }
  }

  return { activeItems, dissolvingItems };
}
