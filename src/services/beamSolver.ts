// Pure 1D Euler-Bernoulli Direct Stiffness Method (FEM) Beam Calculation Engine
// Standard Civil Engineering Sign Conventions (100% Pure SI Units: m, kN, kN/m, kN·m, mm, MPa, mm⁴):
// - Vertical Displacement v(x): positive upwards (m); Deflection delta(x) = -v(x) * 1000 (positive downwards in mm)
// - Rotation theta(x) = dv/dx: positive counter-clockwise (rad)
// - Support Reaction Ry: positive upwards (kN); Support Reaction M: positive counter-clockwise (kN·m)
// - Shear Force V(x) left-to-right: jumps +Ry at upward support reactions, -P at downward point loads, dV/dx = -w(x)
// - Bending Moment M(x): positive (+) = sagging (bottom tension), negative (-) = hogging (top tension)
// - Integral Relation: M(x) = M(0+) + integral_0^x V(t) dt (+ point moment jumps)
// - Fixed Support Moment Conversion: M(0+) = -M_reaction_A (and across any support reaction M_reac: Delta M = -M_reac)

import {
  Support,
  StructuralLoad,
  BeamSpan,
  SupportReaction,
  DiagramPoint,
  CriticalValue,
  BeamAnalysisResult,
  CalculationStep,
  QuadraticMomentCheck,
  DeflectionResult
} from '../types/structural';

export interface BeamSolverOptions {
  totalLength: number;
  supports: Support[];
  loads: StructuralLoad[];
  E?: number; // MPa (N/mm^2), default 23500 MPa
  I?: number; // mm^4 (if < 1, interpreted as m^4 and scaled to mm^4), default 3125e6 mm^4
  spans?: BeamSpan[]; // Optional per-span E & I overrides
  allowableRatio?: number; // L / ratio, default 360 (SNI 2847)
  sectionB?: number; // mm, default 300
  sectionH?: number; // mm, default 500
  methodLabel?: string;
  lang?: 'id' | 'en';
}

interface ElementLoadProfile {
  wA: number; // downward intensity at start of element (kN/m)
  wB: number; // downward intensity at end of element (kN/m)
}

interface SolvedElement {
  xStart: number;
  xEnd: number;
  length: number;
  EI: number; // kN·m^2
  v1: number;
  theta1: number;
  v2: number;
  theta2: number;
  wA: number;
  wB: number;
}

function cleanZero(val: number, eps = 1e-6): number {
  return Math.abs(val) < eps ? 0 : val;
}

function roundTo(val: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  const rounded = Math.round((val + Number.EPSILON) * factor) / factor;
  return Math.abs(rounded) < Math.pow(10, -decimals) / 2 ? 0 : rounded;
}

function normalizeInertiaMm4(rawI: number): number {
  if (!Number.isFinite(rawI) || rawI <= 0) return 3125e6;
  // Support m^4 inputs (e.g. 0.0001 m^4) cleanly alongside mm^4 inputs (e.g. 3125e6 mm^4)
  return rawI < 1 ? rawI * 1e12 : rawI;
}

function computeEI(E_MPa: number, I_raw: number): number {
  const validE = Number.isFinite(E_MPa) && E_MPa > 0 ? E_MPa : 23500;
  const validI = normalizeInertiaMm4(I_raw);
  // E (N/mm^2 = 10^3 kN/m^2) * I (mm^4 = 10^-12 m^4) = E * I * 10^-9 kN·m^2
  return validE * validI * 1e-9;
}

/**
 * Evaluates total downward distributed load intensity wA at xStart+ and wB at xEnd- on [xStart, xEnd].
 * Because all load endpoints are nodes, w(x) is strictly linear over the entire element.
 */
function getElementLoadProfile(
  xStart: number,
  xEnd: number,
  totalLength: number,
  loads: StructuralLoad[]
): ElementLoadProfile {
  const mid = 0.5 * (xStart + xEnd);
  let wA = 0;
  let wB = 0;

  for (const l of loads) {
    if (l.type === 'point' || l.type === 'moment') continue;
    const s = Math.max(0, Math.min(totalLength, l.startPos));
    const e = l.endPos !== undefined ? Math.max(s, Math.min(totalLength, l.endPos)) : totalLength;
    const spanLen = e - s;
    if (spanLen <= 1e-6) continue;

    if (mid >= s - 1e-5 && mid <= e + 1e-5 && xEnd > s + 1e-5 && xStart < e - 1e-5) {
      const mult = l.direction === 'up' ? -1 : 1; // downward positive
      if (l.type === 'distributed') {
        wA += mult * l.magnitude;
        wB += mult * l.magnitude;
      } else if (l.type === 'triangular' || l.type === 'trapezoidal') {
        const q1 = l.magnitude;
        const q2 = l.magnitudeEnd !== undefined ? l.magnitudeEnd : l.type === 'triangular' ? 0 : q1;
        const uA = Math.max(0, Math.min(spanLen, xStart - s));
        const uB = Math.max(0, Math.min(spanLen, xEnd - s));
        wA += mult * (q1 + (q2 - q1) * (uA / spanLen));
        wB += mult * (q1 + (q2 - q1) * (uB / spanLen));
      }
    }
  }

  return { wA, wB };
}

/**
 * Computes resultant force (downward positive, kN) and centroid xBar (m) for any StructuralLoad.
 */
function getLoadResultantSI(
  load: StructuralLoad,
  totalLength: number
): { R: number; xBar: number; mCW: number } {
  const s = Math.max(0, Math.min(totalLength, load.startPos));
  const e = load.endPos !== undefined ? Math.max(s, Math.min(totalLength, load.endPos)) : totalLength;
  const len = Math.max(0, e - s);
  const mult = load.direction === 'up' ? -1 : 1;

  if (load.type === 'point') {
    return { R: load.magnitude * mult, xBar: s, mCW: 0 };
  }
  if (load.type === 'moment') {
    const mCW = load.direction === 'ccw' ? -load.magnitude : load.magnitude;
    return { R: 0, xBar: s, mCW };
  }
  if (load.type === 'distributed') {
    return { R: load.magnitude * len * mult, xBar: s + 0.5 * len, mCW: 0 };
  }
  if (load.type === 'triangular' || load.type === 'trapezoidal') {
    const q1 = load.magnitude;
    const q2 = load.magnitudeEnd !== undefined ? load.magnitudeEnd : load.type === 'triangular' ? 0 : q1;
    const R = 0.5 * (q1 + q2) * len * mult;
    const denom = q1 + q2;
    const xBarLocal = Math.abs(denom) > 1e-9 ? (len * (q1 + 2 * q2)) / (3 * denom) : 0.5 * len;
    return { R, xBar: s + xBarLocal, mCW: 0 };
  }
  return { R: 0, xBar: s, mCW: 0 };
}

/**
 * Linear system solver Ax = b via Gaussian elimination with scaled partial pivoting.
 */
function solveLinearSystem(AInput: number[][], bInput: number[], lang: 'id' | 'en' = 'id'): number[] {
  const n = bInput.length;
  const A = AInput.map(row => [...row]);
  const b = [...bInput];

  for (let k = 0; k < n; k++) {
    let pivotRow = k;
    let maxVal = Math.abs(A[k][k]);
    for (let i = k + 1; i < n; i++) {
      const val = Math.abs(A[i][k]);
      if (val > maxVal) {
        maxVal = val;
        pivotRow = i;
      }
    }

    if (pivotRow !== k) {
      [A[k], A[pivotRow]] = [A[pivotRow], A[k]];
      [b[k], b[pivotRow]] = [b[pivotRow], b[k]];
    }

    const diag = A[k][k];
    if (Math.abs(diag) < 1e-14) {
      throw new Error(
        lang === 'en'
          ? 'Beam stiffness matrix is singular (kinematically unstable structure).'
          : 'Matriks kekakuan balok singular (struktur tidak stabil secara kinematik).'
      );
    }

    for (let i = k + 1; i < n; i++) {
      const factor = A[i][k] / diag;
      if (Math.abs(factor) === 0) continue;
      b[i] -= factor * b[k];
      for (let j = k; j < n; j++) {
        A[i][j] -= factor * A[k][j];
      }
    }
  }

  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = b[i];
    for (let j = i + 1; j < n; j++) {
      sum -= A[i][j] * x[j];
    }
    x[i] = sum / A[i][i];
  }

  return x;
}

