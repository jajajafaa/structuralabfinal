import test from 'node:test';
import assert from 'node:assert/strict';
import {
  solveDeterminateBeam,
  solveIndeterminateCrossBeam,
  solveUnifiedBeam
} from '../structuralEngine';
import { solveBeamFEM } from '../beamSolver';
import { Support, StructuralLoad, BeamSpan } from '../../types/structural';

test('Simple beam with constant UDL (w = 10 kN/m, L = 6 m) produces true quadratic parabola', () => {
  const supports: Support[] = [
    { id: 's1', nodeId: 'A', type: 'pin', position: 0 },
    { id: 's2', nodeId: 'B', type: 'roller', position: 6 }
  ];
  const loads: StructuralLoad[] = [
    { id: 'l1', type: 'distributed', startPos: 0, endPos: 6, magnitude: 10, direction: 'down' }
  ];

  const result = solveDeterminateBeam(6, supports, loads);

  // 1. Reactions check
  assert.equal(result.reactions[0].Ry, 30);
  assert.equal(result.reactions[1].Ry, 30);
  assert.equal(result.equilibriumCheck.isBalanced, true);
  assert.equal(result.equilibriumCheck.pinRollerMomentZero, true);

  // 2. Maximum moment check (w*L^2 / 8 = 10 * 36 / 8 = 45 kN·m)
  assert.equal(result.maxMoment.value, 45);
  assert.equal(result.maxMoment.x, 3);

  // Zero-shear detection strictly interior (0 < x < L), never at x = 0 or x = L
  const zeroShears = result.criticalValues.filter(c => c.type === 'zero_shear');
  assert.equal(zeroShears.length, 1);
  assert.equal(zeroShears[0].x, 3);
  assert.equal(zeroShears[0].value, 45);
  assert.ok(zeroShears.every(z => z.x > 0 && z.x < 6));

  // 3. Quadratic curvature check: sagitta delta = w*L^2/8 = 45 kN·m
  assert.ok(result.quadraticMomentChecks, 'quadraticMomentChecks must exist');
  assert.equal(result.quadraticMomentChecks.length, 1);
  const check = result.quadraticMomentChecks[0];
  assert.equal(check.expectedSagitta, 45);
  assert.equal(check.parabolicSagitta, 45);
  assert.equal(check.isQuadratic, true);
  assert.equal(check.shearAreaMatch, true);

  // 4. Differential law check dV/dx = -w:
  const p1 = result.diagramPoints.find(p => p.x >= 1.0 && p.x <= 1.5);
  const p2 = result.diagramPoints.find(p => p.x >= 2.0 && p.x <= 2.5);
  assert.ok(p1 && p2);
  const slopeV = (p2.V - p1.V) / (p2.x - p1.x);
  assert.ok(Math.abs(slopeV - (-10)) < 0.2, `dV/dx expected -10, got ${slopeV}`);

  // 5. Differential law check dM/dx = V:
  const slopeM = (p2.M - p1.M) / (p2.x - p1.x);
  const avgV = (p1.V + p2.V) / 2;
  assert.ok(Math.abs(slopeM - avgV) < 0.3, `dM/dx expected ${avgV}, got ${slopeM}`);
});

test('Point load causes vertical step jump in SFD, continuous BMD, and detects zero_shear crossing at load position', () => {
  const supports: Support[] = [
    { id: 's1', nodeId: 'A', type: 'pin', position: 0 },
    { id: 's2', nodeId: 'B', type: 'roller', position: 6 }
  ];
  const loads: StructuralLoad[] = [
    { id: 'l1', type: 'point', startPos: 3, magnitude: 24, direction: 'down' }
  ];

  const result = solveDeterminateBeam(6, supports, loads);

  // Reaction check: 12 kN at each support
  assert.equal(result.reactions[0].Ry, 12);
  assert.equal(result.reactions[1].Ry, 12);
  assert.equal(result.equilibriumCheck.isBalanced, true);

  // At x = 3, there should be both pre-jump and post-jump points
  const pointsAt3 = result.diagramPoints.filter(p => Math.abs(p.x - 3) < 0.005);
  assert.ok(pointsAt3.length >= 2, 'Should have pre-jump and post-jump points at point load station');
  const vPre = pointsAt3[0].V;
  const vPost = pointsAt3[pointsAt3.length - 1].V;
  assert.equal(vPre, 12, 'Pre-jump shear should be +12');
  assert.equal(vPost, -12, 'Post-jump shear should be -12');
  assert.equal(vPost - vPre, -24, 'Shear jump Delta V must equal -P');

  // Moment at x = 3 must be continuous (same before and after jump)
  assert.equal(pointsAt3[0].M, 36);
  assert.equal(pointsAt3[pointsAt3.length - 1].M, 36);

  // Zero-shear crossing jump must be emitted strictly at x = 3, NEVER at x = 0 or x = 6
  const zeroShears = result.criticalValues.filter(c => c.type === 'zero_shear');
  assert.equal(zeroShears.length, 1);
  assert.equal(zeroShears[0].x, 3);
  assert.equal(zeroShears[0].value, 36);
});

