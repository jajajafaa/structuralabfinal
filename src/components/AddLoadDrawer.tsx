import React, { useState, useEffect, useMemo } from 'react';
import { StructuralLoad } from '../types/structural';
import { useUnits } from '../context/UnitContext';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import {
  X,
  Plus,
  ArrowDown,
  ArrowUp,
  Trash2,
  Eye,
  SlidersHorizontal,
  CheckCircle2,
  Sparkles
} from 'lucide-react';

interface AddLoadDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  beamLength: number;
  supportsCount: number;
  loads: StructuralLoad[];
  initialPos?: number | null;
  onAddLoad: (load: StructuralLoad) => void;
  onDeleteLoad: (id: string) => void;
  onPreviewChange: (previewLoad: StructuralLoad | null) => void;
  onInitializeBeam?: () => void;
}

type DrawerLoadMode = 'point' | 'trapezoidal';

export const AddLoadDrawer: React.FC<AddLoadDrawerProps> = ({
  isOpen,
  onClose,
  beamLength,
  supportsCount,
  loads,
  initialPos,
  onAddLoad,
  onDeleteLoad,
  onPreviewChange,
  onInitializeBeam
}) => {
  const {
    unitSystem,
    symbols,
    convertLength,
    convertForce,
    convertDistLoad,
    toSILength,
    toSIForce,
    toSIDistLoad
  } = useUnits();
  const { isDark } = useTheme();
  const { tr } = useLanguage();

  const safeSpanSI = beamLength > 0 ? beamLength : 6;
  const displaySpan = convertLength(safeSpanSI);

  const fmtDisp = (val: number, decimals = 2): string => {
    if (!Number.isFinite(val)) return '0';
    return String(Number(val.toFixed(decimals)));
  };

  const parseNum = (val: string, fallback = 0): number => {
    const clean = val.replace(',', '.').trim();
    if (clean === '') return fallback;
    const n = parseFloat(clean);
    return Number.isFinite(n) ? n : fallback;
  };

  const [mode, setMode] = useState<DrawerLoadMode>('point');
  const [direction, setDirection] = useState<'down' | 'up'>('down');
  const [livePreviewEnabled, setLivePreviewEnabled] = useState<boolean>(true);
  const [justAddedMessage, setJustAddedMessage] = useState<string | null>(null);

  // Point load form state (in active display units)
  const [pointMagStr, setPointMagStr] = useState<string>('25');
  const [pointPosStr, setPointPosStr] = useState<string>(() => fmtDisp(displaySpan / 2, 2));

  // Trapezoidal load form state (in active display units)
  const [trapQ1Str, setTrapQ1Str] = useState<string>('10');
  const [trapQ2Str, setTrapQ2Str] = useState<string>('24');
  const [trapStartStr, setTrapStartStr] = useState<string>('0');
  const [trapEndStr, setTrapEndStr] = useState<string>(() => fmtDisp(displaySpan, 2));

  const [labelStr, setLabelStr] = useState<string>('');

  // Sync defaults when drawer opens or initialPos / unitSystem changes
  useEffect(() => {
    if (!isOpen) {
      onPreviewChange(null);
      setJustAddedMessage(null);
      return;
    }

    const spanDisp = convertLength(beamLength > 0 ? beamLength : 6);
    const defaultPointX =
      initialPos !== null && initialPos !== undefined
        ? convertLength(Math.max(0, Math.min(safeSpanSI, initialPos)))
        : spanDisp / 2;

    setPointPosStr(fmtDisp(defaultPointX, 2));
    setTrapStartStr(
      initialPos !== null && initialPos !== undefined
        ? fmtDisp(convertLength(Math.max(0, Math.min(safeSpanSI, initialPos))), 2)
        : '0'
    );
    setTrapEndStr(fmtDisp(spanDisp, 2));
  }, [isOpen, initialPos, beamLength, unitSystem]);

  // Adjust default magnitudes cleanly when switching unit systems while closed/opened
  useEffect(() => {
    if (unitSystem === 'si') {
      setPointMagStr('25');
      setTrapQ1Str('10');
      setTrapQ2Str('24');
    } else {
      setPointMagStr(fmtDisp(convertForce(25), 2));
      setTrapQ1Str(fmtDisp(convertDistLoad(10), 2));
      setTrapQ2Str(fmtDisp(convertDistLoad(24), 2));
    }
  }, [unitSystem]);

  // Escape key handler
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  // Construct live draft load in SI units
  const draftLoadSI = useMemo<StructuralLoad | null>(() => {
    if (!isOpen || beamLength <= 0) return null;

    if (mode === 'point') {
      const magDisp = Math.max(0, parseNum(pointMagStr, 0));
      const posDisp = Math.max(0, Math.min(displaySpan, parseNum(pointPosStr, 0)));
      const magSI = toSIForce(magDisp);
      const posSI = Math.max(0, Math.min(beamLength, toSILength(posDisp)));
      if (magSI <= 0) return null;

      return {
        id: '__preview_load__',
        type: 'point',
        startPos: posSI,
        magnitude: magSI,
        direction,
        label: labelStr.trim() || `P${loads.filter(l => l.type === 'point').length + 1}`
      };
    }

    const q1Disp = Math.max(0, parseNum(trapQ1Str, 0));
    const q2Disp = Math.max(0, parseNum(trapQ2Str, 0));
    const x1Disp = Math.max(0, Math.min(displaySpan, parseNum(trapStartStr, 0)));
    const x2Disp = Math.max(0, Math.min(displaySpan, parseNum(trapEndStr, displaySpan)));

    const startSI = Math.max(0, Math.min(beamLength, toSILength(Math.min(x1Disp, x2Disp))));
    const endSI = Math.max(startSI, Math.min(beamLength, toSILength(Math.max(x1Disp, x2Disp))));
    const q1SI = toSIDistLoad(q1Disp);
    const q2SI = toSIDistLoad(q2Disp);

    if (endSI - startSI <= 1e-4 || (q1SI <= 0 && q2SI <= 0)) return null;

    return {
      id: '__preview_load__',
      type: 'trapezoidal',
      startPos: startSI,
      endPos: endSI,
      magnitude: q1SI,
      magnitudeEnd: q2SI,
      direction,
      label: labelStr.trim() || `q${loads.filter(l => l.type !== 'point' && l.type !== 'moment').length + 1}`
    };
  }, [
    isOpen,
    beamLength,
    displaySpan,
    mode,
    direction,
    pointMagStr,
    pointPosStr,
    trapQ1Str,
    trapQ2Str,
    trapStartStr,
    trapEndStr,
    labelStr,
    loads,
    toSIForce,
    toSILength,
    toSIDistLoad
  ]);

  // Emit real-time preview to parent -> updates StructuralViewport in real time
  useEffect(() => {
    if (!isOpen || !livePreviewEnabled) {
      onPreviewChange(null);
      return;
    }
    onPreviewChange(draftLoadSI);
  }, [isOpen, livePreviewEnabled, draftLoadSI, onPreviewChange]);

  // Computed Resultant & Centroid in display units
  const resultantStats = useMemo(() => {
    if (mode === 'point') {
      const magDisp = Math.max(0, parseNum(pointMagStr, 0));
      const posDisp = Math.max(0, Math.min(displaySpan, parseNum(pointPosStr, 0)));
      return {
        resultant: magDisp,
        centroid: posDisp,
        spanLoaded: 0
      };
    }

    const q1 = Math.max(0, parseNum(trapQ1Str, 0));
    const q2 = Math.max(0, parseNum(trapQ2Str, 0));
    const rawX1 = Math.max(0, Math.min(displaySpan, parseNum(trapStartStr, 0)));
    const rawX2 = Math.max(0, Math.min(displaySpan, parseNum(trapEndStr, displaySpan)));
    const x1 = Math.min(rawX1, rawX2);
    const x2 = Math.max(rawX1, rawX2);
    const spanLoaded = Math.max(0, x2 - x1);
    const resultant = 0.5 * (q1 + q2) * spanLoaded;
    const centroidOffset =
      q1 + q2 > 1e-9 ? (spanLoaded * (q1 + 2 * q2)) / (3 * (q1 + q2)) : spanLoaded / 2;

    return {
      resultant,
      centroid: x1 + centroidOffset,
      spanLoaded
    };
  }, [mode, pointMagStr, pointPosStr, trapQ1Str, trapQ2Str, trapStartStr, trapEndStr, displaySpan]);

  const handleCommitLoad = (closeAfter: boolean) => {
    if (!draftLoadSI || beamLength <= 0) return;

    const committedLoad: StructuralLoad = {
      ...draftLoadSI,
      id: 'load-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)
    };

    onAddLoad(committedLoad);
    setLabelStr('');
    setJustAddedMessage(`${committedLoad.label} ${tr('berhasil ditambahkan ke balok.', 'added to beam successfully.')}`);
    setTimeout(() => setJustAddedMessage(null), 2600);

    if (closeAfter) {
      onPreviewChange(null);
      onClose();
    }
  };

  const applyTrapezoidalPreset = (preset: 'trapezoid' | 'uniform' | 'triangle_up' | 'triangle_down') => {
    const baseQ = unitSystem === 'si' ? 12 : convertDistLoad(12);
    const highQ = unitSystem === 'si' ? 24 : convertDistLoad(24);
    if (preset === 'trapezoid') {
      setTrapQ1Str(fmtDisp(baseQ, 2));
      setTrapQ2Str(fmtDisp(highQ, 2));
    } else if (preset === 'uniform') {
      setTrapQ1Str(fmtDisp(baseQ, 2));
      setTrapQ2Str(fmtDisp(baseQ, 2));
    } else if (preset === 'triangle_up') {
      setTrapQ1Str('0');
      setTrapQ2Str(fmtDisp(highQ, 2));
    } else {
      setTrapQ1Str(fmtDisp(highQ, 2));
      setTrapQ2Str('0');
    }
  };

  if (!isOpen) return null;

  const pointPosVal = Math.max(0, Math.min(displaySpan, parseNum(pointPosStr, 0)));
  const trapX1Val = Math.max(0, Math.min(displaySpan, parseNum(trapStartStr, 0)));
  const trapX2Val = Math.max(0, Math.min(displaySpan, parseNum(trapEndStr, displaySpan)));
  const trapQ1Val = Math.max(0, parseNum(trapQ1Str, 0));
  const trapQ2Val = Math.max(0, parseNum(trapQ2Str, 0));
  const maxQ = Math.max(trapQ1Val, trapQ2Val, 1);

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="add-load-drawer-title">
      {/* Subtle Scrim — keeps CAD Viewport visible in real time on the left */}
      <div
        className="fixed inset-0 bg-slate-950/25 dark:bg-slate-950/55 transition-opacity duration-200"
        onClick={onClose}
      />

      {/* Drawer Panel */}
      <aside className="relative z-10 w-full max-w-[430px] h-full bg-white dark:bg-slate-900 border-l border-[#E2E8F0] dark:border-slate-800 shadow-2xl flex flex-col text-xs text-[#0F172A] dark:text-slate-100">
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-slate-800 flex items-start justify-between gap-3 shrink-0 bg-slate-50/70 dark:bg-slate-900">
          <div>
            <h2 id="add-load-drawer-title" className="text-sm font-bold text-[#0F172A] dark:text-slate-100 flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[#0284C7] dark:text-sky-400" />
              {tr('Tambah Beban Balok', 'Add Beam Load')}
            </h2>
            <p className="text-[11px] text-[#64748B] dark:text-slate-400 font-mono tabular-nums mt-1">
              {tr('Bentang L', 'Span L')} = {fmtDisp(displaySpan, 2)} {symbols.length} · {loads.length} {tr('beban aktif', 'active loads')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 transition cursor-pointer"
            aria-label={tr('Tutup drawer tambah beban', 'Close add load drawer')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Empty Beam Guard */}
          {beamLength <= 0 && (
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 space-y-2.5">
              <p className="text-xs font-medium text-amber-900 dark:text-amber-200">
                {tr(
                  `Bentang balok belum ditentukan (L = 0 ${symbols.length}). Inisialisasi model balok terlebih dahulu untuk memvisualisasikan beban.`,
                  `Beam span is not defined yet (L = 0 ${symbols.length}). Initialize a beam model first to visualize loads.`
                )}
              </p>
              {onInitializeBeam && (
                <button
                  type="button"
                  onClick={onInitializeBeam}
                  className="px-3 py-1.5 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] dark:bg-sky-600 dark:hover:bg-sky-500 text-white font-semibold text-xs inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {tr('Buat Balok Standar (L = 6.0 m, Sendi-Rol)', 'Create Standard Beam (L = 6.0 m, Pin-Roller)')}
                </button>
              )}
            </div>
          )}

          {/* Load Type Segmented Selector */}
          <div className="space-y-1.5">
            <label className="block text-[11px] font-semibold text-[#475569] dark:text-slate-300">
              {tr('Pilih Jenis Beban', 'Select Load Type')}
            </label>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700/70">
              <button
                type="button"
                onClick={() => setMode('point')}
                className={`py-2 px-3 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  mode === 'point'
                    ? 'bg-white dark:bg-slate-900 text-[#0284C7] dark:text-sky-400 shadow-xs'
                    : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
                }`}
              >
                {tr('Beban Terpusat (P)', 'Point Load (P)')}
              </button>
              <button
                type="button"
                onClick={() => setMode('trapezoidal')}
                className={`py-2 px-3 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  mode === 'trapezoidal'
                    ? 'bg-white dark:bg-slate-900 text-[#0284C7] dark:text-sky-400 shadow-xs'
                    : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
                }`}
              >
                {tr('Beban Trapesium (q1→q2)', 'Trapezoidal Load (q1→q2)')}
              </button>
            </div>
          </div>

          {/* Live Schematic Beam Preview SVG */}
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-[#E2E8F0] dark:border-slate-700/70 p-3">
            <div className="flex items-center justify-between text-[11px] mb-1.5">
              <span className="font-semibold text-[#334155] dark:text-slate-200">{tr('Skematik Posisi Beban', 'Load Position Schematic')}</span>
              <span className="font-mono tabular-nums text-[#64748B] dark:text-slate-400">
                R = {fmtDisp(resultantStats.resultant, 2)} {symbols.force} · x̄ = {fmtDisp(resultantStats.centroid, 2)} {symbols.length}
              </span>
            </div>
            <svg viewBox="0 0 360 88" className="w-full h-[88px] overflow-visible">
              <defs>
                <marker id="drawerArrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                  <path d="M 0 0 L 10 5 L 0 10 z" fill={isDark ? '#38BDF8' : '#0284C7'} />
                </marker>
              </defs>
              {/* Beam Baseline */}
              <line x1="20" y1="64" x2="340" y2="64" stroke={isDark ? '#94A3B8' : '#334155'} strokeWidth="4" strokeLinecap="round" />
              {/* Pin & Roller Indicators */}
              <polygon points="20,66 13,77 27,77" fill={isDark ? '#38BDF8' : '#0284C7'} opacity="0.85" />
              <polygon points="340,66 333,77 347,77" fill={isDark ? '#38BDF8' : '#0284C7'} opacity="0.85" />
              <text x="20" y="86" fontSize="9" fontFamily="monospace" fill={isDark ? '#94A3B8' : '#64748B'} textAnchor="middle">0</text>
              <text x="340" y="86" fontSize="9" fontFamily="monospace" fill={isDark ? '#94A3B8' : '#64748B'} textAnchor="middle">
                {fmtDisp(displaySpan, 1)}{symbols.length}
              </text>

              {mode === 'point' ? (
                (() => {
                  const ratio = displaySpan > 0 ? pointPosVal / displaySpan : 0.5;
                  const cx = 20 + ratio * 320;
                  const yStart = direction === 'down' ? 16 : 58;
                  const yEnd = direction === 'down' ? 58 : 16;
                  return (
                    <g>
                      <line
                        x1={cx}
                        y1={yStart}
                        x2={cx}
                        y2={yEnd}
                        stroke={isDark ? '#38BDF8' : '#0284C7'}
                        strokeWidth="2.5"
                        markerEnd="url(#drawerArrow)"
                      />
                      <circle cx={cx} cy={yStart} r="3.5" fill={isDark ? '#38BDF8' : '#0284C7'} />
                      <text
                        x={cx}
                        y="11"
                        fontSize="10"
                        fontFamily="monospace"
                        fontWeight="bold"
                        fill={isDark ? '#7DD3FC' : '#0369A1'}
                        textAnchor="middle"
                      >
                        P={fmtDisp(parseNum(pointMagStr, 0), 1)} {symbols.force}
                      </text>
                    </g>
                  );
                })()
              ) : (
                (() => {
                  const x1Ratio = displaySpan > 0 ? Math.min(trapX1Val, trapX2Val) / displaySpan : 0;
                  const x2Ratio = displaySpan > 0 ? Math.max(trapX1Val, trapX2Val) / displaySpan : 1;
                  const sx = 20 + x1Ratio * 320;
                  const ex = 20 + x2Ratio * 320;
                  const h1 = (trapQ1Val / maxQ) * 38;
                  const h2 = (trapQ2Val / maxQ) * 38;
                  const baseLineY = 60;
                  const poly = `${sx},${baseLineY} ${sx},${baseLineY - h1} ${ex},${baseLineY - h2} ${ex},${baseLineY}`;
                  const arrowCount = Math.max(3, Math.round((ex - sx) / 34));
                  return (
                    <g>
                      <polygon
                        points={poly}
                        fill={isDark ? '#38BDF8' : '#0284C7'}
                        fillOpacity="0.2"
                        stroke={isDark ? '#38BDF8' : '#0284C7'}
                        strokeWidth="1.5"
                      />
                      {ex - sx > 2 &&
                        Array.from({ length: arrowCount }).map((_, idx) => {
                          const t = arrowCount === 1 ? 0.5 : idx / (arrowCount - 1);
                          const ax = sx + t * (ex - sx);
                          const ah = h1 + t * (h2 - h1);
                          if (ah < 4) return null;
                          const ay1 = direction === 'down' ? baseLineY - ah : baseLineY;
                          const ay2 = direction === 'down' ? baseLineY : baseLineY - ah;
                          return (
                            <line
                              key={idx}
                              x1={ax}
                              y1={ay1}
                              x2={ax}
                              y2={ay2}
                              stroke={isDark ? '#38BDF8' : '#0284C7'}
                              strokeWidth="1.2"
                              markerEnd="url(#drawerArrow)"
                            />
                          );
                        })}
                      <text
                        x={(sx + ex) / 2}
                        y="12"
                        fontSize="9.5"
                        fontFamily="monospace"
                        fontWeight="bold"
                        fill={isDark ? '#7DD3FC' : '#0369A1'}
                        textAnchor="middle"
                      >
                        q1={fmtDisp(trapQ1Val, 1)} → q2={fmtDisp(trapQ2Val, 1)} {symbols.distLoad}
                      </text>
                    </g>
                  );
                })()
              )}
            </svg>
          </div>

          {/* Form Fields */}
          {mode === 'point' ? (
            <div className="space-y-4">
              {/* Magnitude P + Quick Presets */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[#334155] dark:text-slate-200 font-semibold">
                    {tr('Besar Gaya Terpusat P', 'Point Load Magnitude P')} ({symbols.force})
                  </label>
                  <div className="flex items-center gap-1">
                    {[10, 20, 35, 50].map(presetSI => {
                      const valDisp = unitSystem === 'si' ? presetSI : convertForce(presetSI);
                      return (
                        <button
                          key={presetSI}
                          type="button"
                          onClick={() => setPointMagStr(fmtDisp(valDisp, 1))}
                          className="px-2 py-0.5 rounded bg-slate-100 hover:bg-sky-50 dark:bg-slate-800 dark:hover:bg-sky-500/20 text-[#475569] dark:text-slate-300 hover:text-[#0284C7] dark:hover:text-sky-300 border border-[#E2E8F0] dark:border-slate-700 font-mono text-[10px] tabular-nums transition cursor-pointer"
                        >
                          {fmtDisp(valDisp, 0)}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={pointMagStr}
                  onChange={e => setPointMagStr(e.target.value)}
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono tabular-nums text-xs focus:border-[#0284C7] dark:focus:border-[#38BDF8] outline-none"
                  placeholder={tr('misal: 25', 'e.g. 25')}
                />
              </div>

              {/* Position x + Live Scrubber Slider */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[#334155] dark:text-slate-200 font-semibold">
                    {tr('Posisi Sepanjang Balok x', 'Position Along Beam x')} ({symbols.length})
                  </label>
                  <span className="font-mono tabular-nums text-[11px] text-[#0284C7] dark:text-sky-400">
                    0 – {fmtDisp(displaySpan, 2)} {symbols.length}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min="0"
                    max={displaySpan || 6}
                    step={displaySpan > 20 ? 0.25 : 0.05}
                    value={pointPosVal}
                    onChange={e => setPointPosStr(e.target.value)}
                    className="flex-1 accent-[#0284C7] dark:accent-sky-400 cursor-pointer"
                  />
                  <input
                    type="number"
                    step="any"
                    min="0"
                    max={displaySpan || undefined}
                    value={pointPosStr}
                    onChange={e => setPointPosStr(e.target.value)}
                    className="w-24 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-[#0F172A] dark:text-white font-mono tabular-nums text-xs focus:border-[#0284C7] dark:focus:border-[#38BDF8] outline-none"
                  />
                </div>
                {/* Quick Position Snaps */}
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {[
                    { label: '0', ratio: 0 },
                    { label: 'L/4', ratio: 0.25 },
                    { label: tr('L/2 (Tengah)', 'L/2 (Mid)'), ratio: 0.5 },
                    { label: '3L/4', ratio: 0.75 },
                    { label: tr('L (Ujung)', 'L (End)'), ratio: 1 }
                  ].map(snap => (
                    <button
                      key={snap.label}
                      type="button"
                      onClick={() => setPointPosStr(fmtDisp(displaySpan * snap.ratio, 2))}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-sky-50 dark:bg-slate-800 dark:hover:bg-sky-500/20 text-[#475569] dark:text-slate-300 hover:text-[#0284C7] dark:hover:text-sky-300 border border-[#E2E8F0] dark:border-slate-700 text-[11px] font-medium transition cursor-pointer"
                    >
                      {snap.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Quick Shape Helpers for Trapezoidal Load */}
              <div>
                <label className="block text-[#334155] dark:text-slate-200 font-semibold mb-1.5">
                  {tr('Profil Cepat Trapesium', 'Quick Trapezoid Profile')}
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={() => applyTrapezoidalPreset('trapezoid')}
                    className="px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-sky-50 dark:bg-slate-800 dark:hover:bg-sky-500/20 text-[#334155] dark:text-slate-300 hover:text-[#0284C7] dark:hover:text-sky-300 border border-[#E2E8F0] dark:border-slate-700 text-[11px] font-medium transition cursor-pointer"
                  >
                    {tr('Trapesium', 'Trapezoid')}
                  </button>
                  <button
                    type="button"
                    onClick={() => applyTrapezoidalPreset('uniform')}
                    className="px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-sky-50 dark:bg-slate-800 dark:hover:bg-sky-500/20 text-[#334155] dark:text-slate-300 hover:text-[#0284C7] dark:hover:text-sky-300 border border-[#E2E8F0] dark:border-slate-700 text-[11px] font-medium transition cursor-pointer"
                  >
                    {tr('Merata', 'Uniform')}
                  </button>
                  <button
                    type="button"
                    onClick={() => applyTrapezoidalPreset('triangle_up')}
                    className="px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-sky-50 dark:bg-slate-800 dark:hover:bg-sky-500/20 text-[#334155] dark:text-slate-300 hover:text-[#0284C7] dark:hover:text-sky-300 border border-[#E2E8F0] dark:border-slate-700 text-[11px] font-medium transition cursor-pointer"
                  >
                    0 → q2
                  </button>
                  <button
                    type="button"
                    onClick={() => applyTrapezoidalPreset('triangle_down')}
                    className="px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-sky-50 dark:bg-slate-800 dark:hover:bg-sky-500/20 text-[#334155] dark:text-slate-300 hover:text-[#0284C7] dark:hover:text-sky-300 border border-[#E2E8F0] dark:border-slate-700 text-[11px] font-medium transition cursor-pointer"
                  >
                    q1 → 0
                  </button>
                </div>
              </div>

              {/* q1 & q2 Magnitudes */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#334155] dark:text-slate-200 font-semibold mb-1">
                    {tr('Intensitas Awal q1', 'Start Intensity q1')} ({symbols.distLoad})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={trapQ1Str}
                    onChange={e => setTrapQ1Str(e.target.value)}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono tabular-nums text-xs focus:border-[#0284C7] dark:focus:border-[#38BDF8] outline-none"
                    placeholder={tr('misal: 10', 'e.g. 10')}
                  />
                </div>
                <div>
                  <label className="block text-[#334155] dark:text-slate-200 font-semibold mb-1">
                    {tr('Intensitas Akhir q2', 'End Intensity q2')} ({symbols.distLoad})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={trapQ2Str}
                    onChange={e => setTrapQ2Str(e.target.value)}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono tabular-nums text-xs focus:border-[#0284C7] dark:focus:border-[#38BDF8] outline-none"
                    placeholder={tr('misal: 24', 'e.g. 24')}
                  />
                </div>
              </div>

              {/* Start x1 & End x2 with live sliders */}
              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[#334155] dark:text-slate-200 font-semibold">
                      {tr('Posisi Awal x1', 'Start Position x1')} ({symbols.length})
                    </label>
                    <span className="font-mono tabular-nums text-[11px] text-[#64748B] dark:text-slate-400">
                      {fmtDisp(trapX1Val, 2)} {symbols.length}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      min="0"
                      max={displaySpan || 6}
                      step={displaySpan > 20 ? 0.25 : 0.05}
                      value={trapX1Val}
                      onChange={e => setTrapStartStr(e.target.value)}
                      className="flex-1 accent-[#0284C7] dark:accent-sky-400 cursor-pointer"
                    />
                    <input
                      type="number"
                      step="any"
                      min="0"
                      max={displaySpan || undefined}
                      value={trapStartStr}
                      onChange={e => setTrapStartStr(e.target.value)}
                      className="w-24 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-[#0F172A] dark:text-white font-mono tabular-nums text-xs focus:border-[#0284C7] dark:focus:border-[#38BDF8] outline-none"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[#334155] dark:text-slate-200 font-semibold">
                      {tr('Posisi Akhir x2', 'End Position x2')} ({symbols.length})
                    </label>
                    <span className="font-mono tabular-nums text-[11px] text-[#64748B] dark:text-slate-400">
                      {fmtDisp(trapX2Val, 2)} {symbols.length}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      min="0"
                      max={displaySpan || 6}
                      step={displaySpan > 20 ? 0.25 : 0.05}
                      value={trapX2Val}
                      onChange={e => setTrapEndStr(e.target.value)}
                      className="flex-1 accent-[#0284C7] dark:accent-sky-400 cursor-pointer"
                    />
                    <input
                      type="number"
                      step="any"
                      min="0"
                      max={displaySpan || undefined}
                      value={trapEndStr}
                      onChange={e => setTrapEndStr(e.target.value)}
                      className="w-24 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-[#0F172A] dark:text-white font-mono tabular-nums text-xs focus:border-[#0284C7] dark:focus:border-[#38BDF8] outline-none"
                    />
                  </div>
                </div>

                {/* Quick Span Presets */}
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setTrapStartStr('0');
                      setTrapEndStr(fmtDisp(displaySpan, 2));
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-sky-50 dark:bg-slate-800 dark:hover:bg-sky-500/20 text-[#475569] dark:text-slate-300 hover:text-[#0284C7] dark:hover:text-sky-300 border border-[#E2E8F0] dark:border-slate-700 text-[11px] font-medium transition cursor-pointer"
                  >
                    {tr('Penuh (0 → L)', 'Full (0 → L)')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTrapStartStr('0');
                      setTrapEndStr(fmtDisp(displaySpan / 2, 2));
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-sky-50 dark:bg-slate-800 dark:hover:bg-sky-500/20 text-[#475569] dark:text-slate-300 hover:text-[#0284C7] dark:hover:text-sky-300 border border-[#E2E8F0] dark:border-slate-700 text-[11px] font-medium transition cursor-pointer"
                  >
                    {tr('Setengah Kiri (0 → L/2)', 'Left Half (0 → L/2)')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTrapStartStr(fmtDisp(displaySpan / 2, 2));
                      setTrapEndStr(fmtDisp(displaySpan, 2));
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-sky-50 dark:bg-slate-800 dark:hover:bg-sky-500/20 text-[#475569] dark:text-slate-300 hover:text-[#0284C7] dark:hover:text-sky-300 border border-[#E2E8F0] dark:border-slate-700 text-[11px] font-medium transition cursor-pointer"
                  >
                    {tr('Setengah Kanan (L/2 → L)', 'Right Half (L/2 → L)')}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Direction & Label Row */}
          <div className="grid grid-cols-2 gap-3 pt-1 border-t border-[#E2E8F0] dark:border-slate-800">
            <div>
              <label className="block text-[#334155] dark:text-slate-200 font-semibold mb-1">{tr('Arah Kerja Beban', 'Load Direction')}</label>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700/70">
                <button
                  type="button"
                  onClick={() => setDirection('down')}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition cursor-pointer ${
                    direction === 'down'
                      ? 'bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 shadow-xs'
                      : 'text-[#475569] dark:text-slate-300'
                  }`}
                >
                  <ArrowDown className="w-3 h-3" /> {tr('Bawah', 'Down')}
                </button>
                <button
                  type="button"
                  onClick={() => setDirection('up')}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition cursor-pointer ${
                    direction === 'up'
                      ? 'bg-white dark:bg-slate-900 text-[#0284C7] dark:text-sky-400 shadow-xs'
                      : 'text-[#475569] dark:text-slate-300'
                  }`}
                >
                  <ArrowUp className="w-3 h-3" /> {tr('Atas', 'Up')}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[#334155] dark:text-slate-200 font-semibold mb-1">{tr('Label (Opsional)', 'Label (Optional)')}</label>
              <input
                type="text"
                value={labelStr}
                onChange={e => setLabelStr(e.target.value)}
                placeholder={mode === 'point' ? `P${loads.filter(l => l.type === 'point').length + 1}` : `q${loads.filter(l => l.type !== 'point' && l.type !== 'moment').length + 1}`}
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono text-xs focus:border-[#0284C7] dark:focus:border-[#38BDF8] outline-none"
              />
            </div>
          </div>

          {/* Live CAD Canvas Sync Toggle */}
          <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-[#E2E8F0] dark:border-slate-700/70 cursor-pointer">
            <span className="flex items-center gap-2 text-xs font-medium text-[#334155] dark:text-slate-200">
              <Eye className="w-4 h-4 text-[#0284C7] dark:text-sky-400" />
              <span>
                {tr('Pratinjau Real-Time di Kanvas CAD', 'Real-Time Preview on CAD Canvas')}
                <span className="block text-[10px] text-[#64748B] dark:text-slate-400 font-normal">
                  {supportsCount > 0
                    ? tr('Beban dan diagram SFD/BMD langsung terbarui saat mengetik', 'Loads and SFD/BMD diagrams update live as you type')
                    : tr('Beban langsung tampil di atas balok secara real-time', 'Load renders live directly on the beam')}
                </span>
              </span>
            </span>
            <input
              type="checkbox"
              checked={livePreviewEnabled}
              onChange={e => setLivePreviewEnabled(e.target.checked)}
              className="h-4 w-4 accent-[#0284C7] dark:accent-sky-500 rounded cursor-pointer"
            />
          </label>

          {/* Commit Confirmation Toast */}
          {justAddedMessage && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-xs font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>{justAddedMessage}</span>
            </div>
          )}

          {/* Active Loads Quick Summary List */}
          {loads.length > 0 && (
            <div className="pt-2 border-t border-[#E2E8F0] dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                <span>{tr('Daftar Beban Terpasang', 'Applied Loads List')}</span>
                <span className="font-mono tabular-nums text-[#64748B] dark:text-slate-400">{loads.length} {tr('item', 'items')}</span>
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
                {loads.map(load => {
                  const isPoint = load.type === 'point';
                  const isTrapOrTri = load.type === 'triangular' || load.type === 'trapezoidal';
                  return (
                    <div
                      key={load.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-[#E2E8F0] dark:border-slate-700/70 text-[11px]"
                    >
                      <div className="min-w-0">
                        <span className="font-semibold text-[#0F172A] dark:text-slate-100 mr-1.5">
                          {load.label || (isPoint ? 'P' : 'q')}
                        </span>
                        <span className="font-mono tabular-nums text-rose-600 dark:text-rose-400 font-semibold">
                          {isPoint
                            ? `${fmtDisp(convertForce(load.magnitude), 1)} ${symbols.force}`
                            : isTrapOrTri
                              ? `${fmtDisp(convertDistLoad(load.magnitude), 1)}→${fmtDisp(convertDistLoad(load.magnitudeEnd ?? 0), 1)} ${symbols.distLoad}`
                              : `${fmtDisp(convertDistLoad(load.magnitude), 1)} ${symbols.distLoad}`}
                        </span>
                        <span className="font-mono tabular-nums text-[#64748B] dark:text-slate-400 ml-1.5">
                          x={fmtDisp(convertLength(load.startPos), 2)}
                          {load.endPos !== undefined ? `–${fmtDisp(convertLength(load.endPos), 2)}` : ''}
                          {symbols.length}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteLoad(load.id)}
                        className="p-1 rounded text-[#64748B] dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition cursor-pointer shrink-0"
                        title={tr('Hapus beban ini', 'Delete this load')}
                        aria-label={`${tr('Hapus', 'Delete')} ${load.label || tr('beban', 'load')}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Drawer Footer */}
        <div className="px-5 py-3.5 border-t border-[#E2E8F0] dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900 flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleCommitLoad(false)}
            disabled={!draftLoadSI || beamLength <= 0}
            className="flex-1 py-2.5 px-3 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] dark:bg-sky-600 dark:hover:bg-sky-500 disabled:opacity-45 disabled:cursor-not-allowed text-white font-semibold text-xs flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {tr('Tambahkan Beban', 'Add Load')}
          </button>
          <button
            type="button"
            onClick={() => handleCommitLoad(true)}
            disabled={!draftLoadSI || beamLength <= 0}
            className="py-2.5 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-45 disabled:cursor-not-allowed text-white font-semibold text-xs border border-transparent dark:border-slate-700 transition cursor-pointer whitespace-nowrap"
          >
            {tr('Tambah & Tutup', 'Add & Close')}
          </button>
        </div>
      </aside>
    </div>
  );
};