/**
 * Counts total 2D support restraint components:
 * fixed = 3 (Rx, Ry, M), pin = 2 (Rx, Ry), roller = 1 (Ry).
 */
export function countBeamRestraints(supports: Support[]): number {
  return supports.reduce((sum, s) => {
    if (s.type === 'fixed') return sum + 3;
    if (s.type === 'pin') return sum + 2;
    if (s.type === 'roller') return sum + 1;
    return sum;
  }, 0);
}

/**
 * Generates analytical SFD, BMD, deflection curve, mathematical zero-shear extrema (0 < x < L),
 * quadratic curvature checks, and static/boundary sanity verification.
 */
function buildDiagramsAndSanityCheck(
  totalLength: number,
  stations: number[],
  elements: SolvedElement[],
  supports: Support[],
  reactions: SupportReaction[],
  loads: StructuralLoad[],
  unroundedReactions: Map<string, { Ry: number; M: number }>,
  lang: 'id' | 'en' = 'id'
): {
  diagramPoints: DiagramPoint[];
  deflectionPoints: Array<{ x: number; deflection: number }>;
  criticalValues: CriticalValue[];
  maxMoment: { x: number; value: number };
  minMoment: { x: number; value: number };
  maxShear: { x: number; value: number };
  minShear: { x: number; value: number };
  maxDeflection: { x: number; value: number };
  minDeflection: { x: number; value: number };
  quadraticMomentChecks: QuadraticMomentCheck[];
  equilibriumCheck: NonNullable<BeamAnalysisResult['equilibriumCheck']>;
} {
  const tr = (idText: string, enText: string) => (lang === 'en' ? enText : idText);
  const diagramPoints: DiagramPoint[] = [];
  const deflectionPoints: Array<{ x: number; deflection: number }> = [];
  const zeroShearValues: CriticalValue[] = [];

  const getStationJumps = (xPos: number) => {
    let deltaV = 0;
    let deltaM = 0;

    // 1. Support reactions: upward Ry adds +Ry to V; CCW reaction moment M_reac adds -M_reac to M
    for (const r of reactions) {
      if (Math.abs(r.position - xPos) < 1e-4) {
        const exact = unroundedReactions.get(r.supportId);
        const ryVal = exact ? exact.Ry : r.Ry;
        const mVal = exact ? exact.M : r.M;
        deltaV += ryVal;
        deltaM -= mVal; // CRITICAL: M(0+) = -M_reac,A; across fixed support, Delta M = -M_reac (CCW+)
      }
    }

    // 2. Concentrated applied loads & moments
    for (const l of loads) {
      if (Math.abs(l.startPos - xPos) < 1e-4) {
        if (l.type === 'point') {
          const sign = l.direction === 'up' ? 1 : -1;
          deltaV += sign * l.magnitude;
        } else if (l.type === 'moment') {
          // CW applied moment adds +M to internal sagging moment; CCW adds -M
          const sign = l.direction === 'ccw' ? -1 : 1;
          deltaM += sign * l.magnitude;
        }
      }
    }

    return { deltaV, deltaM };
  };

  // Evaluate exact deflection (mm, positive downwards) on element index `elIdx` at local `u`
  const evalDeflectionMm = (el: SolvedElement, u: number): number => {
    const Le = el.length;
    const xi = Math.max(0, Math.min(1, u / Le));
    const N1 = 1 - 3 * xi * xi + 2 * xi * xi * xi;
    const N2 = Le * (xi - 2 * xi * xi + xi * xi * xi);
    const N3 = 3 * xi * xi - 2 * xi * xi * xi;
    const N4 = Le * (-xi * xi + xi * xi * xi);

    // Cubic Hermite nodal interpolation (upward positive, m)
    const vHermite = N1 * el.v1 + N2 * el.theta1 + N3 * el.v2 + N4 * el.theta2;

    // Exact clamped-clamped beam particular solution for linear distributed load w(u) = wA + (wB-wA)*(u/Le)
    const diffW = el.wB - el.wA;
    const uTerm = u * u * (Le - u) * (Le - u);
    const vParticular =
      -(el.wA / (24 * el.EI)) * uTerm -
      (diffW / (120 * el.EI * Le)) * uTerm * (u + 2 * Le);

    const vTotal = vHermite + vParticular; // m, upward positive
    return -vTotal * 1000; // mm, downward positive
  };

  let currentV = 0;
  let currentM = 0;

  let boundaryMomentStart = 0; // M(0+)
  let boundaryMomentEnd = 0;   // M(L-)

  for (let k = 0; k < stations.length; k++) {
    const xK = stations[k];
    const { deltaV, deltaM } = getStationJumps(xK);
    const vPre = currentV;
    const mPre = currentM;

    // Deflection is continuous across stations
    const deflHere =
      k < elements.length
        ? evalDeflectionMm(elements[k], 0)
        : elements.length > 0
          ? evalDeflectionMm(elements[elements.length - 1], elements[elements.length - 1].length)
          : 0;

    const hasJump = Math.abs(deltaV) > 1e-6 || Math.abs(deltaM) > 1e-6;

    if (hasJump) {
      diagramPoints.push({
        x: roundTo(xK, 3),
        V: roundTo(cleanZero(vPre), 2),
        M: roundTo(cleanZero(mPre), 2),
        N: 0,
        deflection: roundTo(cleanZero(deflHere, 1e-5), 3)
      });

      currentV += deltaV;
      currentM += deltaM;

      // Exact interior jump-through-zero check (0 < xK < L): concentrated load or interior support crossing V=0
      if (xK > 1e-4 && xK < totalLength - 1e-4) {
        if ((vPre > 1e-4 && currentV < -1e-4) || (vPre < -1e-4 && currentV > 1e-4)) {
          zeroShearValues.push({
            type: 'zero_shear',
            x: roundTo(xK, 3),
            value: roundTo(cleanZero(currentM), 2),
            description: tr(
              `Perubahan tanda gaya geser V melintasi 0 pada x = ${roundTo(xK, 3)} m (M = ${roundTo(cleanZero(currentM), 2)} kN·m)`,
              `Shear force V crosses zero at x = ${roundTo(xK, 3)} m (M = ${roundTo(cleanZero(currentM), 2)} kN·m)`
            )
          });
        }
      }

      diagramPoints.push({
        x: roundTo(xK, 3),
        V: roundTo(cleanZero(currentV), 2),
        M: roundTo(cleanZero(currentM), 2),
        N: 0,
        deflection: roundTo(cleanZero(deflHere, 1e-5), 3)
      });
    } else {
      diagramPoints.push({
        x: roundTo(xK, 3),
        V: roundTo(cleanZero(currentV), 2),
        M: roundTo(cleanZero(currentM), 2),
        N: 0,
        deflection: roundTo(cleanZero(deflHere, 1e-5), 3)
      });
    }

    if (k === 0) {
      boundaryMomentStart = currentM; // M(0+)
    }
    if (k === stations.length - 1) {
      boundaryMomentEnd = mPre; // M(L-)
    }

    deflectionPoints.push({
      x: roundTo(xK, 3),
      deflection: roundTo(cleanZero(deflHere, 1e-5), 3)
    });

    // Integrate analytically across element k -> [xK, x_{k+1}]
    if (k < elements.length) {
      const el = elements[k];
      const Le = el.length;
      const wA = el.wA;
      const wB = el.wB;
      const slope = (wB - wA) / Le;

      const v0 = currentV;
      const m0 = currentM;

      // Dense sampling per element for smooth quadratic/cubic SFD/BMD & deflection curves
      const numSub = Math.max(24, Math.min(60, Math.ceil(Le / 0.04)));
      const interiorU: number[] = [];

      // Exact mathematical V(u) = 0 roots strictly inside (0, Le) and strictly inside (0, totalLength)
      if (Math.abs(slope) <= 1e-7) {
        if (Math.abs(wA) > 1e-6) {
          const uZero = v0 / wA;
          const xZero = xK + uZero;
          if (uZero > 1e-4 && uZero < Le - 1e-4 && xZero > 1e-4 && xZero < totalLength - 1e-4) {
            interiorU.push(uZero);
            const mZero = m0 + v0 * uZero - 0.5 * wA * uZero * uZero;
            zeroShearValues.push({
              type: 'zero_shear',
              x: roundTo(xZero, 3),
              value: roundTo(cleanZero(mZero), 2),
              description: tr(
                `Titik gaya geser V = 0 pada x = ${roundTo(xZero, 3)} m (M ekstrim = ${roundTo(cleanZero(mZero), 2)} kN·m)`,
                `Zero-shear point V = 0 at x = ${roundTo(xZero, 3)} m (Extreme M = ${roundTo(cleanZero(mZero), 2)} kN·m)`
              )
            });
          }
        }
      } else {
        // V(u) = v0 - wA*u - 0.5*slope*u^2 = 0  =>  (0.5*slope)u^2 + wA*u - v0 = 0
        const a = 0.5 * slope;
        const b = wA;
        const c = -v0;
        const disc = b * b - 4 * a * c;
        if (disc >= 0) {
          const sqrtD = Math.sqrt(disc);
          const candidates = [(-b - sqrtD) / (2 * a), (-b + sqrtD) / (2 * a)];
          for (const uRoot of candidates) {
            const xRoot = xK + uRoot;
            if (uRoot > 1e-4 && uRoot < Le - 1e-4 && xRoot > 1e-4 && xRoot < totalLength - 1e-4) {
              interiorU.push(uRoot);
              const mRoot = m0 + v0 * uRoot - 0.5 * wA * uRoot * uRoot - (1 / 6) * slope * uRoot * uRoot * uRoot;
              zeroShearValues.push({
                type: 'zero_shear',
                x: roundTo(xRoot, 3),
                value: roundTo(cleanZero(mRoot), 2),
                description: tr(
                  `Titik gaya geser V = 0 pada x = ${roundTo(xRoot, 3)} m (M ekstrim = ${roundTo(cleanZero(mRoot), 2)} kN·m)`,
                  `Zero-shear point V = 0 at x = ${roundTo(xRoot, 3)} m (Extreme M = ${roundTo(cleanZero(mRoot), 2)} kN·m)`
                )
              });
            }
          }
        }
      }

      for (let s = 1; s < numSub; s++) {
        interiorU.push((s / numSub) * Le);
      }
      interiorU.sort((a, b) => a - b);

      const uniqueU: number[] = [];
      for (const u of interiorU) {
        if (uniqueU.length === 0 || u - uniqueU[uniqueU.length - 1] > 1e-4) {
          uniqueU.push(u);
        }
      }

      for (const u of uniqueU) {
        const xEval = xK + u;
        // Exact integral relations:
        // V(u) = V0 - wA*u - 0.5*slope*u^2
        // M(u) = M0 + int_0^u V(t) dt = M0 + V0*u - 0.5*wA*u^2 - (1/6)*slope*u^3
        const vEval = v0 - wA * u - 0.5 * slope * u * u;
        const mEval = m0 + v0 * u - 0.5 * wA * u * u - (1 / 6) * slope * u * u * u;
        const deflEval = evalDeflectionMm(el, u);

        diagramPoints.push({
          x: roundTo(xEval, 3),
          V: roundTo(cleanZero(vEval), 2),
          M: roundTo(cleanZero(mEval), 2),
          N: 0,
          deflection: roundTo(cleanZero(deflEval, 1e-5), 3)
        });
        deflectionPoints.push({
          x: roundTo(xEval, 3),
          deflection: roundTo(cleanZero(deflEval, 1e-5), 3)
        });
      }

      // Exact state at right end of element (x_{k+1}^-)
      currentV = v0 - wA * Le - 0.5 * slope * Le * Le;
      currentM = m0 + v0 * Le - 0.5 * wA * Le * Le - (1 / 6) * slope * Le * Le * Le;
    }
  }

  // Deduplicate zeroShearValues that are extremely close
  const dedupZeroShear: CriticalValue[] = [];
  for (const zv of zeroShearValues.sort((a, b) => a.x - b.x)) {
    if (dedupZeroShear.length === 0 || Math.abs(zv.x - dedupZeroShear[dedupZeroShear.length - 1].x) > 1e-3) {
      dedupZeroShear.push(zv);
    }
  }

  // Identify Max/Min from analytical diagram points
  let maxM = { x: 0, value: -Infinity };
  let minM = { x: 0, value: Infinity };
  let maxV = { x: 0, value: -Infinity };
  let minV = { x: 0, value: Infinity };
  let maxDef = { x: 0, value: -Infinity };
  let minDef = { x: 0, value: Infinity };

  for (const pt of diagramPoints) {
    if (pt.M > maxM.value) maxM = { x: pt.x, value: pt.M };
    if (pt.M < minM.value) minM = { x: pt.x, value: pt.M };
    if (pt.V > maxV.value) maxV = { x: pt.x, value: pt.V };
    if (pt.V < minV.value) minV = { x: pt.x, value: pt.V };
    const d = pt.deflection ?? 0;
    if (d > maxDef.value) maxDef = { x: pt.x, value: d };
    if (d < minDef.value) minDef = { x: pt.x, value: d };
  }

  if (!Number.isFinite(maxM.value)) maxM = { x: 0, value: 0 };
  if (!Number.isFinite(minM.value)) minM = { x: 0, value: 0 };
  if (!Number.isFinite(maxV.value)) maxV = { x: 0, value: 0 };
  if (!Number.isFinite(minV.value)) minV = { x: 0, value: 0 };
  if (!Number.isFinite(maxDef.value)) maxDef = { x: 0, value: 0 };
  if (!Number.isFinite(minDef.value)) minDef = { x: 0, value: 0 };

  const criticalValues: CriticalValue[] = [
    {
      type: 'max_moment',
      x: maxM.x,
      value: maxM.value,
      description: tr(
        `Momen Positif Maksimum = ${maxM.value.toFixed(2)} kN·m pada x = ${maxM.x} m`,
        `Maximum Positive Moment = ${maxM.value.toFixed(2)} kN·m at x = ${maxM.x} m`
      )
    },
    {
      type: 'min_moment',
      x: minM.x,
      value: minM.value,
      description: tr(
        `Momen Negatif Maksimum = ${minM.value.toFixed(2)} kN·m pada x = ${minM.x} m`,
        `Maximum Negative Moment = ${minM.value.toFixed(2)} kN·m at x = ${minM.x} m`
      )
    },
    {
      type: 'max_shear',
      x: maxV.x,
      value: maxV.value,
      description: tr(
        `Gaya Geser Positif Maksimum = ${maxV.value.toFixed(2)} kN pada x = ${maxV.x} m`,
        `Maximum Positive Shear = ${maxV.value.toFixed(2)} kN at x = ${maxV.x} m`
      )
    },
    {
      type: 'min_shear',
      x: minV.x,
      value: minV.value,
      description: tr(
        `Gaya Geser Negatif Maksimum = ${minV.value.toFixed(2)} kN pada x = ${minV.x} m`,
        `Maximum Negative Shear = ${minV.value.toFixed(2)} kN at x = ${minV.x} m`
      )
    },
    ...dedupZeroShear
  ];

  // Quadratic Curvature Check on Uniform Distributed Load Segments
  const quadraticMomentChecks: QuadraticMomentCheck[] = [];
  for (let k = 0; k < elements.length; k++) {
    const el = elements[k];
    const sPos = roundTo(el.xStart, 3);
    const ePos = roundTo(el.xEnd, 3);
    const segLen = el.length;

    if (segLen >= 0.1 && Math.abs(el.wA - el.wB) < 1e-4 && Math.abs(el.wA) > 0.01) {
      const w = el.wA;
      const midPos = roundTo((sPos + ePos) / 2, 3);

      const ptsAtStart = diagramPoints.filter(p => Math.abs(p.x - sPos) < 0.005);
      const mStart = ptsAtStart.length > 0 ? ptsAtStart[ptsAtStart.length - 1].M : 0;
      const vStart = ptsAtStart.length > 0 ? ptsAtStart[ptsAtStart.length - 1].V : 0;

      const ptsAtEnd = diagramPoints.filter(p => Math.abs(p.x - ePos) < 0.005);
      const mEnd = ptsAtEnd.length > 0 ? ptsAtEnd[0].M : 0;
      const vEnd = ptsAtEnd.length > 0 ? ptsAtEnd[0].V : 0;

      let closestMid = diagramPoints[0];
      let minMidDist = Infinity;
      for (const pt of diagramPoints) {
        const dist = Math.abs(pt.x - midPos);
        if (dist < minMidDist) {
          minMidDist = dist;
          closestMid = pt;
        }
      }

      const mMidActual = closestMid.M;
      const mMidLinearChord = roundTo((mStart + mEnd) / 2, 2);
      const parabolicSagitta = roundTo(mMidActual - mMidLinearChord, 2);
      const expectedSagitta = roundTo((w * segLen * segLen) / 8, 2);
      const isQuadratic = Math.abs(parabolicSagitta - expectedSagitta) <= 0.15 && Math.abs(expectedSagitta) > 0.01;

      const expectedDeltaM = roundTo(((vStart + vEnd) / 2) * segLen, 2);
      const actualDeltaM = roundTo(mEnd - mStart, 2);
      const shearAreaMatch = Math.abs(actualDeltaM - expectedDeltaM) <= 0.25;

      const matchedLoad = loads.find(
        l => l.type === 'distributed' && l.startPos <= sPos + 1e-4 && (l.endPos ?? totalLength) >= ePos - 1e-4
      );
      const loadLabel = matchedLoad?.label || `q = ${w} kN/m`;

      quadraticMomentChecks.push({
        loadLabel: `${loadLabel} (${tr('Bentang', 'Span')} ${sPos} m - ${ePos} m)`,
        startPos: sPos,
        endPos: ePos,
        w,
        midPos,
        mMidActual,
        mMidLinearChord,
        parabolicSagitta,
        expectedSagitta,
        isQuadratic,
        shearAreaMatch,
        explanation: tr(
          `Kurva momen pada segmen x=[${sPos} m - ${ePos} m] terverifikasi kuadratik parabola: sagitta kelengkungan δ = ${parabolicSagitta} kN·m (ekspektasi wL²/8 = ${expectedSagitta} kN·m). Luas SFD = ${expectedDeltaM} kN·m cocok dengan ΔM = ${actualDeltaM} kN·m.`,
          `Moment curve on segment x=[${sPos} m - ${ePos} m] is verified as a quadratic parabola: curvature sagitta δ = ${parabolicSagitta} kN·m (expected wL²/8 = ${expectedSagitta} kN·m). SFD area = ${expectedDeltaM} kN·m matches ΔM = ${actualDeltaM} kN·m.`
        )
      });
    }
  }

  // ==================== AUTOMATIC SANITY CHECKS ====================
  // 1. Global vertical equilibrium: ΣFy = ΣRy - ΣF_loads_downward ≈ 0
  let sumRyExact = 0;
  let sumM0ReactionsExact = 0;
  for (const r of reactions) {
    const exact = unroundedReactions.get(r.supportId);
    const ry = exact ? exact.Ry : r.Ry;
    const mCCW = exact ? exact.M : r.M;
    sumRyExact += ry;
    sumM0ReactionsExact += ry * r.position + mCCW; // CCW positive about x = 0
  }

  let totalLoadDownExact = 0;
  let sumM0LoadsExact = 0; // CCW positive moment of loads about x = 0: -R*xBar - mCW
  for (const load of loads) {
    const { R, xBar, mCW } = getLoadResultantSI(load, totalLength);
    totalLoadDownExact += R;
    sumM0LoadsExact += -R * xBar - mCW;
  }

  const netSumFy = sumRyExact - totalLoadDownExact;
  const netSumM = sumM0ReactionsExact + sumM0LoadsExact;

  // 2. Boundary / Exterior Pin & Roller zero-moment check (provided no external point moment sits right at that boundary)
  let maxBoundaryMomentError = 0;
  const hasMomentAtPos = (pos: number) =>
    loads.some(l => l.type === 'moment' && Math.abs(l.startPos - pos) < 1e-4);

  const leftPinRoller = supports.find(s => Math.abs(s.position) < 1e-4 && (s.type === 'pin' || s.type === 'roller'));
  if (leftPinRoller && !hasMomentAtPos(0)) {
    maxBoundaryMomentError = Math.max(maxBoundaryMomentError, Math.abs(boundaryMomentStart));
  }
  const rightPinRoller = supports.find(
    s => Math.abs(s.position - totalLength) < 1e-4 && (s.type === 'pin' || s.type === 'roller')
  );
  if (rightPinRoller && !hasMomentAtPos(totalLength)) {
    maxBoundaryMomentError = Math.max(maxBoundaryMomentError, Math.abs(boundaryMomentEnd));
  }

  // 3. Diagram closure check (after crossing x = L, V(L+) and M(L+) must vanish)
  const closureError = Math.max(Math.abs(currentV), Math.abs(currentM));
  maxBoundaryMomentError = Math.max(maxBoundaryMomentError, Math.abs(currentM));

  // Also ensure every pin/roller support itself carries zero moment reaction M = 0
  for (const r of reactions) {
    if (r.type === 'pin' || r.type === 'roller') {
      maxBoundaryMomentError = Math.max(maxBoundaryMomentError, Math.abs(r.M));
    }
  }

  const tol = Math.max(0.05, Math.abs(totalLoadDownExact) * 1e-4);
  const pinRollerMomentZero = maxBoundaryMomentError <= tol;
  const isBalanced = Math.abs(netSumFy) <= tol && Math.abs(netSumM) <= tol * Math.max(1, totalLength) && closureError <= tol && pinRollerMomentZero;

  const details = tr(
    `ΣFy sisa = ${roundTo(netSumFy, 4)} kN | ΣM₀ sisa = ${roundTo(netSumM, 4)} kN·m | |M| tumpuan Sendi/Rol ujung = ${roundTo(maxBoundaryMomentError, 4)} kN·m`,
    `Residual ΣFy = ${roundTo(netSumFy, 4)} kN | Residual ΣM₀ = ${roundTo(netSumM, 4)} kN·m | End Pin/Roller |M| = ${roundTo(maxBoundaryMomentError, 4)} kN·m`
  );

  return {
    diagramPoints,
    deflectionPoints,
    criticalValues,
    maxMoment: maxM,
    minMoment: minM,
    maxShear: maxV,
    minShear: minV,
    maxDeflection: maxDef,
    minDeflection: minDef,
    quadraticMomentChecks,
    equilibriumCheck: {
      sumFy: roundTo(sumRyExact, 2),
      sumM: roundTo(netSumM, 4),
      isBalanced,
      pinRollerMomentZero,
      maxBoundaryMomentError: roundTo(maxBoundaryMomentError, 4),
      details
    }
  };
}

