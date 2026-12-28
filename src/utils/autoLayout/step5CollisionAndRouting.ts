import type { FamilyFlowEdge } from '../../components/FamilyEdge';
import type { PersonFlowNode } from '../../components/PersonNode';
import type { BackgroundTemplate, Person, Relationship, ThemeMode } from '../../types/family';
import { resolveTemplateEdgeAppearance } from '../styles';
import {
  computeIdealParentUnitLeftX,
  getRequiredHorizontalGap,
} from './step4BuchheimLayout';
import {
  CANVAS_MARGIN,
  makePairKey,
  NODE_HEIGHT,
  NODE_WIDTH,
  PARTNER_GAP,
  PARTNER_HANDLE_TOP,
  RANK_GAP,
  type LayeredFamilyGraph,
  type LayoutUnit,
} from './types';

// =============================================================================
// STEP 5A: Final Collision Detection + Union-Anchor Symmetry + Exact Layer Y
// =============================================================================

/**
 * Performs a final per-layer Collision Detection pass accounting for actual card widths & heights:
 * 1. Guarantees strict non-overlap and minimum `NODE_GAP` / `FAMILY_GAP` on every layer.
 * 2. Re-centers parent units under their children's final coordinates using exact Union Anchors
 *    (clamped strictly within collision-free intervals) to preserve symmetry.
 * 3. Enforces the exact same integer Y coordinate for every card on the same layer (and same color).
 * 4. Normalizes coordinates cleanly to start at `CANVAS_MARGIN`.
 */
export function resolveCollisionsAndFinalizePositions(
  people: Person[],
  orderedLayers: LayoutUnit[][],
  layered: LayeredFamilyGraph,
  measuredDimensions?: Record<string, { width: number; height: number }>
): Person[] {
  const maxRank = orderedLayers.length - 1;

  // 1. Per-layer collision resolution (left-to-right sweep)
  for (let r = 0; r <= maxRank; r++) {
    const layer = orderedLayers[r];
    for (let i = 1; i < layer.length; i++) {
      const prev = layer[i - 1];
      const curr = layer[i];
      const minGap = getRequiredHorizontalGap(prev, curr);
      const minAllowedX = prev.x + prev.width + minGap;
      if (curr.x < minAllowedX) {
        curr.x = minAllowedX;
      }
    }
  }

  // 2. Final symmetric parent centering strictly clamped within collision-free intervals
  for (let r = maxRank - 1; r >= 0; r--) {
    const layer = orderedLayers[r];
    for (let i = 0; i < layer.length; i++) {
      const unit = layer[i];
      if (unit.isDummy || unit.realChildUnitIds.length === 0) continue;

      const idealLeft = computeIdealParentUnitLeftX(unit, layered, measuredDimensions);
      if (idealLeft === null) continue;

      const minAllowed =
        i > 0
          ? layer[i - 1].x + layer[i - 1].width + getRequiredHorizontalGap(layer[i - 1], unit)
          : -Infinity;
      const maxAllowed =
        i < layer.length - 1
          ? layer[i + 1].x - getRequiredHorizontalGap(unit, layer[i + 1]) - unit.width
          : Infinity;

      if (minAllowed <= maxAllowed) {
        unit.x = Math.max(minAllowed, Math.min(maxAllowed, idealLeft));
      }
    }
  }

  // 3. Final safety collision check across every layer (guarantees 0 overlaps!)
  for (let r = 0; r <= maxRank; r++) {
    const layer = orderedLayers[r];
    for (let i = 1; i < layer.length; i++) {
      const prev = layer[i - 1];
      const curr = layer[i];
      const minAllowedX = prev.x + prev.width + getRequiredHorizontalGap(prev, curr);
      if (curr.x < minAllowedX) {
        curr.x = minAllowedX;
      }
    }
  }

  // 4. Normalize X so leftmost real card begins at CANVAS_MARGIN
  let minRealX = Infinity;
  for (const layer of orderedLayers) {
    for (const unit of layer) {
      if (!unit.isDummy && unit.x < minRealX) {
        minRealX = unit.x;
      }
    }
  }
  const shiftX = Number.isFinite(minRealX) ? CANVAS_MARGIN - minRealX : 0;

  // 5. Compute exact shared Y per layer (Bottom-to-Top: rank 0 at bottom, maxRank at top)
  const layerY = new Map<number, number>();
  let cursorY = CANVAS_MARGIN;
  for (let r = maxRank; r >= 0; r--) {
    layerY.set(r, Math.round(cursorY));
    const maxCardH = orderedLayers[r].reduce(
      (maxH, u) => (u.isDummy ? maxH : Math.max(maxH, u.height)),
      NODE_HEIGHT
    );
    cursorY += maxCardH + RANK_GAP;
  }

  // Unpack final person coordinates
  const finalPositions = new Map<string, { x: number; y: number }>();

  for (let r = 0; r <= maxRank; r++) {
    const exactY = layerY.get(r)!;
    for (const unit of orderedLayers[r]) {
      if (unit.isDummy) continue;
      let memberOffsetX = 0;
      for (const memberId of unit.members) {
        const memberW = measuredDimensions?.[memberId]?.width ?? NODE_WIDTH;
        finalPositions.set(memberId, {
          x: Math.round(unit.x + shiftX + memberOffsetX),
          y: exactY,
        });
        memberOffsetX += memberW + PARTNER_GAP;
      }
    }
  }

  return people.map((person) => {
    const pos = finalPositions.get(person.id);
    return pos ? { ...person, position: pos } : person;
  });
}

