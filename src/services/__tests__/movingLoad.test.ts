import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MOVING_VEHICLES,
  getMovingVehicleById,
  getVehicleAxlesOnSpan,
  buildBeamMovingLoads,
  identifyTrussDeckNodes,
  computeTrussEquivalentNodalLoads,
  mergeTrussLoads
} from '../movingLoadEngine';
import { solveUnifiedBeam, solveTruss2D } from '../structuralEngine';
import { Support, StructuralLoad, TrussNode, TrussMember, TrussNodeLoad } from '../../types/structural';

test('Vehicle presets match exact engineering axle loads and spacings', () => {
  assert.equal(MOVING_VEHICLES.length, 3);

  const car = getMovingVehicleById('car');
  assert.equal(car.totalLoadKn, 20);
  assert.equal(car.frontAxleKn, 8);
  assert.equal(car.rearAxleKn, 12);
  assert.equal(car.axleSpacing, 2.0);

  const med = getMovingVehicleById('medium_truck');
  assert.equal(med.totalLoadKn, 50);
  assert.equal(med.frontAxleKn, 15);
  assert.equal(med.rearAxleKn, 35);
  assert.equal(med.axleSpacing, 2.5);

  const tank = getMovingVehicleById('tank');
  assert.equal(tank.totalLoadKn, 300);
  assert.equal(tank.frontAxleKn, 150);
  assert.equal(tank.rearAxleKn, 150);
  assert.equal(tank.axleSpacing, 3.0);
});

test('Beam moving load injects only axles within [0, L] and preserves static loads intact', () => {
  const truck = getMovingVehicleById('medium_truck'); // P1=15, P2=35, d=2.5
  const staticLoads: StructuralLoad[] = [
    { id: 's-udl', type: 'distributed', startPos: 0, endPos: 8, magnitude: 5, direction: 'down', label: 'q' }
  ];

  // 1. Entering at xFront = 1.0 -> rear axle at -1.5 (off beam), only front on beam
  const l1 = buildBeamMovingLoads(staticLoads, 8, 1.0, truck);
  assert.equal(staticLoads.length, 1);
  assert.equal(l1.length, 2);
  assert.equal(l1[1].startPos, 1.0);
  assert.equal(l1[1].magnitude, 15);

  // 2. Fully on beam at xFront = 5.0 -> front at 5.0, rear at 2.5
  const l2 = buildBeamMovingLoads(staticLoads, 8, 5.0, truck);
  assert.equal(l2.length, 3);
  assert.equal(l2[1].startPos, 5.0);
  assert.equal(l2[1].magnitude, 15);
  assert.equal(l2[2].startPos, 2.5);
  assert.equal(l2[2].magnitude, 35);

  // 3. Exiting at xFront = 9.0 -> front off beam, rear at 6.5
  const l3 = buildBeamMovingLoads(staticLoads, 8, 9.0, truck);
  assert.equal(l3.length, 2);
  assert.equal(l3[1].startPos, 6.5);
  assert.equal(l3[1].magnitude, 35);

  // 4. Exited past L + d (xFront = 11.0 -> rear at 8.5 > 8) -> only static loads remain
  const l4 = buildBeamMovingLoads(staticLoads, 8, 11.0, truck);
  assert.equal(l4.length, 1);
});

test('Beam moving load updates reactions, SFD, BMD, and deflection smoothly via solveUnifiedBeam', () => {
  const tank = getMovingVehicleById('tank'); // P1=150, P2=150, d=3.0
  const supports: Support[] = [
    { id: 'A', nodeId: 'A', type: 'pin', position: 0 },
    { id: 'B', nodeId: 'B', type: 'roller', position: 10 }
  ];
  // Put rear bogie load (150 kN) at midspan x = 5.0 -> xFront = 8.0
  // Hand calculation for L = 10:
  // R_B = (150*5 + 150*8)/10 = (750 + 1200)/10 = 195 kN
  // R_A = (150*5 + 150*2)/10 = (750 + 300)/10 = 105 kN
  // M(5) = 105 * 5 = 525 kN.m
  const combined = buildBeamMovingLoads([], 10, 8.0, tank);
  const res = solveUnifiedBeam(10, supports, combined, 4000e6, 200000);

  assert.equal(res.equilibriumCheck.isBalanced, true);
  assert.ok(Math.abs(res.reactions[0].Ry - 105) < 0.05);
  assert.ok(Math.abs(res.reactions[1].Ry - 195) < 0.05);
  assert.ok(Math.abs(res.maxMoment.value - 525) < 0.1);
  assert.ok(res.deflectionResult && res.deflectionResult.maxDeflection.value > 0);
});

