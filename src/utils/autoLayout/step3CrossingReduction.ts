import {
  computeUnionAnchorOffsetX,
  type LayeredFamilyGraph,
  type LayoutUnit,
  type UnionSpec,
} from './types';

function computeUndirectedComponents(unitById: Map<string, LayoutUnit>): Map<string, number> {
  const compMap = new Map<string, number>();
  let compId = 0;

  for (const id of unitById.keys()) {
    if (compMap.has(id)) continue;
    const queue = [id];
    compMap.set(id, compId);

    while (queue.length > 0) {
      const curr = unitById.get(queue.shift()!)!;
      for (const nbId of [...curr.lowerNeighbors, ...curr.upperNeighbors]) {
        if (!compMap.has(nbId)) {
          compMap.set(nbId, compId);
          queue.push(nbId);
        }
      }
    }
    compId++;
  }
  return compMap;
}

/**
 * Computes exact fractional horizontal port positions for every union on a layer.
 * For a multi-partner unit `[A] — [P] — [B]` at layer index `idx`, union `(A, P)` gets
 * port `idx - 0.18` and union `(P, B)` gets port `idx + 0.18`, so crossing counting
 * and barycenter scoring strictly separate children of different marriages!
 */
function buildUnionPortPositions(
  layer: LayoutUnit[],
  unionsByUnitId: Map<string, UnionSpec[]>
): { unitPos: Map<string, number>; unionPortPos: Map<string, number> } {
  const unitPos = new Map<string, number>();
  const unionPortPos = new Map<string, number>();

  layer.forEach((unit, idx) => {
    unitPos.set(unit.id, idx);
    const unions = unionsByUnitId.get(unit.id);
    if (!unions || unions.length === 0) return;

    if (unions.length === 1) {
      unionPortPos.set(unions[0].id, idx);
    } else {
      const spread = 0.64;
      unions.forEach((u, k) => {
        const frac = (k / (unions.length - 1) - 0.5) * spread;
        unionPortPos.set(u.id, idx + frac);
      });
    }
  });

  return { unitPos, unionPortPos };
}

/**
 * Counts exact pairwise edge crossings between two adjacent layers,
 * including intra-unit crossings between different unions of a multi-partner parent!
 */
export function countCrossingsBetweenLayers(
  lowerLayer: LayoutUnit[],
  upperLayer: LayoutUnit[],
  layered?: LayeredFamilyGraph
): number {
  const upperPos = new Map<string, number>();
  upperLayer.forEach((n, idx) => upperPos.set(n.id, idx));

  const unionPortPos = layered
    ? buildUnionPortPositions(lowerLayer, layered.unionsByUnitId).unionPortPos
    : null;

  const edges: [number, number][] = [];

  if (layered && unionPortPos) {
    lowerLayer.forEach((node, lowIdx) => {
      const unions = layered.unionsByUnitId.get(node.id);
      if (unions && unions.length > 0 && !node.isDummy) {
        const emittedToUpper = new Set<string>();
        for (const union of unions) {
          const portX = unionPortPos.get(union.id) ?? lowIdx;
          for (const cUnitId of union.childUnitIds) {
            const upIdx = upperPos.get(cUnitId);
            if (upIdx !== undefined) {
              edges.push([portX, upIdx]);
              emittedToUpper.add(cUnitId);
            }
          }
        }
        // Also account for dummy-node links from this unit
        for (const upId of node.upperNeighbors) {
          if (emittedToUpper.has(upId)) continue;
          const upIdx = upperPos.get(upId);
          if (upIdx !== undefined) {
            const dummyNode = layered.unitById.get(upId);
            const dummyUnionId = dummyNode?.parentUnionIds[0];
            const portX = (dummyUnionId ? unionPortPos.get(dummyUnionId) : undefined) ?? lowIdx;
            edges.push([portX, upIdx]);
          }
        }
      } else {
        for (const upId of node.upperNeighbors) {
          const upIdx = upperPos.get(upId);
          if (upIdx !== undefined) {
            edges.push([lowIdx, upIdx]);
          }
        }
      }
    });
  } else {
    lowerLayer.forEach((node, lowIdx) => {
      for (const upId of node.upperNeighbors) {
        const upIdx = upperPos.get(upId);
        if (upIdx !== undefined) {
          edges.push([lowIdx, upIdx]);
        }
      }
    });
  }

  let crossings = 0;
  for (let i = 0; i < edges.length; i++) {
    const [u1, v1] = edges[i];
    for (let j = i + 1; j < edges.length; j++) {
      const [u2, v2] = edges[j];
      if ((u1 < u2 && v1 > v2) || (u1 > u2 && v1 < v2)) {
        crossings++;
      }
    }
  }
  return crossings;
}

