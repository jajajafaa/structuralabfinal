import React, { useState } from 'react';
import { ConcreteSectionType } from '../types/concrete';
import { useUnits } from '../context/UnitContext';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { calculateBeta1 } from '../services/concreteEngine';

interface CrossSectionVisualizerProps {
  sectionType: ConcreteSectionType;
  b: number;      // mm
  h: number;      // mm
  d: number;      // mm
  bw?: number;    // mm (for T/L)
  hf?: number;    // mm (for T/L)
  fc?: number;    // MPa
  fy?: number;    // MPa
  Es?: number;    // MPa
  cover?: number; // mm
  tensionCount: number;
  tensionDia: number;
  layers?: number;
  compressionCount?: number;
  compressionDia?: number;
  dPrime?: number;
  stirrupDia?: number;
  a?: number;     // Whitney stress block depth (mm)
  c?: number;     // Neutral axis depth (mm)
  beta1?: number;
  As?: number;    // mm2
  AsPrime?: number; // mm2
  eps_t?: number;
  fs_prime?: number; // MPa
}

export const ConcreteSectionVisualizer: React.FC<CrossSectionVisualizerProps> = ({
  sectionType,
  b,
  h,
  d,
  bw = 300,
  hf = 120,
  fc = 25,
  fy = 400,
  Es = 200000,
  cover = 40,
  tensionCount,
  tensionDia,
  layers = 1,
  compressionCount = 0,
  compressionDia = 16,
  dPrime = 65,
  stirrupDia = 10,
  a = 0,
  c = 0,
  beta1,
  As,
  AsPrime,
  eps_t,
  fs_prime
}) => {
  const { isDark } = useTheme();
  const { tr } = useLanguage();
  const { symbols, unitSystem, convertDim, convertForce, convertStress } = useUnits();
  const [showWhitneyDiagram, setShowWhitneyDiagram] = useState<boolean>(false);

  const fmtDim = (mm: number, dec = unitSystem === 'si' ? 0 : 2) => {
    if (!Number.isFinite(mm)) return '0';
    return String(Number(convertDim(mm).toFixed(dec)));
  };
  const fmtStress = (mpa: number, dec = unitSystem === 'si' ? 1 : 2) => {
    if (!Number.isFinite(mpa)) return '0';
    return String(Number(convertStress(mpa).toFixed(dec)));
  };
  const fmtForce = (kn: number, dec = 1) => {
    if (!Number.isFinite(kn)) return '0';
    return String(Number(convertForce(kn).toFixed(dec)));
  };

  // Safe derived engineering state for 4-panel synchronization
  const safeB = Math.max(50, Number.isFinite(b) ? b : 300);
  const safeH = Math.max(100, Number.isFinite(h) ? h : 550);
  const safeBw = Math.max(50, Number.isFinite(bw) ? bw : 300);
  const safeHf = Math.max(20, Math.min(safeH - 20, Number.isFinite(hf) ? hf : 120));
  const safeD = Math.max(40, Math.min(safeH - 15, Number.isFinite(d) && d > 0 ? d : safeH - cover - stirrupDia - tensionDia / 2));
  const safeDPrime = Math.max(20, Math.min(safeD - 20, Number.isFinite(dPrime) && dPrime > 0 ? dPrime : 65));
  const safeFc = Math.max(5, Number.isFinite(fc) && fc > 0 ? fc : 25);
  const safeFy = Math.max(100, Number.isFinite(fy) && fy > 0 ? fy : 400);
  const safeEs = Math.max(50000, Number.isFinite(Es) && Es > 0 ? Es : 200000);
  const safeBeta1 = Number.isFinite(beta1) && (beta1 || 0) > 0 ? (beta1 as number) : calculateBeta1(safeFc);

  const computedAs =
    Number.isFinite(As) && (As || 0) > 0
      ? (As as number)
      : Math.max(0, tensionCount) * ((Math.PI * Math.pow(tensionDia, 2)) / 4);
  const computedAsPrime =
    compressionCount > 0
      ? Number.isFinite(AsPrime) && (AsPrime || 0) > 0
        ? (AsPrime as number)
        : compressionCount * ((Math.PI * Math.pow(compressionDia, 2)) / 4)
      : 0;

  const fallbackA = (computedAs * safeFy) / (0.85 * safeFc * safeB);
  const safeA = Number.isFinite(a) && a > 0 ? a : fallbackA;
  const safeC = Number.isFinite(c) && c > 0 ? c : safeA / safeBeta1;
  const safeDt = Math.max(safeD, safeH - cover - stirrupDia - tensionDia / 2);
  const computedEpsT =
    Number.isFinite(eps_t) && (eps_t || 0) > 0
      ? (eps_t as number)
      : safeC > 0
      ? ((safeDt - safeC) / safeC) * 0.003
      : 0.005;
  const epsY = safeFy / safeEs;

  const isFlanged = sectionType === 't_beam' || sectionType === 'l_beam';
  const Cc_kN =
    isFlanged && safeA > safeHf
      ? (0.85 * safeFc * ((safeB - safeBw) * safeHf + safeA * safeBw)) / 1000
      : (0.85 * safeFc * safeA * safeB) / 1000;
  const effectiveFsPrime = Number.isFinite(fs_prime) ? Math.max(0, fs_prime as number) : safeFy;
  const Cs_kN = computedAsPrime > 0 ? (computedAsPrime * Math.max(0, effectiveFsPrime - 0.85 * safeFc)) / 1000 : 0;
  const C_total_kN = Cc_kN + Cs_kN;
  const T_kN = (computedAs * Math.min(safeFy, Math.max(0, computedEpsT) * safeEs)) / 1000;
  const leverArmZ = Math.max(0, safeD - safeA / 2);

  // Compact single-view dimensions (OFF state)
  const canvasWidth = 420;
  const canvasHeight = 360;
  const maxDim = Math.max(safeB, safeH, 600);
  const scale = 240.0 / maxDim;
  const originX = canvasWidth / 2;
  const originY = 50;
  const drawH = safeH * scale;
  const drawB = safeB * scale;
  const drawBw = safeBw * scale;
  const drawHf = safeHf * scale;

  // 4-panel expanded view dimensions (ON state)
  const wideW = 980;
  const wideH = 415;
  const topFiberY = 74;
  const beamDrawH = 228;
  const bottomFiberY = topFiberY + beamDrawH; // 302
  const scaleY = beamDrawH / safeH;

  const visualC = Math.max(8, Math.min(safeH * 0.96, safeC));
  const visualA = Math.max(6, Math.min(safeH * 0.94, safeA));
  const neutralAxisY = topFiberY + visualC * scaleY;
  const aBottomY = topFiberY + visualA * scaleY;
  const aCentroidY = topFiberY + (visualA / 2) * scaleY;
  const tensionBarY = topFiberY + safeD * scaleY;
  const compBarY = topFiberY + safeDPrime * scaleY;

  // Panel X coordinates
  const p1CenterX = 148;
  const p1BeamW = isFlanged
    ? Math.min(144, Math.max(88, (safeB / safeH) * beamDrawH))
    : Math.min(126, Math.max(70, (safeB / safeH) * beamDrawH));
  const p1WebW = isFlanged ? Math.max(44, Math.min(p1BeamW * 0.78, (safeBw / safeB) * p1BeamW)) : p1BeamW;
  const p1FlangeH = Math.max(16, Math.min(beamDrawH * 0.42, safeHf * scaleY));

  const p2AxisX = 382;
  const p3AxisX = 666;
  const p4AxisX = 824;

  // Theme-aware CAD colors
  const canvasBg = isDark ? '#0B1120' : '#F8FAFC';
  const textPrimary = isDark ? '#F1F5F9' : '#0F172A';
  const textMuted = isDark ? '#94A3B8' : '#64748B';
  const gridDivider = isDark ? '#1E293B' : '#E2E8F0';
  const concreteFill = isDark ? '#1E293B' : '#E2E8F0';
  const concreteStroke = isDark ? '#94A3B8' : '#475569';
  const neutralStroke = isDark ? '#FBBF24' : '#D97706';
  const compColor = isDark ? '#38BDF8' : '#0284C7';
  const tensColor = isDark ? '#FB7185' : '#E11D48';
  const whitneyStroke = isDark ? '#F87171' : '#DC2626';
  const actualStressStroke = isDark ? '#FB923C' : '#EA580C';
  const leverColor = isDark ? '#A78BFA' : '#7C3AED';

  return (
    <div className="bg-white dark:bg-slate-900/95 p-4 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 shadow-sm dark:shadow-xl flex flex-col items-center transition-all duration-300">
      {/* Cross-Section Card Header with Toggle Switch */}
      <div className="w-full flex flex-wrap items-center justify-between gap-2.5 text-xs text-[#64748B] dark:text-slate-400 mb-3 pb-2.5 border-b border-[#E2E8F0] dark:border-slate-800">
        <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3 font-mono">
          <span className="text-[#0369A1] dark:text-sky-400 font-semibold flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#0284C7] dark:bg-sky-400 shrink-0"></span>
            {tr('Penampang Melintang', 'Cross-Section')} (b={fmtDim(safeB)}{symbols.dim} × h={fmtDim(safeH)}{symbols.dim})
          </span>
          <span className="text-[#B45309] dark:text-amber-400 font-medium text-[11px]">
            d = {fmtDim(safeD, unitSystem === 'si' ? 1 : 2)} {symbols.dim} | d' = {fmtDim(safeDPrime, unitSystem === 'si' ? 1 : 2)} {symbols.dim}
          </span>
        </div>

        {/* ON / OFF Toggle Switch: Diagram Regangan & Tegangan Whitney */}
        <button
          type="button"
          role="switch"
          aria-checked={showWhitneyDiagram}
          onClick={() => setShowWhitneyDiagram(prev => !prev)}
          className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-xl border text-[11px] font-semibold transition-all duration-200 cursor-pointer select-none ${
            showWhitneyDiagram
              ? 'bg-sky-50 dark:bg-sky-500/15 border-[#0284C7] dark:border-sky-500/50 text-[#0369A1] dark:text-sky-300 shadow-xs'
              : 'bg-slate-50 dark:bg-slate-800/80 border-[#E2E8F0] dark:border-slate-700 text-[#475569] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
          title={tr(
            'Tampilkan atau sembunyikan 4 panel sinkron: Penampang, Regangan, Tegangan Aktual, dan Blok Tegangan Whitney',
            'Show or hide 4 synchronized panels: Cross-Section, Strain, Actual Stress, and Whitney Stress Block'
          )}
        >
          <span>{tr('Diagram Regangan & Tegangan Whitney', 'Strain & Whitney Stress Diagram')}</span>
          <span
            className={`relative inline-flex h-4 w-8 shrink-0 items-center rounded-full transition-colors duration-200 ${
              showWhitneyDiagram ? 'bg-[#0284C7] dark:bg-sky-500' : 'bg-slate-300 dark:bg-slate-600'
            }`}
          >
            <span
              className={`inline-block h-3 w-3 transform rounded-full bg-white shadow-xs transition-transform duration-200 ${
                showWhitneyDiagram ? 'translate-x-4' : 'translate-x-0.5'
              }`}
            />
          </span>
          <span
            className={`font-mono text-[10px] font-bold min-w-[22px] text-center ${
              showWhitneyDiagram ? 'text-[#0284C7] dark:text-sky-300' : 'text-[#64748B] dark:text-slate-400'
            }`}
          >
            {showWhitneyDiagram ? 'ON' : 'OFF'}
          </span>
        </button>
      </div>

      {/* Diagram Viewport Container (smoothly expands horizontally when ON) */}
      <div
        className={`w-full transition-all duration-300 ${
          showWhitneyDiagram ? 'overflow-x-auto' : 'flex justify-center'
        }`}
      >
        {!showWhitneyDiagram ? (
          /* ================= COMPACT SINGLE CROSS-SECTION VIEW (DEFAULT OFF) ================= */
          <svg
            data-pdf-svg="concrete-section"
            viewBox={`0 0 ${canvasWidth} ${canvasHeight}`}
            className="w-full h-auto max-w-[380px] select-none font-sans bg-[#F8FAFC] dark:bg-[#0B1120] rounded-xl border border-[#E2E8F0] dark:border-slate-800 transition-all duration-300"
          >
            <defs>
              <pattern id="concreteHatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1="0" y1="0" x2="0" y2="8" stroke={isDark ? '#334155' : '#CBD5E1'} strokeWidth="1" />
              </pattern>
            </defs>
            <rect width={canvasWidth} height={canvasHeight} fill={canvasBg} />

            {/* 1. Concrete Outline */}
            {sectionType === 'rectangular_single' || sectionType === 'rectangular_double' ? (
              <g>
                <rect
                  x={originX - drawB / 2}
                  y={originY}
                  width={drawB}
                  height={drawH}
                  fill={concreteFill}
                  stroke={concreteStroke}
                  strokeWidth="2.5"
                  rx="4"
                />
                {/* Stirrup Cage Outline */}
                {drawB > 28 && drawH > 28 && (
                  <rect
                    x={originX - drawB / 2 + Math.min(12, cover * scale)}
                    y={originY + Math.min(12, cover * scale)}
                    width={Math.max(8, drawB - 2 * Math.min(12, cover * scale))}
                    height={Math.max(8, drawH - 2 * Math.min(12, cover * scale))}
                    fill="none"
                    stroke={isDark ? '#64748B' : '#94A3B8'}
                    strokeWidth="1.2"
                    strokeDasharray="3 2"
                    rx="3"
                  />
                )}
                {/* Dimension Lines */}
                <line x1={originX - drawB / 2} y1={originY + drawH + 20} x2={originX + drawB / 2} y2={originY + drawH + 20} stroke={isDark ? '#94A3B8' : '#64748B'} strokeWidth="1.5" />
                <text x={originX} y={originY + drawH + 34} fill={textPrimary} fontSize="11" textAnchor="middle" fontWeight="bold">
                  b = {fmtDim(safeB)} {symbols.dim}
                </text>
              </g>
            ) : sectionType === 't_beam' ? (
              <g>
                <polygon
                  points={`
                    ${originX - drawB / 2},${originY}
                    ${originX + drawB / 2},${originY}
                    ${originX + drawB / 2},${originY + drawHf}
                    ${originX + drawBw / 2},${originY + drawHf}
                    ${originX + drawBw / 2},${originY + drawH}
                    ${originX - drawBw / 2},${originY + drawH}
                    ${originX - drawBw / 2},${originY + drawHf}
                    ${originX - drawB / 2},${originY + drawHf}
                  `}
                  fill={concreteFill}
                  stroke={concreteStroke}
                  strokeWidth="2.5"
                />
                <text x={originX} y={originY - 8} fill={isDark ? '#38BDF8' : '#0369A1'} fontSize="11" textAnchor="middle" fontWeight="bold">
                  be = {fmtDim(safeB)} {symbols.dim}
                </text>
                <text x={originX} y={originY + drawH + 24} fill={textPrimary} fontSize="10" textAnchor="middle" fontWeight="bold">
                  bw = {fmtDim(safeBw)} {symbols.dim}
                </text>
              </g>
            ) : (
              <g>
                <polygon
                  points={`
                    ${originX - drawB / 2},${originY}
                    ${originX + drawB / 2},${originY}
                    ${originX + drawB / 2},${originY + drawHf}
                    ${originX - drawB / 2 + drawBw},${originY + drawHf}
                    ${originX - drawB / 2 + drawBw},${originY + drawH}
                    ${originX - drawB / 2},${originY + drawH}
                  `}
                  fill={concreteFill}
                  stroke={concreteStroke}
                  strokeWidth="2.5"
                />
                <text x={originX} y={originY - 8} fill={isDark ? '#38BDF8' : '#0369A1'} fontSize="11" textAnchor="middle" fontWeight="bold">
                  be = {fmtDim(safeB)} {symbols.dim} ({tr('Balok L', 'L-Beam')})
                </text>
              </g>
            )}

            {/* 2. Whitney Stress Block & Neutral Axis Indicator */}
            {a > 0 && (
              <g>
                <rect
                  x={originX - (sectionType === 't_beam' ? drawBw / 2 : drawB / 2)}
                  y={originY}
                  width={sectionType === 't_beam' ? drawBw : drawB}
                  height={Math.min(drawH, a * scale)}
                  fill="#DC2626"
                  fillOpacity={isDark ? '0.26' : '0.18'}
                  stroke={whitneyStroke}
                  strokeWidth="1.5"
                  strokeDasharray="4 2"
                />
                {c > 0 && (
                  <g>
                    <line
                      x1={originX - drawB / 2 - 15}
                      y1={originY + c * scale}
                      x2={originX + drawB / 2 + 15}
                      y2={originY + c * scale}
                      stroke={neutralStroke}
                      strokeWidth="1.5"
                      strokeDasharray="6 3"
                    />
                    <text x={originX + drawB / 2 + 20} y={originY + c * scale + 3} fill={isDark ? '#FBBF24' : '#B45309'} fontSize="9" fontWeight="bold">
                      {tr('Garis Netral', 'Neutral Axis')} (c={fmtDim(c, unitSystem === 'si' ? 1 : 2)}{symbols.dim})
                    </text>
                  </g>
                )}
              </g>
            )}

            {/* 3. Height Dimension Line */}
            <line x1={originX - drawB / 2 - 25} y1={originY} x2={originX - drawB / 2 - 25} y2={originY + drawH} stroke={textMuted} strokeWidth="1.5" />
            <text
              x={originX - drawB / 2 - 32}
              y={originY + drawH / 2}
              fill={textPrimary}
              fontSize="11"
              fontWeight="bold"
              textAnchor="middle"
              transform={`rotate(-90 ${originX - drawB / 2 - 32} ${originY + drawH / 2})`}
            >
              h = {fmtDim(safeH)} {symbols.dim}
            </text>

            {/* 4. Compression Rebars (Top) */}
            {compressionCount > 0 && (
              <g>
                {Array.from({ length: compressionCount }).map((_, idx) => {
                  const activeWidth = (sectionType === 't_beam' ? drawBw : drawB) - 40;
                  const barX = originX - activeWidth / 2 + (idx / Math.max(1, compressionCount - 1)) * activeWidth;
                  const barY = originY + safeDPrime * scale;
                  return (
                    <circle
                      key={`comp-${idx}`}
                      cx={barX}
                      cy={barY}
                      r={Math.max(4, (compressionDia / 2.0) * scale)}
                      fill={compColor}
                      stroke={isDark ? '#0284C7' : '#0369A1'}
                      strokeWidth="1.5"
                    />
                  );
                })}
              </g>
            )}

            {/* 5. Tension Rebars (Bottom) */}
            {tensionCount > 0 && (
              <g>
                {layers === 1 ? (
                  Array.from({ length: tensionCount }).map((_, idx) => {
                    const activeWidth = (sectionType === 't_beam' ? drawBw : drawB) - 40;
                    const barX = originX - activeWidth / 2 + (idx / Math.max(1, tensionCount - 1)) * activeWidth;
                    const barY = originY + safeD * scale;
                    return (
                      <circle
                        key={`tens-${idx}`}
                        cx={barX}
                        cy={barY}
                        r={Math.max(4.5, (tensionDia / 2.0) * scale)}
                        fill={tensColor}
                        stroke={isDark ? '#E11D48' : '#9F1239'}
                        strokeWidth="1.5"
                      />
                    );
                  })
                ) : (
                  <>
                    {Array.from({ length: Math.ceil(tensionCount / 2) }).map((_, idx) => {
                      const activeWidth = (sectionType === 't_beam' ? drawBw : drawB) - 40;
                      const countL1 = Math.ceil(tensionCount / 2);
                      const barX = originX - activeWidth / 2 + (idx / Math.max(1, countL1 - 1)) * activeWidth;
                      const barY = originY + drawH - 30;
                      return (
                        <circle
                          key={`tens-l1-${idx}`}
                          cx={barX}
                          cy={barY}
                          r={Math.max(4.5, (tensionDia / 2.0) * scale)}
                          fill={tensColor}
                          stroke={isDark ? '#E11D48' : '#9F1239'}
                          strokeWidth="1.5"
                        />
                      );
                    })}
                    {Array.from({ length: Math.floor(tensionCount / 2) }).map((_, idx) => {
                      const activeWidth = (sectionType === 't_beam' ? drawBw : drawB) - 40;
                      const countL2 = Math.floor(tensionCount / 2);
                      const barX = originX - activeWidth / 2 + (idx / Math.max(1, countL2 - 1)) * activeWidth;
                      const barY = originY + drawH - 55;
                      return (
                        <circle
                          key={`tens-l2-${idx}`}
                          cx={barX}
                          cy={barY}
                          r={Math.max(4.5, (tensionDia / 2.0) * scale)}
                          fill={tensColor}
                          stroke={isDark ? '#E11D48' : '#9F1239'}
                          strokeWidth="1.5"
                        />
                      );
                    })}
                  </>
                )}
              </g>
            )}

            {/* Legend */}
            <g transform={`translate(${originX - 140}, ${canvasHeight - 25})`}>
              <circle cx="0" cy="0" r="5" fill={tensColor} />
              <text x="10" y="3" fill={isDark ? '#CBD5E1' : '#334155'} fontSize="10" fontWeight="600">
                {tr('Tarik', 'Tension')} ({tensionCount}D{tensionDia})
              </text>

              {compressionCount > 0 && (
                <>
                  <circle cx="120" cy="0" r="5" fill={compColor} />
                  <text x="130" y="3" fill={isDark ? '#CBD5E1' : '#334155'} fontSize="10" fontWeight="600">
                    {tr('Tekan', 'Compression')} ({compressionCount}D{compressionDia})
                  </text>
                </>
              )}

              {a > 0 && (
                <>
                  <rect x="220" y="-4" width="8" height="8" fill="#DC2626" fillOpacity="0.35" stroke={whitneyStroke} />
                  <text x="234" y="3" fill={isDark ? '#CBD5E1' : '#334155'} fontSize="10" fontWeight="600">
                    {tr('Blok Tekan', 'Stress Block')} (a={fmtDim(a, unitSystem === 'si' ? 1 : 2)}{symbols.dim})
                  </text>
                </>
              )}
            </g>
          </svg>
        ) : (
          /* ================= 4-PANEL SYNCHRONIZED ENGINEERING DIAGRAM (ON) ================= */
          <svg
            data-pdf-svg="concrete-section"
            viewBox={`0 0 ${wideW} ${wideH}`}
            className="w-full min-w-[740px] h-auto select-none font-sans bg-[#F8FAFC] dark:bg-[#0B1120] rounded-xl border border-[#E2E8F0] dark:border-slate-800 transition-all duration-300"
          >
            <defs>
              <linearGradient id="actualStressGrad" x1="1" y1="0" x2="0" y2="0">
                <stop offset="0%" stopColor={actualStressStroke} stopOpacity="0.10" />
                <stop offset="100%" stopColor={actualStressStroke} stopOpacity="0.34" />
              </linearGradient>
              <linearGradient id="whitneyBlockGrad" x1="1" y1="0" x2="0" y2="0">
                <stop offset="0%" stopColor={whitneyStroke} stopOpacity="0.14" />
                <stop offset="100%" stopColor={whitneyStroke} stopOpacity="0.32" />
              </linearGradient>
              <marker id="forceArrowLeft" viewBox="0 0 10 10" refX="2" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                <path d="M 10 1 L 0 5 L 10 9 z" fill={whitneyStroke} />
              </marker>
              <marker id="forceArrowRight" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                <path d="M 0 1 L 10 5 L 0 9 z" fill={tensColor} />
              </marker>
              <marker id="compSteelArrowLeft" viewBox="0 0 10 10" refX="2" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                <path d="M 10 1 L 0 5 L 10 9 z" fill={compColor} />
              </marker>
            </defs>

            <rect width={wideW} height={wideH} fill={canvasBg} />

            {/* Subtle Panel Column Dividers */}
            {[268, 520, 722].map((dx, i) => (
              <line
                key={`div-${i}`}
                x1={dx}
                y1={16}
                x2={dx}
                y2={wideH - 16}
                stroke={gridDivider}
                strokeWidth="1"
              />
            ))}

            {/* Panel Headers */}
            <g fontSize="11" fontWeight="bold" textAnchor="middle">
              <text x={142} y={28} fill={isDark ? '#38BDF8' : '#0369A1'}>
                {tr('1. Penampang Balok', '1. Beam Cross-Section')}
              </text>
              <text x={394} y={28} fill={isDark ? '#38BDF8' : '#0369A1'}>
                {tr('2. Diagram Regangan (ε)', '2. Strain Diagram (ε)')}
              </text>
              <text x={621} y={28} fill={actualStressStroke}>
                {tr('3. Tegangan Aktual Beton', '3. Actual Concrete Stress')}
              </text>
              <text x={850} y={28} fill={whitneyStroke}>
                {tr('4. Blok Tegangan Whitney', '4. Whitney Stress Block')}
              </text>
            </g>

            {/* ================= HORIZONTAL SYNCHRONIZATION DATUM LINES ================= */}
            {/* Top Compression Face (y = 0) */}
            <line
              x1={72}
              y1={topFiberY}
              x2={942}
              y2={topFiberY}
              stroke={textMuted}
              strokeWidth="1"
              strokeDasharray="4 4"
              opacity="0.5"
            />
            <text x={274} y={topFiberY - 5} fill={textMuted} fontSize="8.5" fontFamily="monospace">
              {tr('Serat Tekan Atas', 'Top Comp. Fiber')}
            </text>

            {/* Neutral Axis Line (y = c) */}
            <line
              x1={72}
              y1={neutralAxisY}
              x2={942}
              y2={neutralAxisY}
              stroke={neutralStroke}
              strokeWidth="1.4"
              strokeDasharray="8 3 2 3"
              opacity="0.9"
            />
            <rect
              x={272}
              y={neutralAxisY - 13}
              width="72"
              height="11"
              rx="2"
              fill={canvasBg}
              opacity="0.9"
            />
            <text x={274} y={neutralAxisY - 5} fill={neutralStroke} fontSize="8.5" fontFamily="monospace" fontWeight="bold">
              N.A. (c={fmtDim(safeC, 1)})
            </text>

            {/* Tension Rebar Centroid Line (y = d) */}
            <line
              x1={72}
              y1={tensionBarY}
              x2={942}
              y2={tensionBarY}
              stroke={tensColor}
              strokeWidth="1"
              strokeDasharray="4 3"
              opacity="0.55"
            />

            {/* Bottom Concrete Fiber Line (y = h) */}
            <line
              x1={72}
              y1={bottomFiberY}
              x2={900}
              y2={bottomFiberY}
              stroke={textMuted}
              strokeWidth="0.9"
              strokeDasharray="3 4"
              opacity="0.35"
            />

            {/* ================= PANEL 1: CROSS-SECTION ================= */}
            <g>
              {/* Concrete Shape */}
              {!isFlanged ? (
                <rect
                  x={p1CenterX - p1BeamW / 2}
                  y={topFiberY}
                  width={p1BeamW}
                  height={beamDrawH}
                  fill={concreteFill}
                  stroke={concreteStroke}
                  strokeWidth="2"
                  rx="3"
                />
              ) : sectionType === 't_beam' ? (
                <polygon
                  points={`
                    ${p1CenterX - p1BeamW / 2},${topFiberY}
                    ${p1CenterX + p1BeamW / 2},${topFiberY}
                    ${p1CenterX + p1BeamW / 2},${topFiberY + p1FlangeH}
                    ${p1CenterX + p1WebW / 2},${topFiberY + p1FlangeH}
                    ${p1CenterX + p1WebW / 2},${bottomFiberY}
                    ${p1CenterX - p1WebW / 2},${bottomFiberY}
                    ${p1CenterX - p1WebW / 2},${topFiberY + p1FlangeH}
                    ${p1CenterX - p1BeamW / 2},${topFiberY + p1FlangeH}
                  `}
                  fill={concreteFill}
                  stroke={concreteStroke}
                  strokeWidth="2"
                />
              ) : (
                <polygon
                  points={`
                    ${p1CenterX - p1BeamW / 2},${topFiberY}
                    ${p1CenterX + p1BeamW / 2},${topFiberY}
                    ${p1CenterX + p1BeamW / 2},${topFiberY + p1FlangeH}
                    ${p1CenterX - p1BeamW / 2 + p1WebW},${topFiberY + p1FlangeH}
                    ${p1CenterX - p1BeamW / 2 + p1WebW},${bottomFiberY}
                    ${p1CenterX - p1BeamW / 2},${bottomFiberY}
                  `}
                  fill={concreteFill}
                  stroke={concreteStroke}
                  strokeWidth="2"
                />
              )}

              {/* Compression Zone Tint inside Section (depth a) */}
              {!isFlanged ? (
                <rect
                  x={p1CenterX - p1BeamW / 2 + 1}
                  y={topFiberY + 1}
                  width={p1BeamW - 2}
                  height={Math.max(2, aBottomY - topFiberY - 1)}
                  fill="#DC2626"
                  fillOpacity={isDark ? '0.24' : '0.16'}
                />
              ) : sectionType === 't_beam' ? (
                <>
                  <rect
                    x={p1CenterX - p1BeamW / 2 + 1}
                    y={topFiberY + 1}
                    width={p1BeamW - 2}
                    height={Math.min(p1FlangeH, Math.max(2, aBottomY - topFiberY)) - 1}
                    fill="#DC2626"
                    fillOpacity={isDark ? '0.24' : '0.16'}
                  />
                  {aBottomY > topFiberY + p1FlangeH && (
                    <rect
                      x={p1CenterX - p1WebW / 2 + 1}
                      y={topFiberY + p1FlangeH}
                      width={p1WebW - 2}
                      height={aBottomY - (topFiberY + p1FlangeH)}
                      fill="#DC2626"
                      fillOpacity={isDark ? '0.24' : '0.16'}
                    />
                  )}
                </>
              ) : (
                <>
                  <rect
                    x={p1CenterX - p1BeamW / 2 + 1}
                    y={topFiberY + 1}
                    width={p1BeamW - 2}
                    height={Math.min(p1FlangeH, Math.max(2, aBottomY - topFiberY)) - 1}
                    fill="#DC2626"
                    fillOpacity={isDark ? '0.24' : '0.16'}
                  />
                  {aBottomY > topFiberY + p1FlangeH && (
                    <rect
                      x={p1CenterX - p1BeamW / 2 + 1}
                      y={topFiberY + p1FlangeH}
                      width={p1WebW - 2}
                      height={aBottomY - (topFiberY + p1FlangeH)}
                      fill="#DC2626"
                      fillOpacity={isDark ? '0.24' : '0.16'}
                    />
                  )}
                </>
              )}

              {/* Stirrup Cage */}
              {(() => {
                const stirrupW = isFlanged ? p1WebW - 14 : p1BeamW - 14;
                const stirrupX =
                  sectionType === 'l_beam'
                    ? p1CenterX - p1BeamW / 2 + 7
                    : p1CenterX - stirrupW / 2;
                return (
                  <rect
                    x={stirrupX}
                    y={topFiberY + 7}
                    width={Math.max(12, stirrupW)}
                    height={beamDrawH - 14}
                    fill="none"
                    stroke={isDark ? '#64748B' : '#94A3B8'}
                    strokeWidth="1.2"
                    strokeDasharray="3 2"
                    rx="3"
                  />
                );
              })()}

              {/* Compression Rebars (As') */}
              {compressionCount > 0 && (() => {
                const activeW = (isFlanged ? p1WebW : p1BeamW) - 24;
                const startX =
                  sectionType === 'l_beam'
                    ? p1CenterX - p1BeamW / 2 + 12
                    : p1CenterX - activeW / 2;
                return Array.from({ length: compressionCount }).map((_, idx) => {
                  const barX =
                    compressionCount === 1
                      ? startX + activeW / 2
                      : startX + (idx / (compressionCount - 1)) * activeW;
                  return (
                    <circle
                      key={`p1-comp-${idx}`}
                      cx={barX}
                      cy={compBarY}
                      r={Math.max(3.5, Math.min(6, (compressionDia / 2) * scaleY * 1.15))}
                      fill={compColor}
                      stroke={isDark ? '#0369A1' : '#075985'}
                      strokeWidth="1.2"
                    />
                  );
                });
              })()}

              {/* Tension Rebars (As) centered on tensionBarY */}
              {tensionCount > 0 && (() => {
                const activeW = (isFlanged ? p1WebW : p1BeamW) - 24;
                const startX =
                  sectionType === 'l_beam'
                    ? p1CenterX - p1BeamW / 2 + 12
                    : p1CenterX - activeW / 2;
                const barR = Math.max(4, Math.min(6.8, (tensionDia / 2) * scaleY * 1.15));
                if (layers === 1) {
                  return Array.from({ length: tensionCount }).map((_, idx) => {
                    const barX =
                      tensionCount === 1
                        ? startX + activeW / 2
                        : startX + (idx / (tensionCount - 1)) * activeW;
                    return (
                      <circle
                        key={`p1-t-${idx}`}
                        cx={barX}
                        cy={tensionBarY}
                        r={barR}
                        fill={tensColor}
                        stroke={isDark ? '#BE123C' : '#9F1239'}
                        strokeWidth="1.2"
                      />
                    );
                  });
                }
                const n1 = Math.ceil(tensionCount / 2);
                const n2 = Math.floor(tensionCount / 2);
                const layerGap = Math.min(12, Math.max(8, barR * 2.2));
                return (
                  <>
                    {Array.from({ length: n1 }).map((_, idx) => {
                      const barX = n1 === 1 ? startX + activeW / 2 : startX + (idx / (n1 - 1)) * activeW;
                      return (
                        <circle
                          key={`p1-t1-${idx}`}
                          cx={barX}
                          cy={tensionBarY + layerGap / 2}
                          r={barR}
                          fill={tensColor}
                          stroke={isDark ? '#BE123C' : '#9F1239'}
                          strokeWidth="1.2"
                        />
                      );
                    })}
                    {Array.from({ length: n2 }).map((_, idx) => {
                      const barX = n2 === 1 ? startX + activeW / 2 : startX + (idx / (n2 - 1)) * activeW;
                      return (
                        <circle
                          key={`p1-t2-${idx}`}
                          cx={barX}
                          cy={tensionBarY - layerGap / 2}
                          r={barR}
                          fill={tensColor}
                          stroke={isDark ? '#BE123C' : '#9F1239'}
                          strokeWidth="1.2"
                        />
                      );
                    })}
                  </>
                );
              })()}

              {/* Left Dimension h */}
              <line x1={38} y1={topFiberY} x2={38} y2={bottomFiberY} stroke={textMuted} strokeWidth="1.3" />
              <line x1={34} y1={topFiberY} x2={42} y2={topFiberY} stroke={textMuted} strokeWidth="1.3" />
              <line x1={34} y1={bottomFiberY} x2={42} y2={bottomFiberY} stroke={textMuted} strokeWidth="1.3" />
              <text
                x={27}
                y={(topFiberY + bottomFiberY) / 2}
                fill={textPrimary}
                fontSize="10"
                fontWeight="bold"
                textAnchor="middle"
                transform={`rotate(-90 27 ${(topFiberY + bottomFiberY) / 2})`}
              >
                h = {fmtDim(safeH)} {symbols.dim}
              </text>

              {/* Inner Left Dimension d */}
              <line x1={62} y1={topFiberY} x2={62} y2={tensionBarY} stroke={isDark ? '#38BDF8' : '#0284C7'} strokeWidth="1.2" />
              <line x1={58} y1={topFiberY} x2={66} y2={topFiberY} stroke={isDark ? '#38BDF8' : '#0284C7'} strokeWidth="1.2" />
              <line x1={58} y1={tensionBarY} x2={66} y2={tensionBarY} stroke={isDark ? '#38BDF8' : '#0284C7'} strokeWidth="1.2" />
              <text
                x={54}
                y={(topFiberY + tensionBarY) / 2}
                fill={isDark ? '#38BDF8' : '#0369A1'}
                fontSize="9.5"
                fontWeight="bold"
                textAnchor="middle"
                transform={`rotate(-90 54 ${(topFiberY + tensionBarY) / 2})`}
              >
                d = {fmtDim(safeD, 1)}
              </text>

              {/* Right Side Dimension c */}
              <line x1={230} y1={topFiberY} x2={230} y2={neutralAxisY} stroke={neutralStroke} strokeWidth="1.3" />
              <line x1={226} y1={topFiberY} x2={234} y2={topFiberY} stroke={neutralStroke} strokeWidth="1.3" />
              <line x1={226} y1={neutralAxisY} x2={234} y2={neutralAxisY} stroke={neutralStroke} strokeWidth="1.3" />
              <text
                x={247}
                y={Math.max(topFiberY + 12, (topFiberY + neutralAxisY) / 2 + 3)}
                fill={neutralStroke}
                fontSize="9"
                fontFamily="monospace"
                fontWeight="bold"
                textAnchor="middle"
              >
                c={fmtDim(safeC, 1)}
              </text>

              {/* Width & Rebar Label */}
              <line
                x1={p1CenterX - p1BeamW / 2}
                y1={bottomFiberY + 14}
                x2={p1CenterX + p1BeamW / 2}
                y2={bottomFiberY + 14}
                stroke={textMuted}
                strokeWidth="1.2"
              />
              <text x={p1CenterX} y={bottomFiberY + 28} fill={textPrimary} fontSize="10" fontWeight="bold" textAnchor="middle">
                {isFlanged ? `be=${fmtDim(safeB)}, bw=${fmtDim(safeBw)}` : `b = ${fmtDim(safeB)} ${symbols.dim}`}
              </text>
              <text x={p1CenterX} y={bottomFiberY + 44} fill={tensColor} fontSize="9.5" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
                As = {tensionCount}D{tensionDia} ({computedAs.toFixed(0)} mm²)
              </text>
              {compressionCount > 0 && (
                <text x={p1CenterX} y={topFiberY - 10} fill={compColor} fontSize="9" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
                  As' = {compressionCount}D{compressionDia}
                </text>
              )}
            </g>

            {/* ================= PANEL 2: LINEAR STRAIN PROFILE ================= */}
            {(() => {
              const compW = 48; // ε_cu = 0.003 to the left
              const tensW = Math.min(88, Math.max(18, compW * (computedEpsT / 0.003)));
              const steelYielded = computedEpsT >= epsY;
              const tensionControlled = computedEpsT >= 0.005;

              // Slope from (p2AxisX - compW, topFiberY) through (p2AxisX, neutralAxisY)
              const botRatio = (bottomFiberY - neutralAxisY) / Math.max(1, neutralAxisY - topFiberY);
              const botW = Math.min(96, compW * botRatio);

              return (
                <g>
                  {/* Zero Strain Vertical Reference Axis */}
                  <line x1={p2AxisX} y1={topFiberY} x2={p2AxisX} y2={bottomFiberY} stroke={textPrimary} strokeWidth="1.5" />

                  {/* Compression Strain Triangle (Left of Axis) */}
                  <polygon
                    points={`${p2AxisX},${topFiberY} ${p2AxisX - compW},${topFiberY} ${p2AxisX},${neutralAxisY}`}
                    fill={compColor}
                    fillOpacity={isDark ? '0.26' : '0.18'}
                    stroke={compColor}
                    strokeWidth="1.5"
                  />

                  {/* Tension Strain Triangle up to rebar centroid d (Right of Axis) */}
                  <polygon
                    points={`${p2AxisX},${neutralAxisY} ${p2AxisX + tensW},${tensionBarY} ${p2AxisX},${tensionBarY}`}
                    fill={tensColor}
                    fillOpacity={isDark ? '0.24' : '0.16'}
                  />

                  {/* Continuous Linear Strain Line (topFiber -> NA -> rebar d -> bottomFiber dashed) */}
                  <line
                    x1={p2AxisX - compW}
                    y1={topFiberY}
                    x2={p2AxisX + tensW}
                    y2={tensionBarY}
                    stroke={isDark ? '#E2E8F0' : '#0F172A'}
                    strokeWidth="2"
                  />
                  <line
                    x1={p2AxisX + tensW}
                    y1={tensionBarY}
                    x2={p2AxisX + botW}
                    y2={bottomFiberY}
                    stroke={textMuted}
                    strokeWidth="1.3"
                    strokeDasharray="3 2"
                  />

                  {/* Top Fiber Strain Dot & Label */}
                  <circle cx={p2AxisX - compW} cy={topFiberY} r="3" fill={compColor} />
                  <text x={p2AxisX - compW - 4} y={topFiberY - 8} fill={compColor} fontSize="9.5" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
                    ε_cu = 0.003
                  </text>

                  {/* Neutral Axis Zero-Strain Node */}
                  <circle cx={p2AxisX} cy={neutralAxisY} r="3.2" fill={neutralStroke} stroke={canvasBg} strokeWidth="1" />

                  {/* Compression Steel Strain Tick if doubly reinforced */}
                  {compressionCount > 0 && safeC > safeDPrime && (() => {
                    const compSteelW = compW * ((neutralAxisY - compBarY) / Math.max(1, neutralAxisY - topFiberY));
                    const epsPrime = ((safeC - safeDPrime) / safeC) * 0.003;
                    return (
                      <g>
                        <line x1={p2AxisX} y1={compBarY} x2={p2AxisX - compSteelW} y2={compBarY} stroke={compColor} strokeWidth="1.2" strokeDasharray="2 2" />
                        <circle cx={p2AxisX - compSteelW} cy={compBarY} r="2.5" fill={compColor} />
                        <text x={p2AxisX - compSteelW - 4} y={compBarY + 3} fill={compColor} fontSize="8" fontFamily="monospace" textAnchor="end">
                          ε's={epsPrime.toFixed(4)}
                        </text>
                      </g>
                    );
                  })()}

                  {/* Tension Strain Arrow & Label at d */}
                  <line x1={p2AxisX} y1={tensionBarY} x2={p2AxisX + tensW} y2={tensionBarY} stroke={tensColor} strokeWidth="1.5" />
                  <circle cx={p2AxisX + tensW} cy={tensionBarY} r="3.2" fill={tensColor} />
                  <text
                    x={Math.min(510, p2AxisX + tensW + 5)}
                    y={tensionBarY - 6}
                    fill={tensColor}
                    fontSize="9.5"
                    fontFamily="monospace"
                    fontWeight="bold"
                    textAnchor={tensW > 64 ? 'end' : 'start'}
                  >
                    ε_t={computedEpsT.toFixed(4)}
                  </text>

                  {/* Strain Yield Comparison Badge */}
                  <rect
                    x={286}
                    y={bottomFiberY + 18}
                    width="218"
                    height="36"
                    rx="7"
                    fill={
                      tensionControlled
                        ? isDark
                          ? '#064E3B'
                          : '#ECFDF5'
                        : steelYielded
                        ? isDark
                          ? '#451A03'
                          : '#FFFBEB'
                        : isDark
                        ? '#4C0519'
                        : '#FFF1F2'
                    }
                    stroke={
                      tensionControlled
                        ? isDark
                          ? '#10B981'
                          : '#059669'
                        : steelYielded
                        ? neutralStroke
                        : tensColor
                    }
                    strokeWidth="1"
                  />
                  <text
                    x={395}
                    y={bottomFiberY + 33}
                    fill={
                      tensionControlled
                        ? isDark
                          ? '#6EE7B7'
                          : '#047857'
                        : steelYielded
                        ? isDark
                          ? '#FDE68A'
                          : '#B45309'
                        : isDark
                        ? '#FDA4AF'
                        : '#BE123C'
                    }
                    fontSize="9"
                    fontFamily="monospace"
                    fontWeight="bold"
                    textAnchor="middle"
                  >
                    ε_t ({computedEpsT.toFixed(4)}) {steelYielded ? '≥' : '<'} ε_y ({epsY.toFixed(4)})
                  </text>
                  <text
                    x={395}
                    y={bottomFiberY + 46}
                    fill={textMuted}
                    fontSize="8.5"
                    fontWeight="600"
                    textAnchor="middle"
                  >
                    {tensionControlled
                      ? tr('Terkendali Tarik (Daktail, φ = 0.90)', 'Tension-Controlled (Ductile, φ = 0.90)')
                      : computedEpsT >= 0.004
                      ? tr('Zona Transisi (Baja Sudah Leleh)', 'Transition Zone (Steel Yielded)')
                      : steelYielded
                      ? tr('Zona Transisi (ε_t < 0.004)', 'Transition Zone (ε_t < 0.004)')
                      : tr('Terkendali Tekan (Belum Leleh)', 'Compression-Controlled (Not Yielded)')}
                  </text>
                </g>
              );
            })()}

            {/* ================= PANEL 3: ACTUAL CURVED STRESS DISTRIBUTION ================= */}
            {(() => {
              const peakW = 72; // represents f'c leftward
              const cSpan = Math.max(12, neutralAxisY - topFiberY);
              const tipX = p3AxisX - peakW * 0.88;
              const ctrl1X = p3AxisX - peakW * 1.12;
              const ctrl1Y = topFiberY + cSpan * 0.28;
              const ctrl2X = p3AxisX - peakW * 0.72;
              const ctrl2Y = topFiberY + cSpan * 0.68;

              const curvePath = [
                `M ${p3AxisX} ${topFiberY}`,
                `L ${tipX} ${topFiberY}`,
                `C ${ctrl1X} ${ctrl1Y}, ${ctrl2X} ${ctrl2Y}, ${p3AxisX} ${neutralAxisY}`,
                'Z'
              ].join(' ');

              return (
                <g>
                  {/* Zero Stress Vertical Reference Axis */}
                  <line x1={p3AxisX} y1={topFiberY} x2={p3AxisX} y2={bottomFiberY} stroke={textPrimary} strokeWidth="1.5" />

                  {/* Parabolic Compression Stress Profile above Neutral Axis */}
                  <path
                    d={curvePath}
                    fill="url(#actualStressGrad)"
                    stroke={actualStressStroke}
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />

                  {/* Internal Compression Stress Arrows */}
                  {[0.18, 0.42, 0.66].map((frac, idx) => {
                    const ay = topFiberY + cSpan * frac;
                    const arrowLen = peakW * (frac < 0.35 ? 0.88 : frac < 0.55 ? 0.74 : 0.48);
                    return (
                      <line
                        key={`act-arr-${idx}`}
                        x1={p3AxisX}
                        y1={ay}
                        x2={p3AxisX - arrowLen + 4}
                        y2={ay}
                        stroke={actualStressStroke}
                        strokeWidth="1.1"
                        opacity="0.7"
                      />
                    );
                  })}

                  {/* Peak Stress Callout */}
                  <line
                    x1={p3AxisX - peakW}
                    y1={topFiberY - 6}
                    x2={p3AxisX - peakW}
                    y2={topFiberY + cSpan * 0.30}
                    stroke={actualStressStroke}
                    strokeWidth="1"
                    strokeDasharray="2 2"
                  />
                  <text x={p3AxisX - peakW * 0.52} y={topFiberY - 10} fill={actualStressStroke} fontSize="9.5" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
                    f'c = {fmtStress(safeFc)} {symbols.stress}
                  </text>

                  {/* Cracked Tension Concrete Annotation */}
                  <text x={621} y={(neutralAxisY + bottomFiberY) / 2 - 4} fill={textMuted} fontSize="8.8" textAnchor="middle" fontStyle="italic">
                    {tr('Beton tarik retak', 'Cracked tension concrete')}
                  </text>
                  <text x={621} y={(neutralAxisY + bottomFiberY) / 2 + 9} fill={textMuted} fontSize="8.5" textAnchor="middle" fontStyle="italic">
                    {tr('(diabaikan)', '(ignored)')}
                  </text>

                  {/* Steel Tension Stress Vector at d */}
                  <line x1={p3AxisX} y1={tensionBarY} x2={p3AxisX + 28} y2={tensionBarY} stroke={tensColor} strokeWidth="2" markerEnd="url(#forceArrowRight)" />
                  <text x={p3AxisX + 10} y={tensionBarY - 7} fill={tensColor} fontSize="8.8" fontFamily="monospace" fontWeight="bold">
                    fs = {fmtStress(Math.min(safeFy, computedEpsT * safeEs), 0)}
                  </text>
                </g>
              );
            })()}

            {/* ================= PANEL 4: WHITNEY EQUIVALENT STRESS BLOCK ================= */}
            {(() => {
              const blockW = 58; // 0.85 * f'c leftward from p4AxisX
              const blockLeftX = p4AxisX - blockW;
              const blockH = Math.max(4, aBottomY - topFiberY);
              const labelC_Y = Math.max(topFiberY + 10, aCentroidY);
              const labelT_Y = tensionBarY;
              const zMidY = (aCentroidY + tensionBarY) / 2;

              return (
                <g>
                  {/* Zero Stress Vertical Reference Axis */}
                  <line x1={p4AxisX} y1={topFiberY} x2={p4AxisX} y2={bottomFiberY} stroke={textPrimary} strokeWidth="1.5" />

                  {/* Whitney Rectangular Stress Block (width = 0.85 f'c, depth = a = beta1 * c) */}
                  <rect
                    x={blockLeftX}
                    y={topFiberY}
                    width={blockW}
                    height={blockH}
                    fill="url(#whitneyBlockGrad)"
                    stroke={whitneyStroke}
                    strokeWidth="2"
                  />

                  {/* Stress Intensity Label 0.85 f'c */}
                  <text
                    x={blockLeftX + blockW / 2}
                    y={topFiberY - 10}
                    fill={whitneyStroke}
                    fontSize="9.5"
                    fontFamily="monospace"
                    fontWeight="bold"
                    textAnchor="middle"
                  >
                    0.85f'c = {fmtStress(0.85 * safeFc)}
                  </text>

                  {/* Depth Dimension a = beta1 * c on left of Whitney block */}
                  <line x1={blockLeftX - 10} y1={topFiberY} x2={blockLeftX - 10} y2={aBottomY} stroke={whitneyStroke} strokeWidth="1.3" />
                  <line x1={blockLeftX - 14} y1={topFiberY} x2={blockLeftX - 6} y2={topFiberY} stroke={whitneyStroke} strokeWidth="1.3" />
                  <line x1={blockLeftX - 14} y1={aBottomY} x2={blockLeftX - 6} y2={aBottomY} stroke={whitneyStroke} strokeWidth="1.3" />
                  <text
                    x={blockLeftX - 14}
                    y={(topFiberY + aBottomY) / 2 + 3}
                    fill={whitneyStroke}
                    fontSize="8.8"
                    fontFamily="monospace"
                    fontWeight="bold"
                    textAnchor="end"
                  >
                    a={fmtDim(safeA, 1)}
                  </text>

                  {/* Centroid Marker at a/2 */}
                  <circle cx={blockLeftX + blockW / 2} cy={aCentroidY} r="3" fill={whitneyStroke} stroke={canvasBg} strokeWidth="1" />
                  <text
                    x={blockLeftX + blockW / 2}
                    y={aCentroidY - 6}
                    fill={whitneyStroke}
                    fontSize="8"
                    fontFamily="monospace"
                    fontWeight="bold"
                    textAnchor="middle"
                  >
                    a/2
                  </text>

                  {/* Resultant Compressive Force Arrow C (pointing left into block at y = a/2) */}
                  <line
                    x1={p4AxisX + 42}
                    y1={aCentroidY}
                    x2={p4AxisX + 4}
                    y2={aCentroidY}
                    stroke={whitneyStroke}
                    strokeWidth="2.4"
                    markerEnd="url(#forceArrowLeft)"
                  />
                  <text x={p4AxisX + 46} y={labelC_Y - 2} fill={whitneyStroke} fontSize="9.2" fontFamily="monospace" fontWeight="bold">
                    C = 0.85f'c·a·b
                  </text>
                  <text x={p4AxisX + 46} y={labelC_Y + 10} fill={textPrimary} fontSize="9.5" fontFamily="monospace" fontWeight="bold">
                    = {fmtForce(C_total_kN)} {symbols.force}
                  </text>

                  {/* Optional Compression Steel Resultant Cs if doubly reinforced */}
                  {compressionCount > 0 && Cs_kN > 0 && Math.abs(compBarY - aCentroidY) > 14 && (
                    <g>
                      <line
                        x1={p4AxisX + 34}
                        y1={compBarY}
                        x2={p4AxisX + 4}
                        y2={compBarY}
                        stroke={compColor}
                        strokeWidth="1.8"
                        markerEnd="url(#compSteelArrowLeft)"
                      />
                      <text x={p4AxisX + 38} y={compBarY + 3} fill={compColor} fontSize="8.5" fontFamily="monospace" fontWeight="bold">
                        Cs={fmtForce(Cs_kN)}{symbols.force}
                      </text>
                    </g>
                  )}

                  {/* Resultant Tensile Force Arrow T (aligned with tension steel centroid d) */}
                  <line
                    x1={p4AxisX}
                    y1={tensionBarY}
                    x2={p4AxisX + 40}
                    y2={tensionBarY}
                    stroke={tensColor}
                    strokeWidth="2.4"
                    markerEnd="url(#forceArrowRight)"
                  />
                  <text x={p4AxisX + 46} y={labelT_Y - 2} fill={tensColor} fontSize="9.2" fontFamily="monospace" fontWeight="bold">
                    T = As·fy
                  </text>
                  <text x={p4AxisX + 46} y={labelT_Y + 10} fill={textPrimary} fontSize="9.5" fontFamily="monospace" fontWeight="bold">
                    = {fmtForce(T_kN)} {symbols.force}
                  </text>

                  {/* Vertical Internal Lever Arm z = d - a/2 */}
                  <line x1={960} y1={aCentroidY} x2={960} y2={tensionBarY} stroke={leverColor} strokeWidth="1.5" />
                  <line x1={954} y1={aCentroidY} x2={966} y2={aCentroidY} stroke={leverColor} strokeWidth="1.5" />
                  <line x1={954} y1={tensionBarY} x2={966} y2={tensionBarY} stroke={leverColor} strokeWidth="1.5" />
                  <line x1={p4AxisX + 120} y1={aCentroidY} x2={954} y2={aCentroidY} stroke={leverColor} strokeWidth="0.8" strokeDasharray="2 2" opacity="0.55" />
                  <line x1={p4AxisX + 105} y1={tensionBarY} x2={954} y2={tensionBarY} stroke={leverColor} strokeWidth="0.8" strokeDasharray="2 2" opacity="0.55" />

                  <rect
                    x={868}
                    y={zMidY - 15}
                    width="86"
                    height="30"
                    rx="6"
                    fill={isDark ? '#2E1065' : '#F5F3FF'}
                    stroke={leverColor}
                    strokeWidth="1"
                  />
                  <text x={911} y={zMidY - 2} fill={isDark ? '#DDD6FE' : '#5B21B6'} fontSize="8.8" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
                    z = d - a/2
                  </text>
                  <text x={911} y={zMidY + 10} fill={textPrimary} fontSize="9" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
                    {fmtDim(leverArmZ, 1)} {symbols.dim}
                  </text>

                  {/* Whitney Equation Summary Pill */}
                  <text x={850} y={bottomFiberY + 28} fill={textMuted} fontSize="9" fontFamily="monospace" textAnchor="middle">
                    a = β₁·c = {safeBeta1.toFixed(2)} × {fmtDim(safeC, 1)} = {fmtDim(safeA, 1)} {symbols.dim}
                  </text>
                  <text x={850} y={bottomFiberY + 43} fill={isDark ? '#34D399' : '#047857'} fontSize="9" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
                    Mn = C · (d - a/2) = T · z
                  </text>
                </g>
              );
            })()}
          </svg>
        )}
      </div>
    </div>
  );
};