// =============================================================================
// STEP 5B: Orthogonal 90-Degree Edge Routing (Dedicated Union Anchors,
//          3+ Partner Bypass Channels & VLSI Bus Track Separation)
// =============================================================================

interface NodeRect {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface ChildDropEntry {
  childId: string;
  relationshipIds: string[];
  isAdoptive: boolean;
}

interface PendingUnitSpec {
  unitKey: string;
  anchorSourceId: string;
  trunkX: number;
  trunkStartY: number;
  parentsTopY: number;
  children: {
    childId: string;
    relationshipIds: string[];
    isAdoptive: boolean;
    childX: number;
    childY: number;
  }[];
  maxChildBottomY: number;
  hasAdoptiveChild: boolean;
  isStandardBottomUp: boolean;
  baseBusY: number;
  busStartX: number;
  busEndX: number;
}

/**
 * Checks whether any third card blocks the straight horizontal line between two partners.
 */
function findBlockingCardsBetween(
  leftRect: NodeRect,
  rightRect: NodeRect,
  allRects: NodeRect[]
): NodeRect[] {
  const y = Math.round((leftRect.y + rightRect.y) / 2 + PARTNER_HANDLE_TOP);
  const startX = leftRect.x + leftRect.width;
  const endX = rightRect.x;
  if (endX <= startX) return [];

  const blockers: NodeRect[] = [];
  for (const rect of allRects) {
    if (rect.id === leftRect.id || rect.id === rightRect.id) continue;
    const hitX = rect.x + rect.width + 6 > startX && rect.x - 6 < endX;
    const hitY = y > rect.y - 6 && y < rect.y + rect.height + 6;
    if (hitX && hitY) {
      blockers.push(rect);
    }
  }
  return blockers;
}

/**
 * Checks whether a vertical segment `(x, yMin..yMax)` collides with any card other than allowed IDs.
 */
function findCardHitByVertical(
  x: number,
  y1: number,
  y2: number,
  allRects: NodeRect[],
  excludeIds: Set<string>,
  pad = 8
): NodeRect | null {
  const minY = Math.min(y1, y2);
  const maxY = Math.max(y1, y2);
  for (const r of allRects) {
    if (excludeIds.has(r.id)) continue;
    if (x > r.x - pad && x < r.x + r.width + pad && maxY > r.y - pad && minY < r.y + r.height + pad) {
      return r;
    }
  }
  return null;
}

/**
 * Finds a clear vertical X gutter near `desiredX` that does not intersect any card in `[minY..maxY]`.
 */
function findClearVerticalGutterX(
  desiredX: number,
  minY: number,
  maxY: number,
  allRects: NodeRect[],
  excludeIds: Set<string>
): number {
  if (!findCardHitByVertical(desiredX, minY, maxY, allRects, excludeIds, 10)) {
    return desiredX;
  }

  // Collect candidate gap midpoints between cards overlapping this Y span
  const rowCards = allRects
    .filter((r) => !excludeIds.has(r.id) && maxY > r.y - 10 && minY < r.y + r.height + 10)
    .sort((a, b) => a.x - b.x);

  const candidates: number[] = [];
  if (rowCards.length > 0) {
    candidates.push(Math.round(rowCards[0].x - 28));
    candidates.push(Math.round(rowCards[rowCards.length - 1].x + rowCards[rowCards.length - 1].width + 28));
    for (let i = 0; i < rowCards.length - 1; i++) {
      const gapLeft = rowCards[i].x + rowCards[i].width;
      const gapRight = rowCards[i + 1].x;
      if (gapRight - gapLeft >= 24) {
        candidates.push(Math.round((gapLeft + gapRight) / 2));
      }
    }
  }

  candidates.sort((a, b) => Math.abs(a - desiredX) - Math.abs(b - desiredX));
  for (const cand of candidates) {
    if (!findCardHitByVertical(cand, minY, maxY, allRects, excludeIds, 10)) {
      return cand;
    }
  }
  return desiredX;
}

/**
 * Generates strictly 90-degree orthogonal bottom-to-top genealogical edges:
 * - Adjacent partners (`[A]—[P]—[B]`): straight horizontal partner line with dedicated Union Anchor
 *   centered in the gap between the two partner cards.
 * - Non-adjacent 3rd+ partners (`[S1, P, S2, S3]`): collision-free orthogonal bypass channel routed
 *   below the blocking card(s) into a dedicated Union Anchor in the gap next to the outer partner.
 * - Single vertical trunk rising UP from each union's exact anchor to its dedicated horizontal bus (`busY`).
 * - Short vertical 90° stems rising UP from `busY` to each child's bottom edge
 *   (dashed `6 4` + discreet "adopcja" label directly beneath adopted children).
 * - Strict VLSI interval-graph lane separation so horizontal buses NEVER overlap or merge,
 *   plus intermediate-card clearance checks for skip-rank multi-generation edges.
 */
export function buildOrthogonalFamilyEdges(
  liveNodes: PersonFlowNode[],
  relationships: Relationship[],
  backgroundTemplate: BackgroundTemplate,
  edgeColor: string,
  theme: ThemeMode,
  canvasBgColor: string,
  selectedEdgeId: string | null,
  onDeleteRelationships: (relationshipIds: string[], edgeId: string) => void,
  onUpdateMarriageDate: (relationshipId: string, marriageDate?: string) => void
): FamilyFlowEdge[] {
  const rectById = new Map<string, NodeRect>();
  for (const node of liveNodes) {
    rectById.set(node.id, {
      id: node.id,
      x: node.position.x,
      y: node.position.y,
      width: node.measured?.width ?? NODE_WIDTH,
      height: node.measured?.height ?? NODE_HEIGHT,
    });
  }
  const allRects = Array.from(rectById.values());

  const { strokeColor: resolvedStroke, strokeWidth: resolvedStrokeWidth } =
    resolveTemplateEdgeAppearance(backgroundTemplate, edgeColor, theme);

  const partnerRels: Relationship[] = [];
  const partnerByPair = new Map<string, Relationship>();
  for (const rel of relationships) {
    if (rel.type === 'partner' && rectById.has(rel.sourceId) && rectById.has(rel.targetId)) {
      partnerRels.push(rel);
      partnerByPair.set(makePairKey(rel.sourceId, rel.targetId), rel);
    }
  }

  const parentRelsByChild = new Map<string, Relationship[]>();
  for (const rel of relationships) {
    if (rel.type === 'parent-child' && rectById.has(rel.sourceId) && rectById.has(rel.targetId)) {
      const list = parentRelsByChild.get(rel.targetId) ?? [];
      list.push(rel);
      parentRelsByChild.set(rel.targetId, list);
    }
  }

  const coupleUnits = new Map<
    string,
    { partnerRel: Relationship; children: ChildDropEntry[] }
  >();
  const singleUnits = new Map<
    string,
    { parentId: string; children: ChildDropEntry[] }
  >();

  for (const [childId, rels] of parentRelsByChild.entries()) {
    const usedRelIds = new Set<string>();

    for (let i = 0; i < rels.length; i++) {
      if (usedRelIds.has(rels[i].id)) continue;
      for (let j = i + 1; j < rels.length; j++) {
        if (usedRelIds.has(rels[j].id)) continue;
        const pRel = partnerByPair.get(makePairKey(rels[i].sourceId, rels[j].sourceId));
        if (pRel) {
          usedRelIds.add(rels[i].id);
          usedRelIds.add(rels[j].id);
          const existing = coupleUnits.get(pRel.id) ?? { partnerRel: pRel, children: [] };
          existing.children.push({
            childId,
            relationshipIds: [rels[i].id, rels[j].id],
            isAdoptive: rels[i].subtype === 'adoptive' || rels[j].subtype === 'adoptive',
          });
          coupleUnits.set(pRel.id, existing);
          break;
        }
      }
    }

    for (const rel of rels) {
      if (usedRelIds.has(rel.id)) continue;
      const existing = singleUnits.get(rel.sourceId) ?? {
        parentId: rel.sourceId,
        children: [],
      };
      existing.children.push({
        childId,
        relationshipIds: [rel.id],
        isAdoptive: rel.subtype === 'adoptive',
      });
      singleUnits.set(rel.sourceId, existing);
    }
  }

  const flowEdges: FamilyFlowEdge[] = [];
  const nameById = new Map(liveNodes.map((n) => [n.id, n.data.person.fullName]));

  // Track exact Union Anchor (x, y) for every partner relationship so couple trunks ALWAYS rise
  // from their exact Union Anchor (whether adjacent horizontal or 3rd+ partner bypass!)
  const unionAnchorByPartnerRelId = new Map<string, { x: number; y: number }>();

  // Track used below-row bypass lanes per horizontal row Y so multiple 3rd/4th partner bypasses never collide
  const bypassLanesByRow = new Map<number, { start: number; end: number }[][]>();
  const bypassExitCountByNode = new Map<string, number>();

  // 1. Partner edges (straight horizontal for adjacent pairs; orthogonal bypass for blocked 3rd+ pairs)
  // Sort by horizontal span ascending so shorter bypasses get closer lanes
  const sortedPartnerRels = [...partnerRels].sort((r1, r2) => {
    const a1 = rectById.get(r1.sourceId)!;
    const b1 = rectById.get(r1.targetId)!;
    const a2 = rectById.get(r2.sourceId)!;
    const b2 = rectById.get(r2.targetId)!;
    return Math.abs(a1.x - b1.x) - Math.abs(a2.x - b2.x);
  });

  for (const rel of sortedPartnerRels) {
    const a = rectById.get(rel.sourceId)!;
    const b = rectById.get(rel.targetId)!;
    const aIsLeft = a.x <= b.x;
    const leftId = aIsLeft ? rel.sourceId : rel.targetId;
    const rightId = aIsLeft ? rel.targetId : rel.sourceId;
    const leftRect = aIsLeft ? a : b;
    const rightRect = aIsLeft ? b : a;
    const leftName = nameById.get(leftId) ?? '';
    const rightName = nameById.get(rightId) ?? '';

    const blockers = findBlockingCardsBetween(leftRect, rightRect, allRects);

    if (blockers.length === 0) {
      // Standard directly-adjacent partner line (covers all 1-partner & 2-partner [A]—[P]—[B] unions!)
      const midX = Math.round((leftRect.x + leftRect.width + rightRect.x) / 2);
      const midY = Math.round((leftRect.y + rightRect.y) / 2 + PARTNER_HANDLE_TOP);
      unionAnchorByPartnerRelId.set(rel.id, { x: midX, y: midY });

      flowEdges.push({
        id: rel.id,
        type: 'family',
        source: leftId,
        target: rightId,
        sourceHandle: 'partner-right',
        targetHandle: 'partner-left',
        selected: rel.id === selectedEdgeId,
        data: {
          kind: 'partner',
          relationshipId: rel.id,
          relationshipIds: [rel.id],
          hasChildren: coupleUnits.has(rel.id),
          marriageDate: rel.marriageDate,
          coupleLabel: leftName && rightName ? `${leftName} i ${rightName}` : undefined,
          strokeColor: resolvedStroke,
          strokeWidth: resolvedStrokeWidth,
          onDelete: (ids) => onDeleteRelationships(ids, rel.id),
          onUpdateMarriageDate: (date) => onUpdateMarriageDate(rel.id, date),
        },
      });
    } else {
      // Non-adjacent 3rd+ partner: route a clean 90° orthogonal bypass below the blocking card(s)
      // into a dedicated Union Anchor in the PARTNER_GAP right next to the outer partner card!
      const exitIdx = bypassExitCountByNode.get(leftId) ?? 0;
      bypassExitCountByNode.set(leftId, exitIdx + 1);

      const exitX = Math.round(leftRect.x + leftRect.width - 24 - exitIdx * 16);
      const exitY = Math.round(leftRect.y + leftRect.height);

      // Dedicated anchor in the gap immediately left of rightRect
      const desiredAnchorX = Math.round(rightRect.x - PARTNER_GAP / 2);
      const anchorY = Math.round(rightRect.y + PARTNER_HANDLE_TOP);
      const rowKey = Math.round(Math.max(leftRect.y, rightRect.y) / 50) * 50;
      const maxCardBottom = Math.max(
        leftRect.y + leftRect.height,
        rightRect.y + rightRect.height,
        ...blockers.map((bl) => bl.y + bl.height)
      );

      const lanes = bypassLanesByRow.get(rowKey) ?? [];
      const segStart = Math.min(exitX, desiredAnchorX) - 12;
      const segEnd = Math.max(exitX, desiredAnchorX) + 12;

      let laneIdx = -1;
      for (let t = 0; t < lanes.length; t++) {
        const collides = lanes[t].some((s) => !(segEnd < s.start || segStart > s.end));
        if (!collides) {
          laneIdx = t;
          lanes[t].push({ start: segStart, end: segEnd });
          break;
        }
      }
      if (laneIdx === -1) {
        laneIdx = lanes.length;
        lanes.push([{ start: segStart, end: segEnd }]);
      }
      bypassLanesByRow.set(rowKey, lanes);

      const laneY = Math.round(maxCardBottom + 16 + laneIdx * 14);

      const routePoints = [
        { x: exitX, y: exitY },
        { x: exitX, y: laneY },
        { x: desiredAnchorX, y: laneY },
        { x: desiredAnchorX, y: anchorY },
        { x: Math.round(rightRect.x), y: anchorY },
      ];

      unionAnchorByPartnerRelId.set(rel.id, { x: desiredAnchorX, y: anchorY });

      flowEdges.push({
        id: rel.id,
        type: 'family',
        source: leftId,
        target: rightId,
        sourceHandle: 'partner-right',
        targetHandle: 'partner-left',
        selected: rel.id === selectedEdgeId,
        data: {
          kind: 'partner',
          relationshipId: rel.id,
          relationshipIds: [rel.id],
          hasChildren: coupleUnits.has(rel.id),
          marriageDate: rel.marriageDate,
          coupleLabel: leftName && rightName ? `${leftName} i ${rightName}` : undefined,
          strokeColor: resolvedStroke,
          strokeWidth: resolvedStrokeWidth,
          routePoints,
          anchorPoint: { x: desiredAnchorX, y: anchorY },
          onDelete: (ids) => onDeleteRelationships(ids, rel.id),
          onUpdateMarriageDate: (date) => onUpdateMarriageDate(rel.id, date),
        },
      });
    }
  }

  // 2. Collect parent-to-children units anchored at their EXACT Union Anchor
  const pendingUnits: PendingUnitSpec[] = [];

  const registerUnit = (
    unitKey: string,
    anchorSourceId: string,
    trunkX: number,
    trunkStartY: number,
    parentsTopY: number,
    children: ChildDropEntry[]
  ) => {
    if (children.length === 0) return;

    const childCoords = children.map((entry) => {
      const rect = rectById.get(entry.childId)!;
      return {
        ...entry,
        childX: Math.round(rect.x + rect.width / 2),
        childY: Math.round(rect.y + rect.height),
      };
    });

    childCoords.sort((c1, c2) => c1.childX - c2.childX);

    const maxChildBottomY = Math.max(...childCoords.map((c) => c.childY));
    const hasAdoptiveChild = childCoords.some((c) => c.isAdoptive);
    const isStandardBottomUp = parentsTopY > maxChildBottomY + 24;
    const baseBusY = Math.round(parentsTopY - (parentsTopY - maxChildBottomY) * 0.44);

    const allXs = [trunkX, ...childCoords.map((c) => c.childX)];
    const busStartX = Math.min(...allXs);
    const busEndX = Math.max(...allXs);

    pendingUnits.push({
      unitKey,
      anchorSourceId,
      trunkX,
      trunkStartY,
      parentsTopY,
      children: childCoords,
      maxChildBottomY,
      hasAdoptiveChild,
      isStandardBottomUp,
      baseBusY,
      busStartX,
      busEndX,
    });
  };

  for (const [partnerRelId, unit] of coupleUnits.entries()) {
    const a = rectById.get(unit.partnerRel.sourceId)!;
    const b = rectById.get(unit.partnerRel.targetId)!;
    const leftRect = a.x <= b.x ? a : b;
    const rightRect = a.x <= b.x ? b : a;

    const anchor = unionAnchorByPartnerRelId.get(partnerRelId) ?? {
      x: Math.round((leftRect.x + leftRect.width + rightRect.x) / 2),
      y: Math.round((leftRect.y + rightRect.y) / 2 + PARTNER_HANDLE_TOP),
    };
    const parentsTopY = Math.min(leftRect.y, rightRect.y);

    registerUnit(
      `couple-${partnerRelId}`,
      leftRect.id,
      anchor.x,
      anchor.y,
      parentsTopY,
      unit.children
    );
  }

  for (const [parentId, unit] of singleUnits.entries()) {
    const parentRect = rectById.get(parentId)!;
    const trunkX = Math.round(parentRect.x + parentRect.width / 2);
    const trunkStartY = Math.round(parentRect.y);

    registerUnit(
      `single-${parentId}`,
      parentId,
      trunkX,
      trunkStartY,
      trunkStartY,
      unit.children
    );
  }

  // 3. VLSI Interval-Graph Channel Routing for horizontal collector busY heights:
  //    Guarantees that any two overlapping horizontal buses in the same inter-generation
  //    corridor receive strictly distinct vertical lanes (never clamping two tracks together!).
  const bands: PendingUnitSpec[][] = [];
  const sortedUnits = [...pendingUnits].sort((a, b) => a.baseBusY - b.baseBusY);

  for (const spec of sortedUnits) {
    if (!spec.isStandardBottomUp) {
      bands.push([spec]);
      continue;
    }
    const matchingBand = bands.find(
      (band) =>
        band[0].isStandardBottomUp && Math.abs(band[0].baseBusY - spec.baseBusY) <= 56
    );
    if (matchingBand) {
      matchingBand.push(spec);
    } else {
      bands.push([spec]);
    }
  }

  const busYByUnitKey = new Map<string, number>();

  for (const band of bands) {
    if (band.length === 1) {
      busYByUnitKey.set(band[0].unitKey, band[0].baseBusY);
      continue;
    }

    // Sort by horizontal span ascending so compact local families sit closer to their children
    // while wider spanning families sit cleanly separated underneath them
    const bySpan = [...band].sort((a, b) => {
      const spanA = a.busEndX - a.busStartX;
      const spanB = b.busEndX - b.busStartX;
      if (spanA !== spanB) return spanA - spanB;
      return a.busStartX - b.busStartX;
    });

    const tracks: { start: number; end: number }[][] = [];
    const trackIndexByUnit = new Map<string, number>();
    const padX = 32;

    for (const spec of bySpan) {
      const intervalStart = spec.busStartX - padX;
      const intervalEnd = spec.busEndX + padX;

      let assignedTrack = -1;
      for (let t = 0; t < tracks.length; t++) {
        const collides = tracks[t].some(
          (seg) => !(intervalEnd < seg.start || intervalStart > seg.end)
        );
        if (!collides) {
          assignedTrack = t;
          tracks[t].push({ start: intervalStart, end: intervalEnd });
          break;
        }
      }

      if (assignedTrack === -1) {
        assignedTrack = tracks.length;
        tracks.push([{ start: intervalStart, end: intervalEnd }]);
      }
      trackIndexByUnit.set(spec.unitKey, assignedTrack);
    }

    const totalTracks = tracks.length;
    const bandMaxChildBottom = Math.max(...band.map((s) => s.maxChildBottomY));
    const bandMinParentsTop = Math.min(...band.map((s) => s.parentsTopY));
    const bandHasAdoptive = band.some((s) => s.hasAdoptiveChild);

    // Reserve clean headroom for adoptive badges below children and partner bypasses below parents
    const minSafeY = bandMaxChildBottom + (bandHasAdoptive ? 44 : 26);
    const maxSafeY = bandMinParentsTop - 22;
    const usableCorridor = Math.max(24, maxSafeY - minSafeY);

    for (const spec of band) {
      const tIdx = trackIndexByUnit.get(spec.unitKey) ?? 0;
      if (totalTracks <= 1) {
        busYByUnitKey.set(spec.unitKey, spec.baseBusY);
        continue;
      }

      const maxFitStep = Math.floor(usableCorridor / (totalTracks - 1));
      const desiredStep = Math.min(34, Math.max(10, maxFitStep));
      const totalSpread = (totalTracks - 1) * desiredStep;
      const startY = Math.max(
        minSafeY,
        Math.round((minSafeY + maxSafeY - totalSpread) / 2)
      );

      busYByUnitKey.set(spec.unitKey, Math.round(startY + tIdx * desiredStep));
    }
  }

  // 4. Emit orthogonal inverted-T edges with intermediate-card clearance checks
  for (const spec of pendingUnits) {
    const finalBusY = busYByUnitKey.get(spec.unitKey) ?? spec.baseBusY;

    // Check if the trunk passes through any unrelated intermediate card (e.g. skip-rank edge)
    const trunkExclude = new Set<string>([spec.anchorSourceId]);
    if (spec.unitKey.startsWith('couple-')) {
      const pRel = coupleUnits.get(spec.unitKey.slice('couple-'.length))?.partnerRel;
      if (pRel) {
        trunkExclude.add(pRel.sourceId);
        trunkExclude.add(pRel.targetId);
      }
    }

    let trunkPoints: { x: number; y: number }[] | undefined;
    let effectiveBusStartX = spec.busStartX;
    let effectiveBusEndX = spec.busEndX;

    if (
      spec.isStandardBottomUp &&
      findCardHitByVertical(spec.trunkX, spec.trunkStartY, finalBusY, allRects, trunkExclude, 6)
    ) {
      const gutterX = findClearVerticalGutterX(
        spec.trunkX,
        finalBusY,
        spec.parentsTopY - 14,
        allRects,
        trunkExclude
      );
      const jogY = Math.round(spec.parentsTopY - 16);
      trunkPoints = [
        { x: spec.trunkX, y: spec.trunkStartY },
        { x: spec.trunkX, y: jogY },
        { x: gutterX, y: jogY },
        { x: gutterX, y: finalBusY },
      ];
      effectiveBusStartX = Math.min(effectiveBusStartX, gutterX);
      effectiveBusEndX = Math.max(effectiveBusEndX, gutterX);
    }

    spec.children.forEach((child, index) => {
      const edgeId = `rise:${spec.unitKey}:${child.childId}`;
      const stemExclude = new Set<string>([child.childId]);
      let stemPoints: { x: number; y: number }[] | undefined;

      if (
        spec.isStandardBottomUp &&
        findCardHitByVertical(child.childX, finalBusY, child.childY, allRects, stemExclude, 6)
      ) {
        const gutterX = findClearVerticalGutterX(
          child.childX,
          child.childY + 14,
          finalBusY,
          allRects,
          stemExclude
        );
        const jogY = Math.round(child.childY + 16);
        stemPoints = [
          { x: gutterX, y: finalBusY },
          { x: gutterX, y: jogY },
          { x: child.childX, y: jogY },
          { x: child.childX, y: child.childY },
        ];
        effectiveBusStartX = Math.min(effectiveBusStartX, gutterX);
        effectiveBusEndX = Math.max(effectiveBusEndX, gutterX);
      }

      flowEdges.push({
        id: edgeId,
        type: 'family',
        source: spec.anchorSourceId,
        target: child.childId,
        sourceHandle: 'child-source',
        targetHandle: 'parent-target',
        selected: edgeId === selectedEdgeId,
        data: {
          kind: 'family-drop',
          relationshipIds: child.relationshipIds,
          isAdoptive: child.isAdoptive,
          isStandardBottomUp: spec.isStandardBottomUp,
          trunkX: spec.trunkX,
          trunkStartY: spec.trunkStartY,
          trunkPoints,
          stemPoints,
          busY: finalBusY,
          busStartX: effectiveBusStartX,
          busEndX: effectiveBusEndX,
          childX: child.childX,
          childY: child.childY,
          drawTrunk: index === 0,
          drawBus: index === 0,
          strokeColor: resolvedStroke,
          strokeWidth: resolvedStrokeWidth,
          haloColor: canvasBgColor,
          onDelete: (ids) => onDeleteRelationships(ids, edgeId),
        },
      });
    });
  }

  return flowEdges;
}
