import React from 'react';
import { CheckCircle2 } from 'lucide-react';
import {
  ConcreteSectionType,
  FlexureAnalysisOutput,
  FlexureDesignOutput,
  ShearDesignOutput
} from '../types/concrete';
import { useLanguage } from '../context/LanguageContext';

export interface SheetUnitFormatters {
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

interface VerificationRow {
  parameter: React.ReactNode;
  computed: React.ReactNode;
  limit: React.ReactNode;
  passed: boolean;
}

interface CalculationStepItem {
  number: string;
  title: string;
  clause: string;
  formula: React.ReactNode;
  substitution: React.ReactNode;
  note?: React.ReactNode;
  result: React.ReactNode;
  check?: {
    passed: boolean;
    label?: string;
  };
}

const Sqrt: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="inline-flex items-baseline whitespace-nowrap">
    <span aria-hidden="true" className="mr-[1px]">√</span>
    <span className="border-t border-current/75 px-[2px] leading-[1.15]">{children}</span>
  </span>
);

const StatusPill: React.FC<{ passed: boolean; label?: string }> = ({ passed, label }) => {
  const { tr } = useLanguage();
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold tracking-wide uppercase whitespace-nowrap shrink-0 border ${
        passed
          ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/90 dark:border-emerald-500/30'
          : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200/90 dark:border-rose-500/30'
      }`}
    >
      {label ?? (passed ? tr('MEMENUHI', 'COMPLIANT') : tr('TIDAK MEMENUHI', 'NON-COMPLIANT'))}
    </span>
  );
};

const UnitSpan: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="text-[0.86em] font-normal text-slate-500 dark:text-slate-400 ml-0.5">{children}</span>
);

const fmt2 = (val: number): string => {
  if (!Number.isFinite(val)) return '0.00';
  return val.toFixed(2);
};

const fmt4 = (val: number): string => {
  if (!Number.isFinite(val)) return '0.0000';
  return val.toFixed(4);
};

const fmtFactor = (val: number): string => {
  if (!Number.isFinite(val)) return '0.00';
  const rounded2 = Number(val.toFixed(2));
  if (Math.abs(val - rounded2) < 1e-4) return val.toFixed(2);
  return val.toFixed(4);
};

const VerificationTable: React.FC<{ rows: VerificationRow[] }> = ({ rows }) => {
  const { tr } = useLanguage();
  return (
    <div className="rounded-xl border border-slate-200/90 dark:border-slate-700/80 overflow-hidden bg-white dark:bg-slate-900/70">
      <div className="px-4 py-2.5 bg-slate-50/90 dark:bg-slate-800/70 border-b border-slate-200/80 dark:border-slate-700/70 flex items-center justify-between gap-2">
        <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
          {tr('Ringkasan Verifikasi Kepatuhan SNI 2847:2013', 'SNI 2847:2013 Compliance Verification Summary')}
        </h4>
        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
          {rows.filter(r => r.passed).length} {tr('dari', 'of')} {rows.length} {tr('tinjauan terpenuhi', 'checks compliant')}
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200/80 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50/40 dark:bg-slate-800/30">
              <th className="py-2.5 px-4 font-semibold whitespace-nowrap">{tr('Parameter Tinjauan', 'Check Parameter')}</th>
              <th className="py-2.5 px-4 font-semibold text-right whitespace-nowrap">{tr('Nilai Hitung', 'Computed')}</th>
              <th className="py-2.5 px-4 font-semibold whitespace-nowrap">{tr('Syarat Batas SNI', 'SNI Code Limit')}</th>
              <th className="py-2.5 px-4 font-semibold text-right whitespace-nowrap">{tr('Status', 'Status')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/90">
            {rows.map((row, idx) => (
              <tr key={idx} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors">
                <td className="py-2.5 px-4 font-medium text-slate-800 dark:text-slate-200">
                  {row.parameter}
                </td>
                <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                  {row.computed}
                </td>
                <td className="py-2.5 px-4 font-mono text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                  {row.limit}
                </td>
                <td className="py-2.5 px-4 text-right">
                  <StatusPill passed={row.passed} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const CalculationStepCard: React.FC<{ step: CalculationStepItem }> = ({ step }) => {
  const { tr } = useLanguage();
  return (
    <article className="bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 rounded-xl p-4 space-y-3">
      {/* Header Row */}
      <header className="flex flex-wrap items-baseline justify-between gap-2 pb-2 border-b border-slate-200/70 dark:border-slate-700/60">
        <h5 className="text-xs sm:text-[13px] font-semibold text-slate-900 dark:text-slate-100 leading-snug">
          <span className="font-mono text-sky-700 dark:text-sky-400 mr-2 tabular-nums">{step.number}</span>
          {step.title}
        </h5>
        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
          {step.clause}
        </span>
      </header>

      {/* Formula, Substitution & Secondary Note Block */}
      <div className="flex flex-col gap-1.5 font-mono leading-relaxed">
        <div className="flex flex-col gap-1 text-[12.5px] sm:text-[13px] font-medium text-slate-800 dark:text-slate-100 overflow-x-auto">
          {step.formula}
        </div>
        <div className="flex flex-col gap-1 text-sm text-slate-600 dark:text-slate-400 tabular-nums overflow-x-auto">
          {step.substitution}
        </div>
        {step.note && (
          <div className="flex flex-col gap-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums pt-0.5">
            {step.note}
          </div>
        )}
      </div>

      {/* Highlighted Result Footer */}
      <footer className="pt-2.5 border-t border-slate-200/70 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {tr('Hasil Perhitungan', 'Calculation Result')}
        </span>
        <div className="flex flex-wrap items-center justify-end gap-2.5 ml-auto text-right">
          <div className="font-mono text-xs sm:text-[13px] text-slate-900 dark:text-white font-semibold tabular-nums">
            {step.result}
          </div>
          {step.check && <StatusPill passed={step.check.passed} label={step.check.label} />}
        </div>
      </footer>
    </article>
  );
};

// -----------------------------------------------------------------------------
// TAB 1: ANALISIS LENTUR
// -----------------------------------------------------------------------------
interface FlexureAnalysisSheetProps {
  result: FlexureAnalysisOutput;
  sectionType: ConcreteSectionType;
  b: number;
  h: number;
  bw: number;
  hf: number;
  cover: number;
  fc: number;
  fy: number;
  tensionCount: number;
  tensionDia: number;
  layers: number;
  compCount: number;
  compDia: number;
  stirrupDia: number;
  MuApplied: number;
  units: SheetUnitFormatters;
}

export const FlexureAnalysisSheet: React.FC<FlexureAnalysisSheetProps> = ({
  result,
  sectionType,
  b,
  h,
  bw,
  hf,
  cover,
  fc,
  fy,
  tensionCount,
  tensionDia,
  layers,
  compCount,
  compDia,
  stirrupDia,
  MuApplied,
  units
}) => {
  const { tr } = useLanguage();
  const { symbols, convertDim, convertArea, convertMoment, convertStress } = units;
  const isTBeam = sectionType === 't_beam' || sectionType === 'l_beam';
  const hasCompressionSteel = sectionType === 'rectangular_double' && result.AsPrime > 0;
  const activeBw = isTBeam ? bw : b;
  const activeBe = result.effectiveFlangeWidth ?? b;
  const d_t = h - cover - stirrupDia - tensionDia / 2.0;

  const verificationRows: VerificationRow[] = [
    {
      parameter: (
        <span>
          {tr('Kapasitas Momen Rencana', 'Design Moment Capacity')} (ϕM<sub>n</sub>)
        </span>
      ),
      computed: (
        <>
          {fmt2(convertMoment(result.phiMn))}
          <UnitSpan>{symbols.moment}</UnitSpan>
        </>
      ),
      limit: (
        <span>
          ≥ M<sub>u</sub> = {fmt2(convertMoment(MuApplied))} {symbols.moment}
        </span>
      ),
      passed: result.isAdequate
    },
    {
      parameter: (
        <span>
          {tr('Luas Tulangan Tarik Minimum', 'Minimum Tension Steel Area')} (A<sub>s</sub>)
        </span>
      ),
      computed: (
        <>
          {fmt2(convertArea(result.As))}
          <UnitSpan>{symbols.area}</UnitSpan>
        </>
      ),
      limit: (
        <span>
          ≥ A<sub>s,min</sub> = {fmt2(convertArea(result.AsMin))} {symbols.area}
        </span>
      ),
      passed: result.As >= result.AsMin
    },
    {
      parameter: (
        <span>
          {tr('Rasio Tulangan Terpasang', 'Provided Steel Ratio')} (ρ)
        </span>
      ),
      computed: fmt4(result.rho),
      limit: (
        <span>
          ≥ ρ<sub>min</sub> = {fmt4(result.rhoMin)}
        </span>
      ),
      passed: result.rho >= result.rhoMin
    },
    {
      parameter: (
        <span>
          {tr('Regangan Tarik Baja Terluar', 'Extreme Tension Steel Strain')} (ε<sub>t</sub>)
        </span>
      ),
      computed: fmt4(result.eps_t),
      limit: <span>≥ 0.0040 ({tr('Target', 'Target')} ≥ 0.0050)</span>,
      passed: result.eps_t >= 0.004
    }
  ];

  const steps: CalculationStepItem[] = [];

  // Step 01: Geometri Efektif & Luas Tulangan
  steps.push({
    number: '01.',
    title: tr('Parameter Geometri Efektif dan Luas Tulangan Terpasang', 'Effective Geometry Parameters and Provided Steel Area'),
    clause: isTBeam
      ? tr('SNI 2847:2013 Ps. 8.12 & 10.2', 'SNI 2847:2013 Cl. 8.12 & 10.2')
      : tr('SNI 2847:2013 Ps. 7.7 & 10.2', 'SNI 2847:2013 Cl. 7.7 & 10.2'),
    formula: (
      <>
        <div>
          A<sub>s</sub> = n × (0.25 × π × d<sub>b</sub><sup>2</sup>)
        </div>
        <div>
          d = h − c<sub>c</sub> − d<sub>s</sub> − {layers === 1 ? '0.5 × d' : 'd'}<sub>b</sub>{layers > 1 ? ' − 0.5 × sᵥ' : ''}
        </div>
        {hasCompressionSteel && (
          <div>
            A′<sub>s</sub> = n′ × (0.25 × π × d′<sub>b</sub><sup>2</sup>)
          </div>
        )}
      </>
    ),
    substitution: (
      <>
        <div>
          A<sub>s</sub> = {tensionCount} × (0.25 × π × {fmt2(convertDim(tensionDia))}<sup>2</sup>)
        </div>
        <div>
          d = {fmt2(convertDim(h))} − {fmt2(convertDim(cover))} − {fmt2(convertDim(stirrupDia))} −{' '}
          {layers === 1 ? `0.5 × ${fmt2(convertDim(tensionDia))}` : `${fmt2(convertDim(tensionDia))} − 12.50`}
        </div>
        {hasCompressionSteel && (
          <div>
            A′<sub>s</sub> = {compCount} × (0.25 × π × {fmt2(convertDim(compDia))}<sup>2</sup>)
          </div>
        )}
      </>
    ),
    note: isTBeam ? (
      <span>
        {tr('Lebar sayap efektif', 'Effective flange width')} b<sub>e</sub> = {fmt2(convertDim(activeBe))} {symbols.dim} · b<sub>w</sub> = {fmt2(convertDim(activeBw))} {symbols.dim} · h<sub>f</sub> = {fmt2(convertDim(hf))} {symbols.dim}
      </span>
    ) : hasCompressionSteel ? (
      <span>
        {tr('Jarak serat tekan ke pusat tulangan tekan', 'Compression fiber to compression rebar centroid')} d′ = {fmt2(convertDim(result.dPrime))} {symbols.dim}
      </span>
    ) : undefined,
    result: (
      <span>
        A<sub>s</sub> = {fmt2(convertArea(result.As))}
        <UnitSpan>{symbols.area}</UnitSpan>
        <span className="mx-2 text-slate-400">·</span>
        d = {fmt2(convertDim(result.d))}
        <UnitSpan>{symbols.dim}</UnitSpan>
        {hasCompressionSteel && (
          <>
            <span className="mx-2 text-slate-400">·</span>
            A′<sub>s</sub> = {fmt2(convertArea(result.AsPrime))}
            <UnitSpan>{symbols.area}</UnitSpan>
          </>
        )}
      </span>
    ),
    check: {
      passed: result.As >= result.AsMin
    }
  });

  // Step 02: Material & Batasan Rasio Tulangan
  steps.push({
    number: '02.',
    title: tr('Parameter Material dan Batasan Rasio Tulangan Lentur', 'Material Parameters and Flexural Steel Ratio Limits'),
    clause: tr('SNI 2847:2013 Ps. 10.2.7.3 & 10.5.1', 'SNI 2847:2013 Cl. 10.2.7.3 & 10.5.1'),
    formula: (
      <>
        <div>
          β<sub>1</sub> ={' '}
          {fc <= 28 ? (
            <>0.85 (f′<sub>c</sub> ≤ 28.00 MPa)</>
          ) : fc < 56 ? (
            <>0.85 − 0.05 × (f′<sub>c</sub> − 28.00) ÷ 7.00</>
          ) : (
            <>0.65 (f′<sub>c</sub> ≥ 56.00 MPa)</>
          )}
        </div>
        <div>
          ρ<sub>b</sub> = 0.85 × β<sub>1</sub> × (f′<sub>c</sub> ÷ f<sub>y</sub>) × [600 ÷ (600 + f<sub>y</sub>)]
        </div>
        <div>
          ρ<sub>min</sub> = {tr('maks', 'max')}(1.4 ÷ f<sub>y</sub> , <Sqrt>f′<sub>c</sub></Sqrt> ÷ (4 × f<sub>y</sub>))
        </div>
        <div>
          ρ = A<sub>s</sub> ÷ (b<sub>w</sub> × d)
        </div>
      </>
    ),
    substitution: (
      <>
        <div>
          f′<sub>c</sub> = {fmt2(convertStress(fc))} {symbols.stress} · f<sub>y</sub> = {fmt2(convertStress(fy))} {symbols.stress} · β<sub>1</sub> = {fmtFactor(result.beta1)}
        </div>
        <div>
          ρ<sub>b</sub> = {fmt4(result.rhoBalance)} · ρ<sub>{tr('maks', 'max')}</sub> = {fmt4(result.rhoMaxTension)}
        </div>
      </>
    ),
    note: (
      <span>
        {tr('Batas minimum SNI:', 'SNI minimum limit:')} ρ<sub>min</sub> = {fmt4(result.rhoMin)} · A<sub>s,min</sub> = {fmt2(convertArea(result.AsMin))} {symbols.area}
      </span>
    ),
    result: (
      <span>
        ρ = {fmt4(result.rho)}
        <span className="mx-2 text-slate-400">·</span>
        ρ<sub>min</sub> = {fmt4(result.rhoMin)}
        <span className="mx-2 text-slate-400">·</span>
        A<sub>s,min</sub> = {fmt2(convertArea(result.AsMin))}
        <UnitSpan>{symbols.area}</UnitSpan>
      </span>
    ),
    check: {
      passed: result.rho >= result.rhoMin
    }
  });

  // Step 03: Blok Tekan / Tulangan Tekan / Balok T
  if (!isTBeam && !hasCompressionSteel) {
    steps.push({
      number: '03.',
      title: tr('Tinggi Blok Tegangan Tekan Ekuivalen dan Garis Netral', 'Equivalent Compression Stress Block Depth and Neutral Axis'),
      clause: tr('SNI 2847:2013 Ps. 10.2.7.1', 'SNI 2847:2013 Cl. 10.2.7.1'),
      formula: (
        <>
          <div>
            a = (A<sub>s</sub> × f<sub>y</sub>) ÷ (0.85 × f′<sub>c</sub> × b)
          </div>
          <div>
            c = a ÷ β<sub>1</sub>
          </div>
        </>
      ),
      substitution: (
        <>
          <div>
            a = ({fmt2(convertArea(result.As))} × {fmt2(convertStress(fy))}) ÷ (0.85 × {fmt2(convertStress(fc))} × {fmt2(convertDim(activeBe))})
          </div>
          <div>
            c = {fmt2(convertDim(result.a))} ÷ {fmtFactor(result.beta1)}
          </div>
        </>
      ),
      result: (
        <span>
          a = {fmt2(convertDim(result.a))}
          <UnitSpan>{symbols.dim}</UnitSpan>
          <span className="mx-2 text-slate-400">·</span>
          c = {fmt2(convertDim(result.c))}
          <UnitSpan>{symbols.dim}</UnitSpan>
        </span>
      )
    });
  } else if (hasCompressionSteel) {
    const K = 0.85 * result.beta1 * (fc / fy) * (result.dPrime / result.d) * (600.0 / (600.0 - fy));
    const rhoDiff = result.rho - result.rhoPrime;
    const yielded = Boolean(result.isCompressionYielded);

    steps.push({
      number: '03.',
      title: tr('Verifikasi Keluluhan Tulangan Tekan dan Kesetimbangan Gaya Dalam', 'Compression Steel Yielding Verification and Internal Force Equilibrium'),
      clause: tr('SNI 2847:2013 Ps. 10.2.2 & 10.2.7', 'SNI 2847:2013 Cl. 10.2.2 & 10.2.7'),
      formula: (
        <>
          <div>
            K = 0.85 × β<sub>1</sub> × (f′<sub>c</sub> ÷ f<sub>y</sub>) × (d′ ÷ d) × [600 ÷ (600 − f<sub>y</sub>)]
          </div>
          {yielded ? (
            <>
              <div>
                a = [(A<sub>s</sub> − A′<sub>s</sub>) × f<sub>y</sub>] ÷ (0.85 × f′<sub>c</sub> × b)
              </div>
              <div>
                c = a ÷ β<sub>1</sub>
              </div>
            </>
          ) : (
            <>
              <div>
                K<sub>1</sub> × c<sup>2</sup> + K<sub>2</sub> × c + K<sub>3</sub> = 0
              </div>
              <div>
                a = β<sub>1</sub> × c
              </div>
              <div>
                f′<sub>s</sub> = 600 × (c − d′) ÷ c
              </div>
            </>
          )}
        </>
      ),
      substitution: (
        <>
          <div>
            K = {fmt4(K)} · (ρ − ρ′) = {fmt4(rhoDiff)}
          </div>
          <div>
            f′<sub>s</sub> = {fmt2(convertStress(result.fs_prime ?? fy))} {symbols.stress} · ε′<sub>s</sub> = {fmt4(result.eps_s_prime ?? 0)}
          </div>
        </>
      ),
      note: (
        <span>
          {tr('Syarat luluh:', 'Yield condition:')} (ρ − ρ′) ≥ K ({yielded ? tr('tulangan tekan luluh', 'compression steel yielded') : tr('tulangan tekan belum luluh', 'compression steel unyielded')})
        </span>
      ),
      result: (
        <span>
          a = {fmt2(convertDim(result.a))}
          <UnitSpan>{symbols.dim}</UnitSpan>
          <span className="mx-2 text-slate-400">·</span>
          c = {fmt2(convertDim(result.c))}
          <UnitSpan>{symbols.dim}</UnitSpan>
          <span className="mx-2 text-slate-400">·</span>
          f′<sub>s</sub> = {fmt2(convertStress(result.fs_prime ?? fy))}
          <UnitSpan>{symbols.stress}</UnitSpan>
        </span>
      )
    });
  } else {
    const isCase1 = result.a <= hf;
    const C_cf_kN = (0.85 * fc * (activeBe - activeBw) * hf) / 1000.0;
    const Asf_mm2 = (C_cf_kN * 1000.0) / fy;
    steps.push({
      number: '03.',
      title: isCase1
        ? tr('Pemeriksaan Posisi Blok Tekan terhadap Pelat Sayap (Kasus Persegi)', 'Compression Block Check Within Flange (Rectangular Case)')
        : tr('Pemisahan Gaya Tekan Pelat Sayap dan Badan Balok T', 'Flange and Web Compression Force Separation for T-Beam'),
      clause: tr('SNI 2847:2013 Ps. 8.12 & 10.2.7', 'SNI 2847:2013 Cl. 8.12 & 10.2.7'),
      formula: isCase1 ? (
        <>
          <div>
            a<sub>{tr('coba', 'trial')}</sub> = (A<sub>s</sub> × f<sub>y</sub>) ÷ (0.85 × f′<sub>c</sub> × b<sub>e</sub>)
          </div>
          <div>
            c = a ÷ β<sub>1</sub>
          </div>
        </>
      ) : (
        <>
          <div>
            C<sub>cf</sub> = 0.85 × f′<sub>c</sub> × (b<sub>e</sub> − b<sub>w</sub>) × h<sub>f</sub> × 10<sup>−3</sup>
          </div>
          <div>
            A<sub>sf</sub> = C<sub>cf</sub> ÷ f<sub>y</sub>
          </div>
          <div>
            a = [(A<sub>s</sub> − A<sub>sf</sub>) × f<sub>y</sub>] ÷ (0.85 × f′<sub>c</sub> × b<sub>w</sub>)
          </div>
        </>
      ),
      substitution: isCase1 ? (
        <div>
          a = ({fmt2(convertArea(result.As))} × {fmt2(convertStress(fy))}) ÷ (0.85 × {fmt2(convertStress(fc))} × {fmt2(convertDim(activeBe))})
        </div>
      ) : (
        <>
          <div>
            C<sub>cf</sub> = 0.85 × {fmt2(convertStress(fc))} × ({fmt2(convertDim(activeBe))} − {fmt2(convertDim(activeBw))}) × {fmt2(convertDim(hf))} × 10<sup>−3</sup> = {fmt2(units.convertForce(C_cf_kN))} {symbols.force}
          </div>
          <div>
            A<sub>sf</sub> = {fmt2(convertArea(Asf_mm2))} {symbols.area}
          </div>
        </>
      ),
      note: isCase1 ? (
        <span>
          {tr('Pemeriksaan sayap:', 'Flange check:')} a = {fmt2(convertDim(result.a))} {symbols.dim} ≤ h<sub>f</sub> ({fmt2(convertDim(hf))} {symbols.dim})
        </span>
      ) : (
        <span>
          {tr('Pemeriksaan sayap:', 'Flange check:')} a = {fmt2(convertDim(result.a))} {symbols.dim} &gt; h<sub>f</sub> ({fmt2(convertDim(hf))} {symbols.dim})
        </span>
      ),
      result: (
        <span>
          a = {fmt2(convertDim(result.a))}
          <UnitSpan>{symbols.dim}</UnitSpan>
          <span className="mx-2 text-slate-400">·</span>
          c = {fmt2(convertDim(result.c))}
          <UnitSpan>{symbols.dim}</UnitSpan>
        </span>
      )
    });
  }

  // Step 04: Regangan Tarik Baja Terluar & Faktor Reduksi Kekuatan
  const strainClassification =
    result.eps_t >= 0.005
      ? tr('Terkendali Tarik', 'Tension-Controlled')
      : result.eps_t >= 0.004
      ? tr('Daerah Transisi', 'Transition Zone')
      : tr('Terkendali Tekan', 'Compression-Controlled');

  steps.push({
    number: '04.',
    title: tr('Regangan Tarik Baja Terluar dan Faktor Reduksi Kekuatan', 'Extreme Tension Steel Strain and Strength Reduction Factor'),
    clause: tr('SNI 2847:2013 Ps. 10.3.5 & 9.3.2.1', 'SNI 2847:2013 Cl. 10.3.5 & 9.3.2.1'),
    formula: (
      <>
        <div>
          ε<sub>t</sub> = [(d<sub>t</sub> − c) ÷ c] × 0.0030
        </div>
        <div>
          ϕ ={' '}
          {result.eps_t >= 0.005 ? (
            <>0.90 ({tr('untuk', 'for')} ε<sub>t</sub> ≥ 0.0050)</>
          ) : result.eps_t <= 0.002 ? (
            <>0.65 ({tr('untuk', 'for')} ε<sub>t</sub> ≤ 0.0020)</>
          ) : (
            <>0.65 + (ε<sub>t</sub> − 0.0020) × (250 ÷ 3)</>
          )}
        </div>
      </>
    ),
    substitution: (
      <div>
        ε<sub>t</sub> = [({fmt2(convertDim(d_t))} − {fmt2(convertDim(result.c))}) ÷ {fmt2(convertDim(result.c))}] × 0.0030 = {fmt4(result.eps_t)}
      </div>
    ),
    note: <span>{tr('Klasifikasi:', 'Classification:')} {strainClassification}</span>,
    result: (
      <span>
        ε<sub>t</sub> = {fmt4(result.eps_t)}
        <span className="mx-2 text-slate-400">·</span>
        ϕ = {fmtFactor(result.phi)}
      </span>
    ),
    check: {
      passed: result.eps_t >= 0.004
    }
  });

  // Step 05: Kapasitas Momen Nominal & Kapasitas Momen Rencana
  const leverArm = result.d - result.a / 2.0;
  steps.push({
    number: '05.',
    title: tr('Kapasitas Momen Nominal dan Kapasitas Momen Rencana', 'Nominal Moment Capacity and Design Moment Capacity'),
    clause: tr('SNI 2847:2013 Ps. 10.2 & 9.3.2', 'SNI 2847:2013 Cl. 10.2 & 9.3.2'),
    formula: hasCompressionSteel ? (
      <>
        <div>
          M<sub>n</sub> = [C<sub>c</sub> × (d − 0.5 × a) + C<sub>s</sub> × (d − d′)] × 10<sup>−6</sup>
        </div>
        <div>
          ϕM<sub>n</sub> = ϕ × M<sub>n</sub>
        </div>
      </>
    ) : isTBeam && result.a > hf ? (
      <>
        <div>
          M<sub>n</sub> = [C<sub>cf</sub> × (d − 0.5 × h<sub>f</sub>) + C<sub>cw</sub> × (d − 0.5 × a)] × 10<sup>−6</sup>
        </div>
        <div>
          ϕM<sub>n</sub> = ϕ × M<sub>n</sub>
        </div>
      </>
    ) : (
      <>
        <div>
          M<sub>n</sub> = A<sub>s</sub> × f<sub>y</sub> × (d − 0.5 × a) × 10<sup>−6</sup>
        </div>
        <div>
          ϕM<sub>n</sub> = ϕ × M<sub>n</sub>
        </div>
      </>
    ),
    substitution: hasCompressionSteel ? (
      <>
        <div>
          M<sub>n</sub> = {fmt2(convertMoment(result.Mn))} {symbols.moment}
        </div>
        <div>
          ϕM<sub>n</sub> = {fmtFactor(result.phi)} × {fmt2(convertMoment(result.Mn))} = {fmt2(convertMoment(result.phiMn))} {symbols.moment}
        </div>
      </>
    ) : isTBeam && result.a > hf ? (
      <>
        <div>
          M<sub>n</sub> = {fmt2(convertMoment(result.Mn))} {symbols.moment}
        </div>
        <div>
          ϕM<sub>n</sub> = {fmtFactor(result.phi)} × {fmt2(convertMoment(result.Mn))} = {fmt2(convertMoment(result.phiMn))} {symbols.moment}
        </div>
      </>
    ) : (
      <>
        <div>
          M<sub>n</sub> = {fmt2(convertArea(result.As))} × {fmt2(convertStress(fy))} × ({fmt2(convertDim(result.d))} − 0.5 × {fmt2(convertDim(result.a))}) × 10<sup>−6</sup> = {fmt2(convertMoment(result.Mn))} {symbols.moment}
        </div>
        <div>
          ϕM<sub>n</sub> = {fmtFactor(result.phi)} × {fmt2(convertMoment(result.Mn))} = {fmt2(convertMoment(result.phiMn))} {symbols.moment}
        </div>
      </>
    ),
    note: (
      <>
        {!hasCompressionSteel && !(isTBeam && result.a > hf) && (
          <div>
            {tr('Lengan momen internal', 'Internal moment lever arm')} z = {fmt2(convertDim(leverArm))} {symbols.dim}
          </div>
        )}
        <div>
          {tr('Perbandingan terhadap momen terfaktor:', 'Comparison against factored moment:')} vs M<sub>u</sub> = {fmt2(convertMoment(MuApplied))} {symbols.moment}
        </div>
      </>
    ),
    result: (
      <span>
        M<sub>n</sub> = {fmt2(convertMoment(result.Mn))}
        <UnitSpan>{symbols.moment}</UnitSpan>
        <span className="mx-2 text-slate-400">·</span>
        ϕM<sub>n</sub> = {fmt2(convertMoment(result.phiMn))}
        <UnitSpan>{symbols.moment}</UnitSpan>
      </span>
    ),
    check: {
      passed: result.isAdequate
    }
  });

  return (
    <div className="space-y-4">
      <VerificationTable rows={verificationRows} />

      <div className="space-y-3 pt-1">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            {tr('Rincian Perhitungan Analisis Lentur', 'Flexural Analysis Step-by-Step')}
          </h4>
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            {tr('5 Tahap Verifikasi', '5 Verification Steps')}
          </span>
        </div>
        {steps.map(step => (
          <CalculationStepCard key={step.number} step={step} />
        ))}
      </div>
    </div>
  );
};

// -----------------------------------------------------------------------------
// TAB 2: DESAIN PENAMPANG
// -----------------------------------------------------------------------------
interface FlexureDesignSheetProps {
  result: FlexureDesignOutput;
  chosenAnalysis: FlexureAnalysisOutput | null;
  b: number;
  h: number;
  fc: number;
  fy: number;
  cover: number;
  stirrupDia: number;
  preferredDia: number;
  units: SheetUnitFormatters;
}

export const FlexureDesignSheet: React.FC<FlexureDesignSheetProps> = ({
  result,
  chosenAnalysis,
  b,
  h,
  fc,
  fy,
  cover,
  stirrupDia,
  preferredDia,
  units
}) => {
  const { tr } = useLanguage();
  const { symbols, convertDim, convertArea, convertMoment, convertStress } = units;
  const cd = result.chosenDesign;
  const beta1 = chosenAnalysis?.beta1 ?? (fc <= 28 ? 0.85 : fc < 56 ? Math.max(0.65, 0.85 - (0.05 * (fc - 28)) / 7) : 0.65);
  const rho_b = 0.85 * beta1 * (fc / fy) * (600.0 / (600.0 + fy));
  const rho_max_t = ((0.003 + fy / 200000) / 0.008) * rho_b;
  const rho_min = Math.max(1.4 / fy, Math.sqrt(fc) / (4.0 * fy));
  const Ru_max = 0.9 * rho_max_t * fy * (1.0 - (rho_max_t * fy) / (1.7 * fc));

  const trialD = h - cover - stirrupDia - preferredDia / 2.0;
  const phiMn_max_singly = (Ru_max * b * Math.pow(trialD, 2)) / 1e6;
  const isDoubly = result.designModeRequired === 'Doubly Reinforced Required';
  const chosenHasCompression = cd.reinforcementType === 'Doubly Reinforced' && (cd.compressionBarsCount ?? 0) > 0;

  const actualAs = chosenAnalysis?.As ?? cd.tensionBarsCount * ((Math.PI * Math.pow(cd.tensionBarDiameter, 2)) / 4.0);
  const actualRho = chosenAnalysis?.rho ?? actualAs / (cd.b * cd.d);
  const actualEpsT = chosenAnalysis?.eps_t ?? 0.005;
  const actualPhi = chosenAnalysis?.phi ?? 0.9;
  const actualA = chosenAnalysis?.a ?? (actualAs * fy) / (0.85 * fc * cd.b);
  const actualC = chosenAnalysis?.c ?? actualA / beta1;
  const actualMn = chosenAnalysis?.Mn ?? cd.phiMn / (actualPhi || 0.9);
  const utilRatio = result.Mu / (cd.phiMn || 1);

  const verificationRows: VerificationRow[] = [
    {
      parameter: (
        <span>
          {tr('Kapasitas Momen Rencana', 'Design Moment Capacity')} (ϕM<sub>n</sub>)
        </span>
      ),
      computed: (
        <>
          {fmt2(convertMoment(cd.phiMn))}
          <UnitSpan>{symbols.moment}</UnitSpan>
        </>
      ),
      limit: (
        <span>
          ≥ M<sub>u</sub> = {fmt2(convertMoment(result.Mu))} {symbols.moment}
        </span>
      ),
      passed: cd.phiMn >= result.Mu
    },
    {
      parameter: (
        <span>
          {tr('Rasio Utilisasi Lentur', 'Flexural Utilization Ratio')} (M<sub>u</sub> ÷ ϕM<sub>n</sub>)
        </span>
      ),
      computed: fmt4(utilRatio),
      limit: <span>≤ 1.0000</span>,
      passed: utilRatio <= 1.0
    },
    {
      parameter: (
        <span>
          {tr('Rasio Tulangan Terpasang', 'Provided Steel Ratio')} (ρ)
        </span>
      ),
      computed: fmt4(actualRho),
      limit:
        cd.reinforcementType === 'Doubly Reinforced' ? (
          <span>≥ ρ<sub>min</sub> = {fmt4(rho_min)}</span>
        ) : (
          <span>
            {fmt4(rho_min)} ≤ ρ ≤ {fmt4(rho_max_t)}
          </span>
        ),
      passed:
        cd.reinforcementType === 'Doubly Reinforced'
          ? actualRho >= rho_min
          : actualRho >= rho_min && actualRho <= rho_max_t + 1e-4
    },
    {
      parameter: (
        <span>
          {tr('Regangan Tarik Baja Terluar', 'Extreme Tension Steel Strain')} (ε<sub>t</sub>)
        </span>
      ),
      computed: fmt4(actualEpsT),
      limit: <span>≥ 0.0040 ({tr('Target', 'Target')} ≥ 0.0050)</span>,
      passed: actualEpsT >= 0.004
    }
  ];

  const steps: CalculationStepItem[] = [
    {
      number: '01.',
      title: tr('Batasan Rasio Tulangan dan Indeks Kekuatan Lentur Maksimum', 'Steel Ratio Limits and Maximum Flexural Resistance Index'),
      clause: tr('SNI 2847:2013 Ps. 10.2.7 & 10.5.1', 'SNI 2847:2013 Cl. 10.2.7 & 10.5.1'),
      formula: (
        <>
          <div>
            ρ<sub>{tr('maks', 'max')}</sub> = [(0.0030 + f<sub>y</sub> ÷ E<sub>s</sub>) ÷ 0.0080] × ρ<sub>b</sub>
          </div>
          <div>
            ρ<sub>min</sub> = {tr('maks', 'max')}(1.4 ÷ f<sub>y</sub> , <Sqrt>f′<sub>c</sub></Sqrt> ÷ (4 × f<sub>y</sub>))
          </div>
          <div>
            R<sub>u,{tr('maks', 'max')}</sub> = ϕ × ρ<sub>{tr('maks', 'max')}</sub> × f<sub>y</sub> × [1 − (ρ<sub>{tr('maks', 'max')}</sub> × f<sub>y</sub>) ÷ (1.7 × f′<sub>c</sub>)]
          </div>
        </>
      ),
      substitution: (
        <>
          <div>
            f′<sub>c</sub> = {fmt2(convertStress(fc))} {symbols.stress} · f<sub>y</sub> = {fmt2(convertStress(fy))} {symbols.stress} · β<sub>1</sub> = {fmtFactor(beta1)}
          </div>
          <div>
            R<sub>u,{tr('maks', 'max')}</sub> = 0.90 × {fmt4(rho_max_t)} × {fmt2(convertStress(fy))} × [1 − ({fmt4(rho_max_t)} × {fmt2(convertStress(fy))}) ÷ (1.7 × {fmt2(convertStress(fc))})]
          </div>
        </>
      ),
      note: (
        <span>
          {tr('Batas tulangan tarik daktail (ϕ = 0.90):', 'Ductile tension reinforcement limit (ϕ = 0.90):')} ρ<sub>{tr('maks', 'max')}</sub> = {fmt4(rho_max_t)}
        </span>
      ),
      result: (
        <span>
          R<sub>u,{tr('maks', 'max')}</sub> = {fmt2(convertStress(Ru_max))}
          <UnitSpan>{symbols.stress}</UnitSpan>
          <span className="mx-2 text-slate-400">·</span>
          ρ<sub>min</sub> = {fmt4(rho_min)}
        </span>
      )
    },
    {
      number: '02.',
      title: tr('Evaluasi Kebutuhan Tulangan Tunggal terhadap Tulangan Rangkap', 'Singly vs. Doubly Reinforced Demand Evaluation'),
      clause: tr('SNI 2847:2013 Ps. 10.3.5', 'SNI 2847:2013 Cl. 10.3.5'),
      formula: (
        <div>
          ϕM<sub>n,{tr('maks', 'max')}</sub> ({tr('tunggal', 'singly')}) = R<sub>u,{tr('maks', 'max')}</sub> × b × d<sup>2</sup> × 10<sup>−6</sup>
        </div>
      ),
      substitution: (
        <div>
          ϕM<sub>n,{tr('maks', 'max')}</sub> = {fmt2(convertStress(Ru_max))} × {fmt2(convertDim(b))} × {fmt2(convertDim(trialD))}<sup>2</sup> × 10<sup>−6</sup> = {fmt2(convertMoment(phiMn_max_singly))} {symbols.moment}
        </div>
      ),
      note: (
        <span>
          vs M<sub>u</sub> = {fmt2(convertMoment(result.Mu))} {symbols.moment} ({isDoubly ? tr('Diperlukan Tulangan Rangkap', 'Doubly Reinforced Required') : tr('Memadai sebagai Tulangan Tunggal', 'Adequate as Singly Reinforced')})
        </span>
      ),
      result: (
        <span>
          ϕM<sub>n,{tr('maks', 'max')}</sub> = {fmt2(convertMoment(phiMn_max_singly))}
          <UnitSpan>{symbols.moment}</UnitSpan>
          <span className="mx-2 text-slate-400">·</span>
          {isDoubly ? tr('Diperlukan Tulangan Rangkap', 'Doubly Reinforced Required') : tr('Memadai sebagai Tulangan Tunggal', 'Adequate as Singly Reinforced')}
        </span>
      ),
      check: {
        passed: !isDoubly,
        label: isDoubly ? tr('PERLU RANGKAP', 'DOUBLY REQUIRED') : tr('TUNGGAL MEMENUHI', 'SINGLY ADEQUATE')
      }
    },
    {
      number: '03.',
      title: tr('Penentuan Dimensi Optimum dan Konfigurasi Tulangan Terpilih', 'Optimum Dimension Selection and Chosen Bar Layout'),
      clause: tr('SNI 2847:2013 Ps. 7.6.1 & 10.5.1', 'SNI 2847:2013 Cl. 7.6.1 & 10.5.1'),
      formula: (
        <>
          <div>
            A<sub>s</sub> = n × (0.25 × π × d<sub>b</sub><sup>2</sup>)
          </div>
          <div>
            b<sub>min</sub> = n × d<sub>b</sub> + (n − 1) × s<sub>{tr('bersih', 'clear')}</sub> + 2 × d<sub>s</sub> + 2 × c<sub>c</sub>
          </div>
        </>
      ),
      substitution: (
        <div>
          A<sub>s</sub> = {cd.tensionBarsCount} × (0.25 × π × {fmt2(convertDim(cd.tensionBarDiameter))}<sup>2</sup>) = {fmt2(convertArea(actualAs))} {symbols.area}
        </div>
      ),
      note: (
        <span>
          {tr('Penampang', 'Section')} {fmt2(convertDim(cd.b))} × {fmt2(convertDim(cd.h))} {symbols.dim} · {tr('Tulangan Tarik:', 'Tension Steel:')} {cd.tensionBarsCount}D{cd.tensionBarDiameter} ({cd.layers} {tr('lapis', 'layers')})
          {cd.compressionBarsCount ? ` · ${tr('Tulangan Tekan:', 'Compression Steel:')} ${cd.compressionBarsCount}D${cd.compressionBarDiameter}` : ''}
        </span>
      ),
      result: (
        <span>
          A<sub>s</sub> = {fmt2(convertArea(actualAs))}
          <UnitSpan>{symbols.area}</UnitSpan>
          <span className="mx-2 text-slate-400">·</span>
          d = {fmt2(convertDim(cd.d))}
          <UnitSpan>{symbols.dim}</UnitSpan>
        </span>
      ),
      check: {
        passed: actualRho >= rho_min
      }
    },
    {
      number: '04.',
      title: tr('Verifikasi Kapasitas Momen Rencana dan Daktilitas Penampang Terpilih', 'Design Moment Capacity and Ductility Verification of Selected Section'),
      clause: tr('SNI 2847:2013 Ps. 9.3.2 & 10.2', 'SNI 2847:2013 Cl. 9.3.2 & 10.2'),
      formula: (
        <>
          <div>
            c = a ÷ β<sub>1</sub>
          </div>
          <div>
            ε<sub>t</sub> = [(d<sub>t</sub> − c) ÷ c] × 0.0030
          </div>
          {chosenHasCompression ? (
            <div>
              M<sub>n</sub> = [C<sub>c</sub> × (d − 0.5 × a) + C<sub>s</sub> × (d − d′)] × 10<sup>−6</sup>
            </div>
          ) : (
            <div>
              M<sub>n</sub> = A<sub>s</sub> × f<sub>y</sub> × (d − 0.5 × a) × 10<sup>−6</sup>
            </div>
          )}
          <div>
            ϕM<sub>n</sub> = ϕ × M<sub>n</sub> ≥ M<sub>u</sub>
          </div>
        </>
      ),
      substitution: (
        <>
          <div>
            a = {fmt2(convertDim(actualA))} {symbols.dim} · c = {fmt2(convertDim(actualC))} {symbols.dim} · ε<sub>t</sub> = {fmt4(actualEpsT)}
          </div>
          <div>
            ϕM<sub>n</sub> = {fmtFactor(actualPhi)} × {fmt2(convertMoment(actualMn))} = {fmt2(convertMoment(cd.phiMn))} {symbols.moment}
          </div>
        </>
      ),
      note: (
        <span>
          {tr('Perbandingan terhadap momen rencana:', 'Comparison against design moment:')} vs M<sub>u</sub> = {fmt2(convertMoment(result.Mu))} {symbols.moment}
        </span>
      ),
      result: (
        <span>
          ϕM<sub>n</sub> = {fmt2(convertMoment(cd.phiMn))}
          <UnitSpan>{symbols.moment}</UnitSpan>
          <span className="mx-2 text-slate-400">·</span>
          {tr('Utilisasi', 'Utilization')} = {fmt2(utilRatio * 100)}
          <UnitSpan>%</UnitSpan>
        </span>
      ),
      check: {
        passed: cd.phiMn >= result.Mu && actualEpsT >= 0.004
      }
    }
  ];

  return (
    <div className="space-y-4">
      <VerificationTable rows={verificationRows} />

      <div className="space-y-3 pt-1">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            {tr('Tahapan Perancangan Penampang Optimum', 'Optimum Section Design Steps')}
          </h4>
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            {tr('4 Tahap Desain', '4 Design Steps')}
          </span>
        </div>
        {steps.map(step => (
          <CalculationStepCard key={step.number} step={step} />
        ))}
      </div>

      {/* Alternatives List */}
      <div className="space-y-2.5 pt-2">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            {tr('Alternatif Penampang Terverifikasi', 'Verified Section Alternatives')}
          </h4>
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            {result.alternatives.length} {tr('Opsi', 'Options')}
          </span>
        </div>

        {result.alternatives.map((alt, idx) => {
          const altAs = alt.tensionBarsCount * ((Math.PI * Math.pow(alt.tensionBarDiameter, 2)) / 4.0);
          const altAsPrime = alt.compressionBarsCount && alt.compressionBarDiameter
            ? alt.compressionBarsCount * ((Math.PI * Math.pow(alt.compressionBarDiameter, 2)) / 4.0)
            : 0;
          const altRho = altAs / (alt.b * alt.d);
          return (
            <div
              key={alt.id}
              className={`p-4 rounded-xl border transition ${
                idx === 0
                  ? 'bg-sky-50/60 dark:bg-sky-500/10 border-[#0284C7] dark:border-sky-500/50'
                  : 'bg-slate-50/80 dark:bg-slate-800/50 border-slate-200/80 dark:border-slate-700/70'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-slate-900 dark:text-slate-100 text-sm tabular-nums">
                      {tr('Opsi', 'Option')} {fmt2(convertDim(alt.b))} × {fmt2(convertDim(alt.h))} {symbols.dim} ({alt.tensionBarsCount}D{alt.tensionBarDiameter}
                      {alt.reinforcementType === 'Doubly Reinforced' && alt.compressionBarsCount
                        ? ` + ${alt.compressionBarsCount}D${alt.compressionBarDiameter}`
                        : ''}
                      )
                    </span>
                    <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {idx === 0 ? tr('Rekomendasi Utama', 'Primary Recommendation') : tr('Alternatif', 'Alternative')} ·{' '}
                      {alt.reinforcementType === 'Doubly Reinforced'
                        ? tr('Tulangan Rangkap', 'Doubly Reinforced')
                        : tr('Tulangan Tunggal', 'Singly Reinforced')}
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 text-xs tabular-nums">
                    {tr('Tulangan Tarik:', 'Tension Steel:')}{' '}
                    <strong className="text-[#0369A1] dark:text-sky-300 font-mono">
                      {alt.tensionBarsCount}D{alt.tensionBarDiameter} (A<sub>s</sub> = {fmt2(convertArea(altAs))} {symbols.area})
                    </strong>
                    {alt.compressionBarsCount && alt.compressionBarDiameter ? (
                      <>
                        <span className="mx-1.5 text-slate-400">·</span>
                        {tr('Tulangan Tekan:', 'Compression Steel:')}{' '}
                        <strong className="text-indigo-700 dark:text-indigo-300 font-mono">
                          {alt.compressionBarsCount}D{alt.compressionBarDiameter} (A′<sub>s</sub> = {fmt2(convertArea(altAsPrime))} {symbols.area})
                        </strong>
                      </>
                    ) : null}
                  </p>
                </div>

                <div className="text-left sm:text-right sm:self-center shrink-0 tabular-nums">
                  <span className="text-emerald-700 dark:text-emerald-400 font-mono font-bold text-sm block">
                    ϕM<sub>n</sub> = {fmt2(convertMoment(alt.phiMn))}
                    <UnitSpan>{symbols.moment}</UnitSpan>
                  </span>
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    {tr('Utilisasi:', 'Utilization:')} {fmt2(alt.efficiencyRatio * 100)}%
                  </span>
                </div>
              </div>

              <div className="mt-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-700/60 text-[11px] text-slate-600 dark:text-slate-300 flex flex-wrap gap-x-4 gap-y-1 font-mono tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ϕM<sub>n</sub> ({fmt2(convertMoment(alt.phiMn))} {symbols.moment}) ≥ M<sub>u</sub> ({fmt2(convertMoment(result.Mu))} {symbols.moment})
                </span>
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ρ = {fmt4(altRho)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  {tr(`Konfigurasi ${alt.layers} lapis tulangan tarik`, `${alt.layers}-layer tension bar layout`)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// -----------------------------------------------------------------------------
// TAB 3: DESAIN GESER / SENGKANG
// -----------------------------------------------------------------------------
interface ShearDesignSheetProps {
  result: ShearDesignOutput;
  bw: number;
  h: number;
  cover: number;
  fc: number;
  fyt: number;
  tensionDia: number;
  stirrupDia: number;
  legsCount: number;
  units: SheetUnitFormatters;
}

export const ShearDesignSheet: React.FC<ShearDesignSheetProps> = ({
  result,
  bw,
  h,
  cover,
  fc,
  fyt,
  tensionDia,
  stirrupDia,
  legsCount,
  units
}) => {
  const { tr } = useLanguage();
  const { symbols, convertDim, convertArea, convertForce, convertStress } = units;
  const d = h - cover - stirrupDia - tensionDia / 2.0;
  const sMaxMinRebar = fc <= 30 ? (result.Av * fyt) / (0.35 * bw) : (result.Av * fyt) / (0.062 * Math.sqrt(fc) * bw);
  const sMaxField = Math.min(d / 2.0, 600.0, sMaxMinRebar);

  const Vs_provided_support = (result.Av * fyt * d) / (result.s_selected_support * 1000.0);
  const phiVn_support = result.phi * (result.Vc + Vs_provided_support);

  const sLimitGeom = result.Vs_required <= (0.33 * Math.sqrt(fc) * bw * d) / 1000.0 ? Math.min(d / 2.0, 600.0) : Math.min(d / 4.0, 300.0);

  const shearRequirementLabel: React.ReactNode =
    result.shearRequirementType === 'No Shear Reinforcement Required' ? (
      <>
        {tr(
          'Klasifikasi: Tidak Memerlukan Tulangan Geser Teoretis',
          'Classification: No Theoretical Shear Reinforcement Required'
        )}{' '}
        (V<sub>u</sub> ≤ 0.5 × ϕV<sub>c</sub>)
      </>
    ) : result.shearRequirementType === 'Minimum Shear Reinforcement' ? (
      <>
        {tr(
          'Klasifikasi: Memerlukan Tulangan Geser Minimum',
          'Classification: Minimum Shear Reinforcement Required'
        )}{' '}
        (0.5 × ϕV<sub>c</sub> &lt; V<sub>u</sub> ≤ ϕV<sub>c</sub>)
      </>
    ) : (
      <>
        {tr(
          'Klasifikasi: Memerlukan Tulangan Geser Terhitung',
          'Classification: Calculated Shear Reinforcement Required'
        )}{' '}
        (V<sub>u</sub> &gt; ϕV<sub>c</sub>)
      </>
    );

  const verificationRows: VerificationRow[] = [
    {
      parameter: (
        <span>
          {tr('Batas Tekan Diagonal Beton', 'Concrete Diagonal Compression Limit')} (V<sub>s</sub>)
        </span>
      ),
      computed: (
        <>
          {fmt2(convertForce(result.Vs_required))}
          <UnitSpan>{symbols.force}</UnitSpan>
        </>
      ),
      limit: (
        <span>
          ≤ V<sub>s,{tr('maks', 'max')}</sub> = {fmt2(convertForce(result.Vs_max_limit))} {symbols.force}
        </span>
      ),
      passed: result.isSectionAdequate
    },
    {
      parameter: (
        <span>
          {tr('Kapasitas Geser Rencana', 'Design Shear Capacity')} (ϕV<sub>n</sub>)
        </span>
      ),
      computed: (
        <>
          {fmt2(convertForce(phiVn_support))}
          <UnitSpan>{symbols.force}</UnitSpan>
        </>
      ),
      limit: (
        <span>
          ≥ V<sub>u</sub> = {fmt2(convertForce(result.Vu))} {symbols.force}
        </span>
      ),
      passed: result.isSectionAdequate && phiVn_support >= result.Vu
    },
    {
      parameter: (
        <span>
          {tr('Spasi Sengkang Tumpuan', 'Support Zone Stirrup Spacing')} (s<sub>{tr('tumpuan', 'support')}</sub>)
        </span>
      ),
      computed: (
        <>
          {fmt2(convertDim(result.s_selected_support))}
          <UnitSpan>{symbols.dim}</UnitSpan>
        </>
      ),
      limit: (
        <span>
          ≤ s<sub>{tr('maks', 'max')}</sub> = {fmt2(convertDim(result.s_max_code))} {symbols.dim}
        </span>
      ),
      passed: result.s_selected_support <= result.s_max_code
    },
    {
      parameter: (
        <span>
          {tr('Spasi Sengkang Lapangan', 'Mid-Span Zone Stirrup Spacing')} (s<sub>{tr('lapangan', 'midspan')}</sub>)
        </span>
      ),
      computed: (
        <>
          {fmt2(convertDim(result.s_selected_field))}
          <UnitSpan>{symbols.dim}</UnitSpan>
        </>
      ),
      limit: (
        <span>
          ≤ s<sub>{tr('maks,lap', 'max,mid')}</sub> = {fmt2(convertDim(sMaxField))} {symbols.dim}
        </span>
      ),
      passed: result.s_selected_field <= sMaxField
    }
  ];

  const steps: CalculationStepItem[] = [
    {
      number: '01.',
      title: tr('Kuat Geser Nominal Beton dan Batas Ambang Tulangan Geser', 'Nominal Concrete Shear Strength and Stirrup Threshold'),
      clause: tr('SNI 2847:2013 Ps. 11.2.1.1 & 11.4.6.1', 'SNI 2847:2013 Cl. 11.2.1.1 & 11.4.6.1'),
      formula: (
        <>
          <div>
            V<sub>c</sub> = 0.17 × λ × <Sqrt>f′<sub>c</sub></Sqrt> × b<sub>w</sub> × d × 10<sup>−3</sup>
          </div>
          <div>
            ϕV<sub>c</sub> = 0.75 × V<sub>c</sub>
          </div>
        </>
      ),
      substitution: (
        <div>
          V<sub>c</sub> = 0.17 × 1.00 × <Sqrt>{fmt2(convertStress(fc))}</Sqrt> × {fmt2(convertDim(bw))} × {fmt2(convertDim(d))} × 10<sup>−3</sup>
        </div>
      ),
      note: shearRequirementLabel,
      result: (
        <span>
          V<sub>c</sub> = {fmt2(convertForce(result.Vc))}
          <UnitSpan>{symbols.force}</UnitSpan>
          <span className="mx-2 text-slate-400">·</span>
          ϕV<sub>c</sub> = {fmt2(convertForce(result.phiVc))}
          <UnitSpan>{symbols.force}</UnitSpan>
          <span className="mx-2 text-slate-400">·</span>
          0.5 × ϕV<sub>c</sub> = {fmt2(convertForce(result.halfPhiVc))}
          <UnitSpan>{symbols.force}</UnitSpan>
        </span>
      )
    },
    {
      number: '02.',
      title: tr('Kebutuhan Kuat Geser Sengkang dan Batas Tekan Diagonal', 'Required Stirrup Shear Strength and Diagonal Compression Limit'),
      clause: tr('SNI 2847:2013 Ps. 11.4.7.2 & 11.4.7.9', 'SNI 2847:2013 Cl. 11.4.7.2 & 11.4.7.9'),
      formula: (
        <>
          <div>
            V<sub>s</sub> = (V<sub>u</sub> − ϕV<sub>c</sub>) ÷ ϕ
          </div>
          <div>
            V<sub>s,{tr('maks', 'max')}</sub> = 0.66 × <Sqrt>f′<sub>c</sub></Sqrt> × b<sub>w</sub> × d × 10<sup>−3</sup>
          </div>
        </>
      ),
      substitution: result.Vs_required > 0 ? (
        <div>
          V<sub>s</sub> = ({fmt2(convertForce(result.Vu))} − {fmt2(convertForce(result.phiVc))}) ÷ {fmtFactor(result.phi)}
        </div>
      ) : (
        <div>
          V<sub>u</sub> ({fmt2(convertForce(result.Vu))} {symbols.force}) ≤ ϕV<sub>c</sub> ({fmt2(convertForce(result.phiVc))} {symbols.force})
        </div>
      ),
      note: (
        <span>
          {tr('Batas kuat tekan diagonal maksimum:', 'Maximum diagonal compression limit:')} vs V<sub>s,{tr('maks', 'max')}</sub> = {fmt2(convertForce(result.Vs_max_limit))} {symbols.force}
        </span>
      ),
      result: (
        <span>
          V<sub>s</sub> = {fmt2(convertForce(result.Vs_required))}
          <UnitSpan>{symbols.force}</UnitSpan>
          <span className="mx-2 text-slate-400">·</span>
          V<sub>s,{tr('maks', 'max')}</sub> = {fmt2(convertForce(result.Vs_max_limit))}
          <UnitSpan>{symbols.force}</UnitSpan>
        </span>
      ),
      check: {
        passed: result.isSectionAdequate
      }
    },
    {
      number: '03.',
      title: tr('Luas Penampang Sengkang dan Spasi Teoretis Kebutuhan Geser', 'Stirrup Cross-Section Area and Theoretical Required Spacing'),
      clause: tr('SNI 2847:2013 Ps. 11.4.7.2', 'SNI 2847:2013 Cl. 11.4.7.2'),
      formula: (
        <>
          <div>
            A<sub>v</sub> = n<sub>{tr('kaki', 'legs')}</sub> × (0.25 × π × d<sub>s</sub><sup>2</sup>)
          </div>
          <div>
            s<sub>{tr('hitung', 'req')}</sub> = (A<sub>v</sub> × f<sub>yt</sub> × d) ÷ (V<sub>s</sub> × 10<sup>3</sup>)
          </div>
        </>
      ),
      substitution: (
        <>
          <div>
            A<sub>v</sub> = {legsCount} × (0.25 × π × {fmt2(convertDim(stirrupDia))}<sup>2</sup>) = {fmt2(convertArea(result.Av))} {symbols.area}
          </div>
          {result.Vs_required > 0 && (
            <div>
              s<sub>{tr('hitung', 'req')}</sub> = ({fmt2(convertArea(result.Av))} × {fmt2(convertStress(fyt))} × {fmt2(convertDim(d))}) ÷ ({fmt2(convertForce(result.Vs_required))} × 10<sup>3</sup>)
            </div>
          )}
        </>
      ),
      note: result.Vs_required <= 0 ? (
        <span>
          V<sub>s</sub> = 0.00 {symbols.force} ({tr('spasi sengkang ditentukan oleh batas maksimum SNI', 'stirrup spacing governed by SNI maximum limit')})
        </span>
      ) : undefined,
      result: (
        <span>
          A<sub>v</sub> = {fmt2(convertArea(result.Av))}
          <UnitSpan>{symbols.area}</UnitSpan>
          <span className="mx-2 text-slate-400">·</span>
          s<sub>{tr('hitung', 'req')}</sub> = {result.Vs_required > 0 ? fmt2(convertDim(result.s_calculated)) : '—'}
          {result.Vs_required > 0 && <UnitSpan>{symbols.dim}</UnitSpan>}
        </span>
      )
    },
    {
      number: '04.',
      title: tr('Batas Spasi Maksimum SNI dan Penetapan Zonasi Sengkang', 'SNI Maximum Spacing Limits and Stirrup Zone Layout'),
      clause: tr('SNI 2847:2013 Ps. 11.4.5 & 11.4.6.3', 'SNI 2847:2013 Cl. 11.4.5 & 11.4.6.3'),
      formula: (
        <>
          <div>
            s<sub>{tr('maks', 'max')}</sub> = min(s<sub>{tr('geometri', 'geom')}</sub> ,{' '}
            {fc <= 30 ? (
              <>
                A<sub>v</sub> × f<sub>yt</sub> ÷ (0.35 × b<sub>w</sub>)
              </>
            ) : (
              <>
                A<sub>v</sub> × f<sub>yt</sub> ÷ (0.062 × <Sqrt>f′<sub>c</sub></Sqrt> × b<sub>w</sub>)
              </>
            )}
            )
          </div>
          <div>
            s<sub>{tr('tumpuan', 'support')}</sub> ≤ min(s<sub>{tr('hitung', 'req')}</sub> , s<sub>{tr('maks', 'max')}</sub>)
          </div>
          <div>
            s<sub>{tr('lapangan', 'midspan')}</sub> ≤ s<sub>{tr('maks,lap', 'max,mid')}</sub>
          </div>
        </>
      ),
      substitution: (
        <div>
          s<sub>{tr('geometri', 'geom')}</sub> = {fmt2(convertDim(sLimitGeom))} {symbols.dim} · s<sub>{tr('min,tulangan', 'min,rebar')}</sub> = {fmt2(convertDim(sMaxMinRebar))} {symbols.dim}
        </div>
      ),
      note: (
        <span>
          {tr('Spasi izin maksimum kode:', 'Code maximum permissible spacing:')} s<sub>{tr('maks', 'max')}</sub> = {fmt2(convertDim(result.s_max_code))} {symbols.dim}
        </span>
      ),
      result: (
        <span>
          {tr('Tumpuan:', 'Support:')} D{stirrupDia}-{result.s_selected_support}
          <UnitSpan>mm</UnitSpan>
          <span className="mx-2 text-slate-400">·</span>
          {tr('Lapangan:', 'Mid-Span:')} D{stirrupDia}-{result.s_selected_field}
          <UnitSpan>mm</UnitSpan>
          <span className="mx-2 text-slate-400">·</span>
          ϕV<sub>n</sub> = {fmt2(convertForce(phiVn_support))}
          <UnitSpan>{symbols.force}</UnitSpan>
        </span>
      ),
      check: {
        passed: result.isSectionAdequate && result.s_selected_support <= result.s_max_code && phiVn_support >= result.Vu
      }
    }
  ];

  return (
    <div className="space-y-4">
      <VerificationTable rows={verificationRows} />

      <div className="space-y-3 pt-1">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            {tr('Rincian Perhitungan Desain Geser dan Sengkang', 'Shear & Stirrup Design Step-by-Step')}
          </h4>
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            {tr('4 Tahap Verifikasi', '4 Verification Steps')}
          </span>
        </div>
        {steps.map(step => (
          <CalculationStepCard key={step.number} step={step} />
        ))}
      </div>
    </div>
  );
};