test('Truss deck identification and equivalent nodal loads satisfy static force and moment equilibrium', () => {
  const warrenNodes: TrussNode[] = [
    { id: 'n1', x: 0, y: 0, support: 'pin' },
    { id: 'n2', x: 2, y: 0 },
    { id: 'n3', x: 4, y: 0 },
    { id: 'n4', x: 6, y: 0 },
    { id: 'n5', x: 8, y: 0, support: 'roller' },
    { id: 'n6', x: 1, y: 2.5 },
    { id: 'n7', x: 3, y: 2.5 },
    { id: 'n8', x: 5, y: 2.5 },
    { id: 'n9', x: 7, y: 2.5 }
  ];

  const deck = identifyTrussDeckNodes(warrenNodes);
  assert.equal(deck.deckElevation, 0);
  assert.deepEqual(deck.deckNodes.map(n => n.id), ['n1', 'n2', 'n3', 'n4', 'n5']);
  assert.equal(deck.spanLength, 8);

  // Test Truk Sedang (P1=15 at x=5.5, P2=35 at x=3.0)
  // P1=15 in panel [4, 6]: Fy_n3 += -15*(0.5/2)=-3.75, Fy_n4 += -15*(1.5/2)=-11.25
  // P2=35 in panel [2, 4]: Fy_n2 += -35*(1/2)=-17.5, Fy_n3 += -35*(1/2)=-17.5
  // Total: n2 = -17.5, n3 = -21.25, n4 = -11.25 -> Sum = -50.0 kN
  const truck = getMovingVehicleById('medium_truck');
  const dist = computeTrussEquivalentNodalLoads(warrenNodes, 5.5, truck);
  const byId = new Map(dist.equivalentLoads.map(l => [l.nodeId, l.Fy]));

  assert.equal(byId.get('n2'), -17.5);
  assert.equal(byId.get('n3'), -21.25);
  assert.equal(byId.get('n4'), -11.25);

  const sumFy = dist.equivalentLoads.reduce((s, l) => s + l.Fy, 0);
  assert.ok(Math.abs(sumFy - (-50)) < 1e-4);

  // Moment about x=0: -(17.5*2 + 21.25*4 + 11.25*6) = -(35 + 85 + 67.5) = -187.5
  // Direct wheel moment: -(35*3.0 + 15*5.5) = -(105 + 82.5) = -187.5 -> EXACT!
  const momentEq = dist.equivalentLoads.reduce((s, l) => {
    const node = warrenNodes.find(n => n.id === l.nodeId)!;
    return s + l.Fy * node.x;
  }, 0);
  assert.ok(Math.abs(momentEq - (-187.5)) < 1e-4);
});

