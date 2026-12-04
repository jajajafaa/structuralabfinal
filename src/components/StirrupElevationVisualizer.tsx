import React from 'react';
import { StirrupArrangement } from '../types/concrete';
import { useUnits } from '../context/UnitContext';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';

interface StirrupElevationVisualizerProps {
  spanL: number; // m
  h: number;     // mm
  bw: number;    // mm
  zones: StirrupArrangement[];
  supportWidth?: number; // mm
  totalStirrupCount?: number;
  longitudinalSuspenderBars?: string;
}

export const StirrupElevationVisualizer: React.FC<StirrupElevationVisualizerProps> = ({
  spanL,
  h,
  bw,
  zones,
  supportWidth = 400,
  totalStirrupCount,
  longitudinalSuspenderBars
}) => {
  const { isDark } = useTheme();
  const { tr } = useLanguage();
  const { symbols, unitSystem, convertLength, convertDim } = useUnits();
  const fmtVal = (v: number, dec = 2) => String(Number(v.toFixed(dec)));

  const safeSpanL = Math.max(0.5, spanL || 6);
  const supportZone = zones[0];
  const fieldZone = zones[1] ?? zones[0];

  // Clamp support zone length so it never exceeds half-span
  const supportEndM = supportZone
    ? Math.min(safeSpanL * 0.48, Math.max(0.1, supportZone.rangeTo))
    : safeSpanL * 0.25;
  const fieldStartM = supportEndM;
  const fieldEndM = safeSpanL - supportEndM;
  const fieldLengthM = Math.max(0, fieldEndM - fieldStartM);

  const dimDec = unitSystem === 'si' ? 0 : 1;
  const supportCode = supportZone
    ? `D${supportZone.diameter}-${fmtVal(convertDim(supportZone.spacing), dimDec)}`
    : '-';
  const fieldCode = fieldZone
    ? `D${fieldZone.diameter}-${fmtVal(convertDim(fieldZone.spacing), dimDec)}`
    : '-';

  // SVG layout dimensions (fits fluidly inside any container width without clipping or horizontal scroll)
  const width = 800;
  const height = 278;
  const padX = 72;
  const usableWidth = width - 2 * padX;
  const beamTop = 94;
  const beamDrawH = 92;
  const beamBottom = beamTop + beamDrawH;

  const toX = (m: number) => padX + (Math.min(safeSpanL, Math.max(0, m)) / safeSpanL) * usableWidth;
  const pxPerMeter = usableWidth / safeSpanL;

  // Compute physically proportional stirrup X positions across Left Support, Center Field, and Right Support
  const stirrupCoords = React.useMemo(() => {
    const sSupportM = Math.max(0.03, (supportZone?.spacing ?? 100) / 1000);
    const sFieldM = Math.max(0.05, (fieldZone?.spacing ?? 250) / 1000);

    // Ensure readable minimum pixel gap on very long spans while strictly preserving sField / sSupport ratio
    const rawSupportPx = sSupportM * pxPerMeter;
    const minVisiblePx = 5.5;
    const visualScale = rawSupportPx < minVisiblePx ? minVisiblePx / rawSupportPx : 1;
    const stepSupportM = sSupportM * visualScale;
    const stepFieldM = sFieldM * visualScale;

    const supportEdgeOffset = Math.min(0.05, stepSupportM * 0.5);
    const leftSupport: number[] = [];
    const rightSupport: number[] = [];

    for (let pos = supportEdgeOffset; pos <= supportEndM - 1e-4; pos += stepSupportM) {
      leftSupport.push(toX(pos));
      rightSupport.push(toX(safeSpanL - pos));
    }

    // Center field stirrups symmetrically around L/2 so spacing step visually contrasts with support zone
    const field: number[] = [];
    if (fieldLengthM > 0.02) {
      const halfField = fieldLengthM / 2;
      // Offset first field bar by at least half a field spacing from centerline or start evenly from mid-span
      const countHalf = Math.floor((halfField - stepFieldM * 0.25) / stepFieldM);
      if (countHalf >= 0) {
        // Place center bar if span permits, or symmetric pairs
        field.push(toX(safeSpanL / 2));
        for (let k = 1; k <= countHalf; k++) {
          const offset = k * stepFieldM;
          if (safeSpanL / 2 - offset > fieldStartM + stepSupportM * 0.25) {
            field.push(toX(safeSpanL / 2 - offset));
            field.push(toX(safeSpanL / 2 + offset));
          }
        }
      }
    }

    return { leftSupport, field, rightSupport };
  }, [safeSpanL, supportEndM, fieldStartM, fieldLengthM, pxPerMeter, supportZone?.spacing, fieldZone?.spacing]);

  const xLeftStart = toX(0);
  const xLeftEnd = toX(supportEndM);
  const xRightStart = toX(fieldEndM);
  const xRightEnd = toX(safeSpanL);
  const xMid = toX(safeSpanL / 2);

  const leftZonePx = xLeftEnd - xLeftStart;
  const fieldZonePx = xRightStart - xLeftEnd;
  const rightZonePx = xRightEnd - xRightStart;

  const supportColW = Math.max(26, Math.min(44, (supportWidth / 1000) * pxPerMeter));

  // Colors
  const cSupportStroke = isDark ? '#38BDF8' : '#0284C7';
  const cSupportText = isDark ? '#7DD3FC' : '#0369A1';
  const cSupportFill = isDark ? 'rgba(56, 189, 248, 0.08)' : 'rgba(2, 132, 199, 0.07)';
  const cFieldStroke = isDark ? '#34D399' : '#059669';
  const cFieldText = isDark ? '#6EE7B7' : '#047857';
  const cFieldFill = isDark ? 'rgba(52, 211, 153, 0.06)' : 'rgba(5, 150, 105, 0.05)';
  const cMutedLine = isDark ? '#64748B' : '#94A3B8';
  const cTextPrimary = isDark ? '#E2E8F0' : '#0F172A';
  const cTextMuted = isDark ? '#94A3B8' : '#475569';
  const cCardBg = isDark ? '#0B1120' : '#F8FAFC';

  const computedTotalStirrups =
    totalStirrupCount ??
    (supportZone ? supportZone.quantity * 2 : 0) + (fieldZone && fieldZone !== supportZone ? fieldZone.quantity * 2 : 0);

  return (
    <div className="bg-white dark:bg-slate-900/95 p-4 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 shadow-sm dark:shadow-xl space-y-3">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-[#0369A1] dark:text-sky-400 font-semibold font-mono flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#0284C7] dark:bg-sky-400 shrink-0" />
          {tr('Elevasi Penulangan Sengkang Balok', 'Beam Stirrup Elevation')} (L = {fmtVal(convertLength(safeSpanL), 2)} {symbols.length} | {fmtVal(convertDim(bw), dimDec)}×{fmtVal(convertDim(h), dimDec)} {symbols.dim})
        </span>
        <span className="text-[11px] font-mono text-[#475569] dark:text-slate-300 font-medium">
          {tr('SNI 2847:2013 Pasal 11.4 & Bab 5', 'SNI 2847:2013 Cl. 11.4 & Ch. 5')}
        </span>
      </div>

      {/* Distinct Zone Callout Badges (Never clip on narrow viewports) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
        {supportZone && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-sky-50/80 dark:bg-sky-500/10 border border-sky-200/80 dark:border-sky-500/30">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#0284C7] dark:bg-sky-400 shrink-0" />
              <div className="min-w-0">
                <span className="font-bold text-[#0369A1] dark:text-sky-300 block truncate">
                  {tr('Zona Tumpuan Kritis (Kiri & Kanan)', 'Critical Support Zone (Left & Right)')}
                </span>
                <span className="text-[#475569] dark:text-slate-400 text-[10px]">
                  0 – {fmtVal(convertLength(supportEndM), 2)} {symbols.length} &amp; {fmtVal(convertLength(fieldEndM), 2)} – {fmtVal(convertLength(safeSpanL), 2)} {symbols.length}
                </span>
              </div>
            </div>
            <div className="text-right shrink-0">
              <span className="px-2 py-0.5 rounded-md font-mono font-bold bg-white dark:bg-slate-800 text-[#0369A1] dark:text-sky-300 border border-sky-200 dark:border-sky-500/40 block">
                {supportCode} {symbols.dim}
              </span>
              <span className="text-[10px] text-[#64748B] dark:text-slate-400 font-mono">
                {supportZone.legs} {tr('kaki', 'legs')} • {supportZone.quantity * 2} {tr('bh', 'pcs')}
              </span>
            </div>
          </div>
        )}

        {fieldZone && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-50/80 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/30">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600 dark:bg-emerald-400 shrink-0" />
              <div className="min-w-0">
                <span className="font-bold text-emerald-800 dark:text-emerald-300 block truncate">
                  {tr('Zona Lapangan (Tengah Bentang)', 'Mid-Span Zone (Center)')}
                </span>
                <span className="text-[#475569] dark:text-slate-400 text-[10px]">
                  {fmtVal(convertLength(fieldStartM), 2)} – {fmtVal(convertLength(fieldEndM), 2)} {symbols.length} ({tr('Panjang', 'Length')} {fmtVal(convertLength(fieldLengthM), 2)} {symbols.length})
                </span>
              </div>
            </div>
            <div className="text-right shrink-0">
              <span className="px-2 py-0.5 rounded-md font-mono font-bold bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/40 block">
                {fieldCode} {symbols.dim}
              </span>
              <span className="text-[10px] text-[#64748B] dark:text-slate-400 font-mono">
                {fieldZone.legs} {tr('kaki', 'legs')} • {fieldZone.quantity * 2} {tr('bh', 'pcs')}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Fluid Responsive SVG Elevation (no min-w forcing horizontal scrollbar) */}
      <div className="w-full overflow-hidden rounded-xl border border-[#E2E8F0] dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0B1120]">
        <svg
          data-pdf-svg="stirrup-elevation"
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto block select-none font-sans"
          preserveAspectRatio="xMidYMid meet"
        >
          <rect width={width} height={height} fill={cCardBg} />

          {/* Overall Span Dimension Line (Tier 1: y = 24) */}
          <g>
            <line x1={xLeftStart} y1={18} x2={xLeftStart} y2={beamTop - 6} stroke={cMutedLine} strokeWidth="0.9" strokeDasharray="3 3" />
            <line x1={xRightEnd} y1={18} x2={xRightEnd} y2={beamTop - 6} stroke={cMutedLine} strokeWidth="0.9" strokeDasharray="3 3" />
            <line x1={xLeftStart} y1={24} x2={xRightEnd} y2={24} stroke={cTextMuted} strokeWidth="1.2" />
            {/* End ticks */}
            <line x1={xLeftStart - 3} y1={27} x2={xLeftStart + 3} y2={21} stroke={cTextMuted} strokeWidth="1.4" />
            <line x1={xRightEnd - 3} y1={27} x2={xRightEnd + 3} y2={21} stroke={cTextMuted} strokeWidth="1.4" />
            {/* Centered Span Pill */}
            <rect x={xMid - 64} y={13} width={128} height={20} rx={6} fill={cCardBg} stroke={isDark ? '#334155' : '#CBD5E1'} strokeWidth="1" />
            <text x={xMid} y={27} fill={cTextPrimary} fontSize="11" fontWeight="700" textAnchor="middle">
              L = {fmtVal(convertLength(safeSpanL), 2)} {symbols.length}
            </text>
          </g>

          {/* Zone Brackets & Clean Labels (Tier 2: y = 52..82) */}
          {/* Left Critical Support Zone Bracket */}
          <g>
            <path
              d={`M ${xLeftStart} 82 L ${xLeftStart} 72 L ${xLeftEnd} 72 L ${xLeftEnd} 82`}
              fill="none"
              stroke={cSupportStroke}
              strokeWidth="1.5"
            />
            <circle cx={xLeftStart} cy={72} r="2.3" fill={cSupportStroke} />
            <circle cx={xLeftEnd} cy={72} r="2.3" fill={cSupportStroke} />
            <text
              x={leftZonePx < 92 ? xLeftStart : (xLeftStart + xLeftEnd) / 2}
              y={52}
              fill={cSupportText}
              fontSize="10.5"
              fontWeight="700"
              textAnchor={leftZonePx < 92 ? 'start' : 'middle'}
            >
              {tr('Tumpuan', 'Support')} {supportCode}
            </text>
            <text
              x={leftZonePx < 92 ? xLeftStart : (xLeftStart + xLeftEnd) / 2}
              y={65}
              fill={cTextMuted}
              fontSize="9.5"
              fontWeight="600"
              textAnchor={leftZonePx < 92 ? 'start' : 'middle'}
            >
              {fmtVal(convertLength(supportEndM), 2)} {symbols.length}
            </text>
          </g>

          {/* Mid-Span Field Zone Bracket */}
          {fieldZonePx > 24 && (
            <g>
              <line x1={xLeftEnd} y1={72} x2={xRightStart} y2={72} stroke={cFieldStroke} strokeWidth="1.5" />
              <circle cx={xMid} cy={72} r="2" fill={cFieldStroke} />
              <text x={xMid} y={52} fill={cFieldText} fontSize="10.5" fontWeight="700" textAnchor="middle">
                {fieldZonePx >= 150 ? `${tr('Lapangan', 'Mid-Span')} ${fieldCode}` : fieldCode}
              </text>
              <text x={xMid} y={65} fill={cTextMuted} fontSize="9.5" fontWeight="600" textAnchor="middle">
                {fmtVal(convertLength(fieldLengthM), 2)} {symbols.length}
              </text>
            </g>
          )}

          {/* Right Critical Support Zone Bracket */}
          <g>
            <path
              d={`M ${xRightStart} 82 L ${xRightStart} 72 L ${xRightEnd} 72 L ${xRightEnd} 82`}
              fill="none"
              stroke={cSupportStroke}
              strokeWidth="1.5"
            />
            <circle cx={xRightStart} cy={72} r="2.3" fill={cSupportStroke} />
            <circle cx={xRightEnd} cy={72} r="2.3" fill={cSupportStroke} />
            <text
              x={rightZonePx < 92 ? xRightEnd : (xRightStart + xRightEnd) / 2}
              y={52}
              fill={cSupportText}
              fontSize="10.5"
              fontWeight="700"
              textAnchor={rightZonePx < 92 ? 'end' : 'middle'}
            >
              {tr('Tumpuan', 'Support')} {supportCode}
            </text>
            <text
              x={rightZonePx < 92 ? xRightEnd : (xRightStart + xRightEnd) / 2}
              y={65}
              fill={cTextMuted}
              fontSize="9.5"
              fontWeight="600"
              textAnchor={rightZonePx < 92 ? 'end' : 'middle'}
            >
              {fmtVal(convertLength(supportEndM), 2)} {symbols.length}
            </text>
          </g>

          {/* Left & Right Support Columns */}
          <g>
            <rect
              x={xLeftStart - supportColW / 2}
              y={beamBottom}
              width={supportColW}
              height={46}
              fill={isDark ? '#1E293B' : '#CBD5E1'}
              stroke={isDark ? '#475569' : '#64748B'}
              strokeWidth="1.5"
            />
            <line
              x1={xLeftStart - supportColW / 2 - 8}
              y1={beamBottom + 46}
              x2={xLeftStart + supportColW / 2 + 8}
              y2={beamBottom + 46}
              stroke={isDark ? '#64748B' : '#475569'}
              strokeWidth="1.5"
            />

            <rect
              x={xRightEnd - supportColW / 2}
              y={beamBottom}
              width={supportColW}
              height={46}
              fill={isDark ? '#1E293B' : '#CBD5E1'}
              stroke={isDark ? '#475569' : '#64748B'}
              strokeWidth="1.5"
            />
            <line
              x1={xRightEnd - supportColW / 2 - 8}
              y1={beamBottom + 46}
              x2={xRightEnd + supportColW / 2 + 8}
              y2={beamBottom + 46}
              stroke={isDark ? '#64748B' : '#475569'}
              strokeWidth="1.5"
            />
          </g>

          {/* Concrete Beam Body & Zone Tints */}
          <rect
            x={padX}
            y={beamTop}
            width={usableWidth}
            height={beamDrawH}
            fill={isDark ? '#1E293B' : '#E2E8F0'}
            stroke={isDark ? '#94A3B8' : '#475569'}
            strokeWidth="2"
          />
          <rect x={xLeftStart} y={beamTop} width={Math.max(0, leftZonePx)} height={beamDrawH} fill={cSupportFill} />
          <rect x={xLeftEnd} y={beamTop} width={Math.max(0, fieldZonePx)} height={beamDrawH} fill={cFieldFill} />
          <rect x={xRightStart} y={beamTop} width={Math.max(0, rightZonePx)} height={beamDrawH} fill={cSupportFill} />

          {/* Zone Boundary Dashed Lines inside beam */}
          <line x1={xLeftEnd} y1={beamTop} x2={xLeftEnd} y2={beamBottom} stroke={cSupportStroke} strokeWidth="1" strokeDasharray="3 3" opacity={0.75} />
          <line x1={xRightStart} y1={beamTop} x2={xRightStart} y2={beamBottom} stroke={cSupportStroke} strokeWidth="1" strokeDasharray="3 3" opacity={0.75} />

          {/* Stirrups: Left Support (Blue, denser spacing), Center Field (Emerald/Slate, wider spacing), Right Support (Blue) */}
          <g>
            {stirrupCoords.leftSupport.map((sx, idx) => (
              <line
                key={`sl-${idx}`}
                x1={sx}
                y1={beamTop + 10}
                x2={sx}
                y2={beamBottom - 10}
                stroke={cSupportStroke}
                strokeWidth="1.9"
              />
            ))}
            {stirrupCoords.field.map((sx, idx) => (
              <line
                key={`sf-${idx}`}
                x1={sx}
                y1={beamTop + 10}
                x2={sx}
                y2={beamBottom - 10}
                stroke={cFieldStroke}
                strokeWidth="1.6"
              />
            ))}
            {stirrupCoords.rightSupport.map((sx, idx) => (
              <line
                key={`sr-${idx}`}
                x1={sx}
                y1={beamTop + 10}
                x2={sx}
                y2={beamBottom - 10}
                stroke={cSupportStroke}
                strokeWidth="1.9"
              />
            ))}
          </g>

          {/* Longitudinal Rebar Lines (aligned cleanly inside stirrup loops) */}
          <line
            x1={padX + 6}
            y1={beamTop + 14}
            x2={padX + usableWidth - 6}
            y2={beamTop + 14}
            stroke={isDark ? '#38BDF8' : '#0284C7'}
            strokeWidth="2.4"
          />
          <line
            x1={padX + 6}
            y1={beamBottom - 14}
            x2={padX + usableWidth - 6}
            y2={beamBottom - 14}
            stroke={isDark ? '#FB7185' : '#E11D48'}
            strokeWidth="2.8"
          />

          {/* Beam Height Dimension Callout (Left Side, well within padX = 72) */}
          <g>
            <line x1={padX - 24} y1={beamTop} x2={padX - 6} y2={beamTop} stroke={cMutedLine} strokeWidth="1" />
            <line x1={padX - 24} y1={beamBottom} x2={padX - 6} y2={beamBottom} stroke={cMutedLine} strokeWidth="1" />
            <line x1={padX - 18} y1={beamTop} x2={padX - 18} y2={beamBottom} stroke={cTextMuted} strokeWidth="1.2" />
            <line x1={padX - 21} y1={beamTop + 3} x2={padX - 15} y2={beamTop - 3} stroke={cTextMuted} strokeWidth="1.2" />
            <line x1={padX - 21} y1={beamBottom + 3} x2={padX - 15} y2={beamBottom - 3} stroke={cTextMuted} strokeWidth="1.2" />
            <text
              x={padX - 25}
              y={beamTop + beamDrawH / 2 + 3}
              fill={cTextPrimary}
              fontSize="10"
              fontWeight="700"
              textAnchor="end"
            >
              h={fmtVal(convertDim(h), dimDec)}
            </text>
          </g>

          {/* Centerline */}
          <line
            x1={xMid}
            y1={beamTop - 12}
            x2={xMid}
            y2={beamBottom + 32}
            stroke={isDark ? '#FBBF24' : '#D97706'}
            strokeWidth="1.3"
            strokeDasharray="4 3"
          />
          <text
            x={xMid}
            y={beamBottom + 46}
            fill={isDark ? '#FBBF24' : '#B45309'}
            fontSize="10.5"
            fontWeight="700"
            textAnchor="middle"
          >
            {tr('As Balok', 'Beam CL')} (L/2 = {fmtVal(convertLength(safeSpanL / 2), 2)} {symbols.length})
          </text>

          {/* Compact Legend Footer Inside SVG */}
          <g transform={`translate(${padX}, ${height - 16})`}>
            <line x1={0} y1={-3} x2={16} y2={-3} stroke={isDark ? '#38BDF8' : '#0284C7'} strokeWidth="2.4" />
            <text x={22} y={0} fill={cTextMuted} fontSize="9.5">
              {tr('Tul. Atas', 'Top Bars')} ({longitudinalSuspenderBars ? longitudinalSuspenderBars.split(' ')[0] : tr('Perakit', 'Hanger')})
            </text>

            <line x1={165} y1={-3} x2={181} y2={-3} stroke={isDark ? '#FB7185' : '#E11D48'} strokeWidth="2.8" />
            <text x={187} y={0} fill={cTextMuted} fontSize="9.5">
              {tr('Tul. Tarik Utama', 'Main Tension Bars')}
            </text>

            <text x={usableWidth} y={0} fill={cTextPrimary} fontSize="9.5" fontWeight="600" textAnchor="end">
              {tr('Total Sengkang:', 'Total Stirrups:')} {computedTotalStirrups} {tr('bh (1 bentang)', 'pcs (1 span)')}
            </text>
          </g>
        </svg>
      </div>
    </div>
  );
};
