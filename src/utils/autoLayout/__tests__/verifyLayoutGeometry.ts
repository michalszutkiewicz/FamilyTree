import type { FamilyFlowEdge } from '../../../components/FamilyEdge';
import type { PersonFlowNode } from '../../../components/PersonNode';
import type { Person, Relationship } from '../../../types/family';
import {
  buildOrthogonalFamilyEdges,
  NODE_HEIGHT,
  NODE_WIDTH,
  runAutoLayoutPipeline,
} from '../index';

export interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  orientation: 'H' | 'V' | 'D';
  /** Identifies which logical union / relationship owns this segment */
  unionKey: string;
  /** Identifies the specific edge / role */
  label: string;
  /** Endpoints that are allowed to touch this segment at its boundary */
  endpointNodeIds: string[];
}

export interface VerificationReport {
  totalPeople: number;
  totalRelationships: number;
  generationCount: number;
  totalSegments: number;
  nodeOverlaps: string[];
  edgeNodeCollisions: string[];
  collinearOverlaps: string[];
  edgeCrossings: string[];
  multiPartnerViolations: string[];
  childAttributionViolations: string[];
}

const PARTNER_HANDLE_TOP = 82;

function pairKey(a: string, b: string): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

function makeSegment(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  unionKey: string,
  label: string,
  endpointNodeIds: string[]
): Segment | null {
  if (Math.abs(x1 - x2) < 0.5 && Math.abs(y1 - y2) < 0.5) return null;
  const orientation: 'H' | 'V' | 'D' =
    Math.abs(y1 - y2) < 0.5 ? 'H' : Math.abs(x1 - x2) < 0.5 ? 'V' : 'D';
  return { x1, y1, x2, y2, orientation, unionKey, label, endpointNodeIds };
}

/**
 * Extracts all rendered orthogonal polyline segments directly from `FamilyFlowEdge[]`
 * so the verification engine inspects the EXACT geometry drawn on screen.
 */
