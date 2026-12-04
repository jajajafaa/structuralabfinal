import {
  ConcreteSectionType,
  FlexureAnalysisInput,
  FlexureAnalysisOutput,
  ShearDesignInput,
  ShearDesignOutput,
  STANDARD_REBARS
} from '../types/concrete';
import { analyzeConcreteFlexure, designConcreteShear } from './concreteEngine';

export type RecommendationCategory = 'reinforcement' | 'depth' | 'width_material';

export interface RecommendationPatch {
  sectionType?: ConcreteSectionType;
  b?: number;
  h?: number;
  bw?: number;
  fc?: number;
  fy?: number;
  tensionCount?: number;
  tensionDia?: number;
  layers?: number;
  compCount?: number;
  compDia?: number;
  dPrime?: number;
}

export interface ConcreteRecommendation {
  id: string;
  category: RecommendationCategory;
  badge: string;
  title: string;
  description: string;
  impactSummary: string;
  sniNote: string;
  isCompliantCandidate: boolean;
  patch: RecommendationPatch;
}

export interface RecommendationUnitFormatters {
  unitSystem: 'si' | 'imperial';
  convertDim: (mm: number) => number;
  convertArea: (mm2: number) => number;
  convertForce: (kN: number) => number;
  convertMoment: (kNm: number) => number;
  convertStress: (MPa: number) => number;
  symbols: {
    dim: string;
    area: string;
    force: string;
    moment: string;
    stress: string;
  };
}

const DEFAULT_FORMATTERS: RecommendationUnitFormatters = {
  unitSystem: 'si',
  convertDim: v => v,
  convertArea: v => v,
  convertForce: v => v,
  convertMoment: v => v,
  convertStress: v => v,
  symbols: {
    dim: 'mm',
    area: 'mm²',
    force: 'kN',
    moment: 'kN·m',
    stress: 'MPa'
  }
};

function fmt(val: number, decimals = 1): string {
  if (!Number.isFinite(val)) return '0';
  return Number(val.toFixed(decimals)).toString();
}

function estimateRequiredLayers(
  barCount: number,
  barDia: number,
  webWidth: number,
  cover: number,
  stirrupDia: number,
  currentLayers: number
): number {
  const minClearSpacing = Math.max(barDia, 25);
  const bMinOneLayer = barCount * barDia + Math.max(0, barCount - 1) * minClearSpacing + 2 * stirrupDia + 2 * cover;
  if (bMinOneLayer > webWidth) return 2;
  return currentLayers === 2 ? 2 : 1;
}

function isFlexureCompliant(res: FlexureAnalysisOutput): boolean {
  return res.isAdequate && res.rho >= res.rhoMin && res.eps_t >= 0.004;
}

function describeSniFlexureCompliance(res: FlexureAnalysisOutput, lang: 'id' | 'en' = 'id'): string {
  const tr = (idText: string, enText: string) => (lang === 'en' ? enText : idText);
  const rhoOk = res.rho >= res.rhoMin && res.rho <= res.rhoMaxTransition;
  const epsOk = res.eps_t >= 0.005;
  const epsTransition = res.eps_t >= 0.004 && res.eps_t < 0.005;

  if (rhoOk && epsOk) {
    return tr(
      `ρ = ${res.rho.toFixed(4)} dalam batas SNI (ρ_min=${res.rhoMin.toFixed(4)} – ρ_maks=${res.rhoMaxTension.toFixed(4)}), terkendali tarik (ε_t=${res.eps_t.toFixed(4)} ≥ 0.005, φ=0.90).`,
      `ρ = ${res.rho.toFixed(4)} within SNI limits (ρ_min=${res.rhoMin.toFixed(4)} – ρ_max=${res.rhoMaxTension.toFixed(4)}), tension-controlled (ε_t=${res.eps_t.toFixed(4)} ≥ 0.005, φ=0.90).`
    );
  }
  if (res.rho >= res.rhoMin && epsTransition) {
    return tr(
      `ρ = ${res.rho.toFixed(4)} memenuhi batas transisi (ε_t=${res.eps_t.toFixed(4)} ≥ 0.004, φ=${res.phi.toFixed(2)}), namun di bawah ε_t=0.005.`,
      `ρ = ${res.rho.toFixed(4)} meets the transition limit (ε_t=${res.eps_t.toFixed(4)} ≥ 0.004, φ=${res.phi.toFixed(2)}), though below ε_t=0.005.`
    );
  }
  if (res.rho < res.rhoMin) {
    return tr(
      `Perhatian: ρ = ${res.rho.toFixed(4)} masih di bawah ρ_min (${res.rhoMin.toFixed(4)}) menurut SNI Pasal 10.5.1.`,
      `Note: ρ = ${res.rho.toFixed(4)} is still below ρ_min (${res.rhoMin.toFixed(4)}) per SNI Clause 10.5.1.`
    );
  }
  return tr(
    `Perhatian: ε_t = ${res.eps_t.toFixed(4)} < 0.004 (melewati batas daktilitas SNI Pasal 10.3.5); pertimbangkan perbesar dimensi h/b atau tulangan tekan.`,
    `Note: ε_t = ${res.eps_t.toFixed(4)} < 0.004 (exceeds SNI Clause 10.3.5 ductility limit); consider increasing section dimensions h/b or adding compression steel.`
  );
}