test('Cantilever with uniform load (L = 4 m, w = 10 kN/m) follows M(0+) = -M_reac,A hogging convention', () => {
  const supports: Support[] = [
    { id: 's1', nodeId: 'A', type: 'fixed', position: 0 }
  ];
  const loads: StructuralLoad[] = [
    { id: 'l1', type: 'distributed', startPos: 0, endPos: 4, magnitude: 10, direction: 'down' }
  ];

  const result = solveDeterminateBeam(4, supports, loads);

  // Reaction Ry = +40 kN upward; M_reac = +80 kN·m CCW at wall to resist CW gravity load
  assert.equal(result.reactions[0].Ry, 40);
  assert.equal(result.reactions[0].M, 80);
  assert.equal(result.equilibriumCheck.isBalanced, true);

  // Internal bending moment at fixed wall M(0+) = -M_reac,A = -80 kN·m (hogging)
  const pointsAt0 = result.diagramPoints.filter(p => Math.abs(p.x) < 0.005);
  assert.ok(pointsAt0.length >= 2);
  assert.equal(pointsAt0[pointsAt0.length - 1].M, -80);
  assert.equal(result.minMoment.value, -80);
  assert.equal(result.minMoment.x, 0);

  // End of cantilever (x = 4) has zero moment and no bogus zero_shear at boundaries
  const endPoint = result.diagramPoints[result.diagramPoints.length - 1];
  assert.equal(endPoint.M, 0);
  const zeroShears = result.criticalValues.filter(c => c.type === 'zero_shear');
  assert.equal(zeroShears.length, 0);

  // Sagitta check: delta = w*L^2/8 = 10 * 16 / 8 = 20 kN·m
  assert.ok(result.quadraticMomentChecks);
  const chk = result.quadraticMomentChecks[0];
  assert.equal(chk.expectedSagitta, 20);
  assert.equal(chk.parabolicSagitta, 20);
  assert.equal(chk.isQuadratic, true);
});

