import type { Person, Relationship } from '../../types/family';
import { extractYear } from '../dates';
import {
  computeUnionAnchorOffsetX,
  DUMMY_WIDTH,
  getUnitHeight,
  getUnitWidth,
  makePairKey,
  type GenealogyGraph,
  type LayeredFamilyGraph,
  type LayoutUnit,
  type UnionSpec,
} from './types';

export function getNumericBirthYear(person: Person): number | null {
  const yearStr = extractYear(person.birthDate);
  if (!yearStr) return null;
  const num = Number(yearStr);
  return Number.isFinite(num) ? num : null;
}

/**
 * Parses a date string (`YYYY-MM-DD`, `YYYY-MM`, or `YYYY`) into a comparable numeric timestamp-like value.
 */
function parseChronologicalDateScore(dateStr?: string): number | null {
  if (!dateStr) return null;
  const trimmed = dateStr.trim();
  const full = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);
  if (full) {
    return Number(full[1]) * 10000 + Number(full[2]) * 100 + Number(full[3]);
  }
  const ym = /^(\d{4})-(\d{1,2})$/.exec(trimmed);
  if (ym) {
    return Number(ym[1]) * 10000 + Number(ym[2]) * 100;
  }
  const y = extractYear(trimmed);
  return y ? Number(y) * 10000 : null;
}

/**
 * Computes a deterministic chronological sort score for a partner relationship `(a, b)`:
 * 1. Explicit `marriageDate` (primary chronological source)
 * 2. Earliest birth year among shared children of `(a, b)`
 * 3. Earlier birth year of the partner / creation order
 */
function getUnionChronologyScore(
  a: string,
  b: string,
  graph: GenealogyGraph
): number {
  const rel = graph.partnerRelByPair.get(makePairKey(a, b));
  const marriageScore = parseChronologicalDateScore(rel?.marriageDate);
  if (marriageScore !== null) return marriageScore;

  // Fallback: earliest shared child birth year
  const childrenA = new Set(graph.childrenOfPerson.get(a) ?? []);
  const sharedChildren = (graph.childrenOfPerson.get(b) ?? []).filter((cid) =>
    childrenA.has(cid)
  );
  let earliestChildScore = Infinity;
  for (const cid of sharedChildren) {
    const child = graph.personById.get(cid);
    const score = parseChronologicalDateScore(child?.birthDate);
    if (score !== null && score < earliestChildScore) {
      earliestChildScore = score;
    }
  }
  if (Number.isFinite(earliestChildScore)) return earliestChildScore;

  // Fallback: birth year of the non-hub partner or creation time
  const pb = graph.personById.get(b);
  const birthScore = parseChronologicalDateScore(pb?.birthDate);
  if (birthScore !== null) return 90000000 + birthScore;
  return 99000000 + (pb?.createdAt ?? 0);
}

/**
 * Orders members inside a same-rank partner component to satisfy multi-partner spatial rules:
 * - Single person: [P]
 * - Standard couple: [A, B] (further oriented in Step 3 for outer-spouse / bridge rules)
 * - 2-partner person P with partners A & B: strictly `[A, P, B]` in chronological order!
 * - 3+ partner person P with partners S1, S2, S3, ...: `[S1, P, S2, S3, ...]` chronologically,
 *   so 1st & 2nd marriages are directly adjacent to P, and 3rd+ marriages sit tightly clustered
 *   immediately to the right with dedicated non-overlapping bypass connectors.
 * - General multi-partner chains (e.g. A — B — C — D where both remarried): linear path walk
 *   keeping every partnered pair adjacent whenever possible.
 */