export interface GenerateFlexureRecommendationsParams {
  sectionType: ConcreteSectionType;
  b: number;
  h: number;
  bw: number;
  hf: number;
  spanL: number;
  clearWebDist: number;
  cover: number;
  fc: number;
  fy: number;
  fyt: number;
  tensionCount: number;
  tensionDia: number;
  layers: number;
  compCount: number;
  compDia: number;
  dPrime: number;
  stirrupDia: number;
  MuApplied: number;
  currentResult: FlexureAnalysisOutput;
  units?: RecommendationUnitFormatters;
  lang?: 'id' | 'en';
}

export function generateFlexureRecommendations(
  params: GenerateFlexureRecommendationsParams
): ConcreteRecommendation[] {
  const {
    sectionType,
    b,
    h,
    bw,
    hf,
    spanL,
    clearWebDist,
    cover,
    fc,
    fy,
    fyt,
    tensionCount,
    tensionDia,
    layers,
    compCount,
    compDia,
    dPrime,
    stirrupDia,
    MuApplied,
    currentResult,
    units = DEFAULT_FORMATTERS,
    lang = 'id'
  } = params;

  const tr = (idText: string, enText: string) => (lang === 'en' ? enText : idText);

  if (isFlexureCompliant(currentResult)) {
    return [];
  }

  const recommendations: ConcreteRecommendation[] = [];
  const webWidth = sectionType === 't_beam' || sectionType === 'l_beam' ? bw : b;
  const dimDec = units.unitSystem === 'si' ? 0 : 1;
  const areaDec = units.unitSystem === 'si' ? 0 : 2;
  const momDec = 2;
  const stressDec = units.unitSystem === 'si' ? 0 : 2;

  const tryFlexure = (override: RecommendationPatch): FlexureAnalysisOutput | null => {
    const nextType = override.sectionType ?? sectionType;
    const nextB = override.b ?? b;
    const nextH = override.h ?? h;
    const nextBw = override.bw ?? (nextType === 't_beam' || nextType === 'l_beam' ? bw : nextB);
    const nextFc = override.fc ?? fc;
    const nextFy = override.fy ?? fy;
    const nextCount = override.tensionCount ?? tensionCount;
    const nextDia = override.tensionDia ?? tensionDia;
    const nextLayers = override.layers ?? layers;
    const nextCompCount = override.compCount ?? compCount;
    const nextCompDia = override.compDia ?? compDia;
    const nextDPrime = override.dPrime ?? dPrime;

    const input: FlexureAnalysisInput = {
      geometry: {
        sectionType: nextType,
        b: nextB,
        h: nextH,
        cover,
        bw: nextType === 't_beam' || nextType === 'l_beam' ? nextBw : nextB,
        hf: nextType === 't_beam' || nextType === 'l_beam' ? hf : 0,
        spanLength: spanL,
        clearWebDistance: clearWebDist,
        isInteriorBeam: nextType === 't_beam'
      },
      material: {
        fc: nextFc,
        fy: nextFy,
        fyt,
        lambda: 1.0,
        Es: 200000
      },
      tensionBars: {
        count: nextCount,
        diameter: nextDia,
        layers: nextLayers
      },
      compressionBars:
        nextType === 'rectangular_double'
          ? {
              count: nextCompCount,
              diameter: nextCompDia,
              dPrime: nextDPrime
            }
          : undefined,
      stirrupDiameter: stirrupDia,
      Mu_applied: MuApplied
    };

    try {
      return analyzeConcreteFlexure(input);
    } catch {
      return null;
    }
  };

  // -------------------------------------------------------------------------
  // 1. REINFORCEMENT ADJUSTMENT
  // -------------------------------------------------------------------------
  interface RebarCandidate {
    count: number;
    dia: number;
    layers: number;
    sectionTypeOverride?: ConcreteSectionType;
    compCountOverride?: number;
    compDiaOverride?: number;
    dPrimeOverride?: number;
    res: FlexureAnalysisOutput;
    score: number;
  }

  const rebarCandidates: RebarCandidate[] = [];
  const allowedDias = STANDARD_REBARS.filter(r => r.diameter >= 12).map(r => r.diameter);

  if (currentResult.eps_t < 0.004 && currentResult.phiMn >= MuApplied) {
    // Over-reinforced / low strain while moment capacity already sufficient:
    // Try reducing steel first, or adding compression steel if rectangular_single
    for (let nextCount = Math.max(2, tensionCount - 2); nextCount <= tensionCount; nextCount++) {
      for (const nextDia of allowedDias.filter(d => d <= tensionDia)) {
        if (nextCount === tensionCount && nextDia === tensionDia) continue;
        const nextLayers = estimateRequiredLayers(nextCount, nextDia, webWidth, cover, stirrupDia, layers);
        const res = tryFlexure({ tensionCount: nextCount, tensionDia: nextDia, layers: nextLayers });
        if (!res) continue;
        const compliant = isFlexureCompliant(res);
        const score = (compliant ? 10000 : 0) + (res.eps_t >= 0.005 ? 500 : 0) - Math.abs(res.As - currentResult.As);
        rebarCandidates.push({ count: nextCount, dia: nextDia, layers: nextLayers, res, score });
      }
    }
  } else {
    // Standard shortfall (phiMn < Mu) or rho < rhoMin: test +count and/or next diameters
    const maxCount = Math.min(12, tensionCount + 4);
    const diaChoices = allowedDias.filter(d => d >= tensionDia).slice(0, 4);

    for (let nextCount = tensionCount; nextCount <= maxCount; nextCount++) {
      for (const nextDia of diaChoices) {
        if (nextCount === tensionCount && nextDia === tensionDia) continue;
        const nextLayers = estimateRequiredLayers(nextCount, nextDia, webWidth, cover, stirrupDia, layers);
        const res = tryFlexure({ tensionCount: nextCount, tensionDia: nextDia, layers: nextLayers });
        if (!res) continue;
        const compliant = isFlexureCompliant(res);
        const extraSteelPenalty = Math.max(0, res.As - currentResult.As) / 100;
        const score =
          (compliant ? 10000 : 0) +
          (res.eps_t >= 0.005 ? 500 : res.eps_t >= 0.004 ? 100 : -500) +
          (res.phiMn >= MuApplied ? 300 : res.phiMn - MuApplied) -
          extraSteelPenalty -
          (nextDia !== tensionDia ? 2 : 0);
        rebarCandidates.push({ count: nextCount, dia: nextDia, layers: nextLayers, res, score });
      }
    }

    // If single rectangular section still struggles with ductility when adding bars, try doubly reinforced
    if (sectionType === 'rectangular_single') {
      for (const compOption of [
        { count: 2, dia: 19 },
        { count: 3, dia: 22 }
      ]) {
        const safeDPrime = Math.min(dPrime || 65, cover + stirrupDia + compOption.dia / 2);
        for (const nextDia of diaChoices.slice(0, 3)) {
          for (let nextCount = tensionCount; nextCount <= Math.min(10, tensionCount + 4); nextCount++) {
            const nextLayers = estimateRequiredLayers(nextCount, nextDia, webWidth, cover, stirrupDia, layers);
            const res = tryFlexure({
              sectionType: 'rectangular_double',
              tensionCount: nextCount,
              tensionDia: nextDia,
              layers: nextLayers,
              compCount: compOption.count,
              compDia: compOption.dia,
              dPrime: safeDPrime
            });
            if (!res || !isFlexureCompliant(res)) continue;
            const score =
              8500 +
              (res.eps_t >= 0.005 ? 400 : 0) -
              (res.As + res.AsPrime - currentResult.As) / 100 -
              (nextDia !== tensionDia ? 2 : 0);
            rebarCandidates.push({
              count: nextCount,
              dia: nextDia,
              layers: nextLayers,
              sectionTypeOverride: 'rectangular_double',
              compCountOverride: compOption.count,
              compDiaOverride: compOption.dia,
              dPrimeOverride: safeDPrime,
              res,
              score
            });
          }
        }
      }
    }
  }

  rebarCandidates.sort((a, bCand) => bCand.score - a.score);
  const bestRebar = rebarCandidates[0];

  if (bestRebar) {
    const r = bestRebar.res;
    const compliant = isFlexureCompliant(r);
    const deltaPhiMn = r.phiMn - currentResult.phiMn;
    const isDoublyUpgrade = bestRebar.sectionTypeOverride === 'rectangular_double';
    const configLabel = isDoublyUpgrade
      ? `${bestRebar.count}D${bestRebar.dia} + ${tr('tekan', 'comp.')} ${bestRebar.compCountOverride}D${bestRebar.compDiaOverride}`
      : `${bestRebar.count}D${bestRebar.dia}${bestRebar.layers === 2 ? tr(' (2 lapis)', ' (2 layers)') : ''}`;

    recommendations.push({
      id: 'rec-reinforcement',
      category: 'reinforcement',
      badge: compliant ? tr('Opsi Tulangan', 'Rebar Option') : tr('Estimasi Tulangan', 'Rebar Estimate'),
      title: isDoublyUpgrade
        ? tr(`Tambah Tulangan Tarik & Tekan: ${configLabel}`, `Add Tension & Compression Rebar: ${configLabel}`)
        : tr(`Sesuaikan Tulangan Tarik ke ${configLabel}`, `Adjust Tension Rebar to ${configLabel}`),
      description: tr(
        `Ubah dari ${tensionCount}D${tensionDia} (As = ${fmt(units.convertArea(currentResult.As), areaDec)} ${units.symbols.area}) menjadi ${configLabel} (As = ${fmt(units.convertArea(r.As), areaDec)} ${units.symbols.area}).`,
        `Change from ${tensionCount}D${tensionDia} (As = ${fmt(units.convertArea(currentResult.As), areaDec)} ${units.symbols.area}) to ${configLabel} (As = ${fmt(units.convertArea(r.As), areaDec)} ${units.symbols.area}).`
      ),
      impactSummary: `Est. φMn = ${fmt(units.convertMoment(r.phiMn), momDec)} ${units.symbols.moment} (${deltaPhiMn >= 0 ? '+' : ''}${fmt(units.convertMoment(deltaPhiMn), momDec)} ${units.symbols.moment})`,
      sniNote: describeSniFlexureCompliance(r, lang),
      isCompliantCandidate: compliant,
      patch: {
        ...(isDoublyUpgrade
          ? {
              sectionType: 'rectangular_double',
              compCount: bestRebar.compCountOverride,
              compDia: bestRebar.compDiaOverride,
              dPrime: bestRebar.dPrimeOverride
            }
          : {}),
        tensionCount: bestRebar.count,
        tensionDia: bestRebar.dia,
        layers: bestRebar.layers
      }
    });
  }

  // -------------------------------------------------------------------------
  // 2. SECTION DEPTH ADJUSTMENT (+50 mm steps)
  // -------------------------------------------------------------------------
  let chosenDepth: { newH: number; res: FlexureAnalysisOutput } | null = null;
  let bestFallbackDepth: { newH: number; res: FlexureAnalysisOutput } | null = null;

  for (const dh of [50, 100, 150, 200, 250, 300, 350, 400, 450, 500]) {
    const newH = h + dh;
    const res = tryFlexure({ h: newH });
    if (!res) continue;
    bestFallbackDepth = { newH, res };
    if (isFlexureCompliant(res)) {
      chosenDepth = { newH, res };
      break;
    }
  }

  const depthTarget = chosenDepth || bestFallbackDepth;
  if (depthTarget) {
    const r = depthTarget.res;
    const compliant = isFlexureCompliant(r);
    const zOld = currentResult.d - currentResult.a / 2.0;
    const zNew = r.d - r.a / 2.0;
    const deltaPhiMn = r.phiMn - currentResult.phiMn;

    recommendations.push({
      id: 'rec-depth',
      category: 'depth',
      badge: tr('Opsi Tinggi Balok', 'Beam Depth Option'),
      title: tr(
        `Perbesar Tinggi Penampang h → ${fmt(units.convertDim(depthTarget.newH), dimDec)} ${units.symbols.dim}`,
        `Increase Section Depth h → ${fmt(units.convertDim(depthTarget.newH), dimDec)} ${units.symbols.dim}`
      ),
      description: tr(
        `Naikkan tinggi h sebesar +${fmt(units.convertDim(depthTarget.newH - h), dimDec)} ${units.symbols.dim} sehingga lengan momen internal z meningkat dari ${fmt(units.convertDim(zOld), 1)} ke ${fmt(units.convertDim(zNew), 1)} ${units.symbols.dim}.`,
        `Increase depth h by +${fmt(units.convertDim(depthTarget.newH - h), dimDec)} ${units.symbols.dim} so internal moment lever arm z grows from ${fmt(units.convertDim(zOld), 1)} to ${fmt(units.convertDim(zNew), 1)} ${units.symbols.dim}.`
      ),
      impactSummary: `Est. φMn = ${fmt(units.convertMoment(r.phiMn), momDec)} ${units.symbols.moment} (${deltaPhiMn >= 0 ? '+' : ''}${fmt(units.convertMoment(deltaPhiMn), momDec)} ${units.symbols.moment})`,
      sniNote: describeSniFlexureCompliance(r, lang),
      isCompliantCandidate: compliant,
      patch: { h: depthTarget.newH }
    });
  }

  // -------------------------------------------------------------------------
  // 3. WIDTH OR MATERIAL OPTION
  // -------------------------------------------------------------------------
  interface WidthMatCandidate {
    label: string;
    desc: string;
    patch: RecommendationPatch;
    res: FlexureAnalysisOutput;
    score: number;
  }

  const widthMatCandidates: WidthMatCandidate[] = [];
  const isFlanged = sectionType === 't_beam' || sectionType === 'l_beam';

  // Width increments (+50, +100 mm)
  for (const db of [50, 100, 150]) {
    if (isFlanged) {
      const nextBw = bw + db;
      const nextB = Math.max(b, nextBw);
      const res = tryFlexure({ bw: nextBw, b: nextB });
      if (!res) continue;
      const compliant = isFlexureCompliant(res);
      widthMatCandidates.push({
        label: tr(
          `Perlebar Badan Balok bw → ${fmt(units.convertDim(nextBw), dimDec)} ${units.symbols.dim}`,
          `Widen Beam Web bw → ${fmt(units.convertDim(nextBw), dimDec)} ${units.symbols.dim}`
        ),
        desc: tr(
          `Lebar badan bw dinaikkan dari ${fmt(units.convertDim(bw), dimDec)} ke ${fmt(units.convertDim(nextBw), dimDec)} ${units.symbols.dim} untuk memperbesar zona tekan & ruang tulangan.`,
          `Increase web width bw from ${fmt(units.convertDim(bw), dimDec)} to ${fmt(units.convertDim(nextBw), dimDec)} ${units.symbols.dim} to expand the compression zone and bar spacing.`
        ),
        patch: { bw: nextBw, b: nextB },
        res,
        score: (compliant ? 10000 : 0) + res.phiMn - db * 0.1
      });
    } else {
      const nextB = b + db;
      const res = tryFlexure({ b: nextB });
      if (!res) continue;
      const compliant = isFlexureCompliant(res);
      widthMatCandidates.push({
        label: tr(
          `Perlebar Penampang b → ${fmt(units.convertDim(nextB), dimDec)} ${units.symbols.dim}`,
          `Widen Section b → ${fmt(units.convertDim(nextB), dimDec)} ${units.symbols.dim}`
        ),
        desc: tr(
          `Lebar balok b dinaikkan dari ${fmt(units.convertDim(b), dimDec)} ke ${fmt(units.convertDim(nextB), dimDec)} ${units.symbols.dim} (mengurangi tinggi blok tekan a menjadi ${fmt(units.convertDim(res.a), 1)} ${units.symbols.dim}).`,
          `Increase beam width b from ${fmt(units.convertDim(b), dimDec)} to ${fmt(units.convertDim(nextB), dimDec)} ${units.symbols.dim} (reducing compression block depth a to ${fmt(units.convertDim(res.a), 1)} ${units.symbols.dim}).`
        ),
        patch: { b: nextB },
        res,
        score: (compliant ? 10000 : 0) + res.phiMn - db * 0.1
      });
    }
  }

  // Concrete grade upgrades (+5, +10, +15 MPa)
  const fcTargets = Array.from(new Set([25, 30, 35, 40, 45, 50].filter(v => v > fc && v <= fc + 20)));
  if (fcTargets.length === 0 && fc < 55) fcTargets.push(Math.min(55, fc + 5));

  for (const nextFc of fcTargets) {
    const res = tryFlexure({ fc: nextFc });
    if (!res) continue;
    const compliant = isFlexureCompliant(res);
    widthMatCandidates.push({
      label: tr(
        `Tingkatkan Mutu Beton f'c → ${fmt(units.convertStress(nextFc), stressDec)} ${units.symbols.stress}`,
        `Upgrade Concrete Grade f'c → ${fmt(units.convertStress(nextFc), stressDec)} ${units.symbols.stress}`
      ),
      desc: tr(
        `Upgrade mutu beton dari ${fmt(units.convertStress(fc), stressDec)} ke ${fmt(units.convertStress(nextFc), stressDec)} ${units.symbols.stress} untuk meningkatkan kapasitas tekan beton & regangan tarik ε_t.`,
        `Upgrade concrete strength from ${fmt(units.convertStress(fc), stressDec)} to ${fmt(units.convertStress(nextFc), stressDec)} ${units.symbols.stress} to increase concrete compression capacity and tensile strain ε_t.`
      ),
      patch: { fc: nextFc },
      res,
      score: (compliant ? 10200 : 0) + res.phiMn - (nextFc - fc) * 0.2
    });
  }

  // Rebar fy upgrade option if fy < 420 MPa and strength is lacking
  if (fy < 420 && currentResult.phiMn < MuApplied) {
    const nextFy = 420;
    const res = tryFlexure({ fy: nextFy });
    if (res) {
      const compliant = isFlexureCompliant(res);
      widthMatCandidates.push({
        label: tr(
          `Tingkatkan Mutu Baja Tulangan fy → ${fmt(units.convertStress(nextFy), stressDec)} ${units.symbols.stress}`,
          `Upgrade Steel Yield Strength fy → ${fmt(units.convertStress(nextFy), stressDec)} ${units.symbols.stress}`
        ),
        desc: tr(
          `Gunakan baja BJTS 420 (fy = ${fmt(units.convertStress(nextFy), stressDec)} ${units.symbols.stress}) dari ${fmt(units.convertStress(fy), stressDec)} ${units.symbols.stress} untuk menaikkan gaya tarik tulangan.`,
          `Use BJTS 420 steel (fy = ${fmt(units.convertStress(nextFy), stressDec)} ${units.symbols.stress}) instead of ${fmt(units.convertStress(fy), stressDec)} ${units.symbols.stress} to boost tensile steel capacity.`
        ),
        patch: { fy: nextFy },
        res,
        score: (compliant ? 10100 : 0) + res.phiMn
      });
    }
  }

  widthMatCandidates.sort((aCand, bCand) => bCand.score - aCand.score);
  const bestWidthMat = widthMatCandidates[0];
  if (bestWidthMat) {
    const r = bestWidthMat.res;
    const compliant = isFlexureCompliant(r);
    const deltaPhiMn = r.phiMn - currentResult.phiMn;

    recommendations.push({
      id: 'rec-width-material',
      category: 'width_material',
      badge: tr('Opsi Lebar / Material', 'Width / Material Option'),
      title: bestWidthMat.label,
      description: bestWidthMat.desc,
      impactSummary: `Est. φMn = ${fmt(units.convertMoment(r.phiMn), momDec)} ${units.symbols.moment} (${deltaPhiMn >= 0 ? '+' : ''}${fmt(units.convertMoment(deltaPhiMn), momDec)} ${units.symbols.moment})`,
      sniNote: describeSniFlexureCompliance(r, lang),
      isCompliantCandidate: compliant,
      patch: bestWidthMat.patch
    });
  }

  return recommendations;
}