test('Fixed-Fixed beam (Jepit-Jepit, L = 6 m, w = 12 kN/m) produces exact negative fixed-end moments, zero crossings, and midspan deflection', () => {
  const E = 25000; // MPa
  const I = 2000e6; // mm^4
  const L = 6;
  const w = 12;
  const EI = E * I * 1e-9; // kN·m^2
  const expectedDeflMm = ((w * Math.pow(L, 4)) / (384 * EI)) * 1000;

  const supports: Support[] = [
    { id: 's1', nodeId: 'A', type: 'fixed', position: 0 },
    { id: 's2', nodeId: 'B', type: 'fixed', position: L }
  ];
  const loads: StructuralLoad[] = [
    { id: 'l1', type: 'distributed', startPos: 0, endPos: L, magnitude: w, direction: 'down' }
  ];

  const result = solveBeamFEM({ totalLength: L, supports, loads, E, I });

  assert.equal(result.equilibriumCheck.isBalanced, true);
  assert.equal(result.reactions[0].Ry, 36);
  assert.equal(result.reactions[1].Ry, 36);
  // CCW+ wall reaction moments: M_A = +wL^2/12 = +36, M_B = -wL^2/12 = -36
  assert.equal(result.reactions[0].M, 36);
  assert.equal(result.reactions[1].M, -36);

  // Internal BMD: M(0+) = -36 (hogging), M(3) = +18 (sagging), M(6-) = -36 (hogging), closes to 0 at 6+
  const ptsAt0 = result.diagramPoints.filter(p => Math.abs(p.x) < 0.005);
  assert.equal(ptsAt0[ptsAt0.length - 1].M, -36);

  const ptsAtMid = result.diagramPoints.find(p => Math.abs(p.x - 3) < 0.01);
  assert.ok(ptsAtMid);
  assert.ok(Math.abs(ptsAtMid.M - 18) < 0.05);

  const ptsAtEnd = result.diagramPoints.filter(p => Math.abs(p.x - L) < 0.005);
  assert.ok(ptsAtEnd.length >= 2);
  assert.equal(ptsAtEnd[0].M, -36); // M(L-)
  assert.equal(ptsAtEnd[ptsAtEnd.length - 1].M, 0); // M(L+) closes cleanly

  // BMD crosses zero twice at x = 3 - sqrt(3) ~ 1.268 and x = 3 + sqrt(3) ~ 4.732
  const hasLeftPositiveAndNegative =
    result.diagramPoints.some(p => p.x < 1.2 && p.M < 0) &&
    result.diagramPoints.some(p => p.x > 1.35 && p.x < 4.65 && p.M > 0) &&
    result.diagramPoints.some(p => p.x > 4.8 && p.M < 0);
  assert.equal(hasLeftPositiveAndNegative, true);

  // Zero shear strictly at midspan x = 3 m (never at 0 or 6)
  const zeroShears = result.criticalValues.filter(c => c.type === 'zero_shear');
  assert.equal(zeroShears.length, 1);
  assert.equal(zeroShears[0].x, 3);
  assert.equal(zeroShears[0].value, 18);

  // Exact Fixed-Fixed UDL midspan deflection = w*L^4 / (384*EI)
  assert.ok(result.deflectionResult);
  assert.ok(
    Math.abs(result.deflectionResult.maxDeflection.value - expectedDeflMm) < 0.02,
    `Expected Fixed-Fixed deflection ${expectedDeflMm.toFixed(4)} mm, got ${result.deflectionResult.maxDeflection.value}`
  );
});

test('Fixed-Roller beam (Jepit-Rol, L = 8 m, w = 10 kN/m) has M(0+) = -80, V=0 at x=5, and closes M(L) = 0 at Roller B', () => {
  const L = 8;
  const w = 10;
  const supports: Support[] = [
    { id: 's1', nodeId: 'A', type: 'fixed', position: 0 },
    { id: 's2', nodeId: 'B', type: 'roller', position: L }
  ];
  const loads: StructuralLoad[] = [
    { id: 'l1', type: 'distributed', startPos: 0, endPos: L, magnitude: w, direction: 'down' }
  ];

  const result = solveBeamFEM({ totalLength: L, supports, loads });

  assert.equal(result.equilibriumCheck.isBalanced, true);
  assert.equal(result.equilibriumCheck.pinRollerMomentZero, true);

  // Reactions: R_A = 5wL/8 = 50 kN, R_B = 3wL/8 = 30 kN, M_A = +wL^2/8 = +80 kN·m
  assert.equal(result.reactions[0].Ry, 50);
  assert.equal(result.reactions[0].M, 80);
  assert.equal(result.reactions[1].Ry, 30);
  assert.equal(result.reactions[1].M, 0);

  // M(0+) = -80 kN·m (hogging)
  const ptsAt0 = result.diagramPoints.filter(p => Math.abs(p.x) < 0.005);
  assert.equal(ptsAt0[ptsAt0.length - 1].M, -80);

  // M(8) at Roller B MUST be 0
  const ptsAtEnd = result.diagramPoints.filter(p => Math.abs(p.x - L) < 0.005);
  assert.ok(ptsAtEnd.every(p => Math.abs(p.M) < 0.01), 'Moment at roller B must return cleanly to 0');

  // V = 0 occurs strictly at x = 5L/8 = 5 m, where M_max = +9wL^2/128 = +45 kN·m
  const zeroShears = result.criticalValues.filter(c => c.type === 'zero_shear');
  assert.equal(zeroShears.length, 1);
  assert.equal(zeroShears[0].x, 5);
  assert.equal(zeroShears[0].value, 45);
  assert.equal(result.maxMoment.value, 45);
  assert.equal(result.maxMoment.x, 5);
});

