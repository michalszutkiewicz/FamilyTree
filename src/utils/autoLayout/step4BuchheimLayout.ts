import {
  CANVAS_MARGIN,
  DUMMY_GAP,
  FAMILY_GAP,
  NODE_GAP,
  NODE_WIDTH,
  PARTNER_GAP,
  type LayeredFamilyGraph,
  type LayoutUnit,
  type UnionSpec,
} from './types';

interface SubtreeContours {
  left: Map<number, number>;
  right: Map<number, number>;
  unitIds: string[];
}

export function getRequiredHorizontalGap(left: LayoutUnit, right: LayoutUnit): number {
  if (left.isDummy || right.isDummy) return DUMMY_GAP;

  // Full siblings sharing the exact same parent union sit closely (`NODE_GAP`)
  const shareExactUnion =
    left.parentUnionIds.length > 0 &&
    left.parentUnionIds.some((uid) => right.parentUnionIds.includes(uid));
  if (shareExactUnion) return NODE_GAP;

  // Half-siblings from different marriages of the same parent get a clearer visual gap
  const shareParentUnit = left.realParentUnitIds.some((pid) =>
    right.realParentUnitIds.includes(pid)
  );
  if (shareParentUnit) return Math.round((NODE_GAP + FAMILY_GAP) / 2);

  const shareChild = left.realChildUnitIds.some((cid) =>
    right.realChildUnitIds.includes(cid)
  );
  return shareChild ? NODE_GAP : FAMILY_GAP;
}

export function getMemberCenterX(
  unit: LayoutUnit,
  memberId: string,
  measuredDimensions?: Record<string, { width: number; height: number }>
): number {
  let offset = 0;
  for (let i = 0; i < unit.members.length; i++) {
    const id = unit.members[i];
    const w = measuredDimensions?.[id]?.width ?? NODE_WIDTH;
    if (id === memberId) {
      return unit.x + offset + w / 2;
    }
    offset += w + PARTNER_GAP;
  }
  return unit.x + unit.width / 2;
}

/**
 * Computes the ideal left coordinate `unit.x` for a parent unit so each of its Union Anchors
 * aligns as closely as possible with the horizontal midpoint of that union's own children.
 * For single-union parents this is identical to classic parent-under-children centering;
 * for multi-partner units (`[A]—[P]—[B]`) it aligns `(A, P)` under `(A, P)`'s children
 * AND `(P, B)` under `(P, B)`'s children simultaneously!
 */
export function computeIdealParentUnitLeftX(
  unit: LayoutUnit,
  layered: LayeredFamilyGraph,
  measuredDimensions?: Record<string, { width: number; height: number }>
): number | null {
  const { unitById, unionsByUnitId, personParentUnits } = layered;

  if (unit.isDummy) {
    if (unit.upperNeighbors.length === 0) return null;
    const xs = unit.upperNeighbors.map((id) => {
      const u = unitById.get(id)!;
      return u.x + u.width / 2;
    });
    return (Math.min(...xs) + Math.max(...xs)) / 2 - unit.width / 2;
  }

  const unions = unionsByUnitId.get(unit.id);
  if (unions && unions.length > 0) {
    const desiredLefts: number[] = [];
    for (const union of unions) {
      const childXs: number[] = [];
      for (const childPersonId of union.childPersonIds) {
        const cUnitId = layered.personToUnitId.get(childPersonId);
        if (!cUnitId) continue;
        const cUnit = unitById.get(cUnitId);
        if (!cUnit) continue;
        childXs.push(getMemberCenterX(cUnit, childPersonId, measuredDimensions));
      }
      if (childXs.length === 0) continue;
      const unionChildrenMid = (Math.min(...childXs) + Math.max(...childXs)) / 2;
      desiredLefts.push(unionChildrenMid - union.anchorOffsetX);
    }
    if (desiredLefts.length > 0) {
      return desiredLefts.reduce((acc, v) => acc + v, 0) / desiredLefts.length;
    }
  }

  // Fallback for any unit without registered UnionSpecs
  const xs: number[] = [];
  for (const cid of unit.realChildUnitIds) {
    const childUnit = unitById.get(cid);
    if (!childUnit) continue;
    for (const m of childUnit.members) {
      if (personParentUnits.get(m)?.has(unit.id)) {
        xs.push(getMemberCenterX(childUnit, m, measuredDimensions));
      }
    }
  }
  if (xs.length === 0) return null;
  return (Math.min(...xs) + Math.max(...xs)) / 2 - unit.width / 2;
}