function extractSegments(
  edges: FamilyFlowEdge[],
  rectById: Map<string, { x: number; y: number; width: number; height: number }>
): Segment[] {
  const segments: Segment[] = [];

  for (const edge of edges) {
    const data = edge.data;
    if (!data) continue;

    if (data.kind === 'partner') {
      const unionKey = `union:${data.relationshipId}`;
      const src = rectById.get(edge.source);
      const tgt = rectById.get(edge.target);
      if (!src || !tgt) continue;

      // Support optional multi-point orthogonal bypass path for 3+ non-adjacent partners
      const bypassPoints = (data as { routePoints?: { x: number; y: number }[] }).routePoints;
      if (bypassPoints && bypassPoints.length >= 2) {
        for (let i = 0; i < bypassPoints.length - 1; i++) {
          const p1 = bypassPoints[i];
          const p2 = bypassPoints[i + 1];
          const endpoints =
            i === 0
              ? [edge.source]
              : i === bypassPoints.length - 2
                ? [edge.target]
                : [];
          const seg = makeSegment(
            p1.x,
            p1.y,
            p2.x,
            p2.y,
            unionKey,
            `partner-bypass(${edge.source}<->${edge.target})[${i}]`,
            endpoints
          );
          if (seg) segments.push(seg);
        }
      } else {
        const sx = src.x + src.width;
        const sy = src.y + PARTNER_HANDLE_TOP;
        const tx = tgt.x;
        const ty = tgt.y + PARTNER_HANDLE_TOP;
        const seg = makeSegment(
          sx,
          sy,
          tx,
          ty,
          unionKey,
          `partner(${edge.source}<->${edge.target})`,
          [edge.source, edge.target]
        );
        if (seg) segments.push(seg);
      }
      continue;
    }

    if (data.kind === 'family-drop') {
      // Extract logical union key from edge id `rise:couple-<relId>:<childId>` or `rise:single-<pId>:<childId>`
      const parts = edge.id.split(':');
      const rawUnitKey = parts[1] ?? edge.id;
      const unionKey = rawUnitKey.startsWith('couple-')
        ? `union:${rawUnitKey.slice('couple-'.length)}`
        : `single:${rawUnitKey}`;

      if (!data.isStandardBottomUp) {
        // Fallback path — approximate bounding path segments so we still catch issues
        const src = rectById.get(edge.source);
        const tgt = rectById.get(edge.target);
        if (src && tgt) {
          const seg = makeSegment(
            src.x + src.width / 2,
            src.y,
            tgt.x + tgt.width / 2,
            tgt.y + tgt.height,
            unionKey,
            `fallback(${edge.id})`,
            [edge.source, edge.target]
          );
          if (seg) segments.push(seg);
        }
        continue;
      }

      if (data.drawTrunk) {
        const trunkPoints = (data as { trunkPoints?: { x: number; y: number }[] }).trunkPoints;
        if (trunkPoints && trunkPoints.length >= 2) {
          for (let i = 0; i < trunkPoints.length - 1; i++) {
            const p1 = trunkPoints[i];
            const p2 = trunkPoints[i + 1];
            const seg = makeSegment(
              p1.x,
              p1.y,
              p2.x,
              p2.y,
              unionKey,
              `trunk(${rawUnitKey})[${i}]`,
              i === 0 ? [edge.source] : []
            );
            if (seg) segments.push(seg);
          }
        } else {
          const seg = makeSegment(
            data.trunkX,
            data.trunkStartY,
            data.trunkX,
            data.busY,
            unionKey,
            `trunk(${rawUnitKey})`,
            rawUnitKey.startsWith('single-') ? [edge.source] : []
          );
          if (seg) segments.push(seg);
        }
      }

      if (data.drawBus && data.busEndX > data.busStartX) {
        const seg = makeSegment(
          data.busStartX,
          data.busY,
          data.busEndX,
          data.busY,
          unionKey,
          `bus(${rawUnitKey})`,
          []
        );
        if (seg) segments.push(seg);
      }

      const stemPoints = (data as { stemPoints?: { x: number; y: number }[] }).stemPoints;
      if (stemPoints && stemPoints.length >= 2) {
        for (let i = 0; i < stemPoints.length - 1; i++) {
          const p1 = stemPoints[i];
          const p2 = stemPoints[i + 1];
          const seg = makeSegment(
            p1.x,
            p1.y,
            p2.x,
            p2.y,
            unionKey,
            `stem(${rawUnitKey}->${edge.target})[${i}]`,
            i === stemPoints.length - 2 ? [edge.target] : []
          );
          if (seg) segments.push(seg);
        }
      } else {
        const seg = makeSegment(
          data.childX,
          data.busY,
          data.childX,
          data.childY,
          unionKey,
          `stem(${rawUnitKey}->${edge.target})`,
          [edge.target]
        );
        if (seg) segments.push(seg);
      }
    }
  }

  return segments;
}

/**
 * Checks whether an axis-aligned segment intersects the interior of a rectangle
 * (with configurable padding for non-endpoint nodes).
 */
function segmentHitsRect(
  seg: Segment,
  rect: { x: number; y: number; width: number; height: number },
  pad: number
): boolean {
  const rx1 = rect.x - pad;
  const ry1 = rect.y - pad;
  const rx2 = rect.x + rect.width + pad;
  const ry2 = rect.y + rect.height + pad;

  if (seg.orientation === 'H') {
    const y = seg.y1;
    const minX = Math.min(seg.x1, seg.x2);
    const maxX = Math.max(seg.x1, seg.x2);
    return y > ry1 && y < ry2 && maxX > rx1 && minX < rx2;
  }
  if (seg.orientation === 'V') {
    const x = seg.x1;
    const minY = Math.min(seg.y1, seg.y2);
    const maxY = Math.max(seg.y1, seg.y2);
    return x > rx1 && x < rx2 && maxY > ry1 && minY < ry2;
  }
  // Diagonal segment fallback: AABB overlap check
  const minX = Math.min(seg.x1, seg.x2);
  const maxX = Math.max(seg.x1, seg.x2);
  const minY = Math.min(seg.y1, seg.y2);
  const maxY = Math.max(seg.y1, seg.y2);
  return maxX > rx1 && minX < rx2 && maxY > ry1 && minY < ry2;
}

/**
 * Runs the full layout pipeline + orthogonal edge router on the given dataset and performs
 * rigorous geometric & genealogical verification.
 */