function countTotalCrossings(layers: LayoutUnit[][], layered: LayeredFamilyGraph): number {
  let total = 0;
  for (let r = 0; r < layers.length - 1; r++) {
    total += countCrossingsBetweenLayers(layers[r], layers[r + 1], layered);
  }
  return total;
}

/**
 * Measures normalized horizontal edge span across all adjacent layers so equal-crossing
 * solutions strongly prefer tight, compact parent-above-child alignment (no long spans!).
 */
function computeNormalizedEdgeSpan(layers: LayoutUnit[][], layered: LayeredFamilyGraph): number {
  let span = 0;
  for (let r = 0; r < layers.length - 1; r++) {
    const low = layers[r];
    const high = layers[r + 1];
    if (low.length === 0 || high.length === 0) continue;

    const { unionPortPos } = buildUnionPortPositions(low, layered.unionsByUnitId);
    const highPos = new Map<string, number>();
    high.forEach((n, idx) => highPos.set(n.id, high.length > 1 ? idx / (high.length - 1) : 0.5));

    low.forEach((n, idx) => {
      const unions = layered.unionsByUnitId.get(n.id);
      if (unions && unions.length > 0 && !n.isDummy) {
        for (const u of unions) {
          const port = unionPortPos.get(u.id) ?? idx;
          const lowNorm = low.length > 1 ? port / (low.length - 1) : 0.5;
          for (const cid of u.childUnitIds) {
            const upNorm = highPos.get(cid);
            if (upNorm !== undefined) {
              const diff = lowNorm - upNorm;
              span += diff * diff;
            }
          }
        }
      } else {
        const lowNorm = low.length > 1 ? idx / (low.length - 1) : 0.5;
        for (const upId of n.upperNeighbors) {
          const upNorm = highPos.get(upId);
          if (upNorm !== undefined) {
            const diff = lowNorm - upNorm;
            span += diff * diff;
          }
        }
      }
    });
  }
  return span;
}

function computeBarycenterMedian(positions: number[]): number {
  const sorted = [...positions].sort((a, b) => a - b);
  const barycenter = sorted.reduce((acc, v) => acc + v, 0) / sorted.length;
  const mid = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return barycenter * 0.72 + median * 0.28;
}

/**
 * Generates a DFS-based initial layer ordering (starting from bottom roots upward,
 * visiting unions strictly left-to-right so multi-partner children start uncrossed,
 * or from top leaves downward) to escape local minima.
 */
function buildDfsInitialOrder(
  layered: LayeredFamilyGraph,
  direction: 'bottom-up' | 'top-down'
): LayoutUnit[][] {
  const { layers, unitById, unionsByUnitId } = layered;
  const visited = new Set<string>();
  const visitRank = new Map<string, number>();
  let timer = 0;

  const getOrderedUpper = (node: LayoutUnit): string[] => {
    const unions = unionsByUnitId.get(node.id);
    if (!unions || unions.length === 0) return node.upperNeighbors;
    const ordered: string[] = [];
    const seen = new Set<string>();
    for (const u of unions) {
      for (const cid of u.childUnitIds) {
        if (node.upperNeighbors.includes(cid) && !seen.has(cid)) {
          seen.add(cid);
          ordered.push(cid);
        }
      }
    }
    for (const nb of node.upperNeighbors) {
      if (!seen.has(nb)) ordered.push(nb);
    }
    return ordered;
  };

  const dfs = (id: string) => {
    if (visited.has(id)) return;
    visited.add(id);
    visitRank.set(id, timer++);
    const node = unitById.get(id)!;
    const primary = direction === 'bottom-up' ? getOrderedUpper(node) : node.lowerNeighbors;
    const secondary = direction === 'bottom-up' ? node.lowerNeighbors : getOrderedUpper(node);
    for (const nb of primary) dfs(nb);
    for (const nb of secondary) dfs(nb);
  };

  if (direction === 'bottom-up') {
    for (let r = 0; r < layers.length; r++) {
      const sorted = [...layers[r]].sort(
        (a, b) => b.upperNeighbors.length - a.upperNeighbors.length || a.stableOrder - b.stableOrder
      );
      for (const node of sorted) dfs(node.id);
    }
  } else {
    for (let r = layers.length - 1; r >= 0; r--) {
      const sorted = [...layers[r]].sort(
        (a, b) => b.lowerNeighbors.length - a.lowerNeighbors.length || a.stableOrder - b.stableOrder
      );
      for (const node of sorted) dfs(node.id);
    }
  }

  return layers.map((layer) =>
    [...layer].sort((a, b) => (visitRank.get(a.id) ?? 0) - (visitRank.get(b.id) ?? 0))
  );
}