test('Direct solveBeamFEM handles applied CW moment & asymmetric point load with full static sanity checks', () => {
  const L = 8;
  const supports: Support[] = [
    { id: 's1', nodeId: 'A', type: 'pin', position: 0 },
    { id: 's2', nodeId: 'B', type: 'roller', position: L }
  ];
  const loads: StructuralLoad[] = [
    { id: 'l1', type: 'point', startPos: 2, magnitude: 16, direction: 'down' },
    { id: 'l2', type: 'moment', startPos: 5, magnitude: 24, direction: 'cw' }
  ];

  // Hand calculation:
  // Sum M_A = 0 => R_B * 8 - 16 * 2 - 24 = 0 => 8 R_B = 56 => R_B = 7 kN
  // Sum Fy = 0 => R_A + 7 - 16 = 0 => R_A = 9 kN
  const result = solveBeamFEM({ totalLength: L, supports, loads });

  assert.equal(result.equilibriumCheck.isBalanced, true);
  assert.equal(result.equilibriumCheck.pinRollerMomentZero, true);
  assert.ok(Math.abs(result.equilibriumCheck.sumM) < 0.01);
  assert.equal(result.reactions[0].Ry, 9);
  assert.equal(result.reactions[1].Ry, 7);

  // At x = 5: pre-moment M(5-) = 9*5 - 16*3 = -3; post-moment M(5+) = -3 + 24 = +21
  const ptsAt5 = result.diagramPoints.filter(p => Math.abs(p.x - 5) < 0.005);
  assert.ok(ptsAt5.length >= 2);
  assert.equal(ptsAt5[0].M, -3);
  assert.equal(ptsAt5[ptsAt5.length - 1].M, 21);
});

test('Continuous 2-span beam (Metode Cross) with multi-span UDL (w = 15 kN/m across L = 10 m)', () => {
  const spans: BeamSpan[] = [
    { id: 'sp1', length: 5, E: 200000, I: 0.0001 },
    { id: 'sp2', length: 5, E: 200000, I: 0.0001 }
  ];
  const supports: Support[] = [
    { id: 's1', nodeId: 'A', type: 'pin', position: 0 },
    { id: 's2', nodeId: 'B', type: 'roller', position: 5 },
    { id: 's3', nodeId: 'C', type: 'roller', position: 10 }
  ];
  const loads: StructuralLoad[] = [
    { id: 'l1', type: 'distributed', startPos: 0, endPos: 10, magnitude: 15, direction: 'down' }
  ];

  const result = solveIndeterminateCrossBeam(spans, supports, loads);

  // Check middle support negative moment MB = -w*L^2/8 = -15*25/8 = -46.88 kN·m
  assert.ok(Math.abs(result.minMoment.value - (-46.88)) < 0.2, `Expected MB around -46.88, got ${result.minMoment.value}`);
  assert.equal(result.equilibriumCheck.isBalanced, true);
  assert.equal(result.equilibriumCheck.pinRollerMomentZero, true);

  // Reactions check: R_A = 28.125, R_B = 93.75, R_C = 28.125
  const rA = result.reactions.find(r => Math.abs(r.position - 0) < 0.1);
  const rB = result.reactions.find(r => Math.abs(r.position - 5) < 0.1);
  const rC = result.reactions.find(r => Math.abs(r.position - 10) < 0.1);
  assert.ok(rA && rB && rC);
  assert.ok(Math.abs(rA.Ry - 28.13) < 0.2);
  assert.ok(Math.abs(rB.Ry - 93.75) < 0.2);
  assert.ok(Math.abs(rC.Ry - 28.13) < 0.2);

  // Quadratic check: Sagitta delta on both spans [0, 5] and [5, 10] = w*L_span^2 / 8 = 15 * 25 / 8 = 46.88
  assert.ok(result.quadraticMomentChecks);
  assert.equal(result.quadraticMomentChecks.length, 2, 'Should verify both continuous spans individually');
  const chk1 = result.quadraticMomentChecks[0];
  const chk2 = result.quadraticMomentChecks[1];
  assert.equal(chk1.isQuadratic, true);
  assert.equal(chk2.isQuadratic, true);
  assert.equal(chk1.expectedSagitta, 46.88);
  assert.equal(chk2.expectedSagitta, 46.88);
});

