import type { Person, Relationship } from '../../types/family';

export const NODE_WIDTH = 206;
export const NODE_HEIGHT = 232;
export const PARTNER_GAP = 76;
export const NODE_GAP = 84;
export const FAMILY_GAP = 176;
export const RANK_GAP = 192;
export const DUMMY_WIDTH = 24;
export const DUMMY_GAP = 48;
export const CANVAS_MARGIN = 48;
export const PARTNER_HANDLE_TOP = 82;

export interface AutoLayoutOptions {
  /**
   * When true (default), all people sharing the same non-default `colorTag`
   * are assigned to the exact same generation layer (`rank` / `Y`).
   */
  groupByColor?: boolean;
  /** Number of bidirectional barycenter/median crossing-reduction passes (default: 8). */
  crossingSweeps?: number;
  /** Optional measured DOM dimensions per person ID for exact collision checks. */
  measuredDimensions?: Record<string, { width: number; height: number }>;
}

/**
 * Result of Step 1: Genealogy analysis of people, relationships, siblings, and family units.
 */
export interface GenealogyGraph {
  people: Person[];
  relationships: Relationship[];
  personById: Map<string, Person>;
  partnerAdj: Map<string, Set<string>>;
  partnerRelByPair: Map<string, Relationship>;
  childrenOfPerson: Map<string, string[]>;
  parentsOfPerson: Map<string, string[]>;
  siblingsOfPerson: Map<string, Set<string>>;
}

/**
 * A distinct Union Anchor (either a married/partnered couple or a single parent)
 * belonging to a LayoutUnit. Multi-partner units (e.g. [A] — [P] — [B]) own multiple
 * distinct UnionSpecs with separate horizontal anchor offsets so children of each
 * marriage are strictly attributed, ordered, and aligned over their exact parents.
 */
export interface UnionSpec {
  /** `couple:<partnerRelId>` or `single:<parentId>` */
  id: string;
  unitId: string;
  parentIds: string[];
  partnerRelId?: string;
  /** Chronological sort key (marriage date, fallback earliest child birth year, then partner birth) */
  chronologicalOrder: number;
  /** Horizontal offset of this union's junction anchor relative to `unit.x` */
  anchorOffsetX: number;
  /** Direct children (person IDs) strictly belonging to this union */
  childPersonIds: string[];
  /** Direct child LayoutUnit IDs strictly belonging to this union */
  childUnitIds: string[];
}

/**
 * An indivisible horizontal unit on a Sugiyama layer:
 * either a real Family/Virtual Pair Unit (1 person, a couple, or a multi-partner cluster [A]—[P]—[B])
 * or a lightweight Sugiyama dummy node for multi-layer edges.
 */
export interface LayoutUnit {
  id: string;
  isDummy: boolean;
  members: string[];
  rank: number;
  width: number;
  height: number;
  x: number;
  /** Adjacent layer neighbors in rank - 1 */
  lowerNeighbors: string[];
  /** Adjacent layer neighbors in rank + 1 */
  upperNeighbors: string[];
  /** Real parent unit IDs for sibling-block grouping */
  realParentUnitIds: string[];
  /** Real child unit IDs */
  realChildUnitIds: string[];
  /** Exact parent UnionSpec IDs for this unit's members (for union-level crossing reduction & alignment) */
  parentUnionIds: string[];
  /** Stable tie-breaking key based on birth year / creation time */
  stableOrder: number;
}

export interface LayeredFamilyGraph {
  maxRank: number;
  layers: LayoutUnit[][];
  unitById: Map<string, LayoutUnit>;
  personToUnitId: Map<string, string>;
  personParentUnits: Map<string, Set<string>>;
  personParentUnionId: Map<string, string>;
  personRank: Map<string, number>;
  unionById: Map<string, UnionSpec>;
  unionsByUnitId: Map<string, UnionSpec[]>;
}

export function makePairKey(a: string, b: string): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

export function getUnitWidth(
  members: string[],
  measuredDimensions?: Record<string, { width: number; height: number }>
): number {
  if (members.length === 0) return DUMMY_WIDTH;
  let total = 0;
  for (let i = 0; i < members.length; i++) {
    total += measuredDimensions?.[members[i]]?.width ?? NODE_WIDTH;
    if (i > 0) total += PARTNER_GAP;
  }
  return total;
}

export function getUnitHeight(
  members: string[],
  measuredDimensions?: Record<string, { width: number; height: number }>
): number {
  if (members.length === 0) return 0;
  let maxH = NODE_HEIGHT;
  for (const id of members) {
    const h = measuredDimensions?.[id]?.height ?? NODE_HEIGHT;
    if (h > maxH) maxH = h;
  }
  return maxH;
}

/**
 * Computes the horizontal offset of a member's left edge and width within its LayoutUnit.
 */
export function getMemberOffsetMap(
  members: string[],
  measuredDimensions?: Record<string, { width: number; height: number }>
): Map<string, { left: number; width: number }> {
  const map = new Map<string, { left: number; width: number }>();
  let offset = 0;
  for (let i = 0; i < members.length; i++) {
    const id = members[i];
    const width = measuredDimensions?.[id]?.width ?? NODE_WIDTH;
    map.set(id, { left: offset, width });
    offset += width + PARTNER_GAP;
  }
  return map;
}

/**
 * Computes the exact horizontal anchor offset (relative to `unit.x`) for a union
 * inside `unit`:
 * - Single parent: center of that parent's card.
 * - Adjacent couple (|idxA - idxB| === 1): exact midpoint in the PARTNER_GAP between them.
 * - Non-adjacent couple (3+ partners, e.g. P and S3 in [S1, P, S2, S3]): dedicated junction
 *   in the PARTNER_GAP immediately to the inner side of the outer partner (left of S3 if S3 > P,
 *   or right of S3 if S3 < P), matching the orthogonal partner-bypass anchor in Step 5B!
 */
export function computeUnionAnchorOffsetX(
  unit: LayoutUnit,
  parentIds: string[],
  measuredDimensions?: Record<string, { width: number; height: number }>
): number {
  const offsets = getMemberOffsetMap(unit.members, measuredDimensions);

  if (parentIds.length === 1) {
    const entry = offsets.get(parentIds[0]);
    return entry ? entry.left + entry.width / 2 : unit.width / 2;
  }

  const [pA, pB] = parentIds;
  const idxA = unit.members.indexOf(pA);
  const idxB = unit.members.indexOf(pB);
  const entryA = offsets.get(pA);
  const entryB = offsets.get(pB);

  if (idxA === -1 || idxB === -1 || !entryA || !entryB) {
    return unit.width / 2;
  }

  const leftIdx = Math.min(idxA, idxB);
  const rightIdx = Math.max(idxA, idxB);
  const leftEntry = idxA < idxB ? entryA : entryB;
  const rightEntry = idxA < idxB ? entryB : entryA;

  if (rightIdx - leftIdx === 1) {
    // Directly adjacent partners: exact center of PARTNER_GAP between them
    return (leftEntry.left + leftEntry.width + rightEntry.left) / 2;
  }

  // Non-adjacent (3rd+ partner): anchor in the PARTNER_GAP right next to the outer partner
  // (e.g., for [S1, P, S2, S3], union (P, S3) anchors in the gap immediately left of S3!)
  return rightEntry.left - PARTNER_GAP / 2;
}