/**
 * STEP 3: Multi-Start Union-Aware Crossing Reduction
 * - Uses exact fractional port positions for multi-partner unions (`[A]—[P]—[B]`) so children
 *   of different marriages never cross and stay strictly grouped under their exact union anchor.
 * - Runs from 3 complementary seeds + bidirectional barycenter/median sweeps + adjacent unit
 *   transposes + whole sibling-block swaps.
 * - Orients 2-person couples so bridge spouses face their own parents and in-law spouses sit on
 *   the outer edge of their sibling block (strictly preserving `[A]—[P]—[B]` multi-partner units).
 */
export function reduceCrossings(
  layered: LayeredFamilyGraph,
  sweeps = 10,
  measuredDimensions?: Record<string, { width: number; height: number }>
): LayoutUnit[][] {
  const { layers, unitById } = layered;
  const compIdByUnit = computeUndirectedComponents(unitById);

  const startComponentOrder = layers.map((layer) =>
    [...layer].sort((a, b) => {
      const ca = compIdByUnit.get(a.id) ?? 0;
      const cb = compIdByUnit.get(b.id) ?? 0;
      if (ca !== cb) return ca - cb;
      if (a.stableOrder !== b.stableOrder) return a.stableOrder - b.stableOrder;
      return a.id.localeCompare(b.id);
    })
  );

  const startBottomUpDfs = buildDfsInitialOrder(layered, 'bottom-up');
  const startTopDownDfs = buildDfsInitialOrder(layered, 'top-down');

  const candidates = [startBottomUpDfs, startComponentOrder, startTopDownDfs];

  let globalBest: LayoutUnit[][] = startBottomUpDfs.map((l) => [...l]);
  let globalBestCrossings = Infinity;
  let globalBestSpan = Infinity;

  const isBetter = (crossings: number, span: number, refCrossings: number, refSpan: number) => {
    if (crossings !== refCrossings) return crossings < refCrossings;
    return span < refSpan - 1e-6;
  };

  for (const seed of candidates) {
    const solved = runCrossingSweeps(seed, layered, sweeps);
    const c = countTotalCrossings(solved, layered);
    const s = computeNormalizedEdgeSpan(solved, layered);
    if (isBetter(c, s, globalBestCrossings, globalBestSpan)) {
      globalBestCrossings = c;
      globalBestSpan = s;
      globalBest = solved;
    }
  }

  // Final spouse orientation inside 2-person Virtual Pair Units (strictly preserves multi-partner units!)
  orientSpousesInUnits(globalBest, layered, measuredDimensions);

  return globalBest;
}