test('3-span beam benchmark from reference PDF (Span 1: L=6, P=40; Span 2: L=8, q=20; Span 3: L=6)', () => {
  const spans: BeamSpan[] = [
    { id: 'sp1', length: 6, E: 200000, I: 0.0001 },
    { id: 'sp2', length: 8, E: 200000, I: 0.0001 },
    { id: 'sp3', length: 6, E: 200000, I: 0.0001 }
  ];
  const supports: Support[] = [
    { id: 's1', nodeId: 'A', type: 'pin', position: 0 },
    { id: 's2', nodeId: 'B', type: 'roller', position: 6 },
    { id: 's3', nodeId: 'C', type: 'roller', position: 14 },
    { id: 's4', nodeId: 'D', type: 'roller', position: 20 }
  ];
  const loads: StructuralLoad[] = [
    { id: 'l1', type: 'point', startPos: 3, magnitude: 40, direction: 'down' },
    { id: 'l2', type: 'distributed', startPos: 6, endPos: 14, magnitude: 20, direction: 'down' }
  ];

  const result = solveIndeterminateCrossBeam(spans, supports, loads);

  // Cross table verification
  assert.ok(result.crossTable);
  assert.equal(result.equilibriumCheck.isBalanced, true);
  // Span 2 has UDL q=20 from 6 to 14 (L = 8 m)
  // Expected sagitta delta = q * L^2 / 8 = 20 * 64 / 8 = 160 kN·m
  assert.ok(result.quadraticMomentChecks);
  const chkSpan2 = result.quadraticMomentChecks.find(c => c.startPos === 6 && c.endPos === 14);
  assert.ok(chkSpan2);
  assert.equal(chkSpan2.expectedSagitta, 160);
  assert.equal(chkSpan2.isQuadratic, true);
  assert.equal(chkSpan2.shearAreaMatch, true);
});

test('Simple beam UDL deflection matches exact 5*q*L^4 / (384*EI) formula', () => {
  const L = 6;
  const q = 10; // kN/m
  const E = 23500; // MPa
  const I = 3125e6; // mm^4
  const EI = E * I * 1e-9; // kN·m^2
  const expectedMm = ((5 * q * Math.pow(L, 4)) / (384 * EI)) * 1000;

  const supports: Support[] = [
    { id: 's1', nodeId: 'A', type: 'pin', position: 0 },
    { id: 's2', nodeId: 'B', type: 'roller', position: L }
  ];
  const loads: StructuralLoad[] = [
    { id: 'l1', type: 'distributed', startPos: 0, endPos: L, magnitude: q, direction: 'down' }
  ];

  const result = solveUnifiedBeam(L, supports, loads, I, E, 360);
  assert.ok(result.deflectionResult);
  assert.ok(
    Math.abs(result.deflectionResult.maxDeflection.value - expectedMm) < 0.05,
    `Expected deflection ${expectedMm.toFixed(3)} mm, got ${result.deflectionResult.maxDeflection.value}`
  );
  assert.ok(Math.abs(result.deflectionResult.maxDeflection.x - 3) < 0.1);
  assert.equal(result.deflectionResult.allowableDeflection.isSafe, expectedMm <= (L * 1000) / 360);
});

test('Simple beam center point load deflection matches exact P*L^3 / (48*EI) formula', () => {
  const L = 6;
  const P = 24; // kN
  const E = 200000; // MPa
  const I = 4000e6; // mm^4
  const EI = E * I * 1e-9; // kN·m^2
  const expectedMm = ((P * Math.pow(L, 3)) / (48 * EI)) * 1000;

  const supports: Support[] = [
    { id: 's1', nodeId: 'A', type: 'pin', position: 0 },
    { id: 's2', nodeId: 'B', type: 'roller', position: L }
  ];
  const loads: StructuralLoad[] = [
    { id: 'l1', type: 'point', startPos: 3, magnitude: P, direction: 'down' }
  ];

  const result = solveUnifiedBeam(L, supports, loads, I, E, 360);
  assert.ok(result.deflectionResult);
  assert.ok(
    Math.abs(result.deflectionResult.maxDeflection.value - expectedMm) < 0.05,
    `Expected deflection ${expectedMm.toFixed(3)} mm, got ${result.deflectionResult.maxDeflection.value}`
  );
});