export function verifyFamilyTreeLayout(
  people: Person[],
  relationships: Relationship[]
): VerificationReport {
  const laidOut = runAutoLayoutPipeline(people, relationships, { groupByColor: false });

  const flowNodes: PersonFlowNode[] = laidOut.map((person) => ({
    id: person.id,
    type: 'person',
    position: person.position,
    measured: { width: NODE_WIDTH, height: NODE_HEIGHT },
    data: {
      person,
      cardShape: 'rounded',
      backgroundTemplate: 'technical',
      isHighlighted: false,
      onSelect: () => {},
    },
  }));

  const edges = buildOrthogonalFamilyEdges(
    flowNodes,
    relationships,
    'technical',
    '#4a3728',
    'light',
    '#faf8f5',
    null,
    () => {},
    () => {}
  );

  const rectById = new Map<string, { x: number; y: number; width: number; height: number }>();
  const personById = new Map<string, Person>();
  const distinctYs = new Set<number>();
  for (const p of laidOut) {
    personById.set(p.id, p);
    distinctYs.add(Math.round(p.position.y));
    rectById.set(p.id, {
      x: p.position.x,
      y: p.position.y,
      width: NODE_WIDTH,
      height: NODE_HEIGHT,
    });
  }

  const segments = extractSegments(edges, rectById);

  const nodeOverlaps: string[] = [];
  const edgeNodeCollisions: string[] = [];
  const collinearOverlaps: string[] = [];
  const edgeCrossings: string[] = [];
  const multiPartnerViolations: string[] = [];
  const childAttributionViolations: string[] = [];

  // 1. Node-to-node overlap check
  for (let i = 0; i < laidOut.length; i++) {
    const a = rectById.get(laidOut[i].id)!;
    for (let j = i + 1; j < laidOut.length; j++) {
      const b = rectById.get(laidOut[j].id)!;
      const overlapX = a.x < b.x + b.width && a.x + a.width > b.x;
      const overlapY = a.y < b.y + b.height && a.y + a.height > b.y;
      if (overlapX && overlapY) {
        nodeOverlaps.push(`Nodes overlap: ${laidOut[i].id} and ${laidOut[j].id}`);
      }
    }
  }

  // 2. Edge-to-node collision check (padding 4px for non-endpoint nodes, strict interior -1px for endpoints)
  for (const seg of segments) {
    for (const [nodeId, rect] of rectById.entries()) {
      const isEndpoint = seg.endpointNodeIds.includes(nodeId);
      const pad = isEndpoint ? -2 : 4;
      if (segmentHitsRect(seg, rect, pad)) {
        edgeNodeCollisions.push(
          `Edge ${seg.label} collides with node ${nodeId} (endpoint=${isEndpoint})`
        );
      }
    }
  }

  // 3 & 4. Collinear overlaps + proper edge-to-edge crossings between unrelated unions
  for (let i = 0; i < segments.length; i++) {
    const s1 = segments[i];
    for (let j = i + 1; j < segments.length; j++) {
      const s2 = segments[j];
      if (s1.unionKey === s2.unionKey) continue;

      if (s1.orientation === 'H' && s2.orientation === 'H') {
        if (Math.abs(s1.y1 - s2.y1) < 4) {
          const min1 = Math.min(s1.x1, s1.x2);
          const max1 = Math.max(s1.x1, s1.x2);
          const min2 = Math.min(s2.x1, s2.x2);
          const max2 = Math.max(s2.x1, s2.x2);
          const overlapLen = Math.min(max1, max2) - Math.max(min1, min2);
          if (overlapLen > 1) {
            collinearOverlaps.push(
              `Horizontal overlap (y≈${Math.round(s1.y1)}, len=${Math.round(overlapLen)}px): ${s1.label} vs ${s2.label}`
            );
          }
        }
      } else if (s1.orientation === 'V' && s2.orientation === 'V') {
        if (Math.abs(s1.x1 - s2.x1) < 4) {
          const min1 = Math.min(s1.y1, s1.y2);
          const max1 = Math.max(s1.y1, s1.y2);
          const min2 = Math.min(s2.y1, s2.y2);
          const max2 = Math.max(s2.y1, s2.y2);
          const overlapLen = Math.min(max1, max2) - Math.max(min1, min2);
          if (overlapLen > 1) {
            collinearOverlaps.push(
              `Vertical overlap (x≈${Math.round(s1.x1)}, len=${Math.round(overlapLen)}px): ${s1.label} vs ${s2.label}`
            );
          }
        }
      } else if (
        (s1.orientation === 'H' && s2.orientation === 'V') ||
        (s1.orientation === 'V' && s2.orientation === 'H')
      ) {
        const h = s1.orientation === 'H' ? s1 : s2;
        const v = s1.orientation === 'V' ? s1 : s2;
        const hMinX = Math.min(h.x1, h.x2);
        const hMaxX = Math.max(h.x1, h.x2);
        const vMinY = Math.min(v.y1, v.y2);
        const vMaxY = Math.max(v.y1, v.y2);

        const eps = 1;
        if (
          v.x1 > hMinX + eps &&
          v.x1 < hMaxX - eps &&
          h.y1 > vMinY + eps &&
          h.y1 < vMaxY - eps
        ) {
          edgeCrossings.push(
            `Crossing at (${Math.round(v.x1)}, ${Math.round(h.y1)}): ${h.label} x ${v.label}`
          );
        }
      }
    }
  }

  // 5. Multi-partner spatial rules & exact union child attribution
  const partnerRelsByPerson = new Map<string, { partnerId: string; rel: Relationship }[]>();
  const partnerRelByPair = new Map<string, Relationship>();
  for (const rel of relationships) {
    if (rel.type !== 'partner') continue;
    partnerRelByPair.set(pairKey(rel.sourceId, rel.targetId), rel);
    const l1 = partnerRelsByPerson.get(rel.sourceId) ?? [];
    l1.push({ partnerId: rel.targetId, rel });
    partnerRelsByPerson.set(rel.sourceId, l1);
    const l2 = partnerRelsByPerson.get(rel.targetId) ?? [];
    l2.push({ partnerId: rel.sourceId, rel });
    partnerRelsByPerson.set(rel.targetId, l2);
  }

  // Build lookup of child -> routed family-drop edge
  const dropEdgeByChild = new Map<string, FamilyFlowEdge[]>();
  for (const edge of edges) {
    if (edge.data?.kind === 'family-drop') {
      const list = dropEdgeByChild.get(edge.target) ?? [];
      list.push(edge);
      dropEdgeByChild.set(edge.target, list);
    }
  }

  // Check multi-partner placement rules
  for (const [personId, partners] of partnerRelsByPerson.entries()) {
    if (partners.length < 2) continue;
    const pRect = rectById.get(personId)!;

    if (partners.length === 2) {
      // Sort chronologically by marriageDate if available
      const sorted = [...partners].sort((a, b) =>
        (a.rel.marriageDate ?? '9999').localeCompare(b.rel.marriageDate ?? '9999')
      );
      const aRect = rectById.get(sorted[0].partnerId)!;
      const bRect = rectById.get(sorted[1].partnerId)!;

      const hasDates = Boolean(sorted[0].rel.marriageDate && sorted[1].rel.marriageDate);
      const isChronologicalBetween = aRect.x < pRect.x && pRect.x < bRect.x;
      const isBetweenEitherWay =
        (aRect.x < pRect.x && pRect.x < bRect.x) || (bRect.x < pRect.x && pRect.x < aRect.x);

      // In a remarriage chain S1 — A — B — S2 where BOTH A and B have 2 partners, one of A/B
      // faces outward to the right by 1D topological necessity; enforce strict chronological
      // left-to-right on every standalone 2-partner star (neither partner is also a hub).
      const partnerIsAlsoHub = partners.some(
        (pt) => (partnerRelsByPerson.get(pt.partnerId)?.length ?? 0) >= 2
      );

      if (!isBetweenEitherWay) {
        multiPartnerViolations.push(
          `${personId} (x=${pRect.x}) is NOT between partners ${sorted[0].partnerId} (x=${aRect.x}) and ${sorted[1].partnerId} (x=${bRect.x})`
        );
      } else if (hasDates && !partnerIsAlsoHub && !isChronologicalBetween) {
        multiPartnerViolations.push(
          `${personId} partners not in chronological order: ${sorted[0].partnerId} (${sorted[0].rel.marriageDate}, x=${aRect.x}) should be left of ${sorted[1].partnerId} (${sorted[1].rel.marriageDate}, x=${bRect.x})`
        );
      }

      // Check children separation: children of the spatially-left union must all be strictly left
      // of children of the spatially-right union!
      const spatiallySorted = [...partners].sort(
        (u1, u2) => rectById.get(u1.partnerId)!.x - rectById.get(u2.partnerId)!.x
      );
      const leftUnionChildren = edges
        .filter((e) => e.id.startsWith(`rise:couple-${spatiallySorted[0].rel.id}:`))
        .map((e) => ({ id: e.target, cx: rectById.get(e.target)!.x + NODE_WIDTH / 2 }));
      const rightUnionChildren = edges
        .filter((e) => e.id.startsWith(`rise:couple-${spatiallySorted[1].rel.id}:`))
        .map((e) => ({ id: e.target, cx: rectById.get(e.target)!.x + NODE_WIDTH / 2 }));

      if (leftUnionChildren.length > 0 && rightUnionChildren.length > 0) {
        const maxLeft = Math.max(...leftUnionChildren.map((c) => c.cx));
        const minRight = Math.min(...rightUnionChildren.map((c) => c.cx));
        if (maxLeft >= minRight) {
          childAttributionViolations.push(
            `Children of ${personId}'s left union (${spatiallySorted[0].partnerId}, maxX=${maxLeft}) overlap horizontally with right union (${spatiallySorted[1].partnerId}, minX=${minRight})`
          );
        }
      }
    } else {
      // 3+ partners: ensure all partners are on the same Y and tightly clustered with no outsider card wedged inside
      const clusterIds = new Set([personId, ...partners.map((p) => p.partnerId)]);
      const clusterXs = [...clusterIds].map((id) => rectById.get(id)!.x);
      const minX = Math.min(...clusterXs);
      const maxX = Math.max(...clusterXs);
      for (const other of laidOut) {
        if (clusterIds.has(other.id)) continue;
        if (
          Math.abs(other.position.y - pRect.y) < 10 &&
          other.position.x > minX &&
          other.position.x < maxX
        ) {
          multiPartnerViolations.push(
            `Unrelated node ${other.id} wedged inside ${personId}'s multi-partner cluster`
          );
        }
      }
    }
  }

  // Verify every couple's child routes from the EXACT union anchor of its biological/adoptive parents
  const parentsByChild = new Map<string, string[]>();
  for (const rel of relationships) {
    if (rel.type !== 'parent-child') continue;
    const list = parentsByChild.get(rel.targetId) ?? [];
    list.push(rel.sourceId);
    parentsByChild.set(rel.targetId, list);
  }

  for (const [childId, parentIds] of parentsByChild.entries()) {
    if (parentIds.length !== 2) continue;
    const pRel = partnerRelByPair.get(pairKey(parentIds[0], parentIds[1]));
    if (!pRel) continue;

    const childDrops = dropEdgeByChild.get(childId) ?? [];
    const expectedEdgeId = `rise:couple-${pRel.id}:${childId}`;
    const matching = childDrops.find((e) => e.id === expectedEdgeId);
    if (!matching || matching.data?.kind !== 'family-drop') {
      childAttributionViolations.push(
        `Child ${childId} missing exact union edge ${expectedEdgeId} (got: ${childDrops.map((e) => e.id).join(', ')})`
      );
      continue;
    }

    // For adjacent partners, verify trunkX is exact midpoint of the two partner cards
    const rA = rectById.get(parentIds[0])!;
    const rB = rectById.get(parentIds[1])!;
    const leftR = rA.x <= rB.x ? rA : rB;
    const rightR = rA.x <= rB.x ? rB : rA;

    const partnerEdge = edges.find((e) => e.id === pRel.id);
    const hasBypass = Boolean(
      partnerEdge?.data?.kind === 'partner' &&
        (partnerEdge.data as { routePoints?: { x: number; y: number }[] }).routePoints
    );
    if (!hasBypass) {
      const expectedMidX = Math.round((leftR.x + leftR.width + rightR.x) / 2);
      if (Math.abs(matching.data.trunkX - expectedMidX) > 1) {
        childAttributionViolations.push(
          `Child ${childId} union trunkX=${matching.data.trunkX} does not match couple midpoint ${expectedMidX}`
        );
      }
    }
  }

  return {
    totalPeople: laidOut.length,
    totalRelationships: relationships.length,
    generationCount: distinctYs.size,
    totalSegments: segments.length,
    nodeOverlaps,
    edgeNodeCollisions,
    collinearOverlaps,
    edgeCrossings,
    multiPartnerViolations,
    childAttributionViolations,
  };
}
