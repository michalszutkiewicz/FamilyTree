import { createServer } from 'vite';

function printSuiteReport(title, fixture, report) {
  console.log('\n===================================================================');
  console.log(` ${title}`);
  console.log('===================================================================');
  console.log(
    `Dataset: ${report.totalPeople} people | ${report.totalRelationships} relationships | ${report.generationCount} generations | ${report.totalSegments} routed segments`
  );
  console.log(
    `Multi-partner subjects: ${fixture.metadata.multiPartnerIds.join(', ')}`
  );
  console.log('-------------------------------------------------------------------');
  console.log(`1. Node-to-node overlaps:         ${report.nodeOverlaps.length}`);
  console.log(`2. Edge-to-node collisions:       ${report.edgeNodeCollisions.length}`);
  console.log(`3. Collinear segment overlaps:    ${report.collinearOverlaps.length}`);
  console.log(`4. Edge-to-edge crossings:        ${report.edgeCrossings.length}`);
  console.log(`5. Multi-partner rule violations: ${report.multiPartnerViolations.length}`);
  console.log(`6. Child attribution violations:  ${report.childAttributionViolations.length}`);
  console.log('-------------------------------------------------------------------');

  const sections = [
    ['Node-to-node overlaps', report.nodeOverlaps],
    ['Edge-to-node collisions', report.edgeNodeCollisions],
    ['Collinear segment overlaps', report.collinearOverlaps],
    ['Edge-to-edge crossings', report.edgeCrossings],
    ['Multi-partner rule violations', report.multiPartnerViolations],
    ['Child attribution violations', report.childAttributionViolations],
  ];

  for (const [label, items] of sections) {
    if (items.length > 0) {
      console.log(`\n[${label}] (${items.length}):`);
      for (const item of items.slice(0, 20)) {
        console.log(`  - ${item}`);
      }
      if (items.length > 20) {
        console.log(`  ... and ${items.length - 20} more`);
      }
    }
  }

  const totalViolations =
    report.nodeOverlaps.length +
    report.edgeNodeCollisions.length +
    report.collinearOverlaps.length +
    report.edgeCrossings.length +
    report.multiPartnerViolations.length +
    report.childAttributionViolations.length;

  console.log(
    totalViolations === 0
      ? 'SUITE STATUS: PASS (0 violations!)'
      : `SUITE STATUS: FAIL (${totalViolations} violations)`
  );
  return totalViolations;
}

async function main() {
  const server = await createServer({
    root: process.cwd(),
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'error',
  });

  try {
    const fixtureMod = await server.ssrLoadModule(
      '/src/utils/autoLayout/__tests__/stressFixture.ts'
    );
    const verifyMod = await server.ssrLoadModule(
      '/src/utils/autoLayout/__tests__/verifyLayoutGeometry.ts'
    );

    const suites = [
      ['Suite 1: 76-Person, 7-Generation Complex Tree', fixtureMod.createComplexFamilyFixture()],
      [
        'Suite 2: 76-Person, 7-Generation Complex Tree (Shuffled Input Order)',
        fixtureMod.createShuffledFixture(42),
      ],
      [
        'Suite 3: Blended Step-Family Chain + 3-Spouse (6 Children) + Single->Married',
        fixtureMod.createBlendedEdgeCaseFixture(),
      ],
    ];

    let grandTotal = 0;
    for (const [title, fixture] of suites) {
      const report = verifyMod.verifyFamilyTreeLayout(fixture.people, fixture.relationships);
      grandTotal += printSuiteReport(title, fixture, report);
    }

    console.log('\n===================================================================');
    console.log(
      grandTotal === 0
        ? 'OVERALL VERIFICATION: PASS (0 violations across all 3 suites!)'
        : `OVERALL VERIFICATION: FAIL (${grandTotal} total violations across suites)`
    );
    console.log('===================================================================');
    process.exitCode = grandTotal === 0 ? 0 : 1;
  } finally {
    await server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
