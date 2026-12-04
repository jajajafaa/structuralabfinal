import React from 'react';
import { TrussNode, TrussMember, TrussAnalysisResult, TrussNodeLoad } from '../types/structural';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';

interface TrussVisualizerProps {
  nodes: TrussNode[];
  members: TrussMember[];
  loads: TrussNodeLoad[];
  result?: TrussAnalysisResult;
}

export const TrussVisualizer: React.FC<TrussVisualizerProps> = ({
  nodes,
  members,
  loads,
  result
}) => {
  const { isDark } = useTheme();
  const { tr } = useLanguage();
  const width = 760;
  const height = 300;
  const padX = 60;
  const padY = 50;

  // Find min/max coordinates
  let minX = 0;
  let maxX = 1;
  let minY = 0;
  let maxY = 1;

  if (nodes.length > 0) {
    minX = Math.min(...nodes.map(n => n.x));
    maxX = Math.max(...nodes.map(n => n.x));
    minY = Math.min(...nodes.map(n => n.y));
    maxY = Math.max(...nodes.map(n => n.y));
  }

  const rangeX = Math.max(1, maxX - minX);
  const rangeY = Math.max(1, maxY - minY);

  const usableW = width - 2 * padX;
  const usableH = height - 2 * padY;

  const toCanvasX = (x: number) => padX + ((x - minX) / rangeX) * usableW;
  const toCanvasY = (y: number) => height - padY - ((y - minY) / rangeY) * usableH;

  return (
    <div className="bg-white dark:bg-slate-900/95 p-4 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 shadow-sm dark:shadow-xl overflow-x-auto">
      <div className="flex items-center justify-between text-xs text-[#64748B] dark:text-slate-400 mb-2 font-mono">
        <span className="text-[#0369A1] dark:text-sky-400 font-semibold flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#0284C7] dark:bg-sky-400"></span>
          {tr('Visualisasi Rangka Batang 2D', '2D Truss System Visualizer')} ({nodes.length} {tr('Buhul', 'Nodes')}, {members.length} {tr('Batang', 'Members')})
        </span>
        <div className="flex gap-4">
          <span className="text-emerald-700 dark:text-emerald-400 font-medium flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 dark:bg-emerald-500"></span> {tr('Tarik (Tension)', 'Tension (+)')}
          </span>
          <span className="text-rose-700 dark:text-rose-400 font-medium flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-600 dark:bg-rose-500"></span> {tr('Tekan (Compression)', 'Compression (-)')}
          </span>
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto min-w-[650px] select-none font-sans bg-[#F8FAFC] dark:bg-slate-950 rounded-xl border border-[#E2E8F0] dark:border-slate-800">
        <defs>
          <marker id="trussLoadArrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#D97706" />
          </marker>
        </defs>

        {/* 1. Members */}
        {members.map(mem => {
          const n1 = nodes.find(n => n.id === mem.nodeStartId);
          const n2 = nodes.find(n => n.id === mem.nodeEndId);
          if (!n1 || !n2) return null;

          const x1 = toCanvasX(n1.x);
          const y1 = toCanvasY(n1.y);
          const x2 = toCanvasX(n2.x);
          const y2 = toCanvasY(n2.y);

          // Find force from result
          const forceObj = result?.memberForces.find(mf => mf.memberId === mem.id);
          const isTension = forceObj?.type === 'Tension';
          const isCompression = forceObj?.type === 'Compression';

          const strokeColor = isTension
            ? (isDark ? '#34D399' : '#059669')
            : isCompression
            ? (isDark ? '#FB7185' : '#DC2626')
            : (isDark ? '#94A3B8' : '#475569');
          const strokeW = isTension || isCompression ? '2.5' : '1.5';

          const midX = (x1 + x2) / 2;
          const midY = (y1 + y2) / 2;

          return (
            <g key={mem.id}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={strokeColor} strokeWidth={strokeW} />
              {forceObj && (
                <text x={midX} y={midY - 4} fill={strokeColor} fontSize="9" fontWeight="bold" textAnchor="middle">
                  {Math.abs(forceObj.force).toFixed(1)} kN ({isTension ? 'T' : isCompression ? 'C' : '0'})
                </text>
              )}
            </g>
          );
        })}

        {/* 2. Loads */}
        {loads.map(load => {
          const targetNode = nodes.find(n => n.id === load.nodeId);
          if (!targetNode) return null;
          const nx = toCanvasX(targetNode.x);
          const ny = toCanvasY(targetNode.y);

          return (
            <g key={load.id}>
              {load.Fy !== 0 && (
                <g>
                  <line
                    x1={nx}
                    y1={ny - (load.Fy < 0 ? 35 : -35)}
                    x2={nx}
                    y2={ny}
                    stroke="#D97706"
                    strokeWidth="2"
                    markerEnd="url(#trussLoadArrow)"
                  />
                  <text x={nx + 8} y={ny - 20} fill={isDark ? '#FBBF24' : '#B45309'} fontSize="10" fontWeight="bold">
                    {Math.abs(load.Fy)} kN
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {/* 3. Nodes */}
        {nodes.map(n => {
          const cx = toCanvasX(n.x);
          const cy = toCanvasY(n.y);

          return (
            <g key={n.id}>
              {/* Supports representation */}
              {n.support === 'pin' && (
                <polygon points={`${cx},${cy} ${cx - 10},${cy + 16} ${cx + 10},${cy + 16}`} fill="#0284C7" />
              )}
              {n.support === 'roller' && (
                <g>
                  <polygon points={`${cx},${cy} ${cx - 8},${cy + 12} ${cx + 8},${cy + 12}`} fill="#0284C7" />
                  <circle cx={cx - 4} cy={cy + 16} r="2.5" fill={isDark ? '#94A3B8' : '#64748B'} />
                  <circle cx={cx + 4} cy={cy + 16} r="2.5" fill={isDark ? '#94A3B8' : '#64748B'} />
                </g>
              )}

              <circle cx={cx} cy={cy} r="4.5" fill={isDark ? '#0F172A' : '#FFFFFF'} stroke={isDark ? '#38BDF8' : '#0369A1'} strokeWidth="2" />
              <text x={cx} y={cy - 8} fill={isDark ? '#F1F5F9' : '#0F172A'} fontSize="10" fontWeight="bold" textAnchor="middle">
                {n.id}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
