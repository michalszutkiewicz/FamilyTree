import type { Person, Relationship } from '../../types/family';
import { analyzeGenealogyGraph, buildLayeredFamilyUnits } from './step1FamilyGraph';
import { assignSugiyamaLayers } from './step2LayerAssignment';
import { reduceCrossings } from './step3CrossingReduction';
import { runBuchheimSubtreeLayout } from './step4BuchheimLayout';
import {
  buildOrthogonalFamilyEdges,
  resolveCollisionsAndFinalizePositions,
} from './step5CollisionAndRouting';
import type { AutoLayoutOptions } from './types';

export {
  buildOrthogonalFamilyEdges,
  analyzeGenealogyGraph,
  buildLayeredFamilyUnits,
  assignSugiyamaLayers,
  reduceCrossings,
  runBuchheimSubtreeLayout,
  resolveCollisionsAndFinalizePositions,
};

export {
  CANVAS_MARGIN,
  DUMMY_GAP,
  DUMMY_WIDTH,
  FAMILY_GAP,
  NODE_GAP,
  NODE_HEIGHT,
  NODE_WIDTH,
  PARTNER_GAP,
  PARTNER_HANDLE_TOP,
  RANK_GAP,
  type AutoLayoutOptions,
  type GenealogyGraph,
  type LayeredFamilyGraph,
  type LayoutUnit,
  type UnionSpec,
} from './types';

/**
 * Full 5-stage genealogical Auto-Layout Pipeline (Bottom-to-Top `BT`):
 * 1. Genealogy Graph Analysis -> parents, partners, multi-partner ordering ([A]—[P]—[B]),
 *    distinct Union Anchors (UnionSpec), children (bio/adoptive), siblings
 * 2. Sugiyama Layer Assignment -> exact generation/color-tag layers (same color = same Y)
 * 3. Union-Aware Barycenter / Median Crossing Reduction -> multi-start bidirectional sweeps +
 *    union-port crossing elimination + sibling contiguity + outer-spouse orientation
 * 4. Buchheim / Reingold-Tilford Subtree Layout -> contour-based subtree packing &
 *    union-anchor-aligned PAVA compaction
 * 5. Collision Detection + Exact Layer Y -> zero overlaps, preserved symmetry
 *    (paired with 90° Orthogonal Edge Routing, VLSI bus channels & 3+ partner bypass lanes)
 */
export function runAutoLayoutPipeline(
  people: Person[],
  relationships: Relationship[],
  options: AutoLayoutOptions = {}
): Person[] {
  if (people.length === 0) return [];

  const groupByColor = options.groupByColor ?? true;
  const crossingSweeps = options.crossingSweeps ?? 10;
  const measuredDimensions = options.measuredDimensions;

  // Step 1: Genealogy analysis
  const genealogyGraph = analyzeGenealogyGraph(people, relationships);

  // Step 2: Sugiyama layer assignment (BT + hard color-tag equivalence)
  const personRank = assignSugiyamaLayers(genealogyGraph, groupByColor);

  // Build indivisible Family Units (with [A]—[P]—[B] chronological multi-partner ordering)
  // and distinct Union Anchors + multi-layer Sugiyama dummy nodes
  const layeredGraph = buildLayeredFamilyUnits(genealogyGraph, personRank, measuredDimensions);

  // Step 3: Union-aware Barycenter / Median crossing reduction + sibling & spouse rules
  const orderedLayers = reduceCrossings(layeredGraph, crossingSweeps, measuredDimensions);

  // Step 4: Buchheim / Reingold-Tilford contour-based subtree layout + union-aligned PAVA
  runBuchheimSubtreeLayout(orderedLayers, layeredGraph, measuredDimensions);

  // Step 5: Final per-layer collision detection, union-anchor symmetry & exact shared Y
  return resolveCollisionsAndFinalizePositions(
    people,
    orderedLayers,
    layeredGraph,
    measuredDimensions
  );
}
