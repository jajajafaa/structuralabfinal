import React from 'react';
import { DiagramPoint, SupportReaction, StructuralLoad, Support } from '../types/structural';
import { useUnits } from '../context/UnitContext';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';

interface BeamCanvasProps {
  length: number;
  supports: Support[];
  loads: StructuralLoad[];
  reactions?: SupportReaction[];
  diagramPoints?: DiagramPoint[];
  activeDiagram?: 'loads' | 'sfd' | 'bmd' | 'all';
}

export const BeamVisualizer: React.FC<BeamCanvasProps> = ({
  length,
  supports,
  loads,
  reactions = [],
  diagramPoints = [],
  activeDiagram = 'all'
}) => {
  const { isDark } = useTheme();
  const { tr } = useLanguage();
  const {
    symbols,
    convertLength,
    convertForce,
    convertDistLoad,
    convertMoment
  } = useUnits();

  const fmtDisp = (val: number, decimals = 2): string => {
    if (!Number.isFinite(val)) return '0';
    return String(Number(val.toFixed(decimals)));
  };

  const width = 800;
  const height = 440;
  const paddingX = 70;
  const beamY = 90;
  const usableWidth = width - 2 * paddingX;

  const safeLength = length > 0 ? length : 6;
  const toCanvasX = (x: number) => paddingX + (x / safeLength) * usableWidth;

  // Max values for diagrams
  let maxV = 0;
  let maxM = 0;
  diagramPoints.forEach(p => {
    if (Math.abs(p.V) > maxV) maxV = Math.abs(p.V);
    if (Math.abs(p.M) > maxM) maxM = Math.abs(p.M);
  });
  if (maxV === 0) maxV = 1;
  if (maxM === 0) maxM = 1;

  // Build SVG path for SFD
  const sfdBaseY = 220;
  const sfdScale = 45 / maxV;
  let sfdPath = `M ${toCanvasX(0)} ${sfdBaseY}`;
  let sfdStrokePath = '';
  diagramPoints.forEach((pt, idx) => {
    const cx = toCanvasX(pt.x);
    const cy = sfdBaseY - pt.V * sfdScale;
    sfdPath += ` L ${cx} ${cy}`;
    sfdStrokePath += idx === 0 ? `M ${cx} ${cy}` : ` L ${cx} ${cy}`;
  });
  sfdPath += ` L ${toCanvasX(safeLength)} ${sfdBaseY} Z`;

  // Build SVG path for BMD (Positive sagging plotted downward on bottom tension side)
  const bmdBaseY = 350;
  const bmdScale = 50 / maxM;
  let bmdPath = `M ${toCanvasX(0)} ${bmdBaseY}`;
  let bmdStrokePath = '';
  diagramPoints.forEach((pt, idx) => {
    const cx = toCanvasX(pt.x);
    const cy = bmdBaseY + pt.M * bmdScale;
    bmdPath += ` L ${cx} ${cy}`;
    bmdStrokePath += idx === 0 ? `M ${cx} ${cy}` : ` L ${cx} ${cy}`;
  });
  bmdPath += ` L ${toCanvasX(safeLength)} ${bmdBaseY} Z`;

  return (
    <div className="w-full bg-white dark:bg-slate-900/95 rounded-xl p-4 border border-[#E2E8F0] dark:border-slate-800 shadow-sm dark:shadow-xl overflow-x-auto">
      <div className="flex items-center justify-between mb-2 px-2 text-xs text-[#475569] dark:text-slate-300">
        <span className="font-mono text-[#0284C7] dark:text-sky-400 font-semibold uppercase tracking-wider flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#0284C7] dark:bg-sky-400"></span>
          {tr('Visualisasi Sistem Balok', 'Structural Visualizer Workspace')} (L = {fmtDisp(convertLength(length), 2)} {symbols.length})
        </span>
        <div className="flex gap-4">
          <span className="flex items-center gap-1.5 text-[#0284C7] dark:text-sky-400 font-medium">
            <span className="w-3 h-0.5 bg-[#0284C7] dark:bg-sky-400"></span> SFD ({tr('Gaya Geser', 'Shear Force')}, {symbols.force})
          </span>
          <span className="flex items-center gap-1.5 text-[#EA580C] dark:text-orange-400 font-medium">
            <span className="w-3 h-0.5 bg-[#EA580C] dark:bg-orange-400"></span> BMD ({tr('Momen Lentur', 'Bending Moment')}, {symbols.moment})
          </span>
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto min-w-[700px] select-none font-sans bg-[#F8FAFC] dark:bg-slate-950 rounded-lg border border-[#E2E8F0] dark:border-slate-800">
        <defs>
          {/* Gradients */}
          <linearGradient id="sfdGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0284C7" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#0284C7" stopOpacity="0.04" />
          </linearGradient>
          <linearGradient id="bmdGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#EA580C" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#EA580C" stopOpacity="0.04" />
          </linearGradient>
          {/* Arrow markers */}
          <marker id="arrowDown" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#E11D48" />
          </marker>
          <marker id="arrowUp" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#0284C7" />
          </marker>
        </defs>

        {/* ================= SECTION 1: PHYSICAL BEAM & LOADS ================= */}
        {/* Beam Element */}
        <line
          x1={toCanvasX(0)}
          y1={beamY}
          x2={toCanvasX(safeLength)}
          y2={beamY}
          stroke={isDark ? '#CBD5E1' : '#334155'}
          strokeWidth="10"
          strokeLinecap="round"
        />

        {/* Supports */}
        {supports.map((s, idx) => {
          const sx = toCanvasX(s.position);
          const sy = beamY + 5;
          return (
            <g key={s.id || idx}>
              {s.type === 'pin' && (
                <g transform={`translate(${sx}, ${sy})`}>
                  <polygon points="0,0 -12,18 12,18" fill="#0369A1" stroke="#38BDF8" strokeWidth="1.5" />
                  <line x1="-15" y1="18" x2="15" y2="18" stroke={isDark ? '#94A3B8' : '#64748B'} strokeWidth="2" />
                  <line x1="-12" y1="22" x2="-8" y2="18" stroke={isDark ? '#94A3B8' : '#64748B'} strokeWidth="1" />
                  <line x1="-4" y1="22" x2="0" y2="18" stroke={isDark ? '#94A3B8' : '#64748B'} strokeWidth="1" />
                  <line x1="4" y1="22" x2="8" y2="18" stroke={isDark ? '#94A3B8' : '#64748B'} strokeWidth="1" />
                </g>
              )}
              {s.type === 'roller' && (
                <g transform={`translate(${sx}, ${sy})`}>
                  <polygon points="0,0 -12,14 12,14" fill="#0369A1" stroke="#38BDF8" strokeWidth="1.5" />
                  <circle cx="-6" cy="18" r="3" fill={isDark ? '#94A3B8' : '#64748B'} />
                  <circle cx="6" cy="18" r="3" fill={isDark ? '#94A3B8' : '#64748B'} />
                  <line x1="-15" y1="22" x2="15" y2="22" stroke={isDark ? '#94A3B8' : '#64748B'} strokeWidth="2" />
                </g>
              )}
              {s.type === 'fixed' && (
                <g transform={`translate(${sx}, ${beamY})`}>
                  <rect x="-8" y="-20" width="8" height="40" fill={isDark ? '#64748B' : '#475569'} stroke={isDark ? '#94A3B8' : '#334155'} />
                  <line x1="-14" y1="-15" x2="-8" y2="-20" stroke={isDark ? '#94A3B8' : '#64748B'} strokeWidth="1" />
                  <line x1="-14" y1="-5" x2="-8" y2="-10" stroke={isDark ? '#94A3B8' : '#64748B'} strokeWidth="1" />
                  <line x1="-14" y1="5" x2="-8" y2="0" stroke={isDark ? '#94A3B8' : '#64748B'} strokeWidth="1" />
                  <line x1="-14" y1="15" x2="-8" y2="10" stroke={isDark ? '#94A3B8' : '#64748B'} strokeWidth="1" />
                </g>
              )}
              <text x={sx} y={sy + 36} fill={isDark ? '#F1F5F9' : '#0F172A'} fontSize="11" fontWeight="bold" textAnchor="middle">
                {s.label || String.fromCharCode(65 + idx)} ({fmtDisp(convertLength(s.position), 2)}{symbols.length})
              </text>
            </g>
          );
        })}

        {/* Reaction Forces */}
        {reactions.map((r, idx) => {
          const rx = toCanvasX(r.position);
          return (
            <g key={idx}>
              <line
                x1={rx}
                y1={beamY + 58}
                x2={rx}
                y2={beamY + 12}
                stroke={isDark ? '#38BDF8' : '#0284C7'}
                strokeWidth="2.5"
                markerEnd="url(#arrowUp)"
              />
              <text x={rx + 8} y={beamY + 52} fill={isDark ? '#7DD3FC' : '#0369A1'} fontSize="10" fontWeight="bold">
                R={convertForce(r.Ry).toFixed(1)}{symbols.force}
              </text>
            </g>
          );
        })}

        {/* Structural Loads */}
        {loads.map((load, idx) => {
          const lx = toCanvasX(load.startPos);
          if (load.type === 'point') {
            return (
              <g key={load.id || idx}>
                <line
                  x1={lx}
                  y1={beamY - 45}
                  x2={lx}
                  y2={beamY - 6}
                  stroke="#E11D48"
                  strokeWidth="2.5"
                  markerEnd="url(#arrowDown)"
                />
                <text x={lx} y={beamY - 50} fill={isDark ? '#FDA4AF' : '#BE123C'} fontSize="11" fontWeight="bold" textAnchor="middle">
                  P = {fmtDisp(convertForce(load.magnitude), 2)} {symbols.force}
                </text>
              </g>
            );
          } else if (load.type === 'distributed') {
            const endX = toCanvasX(load.endPos ?? safeLength);
            const arrows = Math.max(3, Math.round((endX - lx) / 25));
            return (
              <g key={load.id || idx}>
                <line x1={lx} y1={beamY - 32} x2={endX} y2={beamY - 32} stroke="#E11D48" strokeWidth="1.5" />
                {Array.from({ length: arrows }).map((_, aIdx) => {
                  const ax = lx + (aIdx / (arrows - 1 || 1)) * (endX - lx);
                  return (
                    <line
                      key={aIdx}
                      x1={ax}
                      y1={beamY - 32}
                      x2={ax}
                      y2={beamY - 6}
                      stroke="#E11D48"
                      strokeWidth="1.5"
                      markerEnd="url(#arrowDown)"
                    />
                  );
                })}
                <text x={(lx + endX) / 2} y={beamY - 38} fill={isDark ? '#FDA4AF' : '#BE123C'} fontSize="11" fontWeight="bold" textAnchor="middle">
                  q = {fmtDisp(convertDistLoad(load.magnitude), 2)} {symbols.distLoad}
                </text>
              </g>
            );
          } else if (load.type === 'triangular' || load.type === 'trapezoidal') {
            const endX = toCanvasX(load.endPos ?? safeLength);
            const q1 = load.magnitude;
            const q2 = load.magnitudeEnd ?? 0;
            const h1 = (q1 / Math.max(q1, q2, 1)) * 36;
            const h2 = (q2 / Math.max(q1, q2, 1)) * 36;

            const polyPoints = `${lx},${beamY - 6} ${lx},${beamY - 6 - h1} ${endX},${beamY - 6 - h2} ${endX},${beamY - 6}`;

            return (
              <g key={load.id || idx}>
                <polygon points={polyPoints} fill="#E11D48" fillOpacity="0.18" stroke="#E11D48" strokeWidth="1.5" />
                <line x1={lx} y1={beamY - 6 - h1} x2={lx} y2={beamY - 6} stroke="#E11D48" strokeWidth="1.5" markerEnd="url(#arrowDown)" />
                <line x1={endX} y1={beamY - 6 - h2} x2={endX} y2={beamY - 6} stroke="#E11D48" strokeWidth="1.5" markerEnd="url(#arrowDown)" />
                <text x={(lx + endX) / 2} y={beamY - 42} fill={isDark ? '#FDA4AF' : '#BE123C'} fontSize="10" fontWeight="bold" textAnchor="middle">
                  {load.type === 'triangular'
                    ? `${tr('Segitiga', 'Triangular')} (${fmtDisp(convertDistLoad(q1), 2)} -> ${fmtDisp(convertDistLoad(q2), 2)} ${symbols.distLoad})`
                    : `${tr('Trapesium', 'Trapezoidal')} (${fmtDisp(convertDistLoad(q1), 2)} -> ${fmtDisp(convertDistLoad(q2), 2)} ${symbols.distLoad})`}
                </text>
              </g>
            );
          } else if (load.type === 'moment') {
            return (
              <g key={load.id || idx}>
                <circle cx={lx} cy={beamY} r="18" fill="none" stroke={isDark ? '#F59E0B' : '#D97706'} strokeWidth="2" strokeDasharray="6 3" />
                <text x={lx} y={beamY - 24} fill={isDark ? '#FBBF24' : '#B45309'} fontSize="10" fontWeight="bold" textAnchor="middle">
                  M = {fmtDisp(convertMoment(load.magnitude), 2)} {symbols.moment}
                </text>
              </g>
            );
          }
          return null;
        })}

        {/* ================= SECTION 2: SHEAR FORCE DIAGRAM (SFD) ================= */}
        {(activeDiagram === 'all' || activeDiagram === 'sfd') && (
          <g>
            {/* Baseline */}
            <line x1={toCanvasX(0)} y1={sfdBaseY} x2={toCanvasX(safeLength)} y2={sfdBaseY} stroke={isDark ? '#475569' : '#94A3B8'} strokeWidth="1.5" strokeDasharray="3 3" />
            <text x={paddingX - 10} y={sfdBaseY + 4} fill={isDark ? '#38BDF8' : '#0284C7'} fontSize="11" fontWeight="bold" textAnchor="end">
              SFD (V)
            </text>
            {/* Filled Area + Curve */}
            <path d={sfdPath} fill="url(#sfdGrad)" stroke="none" />
            <path d={sfdStrokePath} fill="none" stroke={isDark ? '#38BDF8' : '#0284C7'} strokeWidth="2.2" />
            {/* Values indicators */}
            {diagramPoints.filter((_, i) => i % 25 === 0 || i === diagramPoints.length - 1).map((pt, i) => (
              <g key={i}>
                <circle cx={toCanvasX(pt.x)} cy={sfdBaseY - pt.V * sfdScale} r="2.5" fill={isDark ? '#38BDF8' : '#0284C7'} />
              </g>
            ))}
          </g>
        )}

        {/* ================= SECTION 3: BENDING MOMENT DIAGRAM (BMD) ================= */}
        {(activeDiagram === 'all' || activeDiagram === 'bmd') && (
          <g>
            {/* Baseline */}
            <line x1={toCanvasX(0)} y1={bmdBaseY} x2={toCanvasX(safeLength)} y2={bmdBaseY} stroke={isDark ? '#475569' : '#94A3B8'} strokeWidth="1.5" strokeDasharray="3 3" />
            <text x={paddingX - 10} y={bmdBaseY + 4} fill={isDark ? '#FB923C' : '#EA580C'} fontSize="11" fontWeight="bold" textAnchor="end">
              BMD (M)
            </text>
            {/* Filled Area + Curve */}
            <path d={bmdPath} fill="url(#bmdGrad)" stroke="none" />
            <path d={bmdStrokePath} fill="none" stroke={isDark ? '#FB923C' : '#EA580C'} strokeWidth="2.2" />
            {/* Values indicators */}
            {diagramPoints.filter((_, i) => i % 25 === 0 || i === diagramPoints.length - 1).map((pt, i) => (
              <g key={i}>
                <circle cx={toCanvasX(pt.x)} cy={bmdBaseY + pt.M * bmdScale} r="2.5" fill={isDark ? '#FB923C' : '#EA580C'} />
              </g>
            ))}
          </g>
        )}
      </svg>
    </div>
  );
};