/**
 * STEP 4: Reingold-Tilford / Buchheim Contour-Based Subtree Layout
 *         + Multi-Pass Union-Anchor-Aligned PAVA Bidirectional Compaction
 * - Builds compact multi-layer subtree contours (Buchheim) with children ordered strictly
 *   by their parent union's left-to-right anchor position.
 * - Runs 12 bidirectional PAVA relaxation cycles where:
 *   - Children of each union pull directly over their exact `UnionSpec` anchor (`pu.x + union.anchorOffsetX`),
 *   - Sibling blocks of each union center symmetrically over their exact `UnionSpec` anchor,
 *   - Multi-partner parents `[A]—[P]—[B]` align their respective union anchors under their respective children!
 */
export function runBuchheimSubtreeLayout(
  orderedLayers: LayoutUnit[][],
  layered: LayeredFamilyGraph,
  measuredDimensions?: Record<string, { width: number; height: number }>
): void {
  const { unitById, unionById, unionsByUnitId, personParentUnits } = layered;
  const maxRank = orderedLayers.length - 1;

  const layerOrderIdx = new Map<string, number>();
  for (const layer of orderedLayers) {
    layer.forEach((u, idx) => layerOrderIdx.set(u.id, idx));
  }

  // 1. Primary spanning forest for Buchheim contour layout
  const primaryChildren = new Map<string, string[]>();
  const primaryParent = new Map<string, string>();
  for (const id of unitById.keys()) {
    primaryChildren.set(id, []);
  }

  for (let r = 1; r <= maxRank; r++) {
    for (const unit of orderedLayers[r]) {
      if (unit.lowerNeighbors.length === 0) continue;
      const sortedLower = [...unit.lowerNeighbors].sort(
        (a, b) => (layerOrderIdx.get(a) ?? 0) - (layerOrderIdx.get(b) ?? 0)
      );
      const ownerId = sortedLower[0];
      primaryParent.set(unit.id, ownerId);
      primaryChildren.get(ownerId)!.push(unit.id);
    }
  }

  for (const [parentId, children] of primaryChildren.entries()) {
    const parentUnions = unionsByUnitId.get(parentId) ?? [];
    const unionIdxByChild = new Map<string, number>();
    parentUnions.forEach((u, idx) => {
      for (const cid of u.childUnitIds) {
        if (!unionIdxByChild.has(cid)) unionIdxByChild.set(cid, idx);
      }
    });

    children.sort((a, b) => {
      const ua = unionIdxByChild.get(a) ?? 999;
      const ub = unionIdxByChild.get(b) ?? 999;
      if (ua !== ub) return ua - ub;
      return (layerOrderIdx.get(a) ?? 0) - (layerOrderIdx.get(b) ?? 0);
    });
  }

  const shiftSubtree = (subtree: SubtreeContours, deltaX: number) => {
    if (Math.abs(deltaX) < 1e-6) return;
    for (const id of subtree.unitIds) {
      const u = unitById.get(id);
      if (u) u.x += deltaX;
    }
    for (const [rank, val] of subtree.left.entries()) {
      subtree.left.set(rank, val + deltaX);
    }
    for (const [rank, val] of subtree.right.entries()) {
      subtree.right.set(rank, val + deltaX);
    }
  };

  const computeContourShift = (
    leftSubtree: SubtreeContours,
    rightSubtree: SubtreeContours,
    gapAtBaseRank: number,
    baseRank: number
  ): number => {
    let requiredShift = -Infinity;
    let sharedRankFound = false;

    for (const [rank, rightLeftEdge] of rightSubtree.left.entries()) {
      const leftRightEdge = leftSubtree.right.get(rank);
      if (leftRightEdge === undefined) continue;
      sharedRankFound = true;
      const gap = rank === baseRank ? gapAtBaseRank : Math.max(gapAtBaseRank, FAMILY_GAP * 0.72);
      const needed = leftRightEdge + gap - rightLeftEdge;
      if (needed > requiredShift) requiredShift = needed;
    }

    if (!sharedRankFound) {
      const maxLeftRight = Math.max(...Array.from(leftSubtree.right.values()));
      const minRightLeft = Math.min(...Array.from(rightSubtree.left.values()));
      return maxLeftRight + gapAtBaseRank - minRightLeft;
    }

    return requiredShift;
  };

  const mergeContoursInto = (target: SubtreeContours, incoming: SubtreeContours) => {
    for (const id of incoming.unitIds) target.unitIds.push(id);
    for (const [rank, l] of incoming.left.entries()) {
      const prev = target.left.get(rank);
      target.left.set(rank, prev === undefined ? l : Math.min(prev, l));
    }
    for (const [rank, r] of incoming.right.entries()) {
      const prev = target.right.get(rank);
      target.right.set(rank, prev === undefined ? r : Math.max(prev, r));
    }
  };

  const visitedUnits = new Set<string>();

  const layoutSubtree = (unitId: string): SubtreeContours => {
    visitedUnits.add(unitId);
    const unit = unitById.get(unitId)!;
    const childIds = (primaryChildren.get(unitId) ?? []).filter((cid) => !visitedUnits.has(cid));

    if (childIds.length === 0) {
      unit.x = 0;
      return {
        left: new Map([[unit.rank, 0]]),
        right: new Map([[unit.rank, unit.width]]),
        unitIds: [unitId],
      };
    }

    const combined: SubtreeContours = {
      left: new Map(),
      right: new Map(),
      unitIds: [],
    };
    const placedChildIds: string[] = [];

    childIds.forEach((cid, idx) => {
      const childSubtree = layoutSubtree(cid);
      if (idx > 0) {
        const prevChild = unitById.get(placedChildIds[idx - 1])!;
        const currChild = unitById.get(cid)!;
        const baseGap = getRequiredHorizontalGap(prevChild, currChild);
        const shift = computeContourShift(combined, childSubtree, baseGap, currChild.rank);
        shiftSubtree(childSubtree, shift);
      }
      mergeContoursInto(combined, childSubtree);
      placedChildIds.push(cid);
    });

    const idealLeft = computeIdealParentUnitLeftX(unit, layered, measuredDimensions);
    if (idealLeft !== null) {
      unit.x = idealLeft;
    } else {
      const childCenterXs: number[] = [];
      for (const cid of placedChildIds) {
        const childUnit = unitById.get(cid)!;
        if (childUnit.isDummy) {
          childCenterXs.push(childUnit.x + childUnit.width / 2);
        } else {
          let matched = false;
          for (const m of childUnit.members) {
            if (personParentUnits.get(m)?.has(unit.id)) {
              childCenterXs.push(getMemberCenterX(childUnit, m, measuredDimensions));
              matched = true;
            }
          }
          if (!matched) childCenterXs.push(childUnit.x + childUnit.width / 2);
        }
      }
      const midChildrenX =
        childCenterXs.length > 0
          ? (Math.min(...childCenterXs) + Math.max(...childCenterXs)) / 2
          : 0;
      unit.x = midChildrenX - unit.width / 2;
    }

    combined.unitIds.push(unitId);
    const prevL = combined.left.get(unit.rank);
    const prevR = combined.right.get(unit.rank);
    combined.left.set(unit.rank, prevL === undefined ? unit.x : Math.min(prevL, unit.x));
    combined.right.set(
      unit.rank,
      prevR === undefined ? unit.x + unit.width : Math.max(prevR, unit.x + unit.width)
    );

    return combined;
  };

  // Layout all root trees via Buchheim contours
  const rootUnits: LayoutUnit[] = [];
  for (let r = 0; r <= maxRank; r++) {
    for (const u of orderedLayers[r]) {
      if (!primaryParent.has(u.id)) rootUnits.push(u);
    }
  }

  const forestContour: SubtreeContours = {
    left: new Map(),
    right: new Map(),
    unitIds: [],
  };

  rootUnits.forEach((rootUnit, idx) => {
    if (visitedUnits.has(rootUnit.id)) return;
    const treeContour = layoutSubtree(rootUnit.id);
    if (idx > 0 && forestContour.unitIds.length > 0) {
      const shift = computeContourShift(forestContour, treeContour, FAMILY_GAP, rootUnit.rank);
      shiftSubtree(treeContour, shift);
    }
    mergeContoursInto(forestContour, treeContour);
  });

  // 2. Multi-pass Bidirectional Union-Anchor-Aligned PAVA Compaction
  const getUnionAnchorX = (union: UnionSpec): number => {
    const pu = unitById.get(union.unitId);
    return pu ? pu.x + union.anchorOffsetX : 0;
  };

  const getParentsAnchorCenterX = (unit: LayoutUnit): number | null => {
    if (unit.parentUnionIds.length > 0) {
      const xs: number[] = [];
      for (const uid of unit.parentUnionIds) {
        const union = unionById.get(uid);
        if (union) xs.push(getUnionAnchorX(union));
      }
      if (xs.length > 0) {
        return xs.reduce((acc, v) => acc + v, 0) / xs.length;
      }
    }

    if (unit.lowerNeighbors.length === 0) return null;
    const sum = unit.lowerNeighbors.reduce((acc, pid) => {
      const p = unitById.get(pid)!;
      return acc + p.x + p.width / 2;
    }, 0);
    return sum / unit.lowerNeighbors.length;
  };

  const solveLayerOptimalX = (
    layer: LayoutUnit[],
    targets: Map<string, { center: number; weight: number }>
  ) => {
    if (layer.length === 0) return;

    const gaps: number[] = [];
    for (let i = 0; i < layer.length - 1; i++) {
      gaps.push(getRequiredHorizontalGap(layer[i], layer[i + 1]));
    }

    const packedOffset: number[] = [0];
    for (let i = 1; i < layer.length; i++) {
      packedOffset.push(packedOffset[i - 1] + layer[i - 1].width + gaps[i - 1]);
    }

    interface Block {
      start: number;
      end: number;
      weightedSum: number;
      totalWeight: number;
      z: number;
    }

    const blocks: Block[] = [];
    for (let i = 0; i < layer.length; i++) {
      const u = layer[i];
      const t = targets.get(u.id);
      const desiredX = t ? t.center - u.width / 2 : u.x;
      const weight = t ? t.weight : 0.05;
      const desiredZ = desiredX - packedOffset[i];

      blocks.push({
        start: i,
        end: i,
        weightedSum: desiredZ * weight,
        totalWeight: weight,
        z: desiredZ,
      });

      while (blocks.length >= 2) {
        const curr = blocks[blocks.length - 1];
        const prev = blocks[blocks.length - 2];
        if (prev.z <= curr.z) break;

        blocks.pop();
        prev.end = curr.end;
        prev.weightedSum += curr.weightedSum;
        prev.totalWeight += curr.totalWeight;
        prev.z = prev.weightedSum / prev.totalWeight;
      }
    }

    for (const block of blocks) {
      for (let i = block.start; i <= block.end; i++) {
        layer[i].x = block.z + packedOffset[i];
      }
    }
  };

  for (let iter = 0; iter < 12; iter++) {
    // Downward pass: children pull parents' union anchors directly underneath them
    for (let r = maxRank - 1; r >= 0; r--) {
      const layer = orderedLayers[r];
      const targets = new Map<string, { center: number; weight: number }>();

      for (const u of layer) {
        const idealLeft = computeIdealParentUnitLeftX(u, layered, measuredDimensions);
        const childCenter = idealLeft !== null ? idealLeft + u.width / 2 : null;
        const parentMid = getParentsAnchorCenterX(u);

        if (childCenter !== null && parentMid !== null) {
          targets.set(u.id, { center: childCenter * 0.72 + parentMid * 0.28, weight: 2.2 });
        } else if (childCenter !== null) {
          targets.set(u.id, { center: childCenter, weight: 2.0 });
        } else if (parentMid !== null) {
          targets.set(u.id, { center: parentMid, weight: 0.75 });
        } else {
          targets.set(u.id, { center: u.x + u.width / 2, weight: 0.05 });
        }
      }
      solveLayerOptimalX(layer, targets);
    }

    // Upward pass: each union pulls its exact children symmetrically over its exact Union Anchor X!
    for (let r = 1; r <= maxRank; r++) {
      const layer = orderedLayers[r];
      const targets = new Map<string, { center: number; weight: number }>();

      // Group single-union sibling blocks by exact parent UnionSpec ID!
      const siblingBlockCenter = new Map<string, number>();
      const blocksByUnion = new Map<string, LayoutUnit[]>();
      for (const u of layer) {
        if (!u.isDummy && u.parentUnionIds.length === 1) {
          const uid = u.parentUnionIds[0];
          const list = blocksByUnion.get(uid) ?? [];
          list.push(u);
          blocksByUnion.set(uid, list);
        }
      }

      for (const [uid, block] of blocksByUnion.entries()) {
        const union = unionById.get(uid);
        if (!union) continue;
        const anchorX = getUnionAnchorX(union);

        if (block.length === 1) {
          // Single child of this union: align the child person's card center directly above anchorX!
          const only = block[0];
          const childPersonId = union.childPersonIds[0];
          if (childPersonId && only.members.includes(childPersonId)) {
            const memberOffsetFromCenter =
              getMemberCenterX(only, childPersonId, measuredDimensions) -
              (only.x + only.width / 2);
            siblingBlockCenter.set(only.id, anchorX - memberOffsetFromCenter);
          } else {
            siblingBlockCenter.set(only.id, anchorX);
          }
          continue;
        }

        let totalW = 0;
        for (let i = 0; i < block.length; i++) {
          totalW += block[i].width;
          if (i > 0) totalW += getRequiredHorizontalGap(block[i - 1], block[i]);
        }
        let lx = anchorX - totalW / 2;
        for (let i = 0; i < block.length; i++) {
          if (i > 0) lx += getRequiredHorizontalGap(block[i - 1], block[i]);
          siblingBlockCenter.set(block[i].id, lx + block[i].width / 2);
          lx += block[i].width;
        }
      }

      for (const u of layer) {
        const parentMid = siblingBlockCenter.get(u.id) ?? getParentsAnchorCenterX(u);
        const idealLeft = computeIdealParentUnitLeftX(u, layered, measuredDimensions);
        const childCenter = idealLeft !== null ? idealLeft + u.width / 2 : null;

        if (parentMid !== null && childCenter !== null) {
          targets.set(u.id, { center: parentMid * 0.56 + childCenter * 0.44, weight: 2.0 });
        } else if (parentMid !== null) {
          targets.set(u.id, { center: parentMid, weight: 1.5 });
        } else if (childCenter !== null) {
          targets.set(u.id, { center: childCenter, weight: 1.6 });
        } else {
          targets.set(u.id, { center: u.x + u.width / 2, weight: 0.05 });
        }
      }

      solveLayerOptimalX(layer, targets);
    }
  }

  // Final crisp downward alignment
  for (let r = maxRank - 1; r >= 0; r--) {
    const layer = orderedLayers[r];
    const targets = new Map<string, { center: number; weight: number }>();
    for (const u of layer) {
      const idealLeft = computeIdealParentUnitLeftX(u, layered, measuredDimensions);
      const childCenter = idealLeft !== null ? idealLeft + u.width / 2 : null;
      const parentMid = getParentsAnchorCenterX(u);
      if (childCenter !== null) {
        targets.set(u.id, { center: childCenter, weight: 2.5 });
      } else if (parentMid !== null) {
        targets.set(u.id, { center: parentMid, weight: 0.6 });
      } else {
        targets.set(u.id, { center: u.x + u.width / 2, weight: 0.05 });
      }
    }
    solveLayerOptimalX(layer, targets);
  }

  // Normalize early so X is positive before Step 5
  let minX = Infinity;
  for (const layer of orderedLayers) {
    for (const u of layer) {
      if (!u.isDummy && u.x < minX) minX = u.x;
    }
  }
  if (Number.isFinite(minX)) {
    const shift = CANVAS_MARGIN - minX;
    for (const layer of orderedLayers) {
      for (const u of layer) u.x += shift;
    }
  }
}