export interface GenerateShearRecommendationsParams {
  sectionType: ConcreteSectionType;
  b: number;
  h: number;
  bw: number;
  cover: number;
  fc: number;
  fy: number;
  fyt: number;
  tensionDia: number;
  stirrupDia: number;
  legsCount: number;
  spanL: number;
  VuApplied: number;
  currentResult: ShearDesignOutput;
  units?: RecommendationUnitFormatters;
  lang?: 'id' | 'en';
}

export function generateShearRecommendations(
  params: GenerateShearRecommendationsParams
): ConcreteRecommendation[] {
  const {
    sectionType,
    b,
    h,
    bw,
    cover,
    fc,
    fy,
    fyt,
    tensionDia,
    stirrupDia,
    legsCount,
    spanL,
    VuApplied,
    currentResult,
    units = DEFAULT_FORMATTERS,
    lang = 'id'
  } = params;

  const tr = (idText: string, enText: string) => (lang === 'en' ? enText : idText);

  if (currentResult.isSectionAdequate) {
    return [];
  }

  const recommendations: ConcreteRecommendation[] = [];
  const activeBw = sectionType === 't_beam' || sectionType === 'l_beam' ? bw : b;
  const dimDec = units.unitSystem === 'si' ? 0 : 1;
  const forceDec = 1;
  const stressDec = units.unitSystem === 'si' ? 0 : 2;

  const tryShear = (override: { h?: number; bw?: number; fc?: number }): ShearDesignOutput | null => {
    const nextH = override.h ?? h;
    const nextBw = override.bw ?? activeBw;
    const nextFc = override.fc ?? fc;
    const nextD = nextH - cover - stirrupDia - tensionDia / 2.0;
    if (nextD <= 0) return null;

    const input: ShearDesignInput = {
      Vu: VuApplied,
      bw: nextBw,
      d: nextD,
      h: nextH,
      material: {
        fc: nextFc,
        fy,
        fyt,
        lambda: 1.0,
        Es: 200000
      },
      stirrupDiameter: stirrupDia,
      legsCount,
      beamSpanL: spanL,
      supportWidth: 400
    };

    try {
      return designConcreteShear(input);
    } catch {
      return null;
    }
  };

  // 1. Depth adjustment (+50 mm increments)
  let depthPick: { newH: number; res: ShearDesignOutput } | null = null;
  let depthFallback: { newH: number; res: ShearDesignOutput } | null = null;
  for (const dh of [50, 100, 150, 200, 250, 300, 350, 400]) {
    const newH = h + dh;
    const res = tryShear({ h: newH });
    if (!res) continue;
    depthFallback = { newH, res };
    if (res.isSectionAdequate) {
      depthPick = { newH, res };
      break;
    }
  }
  const depthTarget = depthPick || depthFallback;
  if (depthTarget) {
    const r = depthTarget.res;
    recommendations.push({
      id: 'rec-shear-depth',
      category: 'depth',
      badge: tr('Opsi Tinggi Balok', 'Beam Depth Option'),
      title: tr(
        `Perbesar Tinggi Penampang h → ${fmt(units.convertDim(depthTarget.newH), dimDec)} ${units.symbols.dim}`,
        `Increase Section Depth h → ${fmt(units.convertDim(depthTarget.newH), dimDec)} ${units.symbols.dim}`
      ),
      description: tr(
        `Menambah tinggi balok +${fmt(units.convertDim(depthTarget.newH - h), dimDec)} ${units.symbols.dim} menaikkan φVc menjadi ${fmt(units.convertForce(r.phiVc), forceDec)} ${units.symbols.force} dan batas Vs_maks menjadi ${fmt(units.convertForce(r.Vs_max_limit), forceDec)} ${units.symbols.force}.`,
        `Increasing beam depth by +${fmt(units.convertDim(depthTarget.newH - h), dimDec)} ${units.symbols.dim} raises φVc to ${fmt(units.convertForce(r.phiVc), forceDec)} ${units.symbols.force} and the Vs_max limit to ${fmt(units.convertForce(r.Vs_max_limit), forceDec)} ${units.symbols.force}.`
      ),
      impactSummary: `${tr('Vs perlu', 'Vs req.')} = ${fmt(units.convertForce(r.Vs_required), forceDec)} ${units.symbols.force} vs ${tr('Vs_maks', 'Vs_max')} = ${fmt(units.convertForce(r.Vs_max_limit), forceDec)} ${units.symbols.force}`,
      sniNote: r.isSectionAdequate
        ? tr(
            `Memenuhi SNI Pasal 11.4.7.9 (Vs ≤ Vs_maks) dengan rekomendasi sengkang tumpuan D${stirrupDia}-${r.s_selected_support} mm.`,
            `Complies with SNI Clause 11.4.7.9 (Vs ≤ Vs_max) with recommended support stirrups D${stirrupDia}-${r.s_selected_support} mm.`
          )
        : tr(
            `Meningkatkan batas penampang, namun Vs masih melebihi Vs_maks — kombinasikan dengan pelebaran bw atau mutu f'c.`,
            `Raises the section shear limit, though Vs still exceeds Vs_max — combine with widening bw or upgrading f'c.`
          ),
      isCompliantCandidate: r.isSectionAdequate,
      patch: { h: depthTarget.newH }
    });
  }

  // 2. Web width adjustment (+50 mm increments)
  let widthPick: { newBw: number; res: ShearDesignOutput } | null = null;
  let widthFallback: { newBw: number; res: ShearDesignOutput } | null = null;
  for (const db of [50, 100, 150, 200, 250, 300]) {
    const newBw = activeBw + db;
    const res = tryShear({ bw: newBw });
    if (!res) continue;
    widthFallback = { newBw, res };
    if (res.isSectionAdequate) {
      widthPick = { newBw, res };
      break;
    }
  }
  const widthTarget = widthPick || widthFallback;
  const isFlanged = sectionType === 't_beam' || sectionType === 'l_beam';
  if (widthTarget) {
    const r = widthTarget.res;
    recommendations.push({
      id: 'rec-shear-width',
      category: 'width_material',
      badge: tr('Opsi Lebar Badan', 'Web Width Option'),
      title: tr(
        `Perlebar ${isFlanged ? 'bw' : 'b'} → ${fmt(units.convertDim(widthTarget.newBw), dimDec)} ${units.symbols.dim}`,
        `Widen ${isFlanged ? 'bw' : 'b'} → ${fmt(units.convertDim(widthTarget.newBw), dimDec)} ${units.symbols.dim}`
      ),
      description: tr(
        `Memperlebar badan geser dari ${fmt(units.convertDim(activeBw), dimDec)} ke ${fmt(units.convertDim(widthTarget.newBw), dimDec)} ${units.symbols.dim} untuk mencegah kehancuran tekan diagonal (diagonal strut crushing).`,
        `Widen the shear web from ${fmt(units.convertDim(activeBw), dimDec)} to ${fmt(units.convertDim(widthTarget.newBw), dimDec)} ${units.symbols.dim} to prevent diagonal strut crushing.`
      ),
      impactSummary: `${tr('Vs perlu', 'Vs req.')} = ${fmt(units.convertForce(r.Vs_required), forceDec)} ${units.symbols.force} vs ${tr('Vs_maks', 'Vs_max')} = ${fmt(units.convertForce(r.Vs_max_limit), forceDec)} ${units.symbols.force}`,
      sniNote: r.isSectionAdequate
        ? tr(
            `Memenuhi SNI Pasal 11.4.7.9 dengan sengkang tumpuan D${stirrupDia}-${r.s_selected_support} mm.`,
            `Complies with SNI Clause 11.4.7.9 with support stirrups D${stirrupDia}-${r.s_selected_support} mm.`
          )
        : tr(
            `Memperbesar Vs_maks, namun tetap membutuhkan tambahan tinggi h atau mutu beton f'c lebih tinggi.`,
            `Increases Vs_max, though additional beam depth h or higher concrete grade f'c is still required.`
          ),
      isCompliantCandidate: r.isSectionAdequate,
      patch: isFlanged
        ? { bw: widthTarget.newBw, b: Math.max(b, widthTarget.newBw) }
        : { b: widthTarget.newBw, bw: widthTarget.newBw }
    });
  }

  // 3. Concrete strength f'c upgrade
  const fcTargets = Array.from(new Set([25, 30, 35, 40, 45, 50].filter(v => v > fc && v <= fc + 25)));
  let fcPick: { newFc: number; res: ShearDesignOutput } | null = null;
  let fcFallback: { newFc: number; res: ShearDesignOutput } | null = null;
  for (const nextFc of fcTargets) {
    const res = tryShear({ fc: nextFc });
    if (!res) continue;
    fcFallback = { newFc: nextFc, res };
    if (res.isSectionAdequate) {
      fcPick = { newFc: nextFc, res };
      break;
    }
  }
  const fcTarget = fcPick || fcFallback;
  if (fcTarget) {
    const r = fcTarget.res;
    recommendations.push({
      id: 'rec-shear-fc',
      category: 'width_material',
      badge: tr('Opsi Mutu Beton', 'Concrete Grade Option'),
      title: tr(
        `Tingkatkan Mutu Beton f'c → ${fmt(units.convertStress(fcTarget.newFc), stressDec)} ${units.symbols.stress}`,
        `Upgrade Concrete Grade f'c → ${fmt(units.convertStress(fcTarget.newFc), stressDec)} ${units.symbols.stress}`
      ),
      description: tr(
        `Naikkan mutu beton dari ${fmt(units.convertStress(fc), stressDec)} ke ${fmt(units.convertStress(fcTarget.newFc), stressDec)} ${units.symbols.stress} untuk menaikkan kuat geser beton Vc dan batas Vs_maks.`,
        `Upgrade concrete strength from ${fmt(units.convertStress(fc), stressDec)} to ${fmt(units.convertStress(fcTarget.newFc), stressDec)} ${units.symbols.stress} to boost concrete shear capacity Vc and the Vs_max limit.`
      ),
      impactSummary: `${tr('Vs perlu', 'Vs req.')} = ${fmt(units.convertForce(r.Vs_required), forceDec)} ${units.symbols.force} vs ${tr('Vs_maks', 'Vs_max')} = ${fmt(units.convertForce(r.Vs_max_limit), forceDec)} ${units.symbols.force}`,
      sniNote: r.isSectionAdequate
        ? tr(
            `Memenuhi batas geser maksimum SNI (Vs ≤ Vs_maks) dengan φVc = ${fmt(units.convertForce(r.phiVc), forceDec)} ${units.symbols.force}.`,
            `Meets the SNI maximum shear limit (Vs ≤ Vs_max) with φVc = ${fmt(units.convertForce(r.phiVc), forceDec)} ${units.symbols.force}.`
          )
        : tr(
            `Kenaikan √f'c menaikkan Vs_maks, namun untuk beban geser sebesar ini disarankan juga memperbesar dimensi penampang.`,
            `Increasing √f'c raises Vs_max, though for shear demands this high it is also advisable to enlarge the section dimensions.`
          ),
      isCompliantCandidate: r.isSectionAdequate,
      patch: { fc: fcTarget.newFc }
    });
  }

  // Combined fallback if no single-parameter adjustment meets Vs_required <= Vs_max_limit
  if (!recommendations.some(r => r.isCompliantCandidate)) {
    const comboFcSteps = Array.from(new Set([fc, Math.max(fc, 30), Math.max(fc, 35), Math.max(fc, 40)]));
    let comboPick: { newBw: number; newH: number; newFc: number; res: ShearDesignOutput } | null = null;
    for (const nextFc of comboFcSteps) {
      for (const step of [50, 100, 150, 200, 250, 300]) {
        const nextBw = activeBw + step;
        const nextH = h + step;
        const res = tryShear({ bw: nextBw, h: nextH, fc: nextFc });
        if (res && res.isSectionAdequate) {
          comboPick = { newBw: nextBw, newH: nextH, newFc: nextFc, res };
          break;
        }
      }
      if (comboPick) break;
    }

    if (comboPick) {
      const r = comboPick.res;
      recommendations.unshift({
        id: 'rec-shear-combined',
        category: 'width_material',
        badge: tr('Opsi Kombinasi', 'Combined Option'),
        title: tr(
          `Perbesar ${isFlanged ? 'bw' : 'b'}×h → ${fmt(units.convertDim(comboPick.newBw), dimDec)}×${fmt(units.convertDim(comboPick.newH), dimDec)} ${units.symbols.dim}${comboPick.newFc !== fc ? ` + f'c ${fmt(units.convertStress(comboPick.newFc), stressDec)} ${units.symbols.stress}` : ''}`,
          `Enlarge ${isFlanged ? 'bw' : 'b'}×h → ${fmt(units.convertDim(comboPick.newBw), dimDec)}×${fmt(units.convertDim(comboPick.newH), dimDec)} ${units.symbols.dim}${comboPick.newFc !== fc ? ` + f'c ${fmt(units.convertStress(comboPick.newFc), stressDec)} ${units.symbols.stress}` : ''}`
        ),
        description: tr(
          `Kombinasi penambahan dimensi & mutu beton agar penampang aman terhadap batas tekan diagonal SNI untuk gaya geser tinggi.`,
          `Combined enlargement of section dimensions & concrete strength so the section satisfies the SNI diagonal crushing limit under high shear.`
        ),
        impactSummary: `${tr('Vs perlu', 'Vs req.')} = ${fmt(units.convertForce(r.Vs_required), forceDec)} ${units.symbols.force} vs ${tr('Vs_maks', 'Vs_max')} = ${fmt(units.convertForce(r.Vs_max_limit), forceDec)} ${units.symbols.force}`,
        sniNote: tr(
          `Memenuhi SNI Pasal 11.4.7.9 (Vs ≤ Vs_maks) dengan sengkang tumpuan D${stirrupDia}-${r.s_selected_support} mm.`,
          `Complies with SNI Clause 11.4.7.9 (Vs ≤ Vs_max) with support stirrups D${stirrupDia}-${r.s_selected_support} mm.`
        ),
        isCompliantCandidate: true,
        patch: {
          ...(isFlanged
            ? { bw: comboPick.newBw, b: Math.max(b, comboPick.newBw) }
            : { b: comboPick.newBw, bw: comboPick.newBw }),
          h: comboPick.newH,
          ...(comboPick.newFc !== fc ? { fc: comboPick.newFc } : {})
        }
      });
    }
  }

  return recommendations;
}