function runCrossingSweeps(
  initialLayers: LayoutUnit[][],
  layered: LayeredFamilyGraph,
  sweeps: number
): LayoutUnit[][] {
  const working: LayoutUnit[][] = initialLayers.map((l) => [...l]);
  let best: LayoutUnit[][] = working.map((l) => [...l]);
  let bestCrossings = countTotalCrossings(working, layered);
  let bestSpan = computeNormalizedEdgeSpan(working, layered);

  const snapshotIfBetter = () => {
    const c = countTotalCrossings(working, layered);
    const s = computeNormalizedEdgeSpan(working, layered);
    if (c < bestCrossings || (c === bestCrossings && s < bestSpan - 1e-6)) {
      bestCrossings = c;
      bestSpan = s;
      best = working.map((l) => [...l]);
    }
  };

  const reorderLayer = (layerIdx: number, refIdx: number, isUpward: boolean) => {
    const layer = working[layerIdx];
    const refLayer = working[refIdx];
    if (layer.length <= 1 || refLayer.length === 0) return;

    const { unitPos: refPos, unionPortPos: refUnionPort } = buildUnionPortPositions(
      refLayer,
      layered.unionsByUnitId
    );

    const bridgeLeftOfUnion = new Set<string>();
    const bridgeRightOfUnion = new Set<string>();
    if (isUpward) {
      for (const node of layer) {
        if (!node.isDummy && node.parentUnionIds.length >= 2) {
          const sortedUnions = [...node.parentUnionIds].sort(
            (a, b) => (refUnionPort.get(a) ?? 0) - (refUnionPort.get(b) ?? 0)
          );
          bridgeRightOfUnion.add(sortedUnions[0]);
          bridgeLeftOfUnion.add(sortedUnions[sortedUnions.length - 1]);
        }
      }
    }

    const currPos = new Map<string, number>();
    layer.forEach((n, idx) => currPos.set(n.id, idx));

    const scoreById = new Map<string, number>();
    for (const node of layer) {
      let positions: number[] = [];

      if (isUpward) {
        // Use exact parent UnionSpec fractional port positions!
        if (node.parentUnionIds.length > 0) {
          positions = node.parentUnionIds
            .map((uid) => refUnionPort.get(uid))
            .filter((pos): pos is number => pos !== undefined);
        }
        if (positions.length === 0) {
          positions = node.lowerNeighbors
            .map((id) => refPos.get(id))
            .filter((pos): pos is number => pos !== undefined);
        }
      } else {
        positions = node.upperNeighbors
          .map((id) => refPos.get(id))
          .filter((pos): pos is number => pos !== undefined);
      }

      if (positions.length === 0) {
        scoreById.set(node.id, currPos.get(node.id) ?? 0);
        continue;
      }

      let score = computeBarycenterMedian(positions);

      // Keep single-union siblings clustered on the non-bridge side of their parent union
      if (isUpward && !node.isDummy && node.parentUnionIds.length === 1) {
        const uId = node.parentUnionIds[0];
        if (bridgeRightOfUnion.has(uId) && !bridgeLeftOfUnion.has(uId)) {
          score -= 0.08;
        } else if (bridgeLeftOfUnion.has(uId) && !bridgeRightOfUnion.has(uId)) {
          score += 0.08;
        }
      }

      scoreById.set(node.id, score);
    }

    layer.sort((a, b) => {
      const sa = scoreById.get(a.id) ?? 0;
      const sb = scoreById.get(b.id) ?? 0;
      if (Math.abs(sa - sb) > 1e-6) return sa - sb;
      return (currPos.get(a.id) ?? 0) - (currPos.get(b.id) ?? 0);
    });

    const layerCrossingCost = () =>
      (layerIdx > 0 ? countCrossingsBetweenLayers(working[layerIdx - 1], layer, layered) : 0) +
      (layerIdx < working.length - 1
        ? countCrossingsBetweenLayers(layer, working[layerIdx + 1], layered)
        : 0);

    // Adjacent single-unit transpose refinement
    let improved = true;
    let guard = 0;
    while (improved && guard < 18) {
      improved = false;
      guard++;
      for (let i = 0; i < layer.length - 1; i++) {
        const a = layer[i];
        const b = layer[i + 1];
        const before = layerCrossingCost();

        layer[i] = b;
        layer[i + 1] = a;
        const after = layerCrossingCost();

        if (after < before) {
          improved = true;
        } else {
          layer[i] = a;
          layer[i + 1] = b;
        }
      }
    }

    // Contiguous union-sibling block swap refinement (grouped by exact parent Union ID!)
    const blockKeyOf = (node: LayoutUnit) =>
      !node.isDummy && node.parentUnionIds.length === 1
        ? `union:${node.parentUnionIds[0]}`
        : `unit:${node.id}`;

    const blocks: LayoutUnit[][] = [];
    for (const node of layer) {
      const key = blockKeyOf(node);
      const lastBlock = blocks[blocks.length - 1];
      const lastKey = lastBlock ? blockKeyOf(lastBlock[0]) : null;
      if (lastBlock && lastKey === key) {
        lastBlock.push(node);
      } else {
        blocks.push([node]);
      }
    }

    if (blocks.length > 1) {
      let blockImproved = true;
      let blockGuard = 0;
      while (blockImproved && blockGuard < 8) {
        blockImproved = false;
        blockGuard++;
        for (let i = 0; i < blocks.length - 1; i++) {
          const before = layerCrossingCost();
          const tmp = blocks[i];
          blocks[i] = blocks[i + 1];
          blocks[i + 1] = tmp;

          const flattened = blocks.flat();
          for (let k = 0; k < flattened.length; k++) layer[k] = flattened[k];

          const after = layerCrossingCost();
          if (after < before) {
            blockImproved = true;
          } else {
            blocks[i + 1] = blocks[i];
            blocks[i] = tmp;
            const reverted = blocks.flat();
            for (let k = 0; k < reverted.length; k++) layer[k] = reverted[k];
          }
        }
      }
    }
  };

  for (let sweep = 0; sweep < sweeps; sweep++) {
    for (let r = 1; r < working.length; r++) {
      reorderLayer(r, r - 1, true);
    }
    snapshotIfBetter();

    for (let r = working.length - 2; r >= 0; r--) {
      reorderLayer(r, r + 1, false);
    }
    snapshotIfBetter();
  }

  return best;
}