test('Warren Truss exhibits true stress reversal on center diagonals as vehicle crosses span', () => {
  const nodes: TrussNode[] = [
    { id: 'n1', x: 0, y: 0, support: 'pin' },
    { id: 'n2', x: 2, y: 0 },
    { id: 'n3', x: 4, y: 0 },
    { id: 'n4', x: 6, y: 0 },
    { id: 'n5', x: 8, y: 0, support: 'roller' },
    { id: 'n6', x: 1, y: 2.5 },
    { id: 'n7', x: 3, y: 2.5 },
    { id: 'n8', x: 5, y: 2.5 },
    { id: 'n9', x: 7, y: 2.5 }
  ];
  const members: TrussMember[] = [
    { id: 'm1', nodeStartId: 'n1', nodeEndId: 'n2', E: 200000, A: 1500 },
    { id: 'm2', nodeStartId: 'n2', nodeEndId: 'n3', E: 200000, A: 1500 },
    { id: 'm3', nodeStartId: 'n3', nodeEndId: 'n4', E: 200000, A: 1500 },
    { id: 'm4', nodeStartId: 'n4', nodeEndId: 'n5', E: 200000, A: 1500 },
    { id: 'm5', nodeStartId: 'n6', nodeEndId: 'n7', E: 200000, A: 1500 },
    { id: 'm6', nodeStartId: 'n7', nodeEndId: 'n8', E: 200000, A: 1500 },
    { id: 'm7', nodeStartId: 'n8', nodeEndId: 'n9', E: 200000, A: 1500 },
    { id: 'm8', nodeStartId: 'n1', nodeEndId: 'n6', E: 200000, A: 1200 },
    { id: 'm9', nodeStartId: 'n6', nodeEndId: 'n2', E: 200000, A: 1200 },
    { id: 'm10', nodeStartId: 'n2', nodeEndId: 'n7', E: 200000, A: 1200 },
    { id: 'm11', nodeStartId: 'n7', nodeEndId: 'n3', E: 200000, A: 1200 },
    { id: 'm12', nodeStartId: 'n3', nodeEndId: 'n8', E: 200000, A: 1200 },
    { id: 'm13', nodeStartId: 'n8', nodeEndId: 'n4', E: 200000, A: 1200 },
    { id: 'm14', nodeStartId: 'n4', nodeEndId: 'n9', E: 200000, A: 1200 },
    { id: 'm15', nodeStartId: 'n9', nodeEndId: 'n5', E: 200000, A: 1200 }
  ];

  const truck = getMovingVehicleById('medium_truck');

  // Position A: front axle at x = 2.0 (rear off-span left) -> n2 loaded, m11 in Compression
  const distLeft = computeTrussEquivalentNodalLoads(nodes, 2.0, truck);
  const resLeft = solveTruss2D(nodes, members, distLeft.equivalentLoads);
  const m11Left = resLeft.memberForces.find(m => m.memberId === 'm11')!;
  const m10Left = resLeft.memberForces.find(m => m.memberId === 'm10')!;
  assert.equal(m10Left.type, 'Tension');
  assert.equal(m11Left.type, 'Compression');

  // Position B: front axle at x = 6.5 (P2=35 at x=4.0 on n3, P1=15 at x=6.5) -> m11 flips to Tension, m10 flips to Compression!
  const distRight = computeTrussEquivalentNodalLoads(nodes, 6.5, truck);
  const resRight = solveTruss2D(nodes, members, distRight.equivalentLoads);
  const m11Right = resRight.memberForces.find(m => m.memberId === 'm11')!;
  const m10Right = resRight.memberForces.find(m => m.memberId === 'm10')!;
  assert.equal(m10Right.type, 'Compression');
  assert.equal(m11Right.type, 'Tension');

  // Verify mergeTrussLoads keeps static loads intact when includeStatic is false vs true
  const staticLoads: TrussNodeLoad[] = [{ id: 'st-1', nodeId: 'n3', Fx: 0, Fy: -30 }];
  const liveOnly = mergeTrussLoads(staticLoads, distRight.equivalentLoads, false);
  assert.equal(liveOnly.some(l => l.id === 'st-1'), false);
  const combined = mergeTrussLoads(staticLoads, distRight.equivalentLoads, true);
  assert.equal(combined.some(l => l.id === 'st-1'), true);

  // Verify axle bounds helper at boundary
  const atEnd = getVehicleAxlesOnSpan(8 + truck.axleSpacing, 0, 8, truck);
  assert.equal(atEnd.isFrontOnSpan, false);
  assert.equal(atEnd.isRearOnSpan, true);
});