function orderPartnerComponentMembers(
  rawMembers: string[],
  graph: GenealogyGraph
): string[] {
  if (rawMembers.length <= 1) return rawMembers;

  const memberSet = new Set(rawMembers);
  const localAdj = new Map<string, string[]>();
  for (const id of rawMembers) {
    const nbs = Array.from(graph.partnerAdj.get(id) ?? []).filter((nb) => memberSet.has(nb));
    localAdj.set(id, nbs);
  }

  if (rawMembers.length === 2) {
    return [...rawMembers].sort((a, b) => {
      const pa = graph.personById.get(a)!;
      const pb = graph.personById.get(b)!;
      const ya = getNumericBirthYear(pa) ?? 9999;
      const yb = getNumericBirthYear(pb) ?? 9999;
      if (ya !== yb) return ya - yb;
      return pa.createdAt - pb.createdAt;
    });
  }

  // Check for the classic star topology: one central hub P with >= 2 partners (all leaves)
  const hubs = rawMembers.filter((id) => (localAdj.get(id)?.length ?? 0) >= 2);
  if (hubs.length === 1) {
    const hub = hubs[0];
    const partners = [...(localAdj.get(hub) ?? [])].sort((a, b) => {
      const sa = getUnionChronologyScore(hub, a, graph);
      const sb = getUnionChronologyScore(hub, b, graph);
      if (sa !== sb) return sa - sb;
      return a.localeCompare(b);
    });

    // Strict spatial rule: [Partner_1, Hub, Partner_2, Partner_3, ...]
    return [partners[0], hub, ...partners.slice(1)];
  }

  // General multi-hub component (e.g. chain A — P1 — B — P2 — C):
  // Walk greedily from a degree-1 endpoint in chronological order so partnered pairs stay adjacent.
  const endpoints = rawMembers
    .filter((id) => (localAdj.get(id)?.length ?? 0) === 1)
    .sort((a, b) => {
      const nbA = localAdj.get(a)![0];
      const nbB = localAdj.get(b)![0];
      const sa = getUnionChronologyScore(a, nbA, graph);
      const sb = getUnionChronologyScore(b, nbB, graph);
      if (sa !== sb) return sa - sb;
      return a.localeCompare(b);
    });

  const start = endpoints[0] ?? rawMembers[0];
  const ordered: string[] = [];
  const visited = new Set<string>();

  const visit = (curr: string) => {
    if (visited.has(curr)) return;
    visited.add(curr);
    ordered.push(curr);

    const unvisitedNbs = (localAdj.get(curr) ?? [])
      .filter((nb) => !visited.has(nb))
      .sort((a, b) => {
        // Prefer visiting leaf partners before continuing down a longer chain if curr is a hub
        const degA = (localAdj.get(a) ?? []).filter((x) => !visited.has(x)).length;
        const degB = (localAdj.get(b) ?? []).filter((x) => !visited.has(x)).length;
        const sa = getUnionChronologyScore(curr, a, graph);
        const sb = getUnionChronologyScore(curr, b, graph);
        if (sa !== sb) return sa - sb;
        return degA - degB;
      });

    for (const nb of unvisitedNbs) {
      visit(nb);
    }
  };

  visit(start);
  for (const id of rawMembers) {
    if (!visited.has(id)) ordered.push(id);
  }
  return ordered;
}

/**
 * STEP 1: Genealogy Data Analysis
 * Parses all people and relationships into fast lookups for parents, partners/spouses,
 * biological & adoptive children, and sibling groups.
 */
export function analyzeGenealogyGraph(
  people: Person[],
  relationships: Relationship[]
): GenealogyGraph {
  const personById = new Map<string, Person>(people.map((p) => [p.id, p]));
  const partnerAdj = new Map<string, Set<string>>();
  const partnerRelByPair = new Map<string, Relationship>();
  const childrenOfPerson = new Map<string, string[]>();
  const parentsOfPerson = new Map<string, string[]>();
  const siblingsOfPerson = new Map<string, Set<string>>();

  for (const p of people) {
    partnerAdj.set(p.id, new Set());
    childrenOfPerson.set(p.id, []);
    parentsOfPerson.set(p.id, []);
    siblingsOfPerson.set(p.id, new Set());
  }

  for (const rel of relationships) {
    if (!personById.has(rel.sourceId) || !personById.has(rel.targetId)) continue;
    if (rel.sourceId === rel.targetId) continue;

    if (rel.type === 'partner') {
      partnerAdj.get(rel.sourceId)!.add(rel.targetId);
      partnerAdj.get(rel.targetId)!.add(rel.sourceId);
      partnerRelByPair.set(makePairKey(rel.sourceId, rel.targetId), rel);
    } else if (rel.type === 'parent-child') {
      const children = childrenOfPerson.get(rel.sourceId)!;
      if (!children.includes(rel.targetId)) children.push(rel.targetId);

      const parents = parentsOfPerson.get(rel.targetId)!;
      if (!parents.includes(rel.sourceId)) parents.push(rel.sourceId);
    }
  }

  // Derive sibling sets (people sharing at least one parent)
  for (const children of childrenOfPerson.values()) {
    if (children.length < 2) continue;
    for (let i = 0; i < children.length; i++) {
      for (let j = i + 1; j < children.length; j++) {
        siblingsOfPerson.get(children[i])!.add(children[j]);
        siblingsOfPerson.get(children[j])!.add(children[i]);
      }
    }
  }

  return {
    people,
    relationships,
    personById,
    partnerAdj,
    partnerRelByPair,
    childrenOfPerson,
    parentsOfPerson,
    siblingsOfPerson,
  };
}