function orientSpousesInUnits(
  layers: LayoutUnit[][],
  layered: LayeredFamilyGraph,
  measuredDimensions?: Record<string, { width: number; height: number }>
): void {
  const { personParentUnits, personParentUnionId, unionsByUnitId } = layered;

  const unionPortByLayer = new Map<string, number>();
  for (const layer of layers) {
    const { unionPortPos } = buildUnionPortPositions(layer, unionsByUnitId);
    for (const [uid, pos] of unionPortPos.entries()) {
      unionPortByLayer.set(uid, pos);
    }
  }

  const posInLayer = new Map<string, number>();
  for (const layer of layers) {
    layer.forEach((u, idx) => posInLayer.set(u.id, idx));
  }

  for (let r = 1; r < layers.length; r++) {
    const layer = layers[r];
    const bridgeLeftOfUnion = new Set<string>();
    const bridgeRightOfUnion = new Set<string>();

    // 1. Orient 2-person marriage-bridge couples so each partner faces their own parents
    //    (Never alters 3+ member multi-partner clusters like [A]—[P]—[B]!)
    for (const unit of layer) {
      if (unit.isDummy || unit.members.length !== 2) continue;
      if (unit.parentUnionIds.length >= 2) {
        const sortedUnions = [...unit.parentUnionIds].sort(
          (a, b) => (unionPortByLayer.get(a) ?? 0) - (unionPortByLayer.get(b) ?? 0)
        );
        const leftU = sortedUnions[0];
        const rightU = sortedUnions[sortedUnions.length - 1];
        bridgeRightOfUnion.add(leftU);
        bridgeLeftOfUnion.add(rightU);

        const [m0, m1] = unit.members;
        const m0Union = personParentUnionId.get(m0);
        const m1Union = personParentUnionId.get(m1);
        if (m0Union === rightU && m1Union === leftU) {
          unit.members = [m1, m0];
        }
      }
    }

    // 2. Orient in-law spouses of 2-person couples to the OUTER edge of their union's sibling block
    //    (Skip units that themselves own >= 2 distinct unions, e.g. single-parent + couple, so their
    //    children stay aligned with their already-ordered internal union ports.)
    const siblingsByUnion = new Map<string, LayoutUnit[]>();
    for (const unit of layer) {
      if (unit.isDummy || unit.parentUnionIds.length !== 1) continue;
      const uid = unit.parentUnionIds[0];
      const list = siblingsByUnion.get(uid) ?? [];
      list.push(unit);
      siblingsByUnion.set(uid, list);
    }

    for (const [uid, siblings] of siblingsByUnion.entries()) {
      const hasBridgeRight = bridgeRightOfUnion.has(uid);
      const hasBridgeLeft = bridgeLeftOfUnion.has(uid);

      siblings.forEach((unit, idx) => {
        if (unit.members.length !== 2) return;
        if ((unionsByUnitId.get(unit.id)?.length ?? 0) >= 2) return;
        const [m0, m1] = unit.members;
        const m0IsChild = personParentUnionId.get(m0) === uid;
        const m1IsChild = personParentUnionId.get(m1) === uid;
        if (m0IsChild === m1IsChild) {
          // Fallback check via parent unit
          const pid = layered.unionById.get(uid)?.unitId;
          if (!pid) return;
          const p0 = personParentUnits.get(m0)?.has(pid) ?? false;
          const p1 = personParentUnits.get(m1)?.has(pid) ?? false;
          if (p0 === p1) return;
        }

        const childId = m0IsChild ? m0 : m1;
        const spouseId = m0IsChild ? m1 : m0;

        let spouseOnLeft = false;
        if (hasBridgeRight && !hasBridgeLeft) {
          spouseOnLeft = true;
        } else if (hasBridgeLeft && !hasBridgeRight) {
          spouseOnLeft = false;
        } else if (siblings.length > 1) {
          spouseOnLeft = idx < siblings.length / 2;
        }

        unit.members = spouseOnLeft ? [spouseId, childId] : [childId, spouseId];
      });
    }
  }

  // Recompute exact union anchor offsets in case any 2-person couple flipped
  for (const layer of layers) {
    for (const unit of layer) {
      const unions = unionsByUnitId.get(unit.id);
      if (!unions) continue;
      for (const u of unions) {
        u.anchorOffsetX = computeUnionAnchorOffsetX(unit, u.parentIds, measuredDimensions);
      }
      unions.sort((a, b) => a.anchorOffsetX - b.anchorOffsetX || a.chronologicalOrder - b.chronologicalOrder);
    }
  }
}
