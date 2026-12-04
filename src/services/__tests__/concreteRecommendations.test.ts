import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeConcreteFlexure, designConcreteShear } from '../concreteEngine';
import {
  generateFlexureRecommendations,
  generateShearRecommendations
} from '../concreteRecommendations';

test('returns empty recommendations when flexure section is fully compliant', () => {
  const res = analyzeConcreteFlexure({
    geometry: {
      sectionType: 'rectangular_single',
      b: 300,
      h: 550,
      cover: 40,
      bw: 300,
      hf: 0
    },
    material: { fc: 25, fy: 400, fyt: 400, lambda: 1.0, Es: 200000 },
    tensionBars: { count: 4, diameter: 25, layers: 1 },
    stirrupDiameter: 10,
    Mu_applied: 250
  });

  assert.equal(res.isAdequate, true);
  assert.ok(res.rho >= res.rhoMin);
  assert.ok(res.eps_t >= 0.004);

  const recs = generateFlexureRecommendations({
    sectionType: 'rectangular_single',
    b: 300,
    h: 550,
    bw: 300,
    hf: 0,
    spanL: 6,
    clearWebDist: 2.7,
    cover: 40,
    fc: 25,
    fy: 400,
    fyt: 400,
    tensionCount: 4,
    tensionDia: 25,
    layers: 1,
    compCount: 2,
    compDia: 19,
    dPrime: 65,
    stirrupDia: 10,
    MuApplied: 250,
    currentResult: res
  });

  assert.equal(recs.length, 0);
});

test('generates actionable flexure recommendations when phiMn < Mu and compliant patch resolves failure', () => {
  const Mu = 320;
  const res = analyzeConcreteFlexure({
    geometry: {
      sectionType: 'rectangular_single',
      b: 300,
      h: 500,
      cover: 40,
      bw: 300,
      hf: 0
    },
    material: { fc: 25, fy: 400, fyt: 400, lambda: 1.0, Es: 200000 },
    tensionBars: { count: 4, diameter: 19, layers: 1 },
    stirrupDiameter: 10,
    Mu_applied: Mu
  });

  assert.equal(res.isAdequate, false);

  const recs = generateFlexureRecommendations({
    sectionType: 'rectangular_single',
    b: 300,
    h: 500,
    bw: 300,
    hf: 0,
    spanL: 6,
    clearWebDist: 2.7,
    cover: 40,
    fc: 25,
    fy: 400,
    fyt: 400,
    tensionCount: 4,
    tensionDia: 19,
    layers: 1,
    compCount: 2,
    compDia: 19,
    dPrime: 65,
    stirrupDia: 10,
    MuApplied: Mu,
    currentResult: res
  });

  assert.ok(recs.some(r => r.category === 'reinforcement'));
  assert.ok(recs.some(r => r.category === 'depth'));
  assert.ok(recs.some(r => r.category === 'width_material'));

  const compliantRec = recs.find(r => r.isCompliantCandidate);
  assert.ok(compliantRec, 'Expected at least one compliant recommendation');

  const p = compliantRec!.patch;
  const verified = analyzeConcreteFlexure({
    geometry: {
      sectionType: p.sectionType ?? 'rectangular_single',
      b: p.b ?? 300,
      h: p.h ?? 500,
      cover: 40,
      bw: p.bw ?? p.b ?? 300,
      hf: 0
    },
    material: { fc: p.fc ?? 25, fy: p.fy ?? 400, fyt: 400, lambda: 1.0, Es: 200000 },
    tensionBars: {
      count: p.tensionCount ?? 4,
      diameter: p.tensionDia ?? 19,
      layers: p.layers ?? 1
    },
    compressionBars:
      (p.sectionType ?? 'rectangular_single') === 'rectangular_double'
        ? { count: p.compCount ?? 2, diameter: p.compDia ?? 19, dPrime: p.dPrime ?? 65 }
        : undefined,
    stirrupDiameter: 10,
    Mu_applied: Mu
  });

  assert.equal(verified.isAdequate, true);
  assert.ok(verified.eps_t >= 0.004);
  assert.ok(verified.rho >= verified.rhoMin);
});

test('generates shear recommendations when Vs_required exceeds Vs_max_limit and hides when adequate', () => {
  const bw = 250;
  const h = 450;
  const cover = 40;
  const stirrupDia = 10;
  const tensionDia = 22;
  const d = h - cover - stirrupDia - tensionDia / 2;
  const Vu = 620;

  const shearFail = designConcreteShear({
    Vu,
    bw,
    d,
    h,
    material: { fc: 20, fy: 400, fyt: 400, lambda: 1.0, Es: 200000 },
    stirrupDiameter: stirrupDia,
    legsCount: 2,
    beamSpanL: 6
  });

  assert.equal(shearFail.isSectionAdequate, false);

  const recs = generateShearRecommendations({
    sectionType: 'rectangular_single',
    b: bw,
    h,
    bw,
    cover,
    fc: 20,
    fy: 400,
    fyt: 400,
    tensionDia,
    stirrupDia,
    legsCount: 2,
    spanL: 6,
    VuApplied: Vu,
    currentResult: shearFail
  });

  assert.ok(recs.length >= 2);
  const compliantShear = recs.find(r => r.isCompliantCandidate);
  assert.ok(compliantShear, 'Expected a compliant shear dimension/grade recommendation');

  const p = compliantShear!.patch;
  const nextH = p.h ?? h;
  const nextBw = p.bw ?? bw;
  const nextFc = p.fc ?? 20;
  const nextD = nextH - cover - stirrupDia - tensionDia / 2;

  const shearFixed = designConcreteShear({
    Vu,
    bw: nextBw,
    d: nextD,
    h: nextH,
    material: { fc: nextFc, fy: 400, fyt: 400, lambda: 1.0, Es: 200000 },
    stirrupDiameter: stirrupDia,
    legsCount: 2,
    beamSpanL: 6
  });

  assert.equal(shearFixed.isSectionAdequate, true);

  const hiddenRecs = generateShearRecommendations({
    sectionType: 'rectangular_single',
    b: nextBw,
    h: nextH,
    bw: nextBw,
    cover,
    fc: nextFc,
    fy: 400,
    fyt: 400,
    tensionDia,
    stirrupDia,
    legsCount: 2,
    spanL: 6,
    VuApplied: Vu,
    currentResult: shearFixed
  });

  assert.equal(hiddenRecs.length, 0);
});