/**
 * Builds indivisible Family Units (Virtual Pair / Multi-Partner Units) for partners on the same
 * rank, registers distinct UnionSpecs (Union Anchors) for each couple / single parent, links
 * children strictly to their exact UnionSpec, and inserts Sugiyama dummy nodes for skip-rank edges.
 */
export function buildLayeredFamilyUnits(
  graph: GenealogyGraph,
  personRank: Map<string, number>,
  measuredDimensions?: Record<string, { width: number; height: number }>
): LayeredFamilyGraph {
  const { people, relationships, personById, partnerAdj, partnerRelByPair } = graph;
  const maxRank = Math.max(0, ...Array.from(personRank.values()));

  const visited = new Set<string>();
  const unitById = new Map<string, LayoutUnit>();
  const personToUnitId = new Map<string, string>();
  let unitCounter = 0;

  // Group married/partnered people who share the same layer into indivisible Family Units
  // ordered properly so [A] — [P] — [B] puts P strictly between A and B chronologically.
  for (const p of people) {
    if (visited.has(p.id)) continue;
    const rank = personRank.get(p.id) ?? 0;
    const rawMembers: string[] = [];
    const queue = [p.id];
    visited.add(p.id);

    while (queue.length > 0) {
      const curr = queue.shift()!;
      rawMembers.push(curr);
      for (const nb of partnerAdj.get(curr) ?? []) {
        if (!visited.has(nb) && (personRank.get(nb) ?? 0) === rank) {
          visited.add(nb);
          queue.push(nb);
        }
      }
    }

    const members = orderPartnerComponentMembers(rawMembers, graph);

    const unitId = `fu_${unitCounter++}`;
    const years = members
      .map((m) => getNumericBirthYear(personById.get(m)!))
      .filter((y): y is number => y !== null);
    const stableOrder =
      years.length > 0
        ? years.reduce((a, b) => a + b, 0) / years.length
        : personById.get(members[0])!.createdAt;

    const unit: LayoutUnit = {
      id: unitId,
      isDummy: false,
      members,
      rank,
      width: getUnitWidth(members, measuredDimensions),
      height: getUnitHeight(members, measuredDimensions),
      x: 0,
      lowerNeighbors: [],
      upperNeighbors: [],
      realParentUnitIds: [],
      realChildUnitIds: [],
      parentUnionIds: [],
      stableOrder,
    };

    unitById.set(unitId, unit);
    for (const m of members) {
      personToUnitId.set(m, unitId);
    }
  }

  // Build exact UnionSpecs (matching Step 5B's couple/single-parent pairing logic!)
  const unionById = new Map<string, UnionSpec>();
  const unionsByUnitId = new Map<string, UnionSpec[]>();
  const personParentUnits = new Map<string, Set<string>>();
  const personParentUnionId = new Map<string, string>();

  for (const p of people) {
    personParentUnits.set(p.id, new Set());
  }

  const ensureUnion = (
    unionId: string,
    unitId: string,
    parentIds: string[],
    partnerRelId?: string
  ): UnionSpec => {
    const existing = unionById.get(unionId);
    if (existing) return existing;

    const unit = unitById.get(unitId)!;
    const chronologicalOrder =
      parentIds.length === 2
        ? getUnionChronologyScore(parentIds[0], parentIds[1], graph)
        : (parseChronologicalDateScore(personById.get(parentIds[0])?.birthDate) ?? 0);

    const spec: UnionSpec = {
      id: unionId,
      unitId,
      parentIds,
      partnerRelId,
      chronologicalOrder,
      anchorOffsetX: computeUnionAnchorOffsetX(unit, parentIds, measuredDimensions),
      childPersonIds: [],
      childUnitIds: [],
    };
    unionById.set(unionId, spec);
    const list = unionsByUnitId.get(unitId) ?? [];
    list.push(spec);
    unionsByUnitId.set(unitId, list);
    return spec;
  };

  // Group parent-child relationships per child so couple parents map to their exact couple UnionSpec
  const parentRelsByChild = new Map<string, Relationship[]>();
  for (const rel of relationships) {
    if (rel.type !== 'parent-child') continue;
    if (!personToUnitId.has(rel.sourceId) || !personToUnitId.has(rel.targetId)) continue;
    const list = parentRelsByChild.get(rel.targetId) ?? [];
    list.push(rel);
    parentRelsByChild.set(rel.targetId, list);
  }

  const seenUnitEdge = new Set<string>();
  let dummyCounter = 0;

  const linkAdjacent = (lowerId: string, upperId: string) => {
    const low = unitById.get(lowerId)!;
    const high = unitById.get(upperId)!;
    if (!low.upperNeighbors.includes(upperId)) low.upperNeighbors.push(upperId);
    if (!high.lowerNeighbors.includes(lowerId)) high.lowerNeighbors.push(lowerId);
  };

  const connectParentUnitToChildUnit = (
    pUnitId: string,
    cUnitId: string,
    unionSpec: UnionSpec,
    childId: string
  ) => {
    if (pUnitId === cUnitId) return;
    personParentUnits.get(childId)?.add(pUnitId);
    if (!personParentUnionId.has(childId)) {
      personParentUnionId.set(childId, unionSpec.id);
    }

    const pUnit = unitById.get(pUnitId)!;
    const cUnit = unitById.get(cUnitId)!;
    if (pUnit.rank >= cUnit.rank) return;

    if (!unionSpec.childPersonIds.includes(childId)) {
      unionSpec.childPersonIds.push(childId);
    }
    if (!unionSpec.childUnitIds.includes(cUnitId)) {
      unionSpec.childUnitIds.push(cUnitId);
    }
    if (!cUnit.parentUnionIds.includes(unionSpec.id)) {
      cUnit.parentUnionIds.push(unionSpec.id);
    }

    const edgeKey = `${pUnitId}->${cUnitId}`;
    if (seenUnitEdge.has(edgeKey)) return;
    seenUnitEdge.add(edgeKey);

    pUnit.realChildUnitIds.push(cUnitId);
    cUnit.realParentUnitIds.push(pUnitId);

    // Insert Sugiyama dummy nodes for edges spanning more than 1 generation
    let prevId = pUnitId;
    for (let r = pUnit.rank + 1; r < cUnit.rank; r++) {
      const dummyId = `dummy_${dummyCounter++}`;
      const dummyUnit: LayoutUnit = {
        id: dummyId,
        isDummy: true,
        members: [],
        rank: r,
        width: DUMMY_WIDTH,
        height: 0,
        x: 0,
        lowerNeighbors: [],
        upperNeighbors: [],
        realParentUnitIds: [],
        realChildUnitIds: [],
        parentUnionIds: [unionSpec.id],
        stableOrder: (pUnit.stableOrder + cUnit.stableOrder) / 2,
      };
      unitById.set(dummyId, dummyUnit);
      linkAdjacent(prevId, dummyId);
      prevId = dummyId;
    }
    linkAdjacent(prevId, cUnitId);
  };

  for (const [childId, rels] of parentRelsByChild.entries()) {
    const cUnitId = personToUnitId.get(childId)!;
    const usedRelIds = new Set<string>();

    // First match partnered pairs that share the same parent unit
    for (let i = 0; i < rels.length; i++) {
      if (usedRelIds.has(rels[i].id)) continue;
      for (let j = i + 1; j < rels.length; j++) {
        if (usedRelIds.has(rels[j].id)) continue;
        const pA = rels[i].sourceId;
        const pB = rels[j].sourceId;
        const pRel = partnerRelByPair.get(makePairKey(pA, pB));
        const uA = personToUnitId.get(pA)!;
        const uB = personToUnitId.get(pB)!;
        if (pRel && uA === uB) {
          usedRelIds.add(rels[i].id);
          usedRelIds.add(rels[j].id);
          const unionSpec = ensureUnion(`couple:${pRel.id}`, uA, [pA, pB], pRel.id);
          connectParentUnitToChildUnit(uA, cUnitId, unionSpec, childId);
          break;
        }
      }
    }

    // Remaining single-parent (or cross-rank parent) relations
    for (const rel of rels) {
      if (usedRelIds.has(rel.id)) continue;
      const pUnitId = personToUnitId.get(rel.sourceId)!;
      const unionSpec = ensureUnion(`single:${rel.sourceId}`, pUnitId, [rel.sourceId]);
      connectParentUnitToChildUnit(pUnitId, cUnitId, unionSpec, childId);
    }
  }

  // Sort each unit's unions strictly left-to-right by their physical anchorOffsetX
  for (const list of unionsByUnitId.values()) {
    list.sort((a, b) => a.anchorOffsetX - b.anchorOffsetX || a.chronologicalOrder - b.chronologicalOrder);
  }

  // Group into layers (0 = oldest/bottom -> maxRank = youngest/top)
  const layers: LayoutUnit[][] = Array.from({ length: maxRank + 1 }, () => []);
  for (const unit of unitById.values()) {
    layers[unit.rank].push(unit);
  }

  return {
    maxRank,
    layers,
    unitById,
    personToUnitId,
    personParentUnits,
    personParentUnionId,
    personRank,
    unionById,
    unionsByUnitId,
  };
}