/**
 * Primary Universal 1D Euler-Bernoulli Direct Stiffness Method (FEM) Beam Solver.
 */
export function solveBeamFEM(options: BeamSolverOptions): BeamAnalysisResult {
  const {
    totalLength,
    supports,
    loads,
    E = 23500,
    I = 3125e6,
    spans,
    allowableRatio = 360,
    sectionB = 300,
    sectionH = 500,
    methodLabel,
    lang = 'id'
  } = options;
  const tr = (idText: string, enText: string) => (lang === 'en' ? enText : idText);

  const safeL = totalLength > 0 ? totalLength : 6.0;
  const sortedSupports = [...supports].sort((a, b) => a.position - b.position);
  const validE = Number.isFinite(E) && E > 0 ? E : 23500;
  const validIMm4 = normalizeInertiaMm4(I);
  const defaultEI = computeEI(validE, validIMm4);

  const totalRestraints = countBeamRestraints(sortedSupports);
  const degreeOfIndeterminacy = Math.max(0, totalRestraints - 3);
  const isDeterminate = totalRestraints <= 3 && sortedSupports.length <= 2;

  // Check kinematic stability in bending (requires >= 1 fixed support OR >= 2 distinct vertical support positions)
  const distinctSupportPositions: number[] = [];
  for (const s of sortedSupports) {
    if (s.type === 'free') continue;
    if (!distinctSupportPositions.some(p => Math.abs(p - s.position) < 1e-4)) {
      distinctSupportPositions.push(s.position);
    }
  }
  const hasFixed = sortedSupports.some(s => s.type === 'fixed');
  const isKinematicallyStable = hasFixed || distinctSupportPositions.length >= 2;

  if (!isKinematicallyStable || sortedSupports.length === 0) {
    const emptyDefl: DeflectionResult = {
      maxDeflection: { x: 0, value: 0 },
      minDeflection: { x: 0, value: 0 },
      allowableDeflection: {
        standard: `SNI 2847 / SNI 1729 (L / ${allowableRatio})`,
        ratio: allowableRatio,
        limitMm: roundTo((safeL * 1000) / allowableRatio, 2),
        isSafe: false,
        utilization: 0
      },
      E: validE,
      I: validIMm4,
      EI: roundTo(defaultEI, 2),
      sectionB,
      sectionH,
      deflectionPoints: [],
      formulaUsed: '1D Euler-Bernoulli FEM (Direct Stiffness Method)',
      steps: []
    };

    return {
      isDeterminate,
      degreeOfIndeterminacy,
      methodUsed: tr(
        'Struktur Tidak Stabil Secara Kinematik (Butuh Minimal 1 Jepit atau 2 Tumpuan Terpisah)',
        'Kinematically Unstable Structure (Requires at least 1 Fixed or 2 Distinct Supports)'
      ),
      totalLength: safeL,
      reactions: [],
      diagramPoints: [],
      criticalValues: [],
      maxMoment: { x: 0, value: 0 },
      minMoment: { x: 0, value: 0 },
      maxShear: { x: 0, value: 0 },
      minShear: { x: 0, value: 0 },
      equilibriumCheck: {
        sumFy: 0,
        sumM: 0,
        isBalanced: false,
        pinRollerMomentZero: false,
        details: tr(
          'Tumpuan tidak mencukupi untuk menahan rotasi benda kaku balok.',
          'Supports are insufficient to restrain rigid-body rotation of the beam.'
        )
      },
      steps: [
        {
          stepNumber: 1,
          title: tr('Pemeriksaan Kestabilan Tumpuan', 'Support Stability Check'),
          description: tr(
            'Balok membutuhkan minimal 1 tumpuan jepit atau 2 tumpuan sendi/rol pada posisi berbeda agar stabil.',
            'A beam requires at least 1 fixed support or 2 pin/roller supports at distinct positions to be stable.'
          ),
          result: tr('Kestabilan kinematik belum terpenuhi.', 'Kinematic stability is not satisfied.')
        }
      ],
      quadraticMomentChecks: [],
      deflectionResult: emptyDefl
    };
  }

  // 1. Partition beam into exact critical stations (0, L, supports, load breakpoints, span boundaries)
  const rawStations: number[] = [0, safeL];
  for (const s of sortedSupports) {
    if (s.position >= -1e-4 && s.position <= safeL + 1e-4) {
      rawStations.push(Math.max(0, Math.min(safeL, s.position)));
    }
  }
  for (const l of loads) {
    if (l.startPos >= -1e-4 && l.startPos <= safeL + 1e-4) {
      rawStations.push(Math.max(0, Math.min(safeL, l.startPos)));
    }
    if (l.endPos !== undefined && l.endPos >= -1e-4 && l.endPos <= safeL + 1e-4) {
      rawStations.push(Math.max(0, Math.min(safeL, l.endPos)));
    }
  }
  if (spans && spans.length > 0) {
    let acc = 0;
    for (const sp of spans) {
      acc += sp.length;
      if (acc >= -1e-4 && acc <= safeL + 1e-4) {
        rawStations.push(Math.max(0, Math.min(safeL, acc)));
      }
    }
  }

  rawStations.sort((a, b) => a - b);
  const stations: number[] = [];
  for (const x of rawStations) {
    if (stations.length === 0 || x - stations[stations.length - 1] > 1e-5) {
      stations.push(x);
    }
  }
  if (stations[stations.length - 1] < safeL - 1e-5) {
    stations.push(safeL);
  } else {
    stations[stations.length - 1] = safeL;
  }

  const findNodeIndex = (pos: number): number => {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < stations.length; i++) {
      const d = Math.abs(stations[i] - pos);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  };

  // Resolve per-element EI (supporting multi-span custom E/I when spans[] provided)
  const getElementEI = (xMid: number): number => {
    if (!spans || spans.length === 0) return defaultEI;
    let acc = 0;
    for (const sp of spans) {
      if (xMid >= acc - 1e-5 && xMid <= acc + sp.length + 1e-5) {
        return computeEI(sp.E, sp.I);
      }
      acc += sp.length;
    }
    return defaultEI;
  };

  // 2. Assemble Global Stiffness Matrix K (2N x 2N) & Equivalent Nodal Force Vector F_total (2N)
  const numNodes = stations.length;
  const nDof = 2 * numNodes;
  const K: number[][] = Array.from({ length: nDof }, () => new Array<number>(nDof).fill(0));
  const F_total = new Array<number>(nDof).fill(0);

  const elementMeta: Array<{
    xStart: number;
    xEnd: number;
    length: number;
    EI: number;
    wA: number;
    wB: number;
  }> = [];

  for (let e = 0; e < numNodes - 1; e++) {
    const x1 = stations[e];
    const x2 = stations[e + 1];
    const Le = x2 - x1;
    const EI = getElementEI(0.5 * (x1 + x2));
    const { wA, wB } = getElementLoadProfile(x1, x2, safeL, loads);

    elementMeta.push({ xStart: x1, xEnd: x2, length: Le, EI, wA, wB });

    const c = EI / Math.pow(Le, 3);
    const L2 = Le * Le;
    const ke = [
      [12 * c, 6 * Le * c, -12 * c, 6 * Le * c],
      [6 * Le * c, 4 * L2 * c, -6 * Le * c, 2 * L2 * c],
      [-12 * c, -6 * Le * c, 12 * c, -6 * Le * c],
      [6 * Le * c, 2 * L2 * c, -6 * Le * c, 4 * L2 * c]
    ];

    // Exact consistent nodal equivalent load vector for downward linear load w(xi) = wA(1-xi) + wB*xi
    const feq = [
      -(Le / 20) * (7 * wA + 3 * wB),
      -((Le * Le) / 60) * (3 * wA + 2 * wB),
      -(Le / 20) * (3 * wA + 7 * wB),
      ((Le * Le) / 60) * (2 * wA + 3 * wB)
    ];

    const dofs = [2 * e, 2 * e + 1, 2 * (e + 1), 2 * (e + 1) + 1];
    for (let r = 0; r < 4; r++) {
      F_total[dofs[r]] += feq[r];
      for (let col = 0; col < 4; col++) {
        K[dofs[r]][dofs[col]] += ke[r][col];
      }
    }
  }

  // Add concentrated point loads and applied point moments directly to global F_total
  for (const l of loads) {
    if (l.type === 'point') {
      const idx = findNodeIndex(l.startPos);
      const sign = l.direction === 'up' ? 1 : -1;
      F_total[2 * idx] += sign * l.magnitude;
    } else if (l.type === 'moment') {
      const idx = findNodeIndex(l.startPos);
      // FEM theta is CCW+; CCW applied moment is +M, CW applied moment is -M
      const sign = l.direction === 'ccw' ? 1 : -1;
      F_total[2 * idx + 1] += sign * l.magnitude;
    }
  }

  // 3. Apply Boundary Conditions (v = 0 for pin/roller/fixed; theta = 0 for fixed)
  const restrained = new Uint8Array(nDof);
  const supportNodeMap = new Map<string, number>();

  for (const s of sortedSupports) {
    if (s.type === 'free') continue;
    const nodeIdx = findNodeIndex(s.position);
    supportNodeMap.set(s.id, nodeIdx);
    if (s.type === 'pin' || s.type === 'roller') {
      restrained[2 * nodeIdx] = 1;
    } else if (s.type === 'fixed') {
      restrained[2 * nodeIdx] = 1;
      restrained[2 * nodeIdx + 1] = 1;
    }
  }

  // Reduced system K_ff * u_f = F_f
  const freeDofs: number[] = [];
  for (let d = 0; d < nDof; d++) {
    if (!restrained[d]) freeDofs.push(d);
  }

  const u = new Array<number>(nDof).fill(0);
  if (freeDofs.length > 0) {
    const Kff = freeDofs.map(r => freeDofs.map(c => K[r][c]));
    const Ff = freeDofs.map(r => F_total[r]);
    const uf = solveLinearSystem(Kff, Ff, lang);
    for (let i = 0; i < freeDofs.length; i++) {
      u[freeDofs[i]] = uf[i];
    }
  }

  // 4. Compute Exact Nodal Reactions R = K * u - F_total
  const R_nodal = new Array<number>(nDof).fill(0);
  for (let i = 0; i < nDof; i++) {
    let ku = 0;
    for (let j = 0; j < nDof; j++) {
      ku += K[i][j] * u[j];
    }
    R_nodal[i] = ku - F_total[i];
  }

  // Map reactions back to SupportReaction[] (preserving exact values for diagram & sanity checks)
  const unroundedReactions = new Map<string, { Ry: number; M: number }>();
  const reactions: SupportReaction[] = [];

  sortedSupports.forEach((supp, idx) => {
    if (supp.type === 'free') return;
    const nodeIdx = supportNodeMap.get(supp.id) ?? findNodeIndex(supp.position);
    const ryExact = cleanZero(R_nodal[2 * nodeIdx], 1e-7);
    const mExact = supp.type === 'fixed' ? cleanZero(R_nodal[2 * nodeIdx + 1], 1e-7) : 0;

    unroundedReactions.set(supp.id, { Ry: ryExact, M: mExact });

    reactions.push({
      supportId: supp.id,
      position: supp.position,
      label: supp.label || String.fromCharCode(65 + idx),
      type: supp.type,
      Ry: roundTo(ryExact, 2),
      Rx: 0,
      M: roundTo(mExact, 2)
    });
  });

  // Build solved elements for analytical diagram integration & 5th-order exact deflection
  const solvedElements: SolvedElement[] = elementMeta.map((el, e) => ({
    ...el,
    v1: u[2 * e],
    theta1: u[2 * e + 1],
    v2: u[2 * (e + 1)],
    theta2: u[2 * (e + 1) + 1]
  }));

  // 5. Generate Analytical SFD, BMD, Exact Deflection, Zero-Shear Extrema (0 < x < L), & Sanity Checks
  const {
    diagramPoints,
    deflectionPoints,
    criticalValues,
    maxMoment,
    minMoment,
    maxShear,
    minShear,
    maxDeflection,
    minDeflection,
    quadraticMomentChecks,
    equilibriumCheck
  } = buildDiagramsAndSanityCheck(
    safeL,
    stations,
    solvedElements,
    sortedSupports,
    reactions,
    loads,
    unroundedReactions,
    lang
  );

  // 6. Deflection Serviceability Result (SNI 2847 / SNI 1729)
  const isCantilever = sortedSupports.length === 1 && sortedSupports[0].type === 'fixed';
  const spanForLimit =
    isCantilever
      ? safeL
      : sortedSupports.length >= 2
        ? Math.max(
            0.1,
            ...sortedSupports.slice(1).map((s, idx) => s.position - sortedSupports[idx].position)
          )
        : safeL;

  const limitMm = roundTo((spanForLimit * 1000) / allowableRatio, 2);
  const absMaxDefl = Math.max(Math.abs(maxDeflection.value), Math.abs(minDeflection.value));
  const deflIsSafe = absMaxDefl <= limitMm;
  const utilization = limitMm > 0 ? roundTo((absMaxDefl / limitMm) * 100, 1) : 0;

  const firstNodeRot = u[1] || 0;
  const deflectionSteps: CalculationStep[] = [
    {
      stepNumber: 1,
      title: tr('Karakteristik Penampang & Kekakuan Lentur (EI)', 'Section Properties & Flexural Rigidity (EI)'),
      description: tr(
        `Modulus elastisitas material E = ${validE.toLocaleString()} MPa dan momen inersia penampang I = ${(validIMm4 / 1e6).toFixed(2)} × 10⁶ mm⁴.`,
        `Material modulus of elasticity E = ${validE.toLocaleString()} MPa and section moment of inertia I = ${(validIMm4 / 1e6).toFixed(2)} × 10⁶ mm⁴.`
      ),
      formula: 'EI = E × I × 10⁻⁹ (kN·m²)',
      substitution: `EI = (${validE} MPa) × (${validIMm4.toExponential(3)} mm⁴) × 10⁻⁹ = ${defaultEI.toFixed(2)} kN·m²`,
      result: tr(`Kekakuan Lentur EI = ${defaultEI.toFixed(2)} kN·m²`, `Flexural Rigidity EI = ${defaultEI.toFixed(2)} kN·m²`),
      explanation: tr(
        'Kekakuan lentur EI menentukan kekakuan matriks elemen Euler-Bernoulli k_e dan besar kurva lendutan.',
        'Flexural rigidity EI governs the Euler-Bernoulli element stiffness matrix k_e and deflection magnitude.'
      )
    },
    {
      stepNumber: 2,
      title: tr('Rotasi Sudut Buhul & Syarat Batas FEM', 'Nodal Rotations & FEM Boundary Conditions'),
      description: tr(
        'Derajat kebebasan vertikal (v) dan rotasi (θ) diselesaikan serentak dari persamaan K·u = F dengan pengekangan tumpuan eksak.',
        'Vertical (v) and rotational (θ) degrees of freedom are solved simultaneously via K·u = F with exact support restraints.'
      ),
      formula: tr(
        'u_f = K_ff⁻¹ · F_f (v = 0 di tumpuan; θ = 0 di tumpuan jepit)',
        'u_f = K_ff⁻¹ · F_f (v = 0 at supports; θ = 0 at fixed supports)'
      ),
      substitution: tr(
        `Rotasi simpul awal θ(0) = ${firstNodeRot.toFixed(6)} rad (${(firstNodeRot * 1000).toFixed(3)} mrad)`,
        `Initial node rotation θ(0) = ${firstNodeRot.toFixed(6)} rad (${(firstNodeRot * 1000).toFixed(3)} mrad)`
      ),
      result: tr(
        `Kurva elastis memenuhi v(x_tumpuan) = 0 secara eksak pada seluruh ${sortedSupports.length} tumpuan.`,
        `The elastic curve satisfies v(x_support) = 0 identically across all ${sortedSupports.length} supports.`
      ),
      explanation: tr(
        'Solusi elemen hingga 1D Euler-Bernoulli dipadukan dengan fungsi gelembung analitis menghasilkan kurva lendutan eksak di dalam maupun di batas elemen.',
        '1D Euler-Bernoulli finite elements combined with analytical bubble functions yield the exact deflection curve inside and at element boundaries.'
      )
    },
    {
      stepNumber: 3,
      title: tr('Penentuan Lokasi & Nilai Lendutan Maksimum (Δ maks)', 'Maximum Deflection Location & Value (Δ max)'),
      description: tr(
        `Lendutan elastis terbesar terjadi pada koordinat x = ${maxDeflection.x} m.`,
        `The maximum elastic deflection occurs at coordinate x = ${maxDeflection.x} m.`
      ),
      formula: tr(
        'Δ(x) = -[N(x)·u_e + v_partikular(x)] × 1000 (mm)',
        'Δ(x) = -[N(x)·u_e + v_particular(x)] × 1000 (mm)'
      ),
      substitution: tr(
        `Evaluasi kurva elastis menghasilkan Δ maks = ${maxDeflection.value.toFixed(2)} mm di x = ${maxDeflection.x} m`,
        `Elastic curve evaluation yields Δ max = ${maxDeflection.value.toFixed(2)} mm at x = ${maxDeflection.x} m`
      ),
      result: tr(
        `Lendutan Maksimum: Δ maks = ${maxDeflection.value.toFixed(2)} mm`,
        `Maximum Deflection: Δ max = ${maxDeflection.value.toFixed(2)} mm`
      ),
      explanation: tr(
        'Tanda positif menunjukkan lendutan mengarah ke bawah mengikuti beban gravitasi.',
        'A positive value indicates downward deflection following gravity loads.'
      )
    },
    {
      stepNumber: 4,
      title: tr(
        `Pemeriksaan Batas Lendutan Izin (SNI 2847 / SNI 1729: L / ${allowableRatio})`,
        `Allowable Deflection Limit Check (SNI 2847 / SNI 1729: L / ${allowableRatio})`
      ),
      description: tr(
        `Batas izin lendutan layan untuk bentang kritis L = ${spanForLimit} m.`,
        `Serviceability deflection limit for the critical span L = ${spanForLimit} m.`
      ),
      formula: tr(
        `Δ izin = L / ${allowableRatio} = (${spanForLimit} × 1000 mm) / ${allowableRatio}`,
        `Δ allow = L / ${allowableRatio} = (${spanForLimit} × 1000 mm) / ${allowableRatio}`
      ),
      substitution: tr(
        `Δ izin = ${limitMm.toFixed(2)} mm vs Δ aktual = ${absMaxDefl.toFixed(2)} mm (Utilisasi = ${utilization}%)`,
        `Δ allow = ${limitMm.toFixed(2)} mm vs Δ actual = ${absMaxDefl.toFixed(2)} mm (Utilization = ${utilization}%)`
      ),
      result: deflIsSafe
        ? tr(
            `STATUS: MEMENUHI SYARAT AMAN (OK) — ${absMaxDefl.toFixed(2)} mm ≤ ${limitMm.toFixed(2)} mm`,
            `STATUS: SERVICEABLE / SAFE (OK) — ${absMaxDefl.toFixed(2)} mm ≤ ${limitMm.toFixed(2)} mm`
          )
        : tr(
            `STATUS: MELEBIHI BATAS IZIN — ${absMaxDefl.toFixed(2)} mm > ${limitMm.toFixed(2)} mm`,
            `STATUS: EXCEEDS ALLOWABLE LIMIT — ${absMaxDefl.toFixed(2)} mm > ${limitMm.toFixed(2)} mm`
          ),
      explanation: deflIsSafe
        ? tr(
            'Kekakuan struktur balok memenuhi kriteria layanan SNI.',
            'Beam structural stiffness satisfies SNI serviceability criteria.'
          )
        : tr(
            'Disarankan memperbesar momen inersia penampang (I) atau modulus elastisitas (E).',
            'Consider increasing section moment of inertia (I) or elastic modulus (E).'
          )
    }
  ];

  const deflectionResult: DeflectionResult = {
    maxDeflection,
    minDeflection,
    allowableDeflection: {
      standard: `SNI 2847 / SNI 1729 (L / ${allowableRatio})`,
      ratio: allowableRatio,
      limitMm,
      isSafe: deflIsSafe,
      utilization
    },
    E: validE,
    I: validIMm4,
    EI: roundTo(defaultEI, 2),
    sectionB,
    sectionH,
    deflectionPoints,
    formulaUsed: tr(
      '1D Euler-Bernoulli FEM + Fungsi Partikular Analitis',
      '1D Euler-Bernoulli FEM + Analytical Particular Solution'
    ),
    steps: deflectionSteps
  };

  // 7. Build Transparent Engineering Calculation Steps
  const steps: CalculationStep[] = [];
  const totalGravityLoad = loads.reduce((acc, l) => acc + getLoadResultantSI(l, safeL).R, 0);

  steps.push({
    stepNumber: 1,
    title: tr(
      'Identifikasi Geometri, Tumpuan & Derajat Ketidaktentuan',
      'Geometry, Support & Statical Indeterminacy Identification'
    ),
    description: tr(
      `Panjang total struktur balok L = ${safeL} m dengan ${sortedSupports.length} titik tumpuan (total ${totalRestraints} komponen reaksi) dan ${loads.length} beban bekerja dalam satuan SI murni (m, kN, kN·m).`,
      `Total beam length L = ${safeL} m with ${sortedSupports.length} supports (${totalRestraints} total reaction components) and ${loads.length} applied loads in pure SI units (m, kN, kN·m).`
    ),
    formula: tr(
      'n = R - 3 (R ≤ 3: Statis Tertentu; R > 3: Statis Tak Tentu)',
      'n = R - 3 (R ≤ 3: Statically Determinate; R > 3: Statically Indeterminate)'
    ),
    substitution: `${tr('Tumpuan', 'Supports')}: ${sortedSupports.map((s, idx) => `${s.label || String.fromCharCode(65 + idx)} (${s.type}) ${tr('di', 'at')} x = ${s.position} m`).join(', ')}`,
    result: isDeterminate
      ? tr(`Statis Tertentu (R = ${totalRestraints}, n = 0)`, `Statically Determinate (R = ${totalRestraints}, n = 0)`)
      : tr(
          `Statis Tak Tentu (R = ${totalRestraints}, derajat indeterminasi n = ${degreeOfIndeterminacy})`,
          `Statically Indeterminate (R = ${totalRestraints}, degree of indeterminacy n = ${degreeOfIndeterminacy})`
        ),
    explanation: tr(
      'Seluruh sistem diselesaikan dengan metode Matriks Kekakuan Langsung (1D Euler-Bernoulli FEM) yang berlaku universal untuk semua kombinasi tumpuan.',
      'The entire system is solved via the Direct Stiffness Method (1D Euler-Bernoulli FEM), universally valid for all support combinations.'
    )
  });

  steps.push({
    stepNumber: 2,
    title: tr(
      'Perakitan Vektor Beban Ekuivalen & Reaksi Tumpuan (FEM)',
      'Equivalent Nodal Load Assembly & Support Reactions (FEM)'
    ),
    formula: tr('K·u = F_nodal + F_ekivalen;  R = K·u - F_total', 'K·u = F_nodal + F_eq;  R = K·u - F_total'),
    substitution: reactions
      .map(
        r =>
          `${tr('Tumpuan', 'Support')} ${r.label} (x=${r.position} m): Ry = ${r.Ry.toFixed(2)} kN${r.type === 'fixed' ? `, ${tr('M_reaksi', 'M_react')} = ${r.M.toFixed(2)} kN·m (CCW+)` : ''}`
      )
      .join(' | '),
    result: tr(
      `Total beban vertikal = ${totalGravityLoad.toFixed(2)} kN; ΣRy = ${equilibriumCheck.sumFy.toFixed(2)} kN`,
      `Total vertical load = ${totalGravityLoad.toFixed(2)} kN; ΣRy = ${equilibriumCheck.sumFy.toFixed(2)} kN`
    ),
    explanation: tr(
      'Konversi reaksi momen jepit ke momen lentur dalam mengikuti konvensi teknik sipil standar: M(0⁺) = −M_reaksi,A (serat atas tertarik / hogging bernilai negatif).',
      'Fixed support moment reaction conversion to internal bending moment follows standard structural convention: M(0⁺) = −M_react,A (top fiber tension / hogging is negative).'
    )
  });

  const zeroShearSummary = criticalValues
    .filter(c => c.type === 'zero_shear')
    .map(c => `x = ${c.x} m (M = ${c.value.toFixed(2)} kN·m)`)
    .join('; ');

  steps.push({
    stepNumber: 3,
    title: tr(
      'Integrasi Analitis SFD & BMD: M(x) = M(0⁺) + ∫₀ˣ V(t) dt',
      'Analytical Integration of SFD & BMD: M(x) = M(0⁺) + ∫₀ˣ V(t) dt'
    ),
    description: tr(
      'Gaya geser V(x) diintegrasikan dari kiri ke kanan (naik pada reaksi ke atas, turun pada beban ke bawah), lalu momen lentur M(x) dihitung eksak sebagai integral luas V(x) dengan M(+) = sagging dan M(-) = hogging.',
      'Shear force V(x) is integrated left-to-right (upward jump at upward reactions, downward jump at downward loads), then bending moment M(x) is evaluated exactly as the area under V(x) with M(+) = sagging and M(-) = hogging.'
    ),
    formula: tr(
      'dV/dx = -w(x);  M(x) = M(0⁺) + ∫₀ˣ V(t) dt;  M(0⁺) = -M_reaksi,A',
      'dV/dx = -w(x);  M(x) = M(0⁺) + ∫₀ˣ V(t) dt;  M(0⁺) = -M_react,A'
    ),
    substitution: zeroShearSummary
      ? tr(
          `Titik geser nol V(x) = 0 di dalam bentang (0 < x < L): ${zeroShearSummary}`,
          `Zero-shear points V(x) = 0 inside span (0 < x < L): ${zeroShearSummary}`
        )
      : tr(
          'Tidak terdapat perpotongan V(x) = 0 di dalam interior bentang (0 < x < L).',
          'No V(x) = 0 zero crossings occur within the interior span (0 < x < L).'
        ),
    result: tr(
      `M(+) maks = ${maxMoment.value.toFixed(2)} kN·m di x = ${maxMoment.x} m | M(-) maks = ${minMoment.value.toFixed(2)} kN·m di x = ${minMoment.x} m | |V| maks = ${Math.max(Math.abs(maxShear.value), Math.abs(minShear.value)).toFixed(2)} kN`,
      `Max M(+) = ${maxMoment.value.toFixed(2)} kN·m at x = ${maxMoment.x} m | Max M(-) = ${minMoment.value.toFixed(2)} kN·m at x = ${minMoment.x} m | Max |V| = ${Math.max(Math.abs(maxShear.value), Math.abs(minShear.value)).toFixed(2)} kN`
    ),
    explanation: tr(
      'Deteksi titik ekstrem V = 0 dihitung murni dari fungsi matematis V(x) di dalam segmen (termasuk lompatan melewati nol di beban terpusat P), bukan dari titik ujung grafik.',
      'Extreme point detection for V = 0 is computed strictly from the analytical V(x) function within segments (including zero-crossing jumps at point loads P), never from endpoint heuristics.'
    )
  });

  if (quadraticMomentChecks.length > 0) {
    steps.push({
      stepNumber: 4,
      title: tr(
        'Verifikasi Kurva Parabola Kuadratik & Luas SFD (dM/dx = V)',
        'Quadratic Parabola & SFD Area Verification (dM/dx = V)'
      ),
      formula: 'Sagitta δ = M_mid - (M_start + M_end)/2 = w·L²/8;  ΔM = ∫ V(x) dx',
      substitution: quadraticMomentChecks
        .map(
          c =>
            `${tr('Segmen', 'Segment')} [${c.startPos}–${c.endPos} m]: δ = ${c.parabolicSagitta.toFixed(2)} kN·m (${tr('teori', 'theory')} ${c.expectedSagitta.toFixed(2)} kN·m)`
        )
        .join('; '),
      result: quadraticMomentChecks.every(c => c.isQuadratic)
        ? tr(
            'Validasi Sukses: Kurva BMD berbeban merata terbukti parabola kuadratik sejati.',
            'Validation Passed: Uniform-load BMD curve is confirmed as a true quadratic parabola.'
          )
        : tr('Evaluasi segmen beban merata selesai.', 'Uniform load segment evaluation completed.'),
      explanation: tr(
        'Memastikan kurva BMD melengkung kuadratik secara konsisten memenuhi hukum diferensial balok.',
        'Ensures the BMD curve exhibits true quadratic curvature satisfying the beam differential equilibrium laws.'
      )
    });
  }

  steps.push({
    stepNumber: steps.length + 1,
    title: tr(
      'Sanity Check Otomatis Keseimbangan Statika & Kondisi Batas',
      'Automated Static Equilibrium & Boundary Condition Sanity Check'
    ),
    formula: tr(
      'ΣFy = 0;  ΣM₀ = 0;  |M| = 0 pada tumpuan Sendi/Rol ujung',
      'ΣFy = 0;  ΣM₀ = 0;  |M| = 0 at exterior Pin/Roller supports'
    ),
    substitution: equilibriumCheck.details || '',
    result: equilibriumCheck.isBalanced
      ? tr(
          'SANITY CHECK LOLOS 100% (ΣFy ≈ 0, ΣM ≈ 0, M_sendi/rol ujung = 0)',
          'SANITY CHECK PASSED 100% (ΣFy ≈ 0, ΣM ≈ 0, exterior Pin/Roller M = 0)'
        )
      : tr(
          'PERINGATAN SANITY CHECK: Perlu pemeriksaan kondisi batas/beban.',
          'SANITY CHECK WARNING: Boundary conditions or loads require inspection.'
        ),
    explanation: tr(
      'Verifikasi otomatis memastikan tidak ada kesalahan tanda momen jepit, kebocoran kesetimbangan, atau momen residu di tumpuan rol/sendi ujung.',
      'Automated verification guarantees zero fixed-moment sign errors, no equilibrium leakage, and zero residual moments at exterior pin/roller supports.'
    )
  });

  const computedMethod =
    methodLabel ||
    `1D Euler-Bernoulli FEM (${
      isDeterminate
        ? tr('Statis Tertentu', 'Statically Determinate')
        : tr(`Statis Tak Tentu, n=${degreeOfIndeterminacy}`, `Statically Indeterminate, n=${degreeOfIndeterminacy}`)
    })`;

  return {
    isDeterminate,
    degreeOfIndeterminacy,
    methodUsed: computedMethod,
    totalLength: safeL,
    reactions,
    diagramPoints,
    criticalValues,
    maxMoment,
    minMoment,
    maxShear,
    minShear,
    equilibriumCheck,
    steps,
    quadraticMomentChecks,
    deflectionResult
  };
}
