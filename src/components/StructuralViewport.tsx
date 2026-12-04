import React, { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import { CriticalValue, DiagramPoint, SupportReaction, StructuralLoad, Support, SupportType, LoadType } from '../types/structural';
import { useUnits } from '../context/UnitContext';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  ArrowDown,
  Anchor,
  CircleDot,
  X,
  Tag,
  Move,
  Activity,
  RotateCcw,
  MousePointer2,
  Hand,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Truck,
  Plus
} from 'lucide-react';
import { MovingLoadControlPanel, MovingLoadBadgeMetric } from './MovingLoadControlPanel';
import { MovingVehicleSvg } from './MovingVehicleSvg';
import {
  getMovingVehicleById,
  getVehicleAxlesOnSpan,
  MovingVehicleId
} from '../services/movingLoadEngine';

interface StructuralViewportProps {
  length: number;
  supports: Support[];
  loads: StructuralLoad[];
  reactions?: SupportReaction[];
  diagramPoints?: DiagramPoint[];
  criticalValues?: CriticalValue[];
  selectedId: string | null;
  onSelectObject: (type: 'support' | 'load' | 'beam' | null, id: string | null) => void;
  activeViewMode: 'model' | 'loads' | 'sfd' | 'bmd' | 'deflection' | 'all';
  onChangeViewMode: (mode: 'model' | 'loads' | 'sfd' | 'bmd' | 'deflection' | 'all') => void;
  onAddSupportAt?: (pos: number, type: SupportType) => void;
  onAddLoadAt?: (pos: number, type: LoadType, mag: number) => void;
  previewLoad?: StructuralLoad | null;
  onOpenAddLoadDrawer?: (presetPos?: number) => void;
  movingLoad?: {
    enabled: boolean;
    onToggleEnabled: () => void;
    vehicleId: MovingVehicleId;
    onSelectVehicle: (id: MovingVehicleId) => void;
    isPlaying: boolean;
    onTogglePlay: () => void;
    onReset: () => void;
    xFront: number;
    onChangeX: (x: number) => void;
    isResetBaseline: boolean;
  };
}

export const StructuralViewport: React.FC<StructuralViewportProps> = ({
  length,
  supports,
  loads,
  reactions = [],
  diagramPoints = [],
  criticalValues = [],
  selectedId,
  onSelectObject,
  activeViewMode,
  onChangeViewMode,
  onAddSupportAt,
  onAddLoadAt,
  previewLoad = null,
  onOpenAddLoadDrawer,
  movingLoad
}) => {
  const {
    symbols,
    convertLength,
    convertDim,
    convertForce,
    convertDistLoad,
    convertMoment,
    toSILength
  } = useUnits();
  const { isDark } = useTheme();
  const { tr } = useLanguage();

  const fmtDisp = (val: number, decimals = 2): string => {
    if (!Number.isFinite(val)) return '0';
    return String(Number(val.toFixed(decimals)));
  };

  const baseWidth = 880;
  const baseHeight = activeViewMode === 'all' ? 540 : 490;
  const paddingX = 80;
  const beamY = 110;
  const usableWidth = baseWidth - 2 * paddingX;

  // Interaction Mode: 'inspect' (default, safe hover/click without accidental pan) vs 'pan' (drag to move)
  const [controlMode, setControlMode] = useState<'inspect' | 'pan'>('inspect');

  // Zoom & Pan State
  const [zoom, setZoom] = useState<number>(1.0);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [panStart, setPanStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Touch pinch zoom tracking
  const touchStartDistRef = useRef<number | null>(null);
  const touchStartZoomRef = useRef<number>(1.0);

  // Display toggles
  const [showValues, setShowValues] = useState<boolean>(true);
  const [showInspectionHud, setShowInspectionHud] = useState<boolean>(true);
  const [hoverMeterX, setHoverMeterX] = useState<number | null>(null);
  const [quickActionPos, setQuickActionPos] = useState<{ xMeter: number; screenX: number; screenY: number } | null>(null);

  const safeLength = length > 0 ? length : 6;
  const toCanvasX = (x: number) => paddingX + (x / safeLength) * usableWidth;

  const svgRef = useRef<SVGSVGElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // ViewBox calculation based on zoom, pan, and vertical/horizontal safety padding
  // Expand topPadding dynamically when a uniformly scaled moving load vehicle on a short span needs headroom
  const activeMovingVehicle =
    movingLoad?.enabled && !movingLoad.isResetBaseline && length > 0
      ? getMovingVehicleById(movingLoad.vehicleId)
      : null;
  const movingWheelbasePx = activeMovingVehicle
    ? Math.max(24, (activeMovingVehicle.axleSpacing / safeLength) * usableWidth)
    : 0;
  const movingTopUnits = activeMovingVehicle
    ? activeMovingVehicle.id === 'car'
      ? 44.5
      : activeMovingVehicle.id === 'medium_truck'
      ? 60
      : 52
    : 0;
  const movingWheelClearance = loads.length > 0 ? 48 : 20;
  const movingMinY = activeMovingVehicle
    ? beamY - 5 - movingWheelClearance - movingTopUnits * (movingWheelbasePx / 100) - 24
    : 0;

  // Extra 34px bottom padding ensures peak Deflection (Δ) curves & label boxes are never clipped
  const sidePadding = 14;
  const topPadding = activeMovingVehicle ? Math.max(38, Math.ceil(-movingMinY + 8)) : 38;
  const bottomPadding = 34;
  const totalCanvasWidth = baseWidth + sidePadding * 2;
  const totalCanvasHeight = baseHeight + topPadding + bottomPadding;
  const viewWidth = totalCanvasWidth / Math.max(0.2, zoom);
  const viewHeight = totalCanvasHeight / Math.max(0.2, zoom);
  const viewBoxX = -sidePadding + (totalCanvasWidth - viewWidth) / 2 - pan.x;
  const viewBoxY = -topPadding + (totalCanvasHeight - viewHeight) / 2 - pan.y;

  // Global mouseup and blur listener to prevent dragging getting stuck
  useEffect(() => {
    const handleGlobalRelease = () => {
      setIsDragging(false);
      touchStartDistRef.current = null;
    };

    window.addEventListener('mouseup', handleGlobalRelease);
    window.addEventListener('pointerup', handleGlobalRelease);
    window.addEventListener('blur', handleGlobalRelease);

    return () => {
      window.removeEventListener('mouseup', handleGlobalRelease);
      window.removeEventListener('pointerup', handleGlobalRelease);
      window.removeEventListener('blur', handleGlobalRelease);
    };
  }, []);

  // Convert mouse or touch coordinates into SVG viewBox space
  const getCoordsFromClient = useCallback((clientX: number, clientY: number) => {
    if (!svgRef.current) return { svgX: 0, svgY: 0, screenRelX: 0, screenRelY: 0 };
    const rect = svgRef.current.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    const screenRelX = clientX - rect.left;
    const screenRelY = clientY - rect.top;
    const svgX = viewBoxX + (screenRelX / width) * viewWidth;
    const svgY = viewBoxY + (screenRelY / height) * viewHeight;
    return { svgX, svgY, screenRelX, screenRelY };
  }, [viewBoxX, viewBoxY, viewWidth, viewHeight]);

  // Wheel Zoom: only active when Ctrl or Cmd is held (supports trackpad pinch-to-zoom).
  // Normal wheel scrolling passes through to the browser without preventDefault so page scroll works smoothly.
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const handleNativeWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.15 : 0.87;
        setZoom(prev => {
          const next = Math.min(3.5, Math.max(0.4, Number((prev * factor).toFixed(2))));
          return next;
        });
      }
    };

    svgEl.addEventListener('wheel', handleNativeWheel, { passive: false });
    return () => {
      svgEl.removeEventListener('wheel', handleNativeWheel);
    };
  }, []);

  // Mouse drag pan handlers
  const handleMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    // Left-click pan ONLY if in 'pan' mode, or middle mouse button (button === 1), or Space held
    const isPanMode = controlMode === 'pan' || e.button === 1 || e.altKey;
    if (isPanMode && e.button !== 2) {
      e.preventDefault();
      setIsDragging(true);
      setDragStart({ x: e.clientX, y: e.clientY });
      setPanStart({ x: pan.x, y: pan.y });
    }
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (isDragging) {
      if (!svgRef.current) return;
      const rect = svgRef.current.getBoundingClientRect();
      const factorX = viewWidth / Math.max(1, rect.width);
      const factorY = viewHeight / Math.max(1, rect.height);
      const dx = (e.clientX - dragStart.x) * factorX;
      const dy = (e.clientY - dragStart.y) * factorY;
      
      // Pan limits to prevent beam from being lost
      const maxPanX = baseWidth * 1.8;
      const maxPanY = baseHeight * 1.8;
      setPan({
        x: Math.max(-maxPanX, Math.min(maxPanX, panStart.x + dx)),
        y: Math.max(-maxPanY, Math.min(maxPanY, panStart.y + dy))
      });
      return;
    }

    // Inspect mode tracking: only track position without moving canvas
    if (length <= 0) return;
    const { svgX } = getCoordsFromClient(e.clientX, e.clientY);
    if (svgX >= paddingX - 15 && svgX <= baseWidth - paddingX + 15) {
      const rawMeter = ((svgX - paddingX) / usableWidth) * safeLength;
      const clamped = Math.max(0, Math.min(safeLength, Number(rawMeter.toFixed(2))));
      setHoverMeterX(clamped);
    } else {
      setHoverMeterX(null);
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  // Mobile Touch Event Handling
  const handleTouchStart = (e: React.TouchEvent<SVGSVGElement>) => {
    if (e.touches.length === 1) {
      const touch = e.touches[0];
      if (controlMode === 'pan') {
        setIsDragging(true);
        setDragStart({ x: touch.clientX, y: touch.clientY });
        setPanStart({ x: pan.x, y: pan.y });
      } else {
        // Inspect touched position on beam
        const { svgX } = getCoordsFromClient(touch.clientX, touch.clientY);
        if (svgX >= paddingX - 15 && svgX <= baseWidth - paddingX + 15) {
          const rawMeter = ((svgX - paddingX) / usableWidth) * safeLength;
          setHoverMeterX(Math.max(0, Math.min(safeLength, Number(rawMeter.toFixed(2)))));
        }
      }
    } else if (e.touches.length === 2) {
      // Pinch-to-zoom init
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      touchStartDistRef.current = Math.hypot(dx, dy);
      touchStartZoomRef.current = zoom;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<SVGSVGElement>) => {
    if (e.touches.length === 1) {
      const touch = e.touches[0];
      if (controlMode === 'pan' && isDragging) {
        if (!svgRef.current) return;
        const rect = svgRef.current.getBoundingClientRect();
        const factorX = viewWidth / Math.max(1, rect.width);
        const factorY = viewHeight / Math.max(1, rect.height);
        const dx = (touch.clientX - dragStart.x) * factorX;
        const dy = (touch.clientY - dragStart.y) * factorY;
        setPan({
          x: panStart.x + dx,
          y: panStart.y + dy
        });
      } else if (controlMode === 'inspect') {
        const { svgX } = getCoordsFromClient(touch.clientX, touch.clientY);
        if (svgX >= paddingX - 15 && svgX <= baseWidth - paddingX + 15) {
          const rawMeter = ((svgX - paddingX) / usableWidth) * safeLength;
          setHoverMeterX(Math.max(0, Math.min(safeLength, Number(rawMeter.toFixed(2)))));
        }
      }
    } else if (e.touches.length === 2 && touchStartDistRef.current) {
      // Pinch to zoom active
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const ratio = dist / touchStartDistRef.current;
      const newZoom = Math.min(3.5, Math.max(0.4, Number((touchStartZoomRef.current * ratio).toFixed(2))));
      setZoom(newZoom);
    }
  };

  const handleTouchEnd = () => {
    setIsDragging(false);
    touchStartDistRef.current = null;
  };

  const handleResetView = () => {
    setZoom(1.0);
    setPan({ x: 0, y: 0 });
    setHoverMeterX(null);
  };

  // Directional Pan Nudge buttons for touch and keyboard users
  const handleNudgePan = (dirX: number, dirY: number) => {
    const step = 60 / zoom;
    setPan(prev => ({
      x: prev.x + dirX * step,
      y: prev.y + dirY * step
    }));
  };

  // Handle click on beam
  const handleBeamClick = (e: React.MouseEvent<SVGElement>) => {
    e.stopPropagation();
    if (length <= 0 || !svgRef.current) return;
    const { svgX, screenRelX, screenRelY } = getCoordsFromClient(e.clientX, e.clientY);
    const rawMeter = ((svgX - paddingX) / usableWidth) * safeLength;
    const meterX = Number(Math.max(0, Math.min(safeLength, rawMeter)).toFixed(1));

    setQuickActionPos({
      xMeter: meterX,
      screenX: screenRelX,
      screenY: Math.min(220, screenRelY)
    });
    onSelectObject('beam', 'main-beam');
  };

  // Critical values and points in SFD, BMD & Deflection
  const { maxV, minV, maxM, minM, maxD, minD, zeroVPoints, absMaxV, absMaxM, absMaxD, trueMaxV, trueMaxM, trueMaxD } = useMemo(() => {
    if (!diagramPoints || diagramPoints.length === 0) {
      return {
        maxV: null,
        minV: null,
        maxM: null,
        minM: null,
        maxD: null,
        minD: null,
        zeroVPoints: [] as Array<{ x: number; M: number }>,
        absMaxV: 1,
        absMaxM: 1,
        absMaxD: 1,
        trueMaxV: 0,
        trueMaxM: 0,
        trueMaxD: 0
      };
    }

    let pMaxV = diagramPoints[0];
    let pMinV = diagramPoints[0];
    let pMaxM = diagramPoints[0];
    let pMinM = diagramPoints[0];
    let pMaxD = diagramPoints[0];
    let pMinD = diagramPoints[0];

    for (let i = 0; i < diagramPoints.length; i++) {
      const pt = diagramPoints[i];
      if (pt.V > pMaxV.V) pMaxV = pt;
      if (pt.V < pMinV.V) pMinV = pt;
      if (pt.M > pMaxM.M) pMaxM = pt;
      if (pt.M < pMinM.M) pMinM = pt;
      if ((pt.deflection ?? 0) > (pMaxD.deflection ?? 0)) pMaxD = pt;
      if ((pt.deflection ?? 0) < (pMinD.deflection ?? 0)) pMinD = pt;
    }

    // Strictly use solver-computed mathematical interior zero-shear points (0 < x < L)
    // Never detect V=0 from polygon closing edges at x=0 or x=L!
    let zeros: Array<{ x: number; M: number }> = [];
    const solverZeros = criticalValues.filter(
      c => c.type === 'zero_shear' && c.x > 1e-4 && c.x < safeLength - 1e-4
    );

    if (solverZeros.length > 0) {
      zeros = solverZeros.map(z => ({ x: z.x, M: z.value }));
    } else if (criticalValues.length === 0) {
      // Defensive interior-only fallback if criticalValues was not supplied
      for (let i = 1; i < diagramPoints.length; i++) {
        const prev = diagramPoints[i - 1];
        const pt = diagramPoints[i];
        const midX = 0.5 * (prev.x + pt.x);
        if (midX <= 1e-3 || midX >= safeLength - 1e-3) continue;
        if ((prev.V > 1e-4 && pt.V < -1e-4) || (prev.V < -1e-4 && pt.V > 1e-4)) {
          const xCross =
            Math.abs(pt.x - prev.x) < 1e-3
              ? pt.x
              : prev.x + (Math.abs(prev.V) / (Math.abs(prev.V) + Math.abs(pt.V))) * (pt.x - prev.x);
          zeros.push({ x: xCross, M: Math.abs(prev.V) < Math.abs(pt.V) ? prev.M : pt.M });
        }
      }
    }

    const tMaxV = Math.max(Math.abs(pMaxV.V), Math.abs(pMinV.V));
    const tMaxM = Math.abs(pMaxM.M) >= Math.abs(pMinM.M) ? pMaxM.M : pMinM.M;
    const tMaxD = Math.max(Math.abs(pMaxD.deflection ?? 0), Math.abs(pMinD.deflection ?? 0));

    const absV = Math.max(1, tMaxV);
    const absM = Math.max(1, Math.abs(pMaxM.M), Math.abs(pMinM.M));
    const absD = Math.max(0.01, tMaxD);

    return {
      maxV: pMaxV,
      minV: pMinV,
      maxM: pMaxM,
      minM: pMinM,
      maxD: pMaxD,
      minD: pMinD,
      zeroVPoints: zeros,
      absMaxV: absV,
      absMaxM: absM,
      absMaxD: absD,
      trueMaxV: tMaxV,
      trueMaxM: tMaxM,
      trueMaxD: tMaxD
    };
  }, [diagramPoints, criticalValues, safeLength]);

  // Interpolate / find closest diagram point for current hovered meter
  const hoveredPoint = useMemo(() => {
    if (hoverMeterX === null || !diagramPoints || diagramPoints.length === 0) return null;
    let closest = diagramPoints[0];
    let minDist = Math.abs(diagramPoints[0].x - hoverMeterX);
    for (let i = 1; i < diagramPoints.length; i++) {
      const dist = Math.abs(diagramPoints[i].x - hoverMeterX);
      if (dist < minDist) {
        minDist = dist;
        closest = diagramPoints[i];
      }
    }
    return closest;
  }, [hoverMeterX, diagramPoints]);

  // Dynamic layout bases
  const sfdBaseY = activeViewMode === 'sfd' ? 260 : 225;
  const sfdHeight = activeViewMode === 'sfd' ? 95 : 40;
  const sfdScale = sfdHeight / absMaxV;

  const bmdBaseY = activeViewMode === 'bmd' ? 260 : 345;
  const bmdHeight = activeViewMode === 'bmd' ? 100 : 44;
  const bmdScale = bmdHeight / absMaxM;

  const defBaseY = activeViewMode === 'deflection' ? 260 : 460;
  const defHeight = activeViewMode === 'deflection' ? 100 : 42;
  const defScale = defHeight / absMaxD;

  // Paths for SFD (Sky Blue theme)
  let sfdPath = `M ${toCanvasX(0)} ${sfdBaseY}`;
  let sfdStrokePath = '';
  diagramPoints.forEach((pt, idx) => {
    const cx = toCanvasX(pt.x);
    const cy = sfdBaseY - pt.V * sfdScale;
    sfdPath += ` L ${cx} ${cy}`;
    sfdStrokePath += idx === 0 ? `M ${cx} ${cy}` : ` L ${cx} ${cy}`;
  });
  sfdPath += ` L ${toCanvasX(safeLength)} ${sfdBaseY} Z`;

  // Paths for BMD (Warm Amber theme: negative hogging upward, positive sagging downward)
  let bmdPath = `M ${toCanvasX(0)} ${bmdBaseY}`;
  let bmdStrokePath = '';
  diagramPoints.forEach((pt, idx) => {
    const cx = toCanvasX(pt.x);
    const cy = bmdBaseY + pt.M * bmdScale;
    bmdPath += ` L ${cx} ${cy}`;
    bmdStrokePath += idx === 0 ? `M ${cx} ${cy}` : ` L ${cx} ${cy}`;
  });
  bmdPath += ` L ${toCanvasX(safeLength)} ${bmdBaseY} Z`;

  // Paths for Deflection Elastic Curve (Purple theme, downward positive plotted downward)
  const hasDeflectionData = diagramPoints.some(pt => pt.deflection !== undefined);
  let defPath = `M ${toCanvasX(0)} ${defBaseY}`;
  let defStrokePath = '';
  diagramPoints.forEach((pt, idx) => {
    const cx = toCanvasX(pt.x);
    const cy = defBaseY + (pt.deflection ?? 0) * defScale;
    defPath += ` L ${cx} ${cy}`;
    defStrokePath += idx === 0 ? `M ${cx} ${cy}` : ` L ${cx} ${cy}`;
  });
  defPath += ` L ${toCanvasX(safeLength)} ${defBaseY} Z`;

  // Step frequency for intermediate value tags based on zoom
  const sampleStep = zoom >= 1.7 ? 10 : zoom >= 1.2 ? 18 : 30;

  return (
    <div
      ref={containerRef}
      className="w-full bg-white dark:bg-slate-900/95 rounded-3xl border border-[#E2E8F0] dark:border-slate-800 shadow-sm dark:shadow-xl overflow-hidden font-sans select-none flex flex-col relative"
    >
      {/* Viewport Top Header & CAD Toolbars */}
      <div className="bg-slate-50/90 dark:bg-slate-900/90 backdrop-blur-xl border-b border-[#E2E8F0] dark:border-slate-800 px-3 sm:px-4 py-2.5 flex flex-col gap-2 text-xs">
        {/* Row 1: Span Info + Hover Readout + CAD Interaction & Tool Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-semibold text-[#0F172A] dark:text-slate-100 tracking-wide flex items-center gap-1.5 text-xs sm:text-sm whitespace-nowrap shrink-0">
              <span>{tr('Balok Kontinu', 'Continuous Beam')}</span>
              <span className="text-slate-300 dark:text-slate-600">·</span>
              <span className="font-mono text-[#0284C7] dark:text-sky-400">L = {fmtDisp(convertLength(length), 2)} {symbols.length}</span>
            </span>

            {hoverMeterX !== null ? (
              <span className="bg-sky-50 dark:bg-sky-500/15 text-[#0369A1] dark:text-sky-300 font-mono text-[11px] px-2 py-0.5 rounded-lg border border-sky-200 dark:border-sky-500/30 shadow-xs whitespace-nowrap shrink-0">
                x = {convertLength(hoverMeterX).toFixed(2)} {symbols.length}
              </span>
            ) : (
              <span className="text-[11px] font-mono text-[#64748B] dark:text-slate-400 hidden xl:inline whitespace-nowrap">
                {controlMode === 'inspect'
                  ? tr('Arahkan kursor untuk inspeksi V & M', 'Hover cursor to inspect V & M')
                  : tr('Tahan & geser untuk pan kanvas', 'Click & drag to pan canvas')}
              </span>
            )}
          </div>

          {/* CAD Controls: Inspect vs Pan, Zoom & Viewport Tools */}
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {/* Interaction Mode Toggle: ↖ Inspeksi vs ✋ Geser */}
            <div className="inline-flex p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 shrink-0">
              <button
                onClick={() => setControlMode('inspect')}
                className={`px-2.5 py-1 rounded-lg flex items-center gap-1 text-[11px] font-medium transition whitespace-nowrap ${
                  controlMode === 'inspect'
                    ? 'bg-[#0284C7] dark:bg-sky-600 text-white font-bold shadow-xs'
                    : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
                }`}
                title={tr('Mode Inspeksi: Kursor mengarahkan pembacaan gaya tanpa menggeser kanvas secara tidak sengaja', 'Inspect Mode: Hover cursor to read internal forces without accidental panning')}
              >
                <MousePointer2 className="w-3.5 h-3.5" />
                <span>{tr('Inspeksi', 'Inspect')}</span>
              </button>
              <button
                onClick={() => setControlMode('pan')}
                className={`px-2.5 py-1 rounded-lg flex items-center gap-1 text-[11px] font-medium transition whitespace-nowrap ${
                  controlMode === 'pan'
                    ? 'bg-[#0284C7] dark:bg-sky-600 text-white font-bold shadow-xs'
                    : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
                }`}
                title={tr('Mode Geser (Pan): Klik & geser kanvas secara bebas', 'Pan Mode: Click & drag canvas freely')}
              >
                <Hand className="w-3.5 h-3.5" />
                <span>{tr('Geser', 'Pan')}</span>
              </button>
            </div>

            {/* Toggle Docked Force Inspection Bar in Top Toolbar */}
            <button
              type="button"
              onClick={() => setShowInspectionHud(!showInspectionHud)}
              className={`px-2.5 py-1 rounded-xl flex items-center gap-1.5 text-[11px] font-medium transition border whitespace-nowrap cursor-pointer ${
                showInspectionHud
                  ? 'bg-sky-50 dark:bg-sky-500/15 text-[#0369A1] dark:text-sky-300 border-sky-200 dark:border-sky-500/30 font-bold'
                  : 'bg-white dark:bg-slate-800 text-[#475569] dark:text-slate-300 border-[#E2E8F0] dark:border-slate-700 hover:bg-sky-50 dark:hover:bg-sky-500/15 hover:text-[#0369A1] dark:hover:text-sky-300 hover:border-sky-200 dark:hover:border-sky-500/30'
              }`}
              title={showInspectionHud ? tr('Sembunyikan Bar Inspeksi Gaya Real-time', 'Hide Real-time Force Inspection Bar') : tr('Tampilkan Bar Inspeksi Gaya Real-time', 'Show Real-time Force Inspection Bar')}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>{showInspectionHud ? tr('Inspeksi Gaya', 'Force Inspect') : tr('+ Inspeksi Gaya', '+ Force Inspect')}</span>
            </button>

            {/* Toggle Values on Diagram */}
            <button
              onClick={() => setShowValues(!showValues)}
              className={`px-2.5 py-1 rounded-xl flex items-center gap-1 text-[11px] font-medium transition border whitespace-nowrap ${
                showValues
                  ? 'bg-sky-50 dark:bg-sky-500/15 text-[#0369A1] dark:text-sky-300 border-sky-200 dark:border-sky-500/30 font-bold'
                  : 'bg-white dark:bg-slate-800 text-[#475569] dark:text-slate-300 border-[#E2E8F0] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
              title={tr('Tampilkan Nilai Gaya Geser dan Momen langsung pada diagram', 'Show Shear and Moment values directly on diagram')}
            >
              <Tag className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{tr('Nilai', 'Values')}</span>
            </button>

            {/* Zoom Controls with Ctrl+Scroll / +/- Tooltip */}
            <div
              className="relative group/zoom flex items-center gap-1 bg-white dark:bg-slate-800 p-0.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 shrink-0"
              title={tr('Gunakan Ctrl + Scroll atau tombol +/- untuk Zoom', 'Use Ctrl + Scroll or +/- buttons to Zoom')}
            >
              <button
                type="button"
                onClick={() => setZoom(prev => Math.max(0.4, Number((prev - 0.2).toFixed(2))))}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-[#475569] dark:text-slate-300 transition"
                title={tr('Zoom Out (-) — Gunakan Ctrl + Scroll atau tombol +/- untuk Zoom', 'Zoom Out (-) — Use Ctrl + Scroll or +/- buttons to Zoom')}
                aria-label="Zoom Out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span
                className="text-[10px] font-mono text-[#0F172A] dark:text-slate-100 font-bold px-1.5 text-center min-w-[38px] tabular-nums cursor-help"
                title={tr('Gunakan Ctrl + Scroll atau tombol +/- untuk Zoom', 'Use Ctrl + Scroll or +/- buttons to Zoom')}
              >
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom(prev => Math.min(3.5, Number((prev + 0.2).toFixed(2))))}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-[#475569] dark:text-slate-300 transition"
                title={tr('Zoom In (+) — Gunakan Ctrl + Scroll atau tombol +/- untuk Zoom', 'Zoom In (+) — Use Ctrl + Scroll or +/- buttons to Zoom')}
                aria-label="Zoom In"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>

              {/* Quick Hover Tooltip */}
              <div className="pointer-events-none absolute right-0 top-full mt-1.5 z-30 whitespace-nowrap rounded-lg bg-[#0F172A] dark:bg-slate-800 border border-transparent dark:border-slate-700 px-2.5 py-1 text-[10px] font-medium text-white shadow-md opacity-0 translate-y-0.5 group-hover/zoom:opacity-100 group-hover/zoom:translate-y-0 transition-all duration-150">
                {tr('Gunakan Ctrl + Scroll atau tombol +/- untuk Zoom', 'Use Ctrl + Scroll or +/- buttons to Zoom')}
              </div>
            </div>

            {/* Add Load Drawer Trigger */}
            {onOpenAddLoadDrawer && (
              <button
                type="button"
                onClick={() => onOpenAddLoadDrawer()}
                className="px-2.5 py-1 rounded-xl flex items-center gap-1.5 text-[11px] font-semibold transition border cursor-pointer whitespace-nowrap bg-[#0284C7] hover:bg-[#0369A1] dark:bg-sky-600 dark:hover:bg-sky-500 text-white border-[#0284C7] dark:border-sky-500 shadow-xs"
                title={tr('Buka Drawer Tambah Beban (Terpusat / Trapesium)', 'Open Add Load Drawer (Point / Trapezoidal)')}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{tr('Tambah Beban', 'Add Load')}</span>
              </button>
            )}

            {/* Moving Vehicle Simulation Mode Toggle */}
            {movingLoad && (
              <button
                type="button"
                onClick={movingLoad.onToggleEnabled}
                className={`px-2.5 py-1 rounded-xl flex items-center gap-1.5 text-[11px] font-semibold transition border cursor-pointer whitespace-nowrap ${
                  movingLoad.enabled
                    ? 'bg-[#D97706] text-white border-[#B45309] shadow-xs'
                    : 'bg-white dark:bg-slate-800 text-[#475569] dark:text-slate-300 border-[#E2E8F0] dark:border-slate-700 hover:bg-amber-50 dark:hover:bg-amber-500/15 hover:text-[#B45309] dark:hover:text-amber-300 hover:border-amber-200 dark:hover:border-amber-500/30'
                }`}
                title={tr('Aktifkan/Matikan Simulasi Beban Kendaraan Bergerak (Moving Load)', 'Toggle Moving Vehicle Load Simulation')}
              >
                <Truck className="w-3.5 h-3.5" />
                <span>{tr('Simulasi Kendaraan', 'Vehicle Simulation')}</span>
              </button>
            )}

            {/* Reset View Button */}
            <button
              type="button"
              onClick={handleResetView}
              className={`px-2 py-1 rounded-xl border transition flex items-center gap-1 text-[11px] font-medium whitespace-nowrap ${
                zoom !== 1 || pan.x !== 0 || pan.y !== 0
                  ? 'bg-sky-50 dark:bg-sky-500/15 hover:bg-sky-100 dark:hover:bg-sky-500/25 text-[#0369A1] dark:text-sky-300 border-sky-200 dark:border-sky-500/30'
                  : 'bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-[#475569] dark:text-slate-300 border-[#E2E8F0] dark:border-slate-700'
              }`}
              title={tr('Reset View: Kembalikan skala zoom ke 100% dan posisi pan ke (0, 0)', 'Reset View: Restore 100% zoom scale and (0, 0) pan position')}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Reset View</span>
            </button>
          </div>
        </div>

        {/* Row 2: View Mode Tabs - Clean Full-Width Spatial Dock without clipping */}
        <div className="overflow-x-auto no-scrollbar">
          <div className="inline-flex p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-[11px] font-medium">
            <button
              onClick={() => onChangeViewMode('all')}
              className={`px-3 py-1 rounded-lg transition-all whitespace-nowrap ${
                activeViewMode === 'all'
                  ? 'bg-[#0284C7] dark:bg-sky-600 text-white font-bold shadow-xs'
                  : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
              }`}
            >
              {tr('Semua Tampilan', 'All Views')}
            </button>
            <button
              onClick={() => onChangeViewMode('loads')}
              className={`px-3 py-1 rounded-lg transition-all whitespace-nowrap ${
                activeViewMode === 'loads'
                  ? 'bg-[#0284C7] dark:bg-sky-600 text-white font-bold shadow-xs'
                  : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
              }`}
            >
              {tr('Model & Beban', 'Model & Loads')}
            </button>
            <button
              onClick={() => onChangeViewMode('sfd')}
              className={`px-3 py-1 rounded-lg transition-all whitespace-nowrap ${
                activeViewMode === 'sfd'
                  ? 'bg-[#0284C7] dark:bg-sky-600 text-white font-bold shadow-xs'
                  : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
              }`}
            >
              {tr('Gaya Geser (SFD)', 'Shear Force (SFD)')}
            </button>
            <button
              onClick={() => onChangeViewMode('bmd')}
              className={`px-3 py-1 rounded-lg transition-all whitespace-nowrap ${
                activeViewMode === 'bmd'
                  ? 'bg-[#0284C7] dark:bg-sky-600 text-white font-bold shadow-xs'
                  : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
              }`}
            >
              {tr('Momen Lentur (BMD)', 'Bending Moment (BMD)')}
            </button>
            <button
              onClick={() => onChangeViewMode('deflection')}
              className={`px-3 py-1 rounded-lg transition-all whitespace-nowrap ${
                activeViewMode === 'deflection'
                  ? 'bg-[#0284C7] dark:bg-sky-600 text-white font-bold shadow-xs'
                  : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
              }`}
            >
              {tr('Lendutan (Δ)', 'Deflection (Δ)')}
            </button>
          </div>
        </div>

        {/* Row 3 (Docked in Toolbar): Real-Time Force Inspection Strip (kept outside SVG so right-side labels & P1 never collide) */}
        {showInspectionHud && diagramPoints.length > 0 && (
          <div
            data-testid="beam-force-inspection-bar"
            className="flex flex-wrap items-center justify-between gap-2 bg-white/95 dark:bg-slate-800/90 border border-[#E2E8F0] dark:border-slate-700/70 rounded-xl px-3 py-1.5 text-[11px] font-mono shadow-2xs"
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-[#0F172A] dark:text-slate-100 font-sans font-semibold flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-[#0284C7] dark:text-sky-400 shrink-0" />
                <span>{tr('Inspeksi Gaya Real-time:', 'Real-time Force Inspection:')}</span>
              </span>
              <span className="text-[#475569] dark:text-slate-300">
                x:{' '}
                <strong className="text-[#0284C7] dark:text-sky-400 tabular-nums">
                  {hoverMeterX !== null ? `${convertLength(hoverMeterX).toFixed(2)} ${symbols.length}` : `-- ${symbols.length}`}
                </strong>
              </span>
              <span className="text-[#475569] dark:text-slate-300">
                V:{' '}
                <strong className="text-[#0F172A] dark:text-slate-100 tabular-nums">
                  {hoveredPoint ? `${hoveredPoint.V > 0 ? '+' : ''}${convertForce(hoveredPoint.V).toFixed(2)} ${symbols.force}` : '--'}
                </strong>
              </span>
              <span className="text-[#475569] dark:text-slate-300">
                M:{' '}
                <strong className="text-[#EA580C] dark:text-orange-400 tabular-nums">
                  {hoveredPoint ? `${hoveredPoint.M > 0 ? '+' : ''}${convertMoment(hoveredPoint.M).toFixed(2)} ${symbols.moment}` : '--'}
                </strong>
              </span>
              {hasDeflectionData && (
                <span className="text-[#475569] dark:text-slate-300">
                  Δ:{' '}
                  <strong className="text-violet-700 dark:text-violet-400 tabular-nums">
                    {hoveredPoint?.deflection !== undefined ? `${convertDim(hoveredPoint.deflection).toFixed(2)} ${symbols.dim}` : '--'}
                  </strong>
                </span>
              )}
            </div>

            <div className="flex items-center gap-2.5 text-[10px] text-[#475569] dark:text-slate-300">
              <span className="hidden sm:inline">
                {tr('V maks:', 'V max:')} <b className="text-[#0284C7] dark:text-sky-400">{convertForce(absMaxV).toFixed(1)} {symbols.force}</b>
              </span>
              <span className="hidden sm:inline">
                {tr('M maks:', 'M max:')} <b className="text-[#EA580C] dark:text-orange-400">{convertMoment(absMaxM).toFixed(1)} {symbols.moment}</b>
              </span>
              {hasDeflectionData && (
                <span className="hidden sm:inline">
                  {tr('Δ maks:', 'Δ max:')} <b className="text-violet-700 dark:text-violet-400">{convertDim(absMaxD).toFixed(2)} {symbols.dim}</b>
                </span>
              )}
              <button
                type="button"
                onClick={() => setShowInspectionHud(false)}
                className="p-0.5 text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white rounded hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer"
                title={tr('Tutup bar inspeksi gaya real-time', 'Close real-time force inspection bar')}
                aria-label={tr('Tutup bar inspeksi gaya', 'Close force inspection bar')}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Moving Vehicle Control Panel (when active) */}
      {movingLoad?.enabled && (() => {
        const activeVehicle = getMovingVehicleById(movingLoad.vehicleId);
        const canRunMoving = length > 0 && supports.length > 0;
        const beamMetrics: MovingLoadBadgeMetric[] = canRunMoving
          ? [
              {
                label: tr('M maks', 'M max'),
                value: `${trueMaxM >= 0 ? '+' : ''}${convertMoment(trueMaxM).toFixed(2)} ${symbols.moment}`,
                tone: 'amber'
              },
              {
                label: tr('V maks', 'V max'),
                value: `${convertForce(trueMaxV).toFixed(2)} ${symbols.force}`,
                tone: 'sky'
              },
              {
                label: tr('Δ maks', 'Δ max'),
                value: `${convertDim(trueMaxD).toFixed(2)} ${symbols.dim}`,
                tone: 'violet'
              },
              ...reactions.slice(0, 3).map((r, i) => {
                const match = r.label?.match(/(?:Tumpuan|Support)\s+([A-Z0-9]+)/i);
                const shortCode = match ? `R${match[1]}` : `R${String.fromCharCode(65 + i)}`;
                return {
                  label: shortCode,
                  value: `${convertForce(r.Ry).toFixed(2)} ${symbols.force}`,
                  tone: 'slate' as const
                };
              })
            ]
          : [];

        return (
          <MovingLoadControlPanel
            mode="beam"
            vehicleId={movingLoad.vehicleId}
            onSelectVehicle={movingLoad.onSelectVehicle}
            isPlaying={movingLoad.isPlaying}
            onTogglePlay={movingLoad.onTogglePlay}
            onReset={movingLoad.onReset}
            xFront={movingLoad.xFront}
            minX={0}
            maxX={length > 0 ? length : 6}
            onChangeX={movingLoad.onChangeX}
            vehicle={activeVehicle}
            isResetBaseline={movingLoad.isResetBaseline}
            disabled={!canRunMoving}
            disabledReason={tr(
              'Tentukan bentang balok (L > 0) dan minimal satu tumpuan (atau muat preset Sendi-Rol) untuk menjalankan simulasi kendaraan.',
              'Define a beam span (L > 0) and at least one support (or load a Pin-Roller preset) to run the vehicle simulation.'
            )}
            metrics={beamMetrics}
            onClose={movingLoad.onToggleEnabled}
          />
        );
      })()}

      {/* SVG Canvas Area with Safe Pan & Zoom */}
      <div
        className="relative overflow-hidden flex-1 select-none touch-none"
        style={{
          cursor: controlMode === 'pan' ? (isDragging ? 'grabbing' : 'grab') : 'crosshair'
        }}
      >

        {/* On-Screen Directional Pan Nudge Controls (Bottom Left for Mobile & Desktop) */}
        <div className="absolute bottom-3 left-3 z-20 flex flex-col items-center gap-1 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md p-1 rounded-2xl border border-[#E2E8F0] dark:border-slate-700 shadow-md opacity-90 hover:opacity-100 transition-opacity">
          <button
            onClick={() => handleNudgePan(0, 1)}
            className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 text-[#475569] dark:text-slate-300 rounded-lg transition"
            title={tr('Geser ke Atas', 'Pan Up')}
          >
            <ChevronUp className="w-3.5 h-3.5" />
          </button>
          <div className="flex items-center gap-1">
            <button
              onClick={() => handleNudgePan(1, 0)}
              className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 text-[#475569] dark:text-slate-300 rounded-lg transition"
              title={tr('Geser ke Kiri', 'Pan Left')}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={handleResetView}
              className="px-1.5 py-0.5 text-[10px] font-mono text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white rounded transition"
              title={tr('Pusatkan Kanvas', 'Center Canvas')}
            >
              FIT
            </button>
            <button
              onClick={() => handleNudgePan(-1, 0)}
              className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 text-[#475569] dark:text-slate-300 rounded-lg transition"
              title={tr('Geser ke Kanan', 'Pan Right')}
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <button
            onClick={() => handleNudgePan(0, -1)}
            className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 text-[#475569] dark:text-slate-300 rounded-lg transition"
            title={tr('Geser ke Bawah', 'Pan Down')}
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* The SVG Canvas Element */}
        <svg
          ref={svgRef}
          data-pdf-svg="beam-viewport"
          viewBox={`${viewBoxX} ${viewBoxY} ${viewWidth} ${viewHeight}`}
          preserveAspectRatio="xMidYMid meet"
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onMouseLeave={() => {
            setIsDragging(false);
            setHoverMeterX(null);
          }}
          onClick={() => setQuickActionPos(null)}
          style={{
            backgroundColor: isDark ? '#0B1120' : '#F8FAFC',
            backgroundImage: isDark
              ? `
              radial-gradient(circle, #1E293B 1.1px, transparent 1.1px),
              linear-gradient(to right, rgba(51, 65, 85, 0.35) 1px, transparent 1px),
              linear-gradient(to bottom, rgba(51, 65, 85, 0.35) 1px, transparent 1px)
            `
              : `
              radial-gradient(circle, #CBD5E1 1.1px, transparent 1.1px),
              linear-gradient(to right, rgba(226, 232, 240, 0.55) 1px, transparent 1px),
              linear-gradient(to bottom, rgba(226, 232, 240, 0.55) 1px, transparent 1px)
            `,
            backgroundSize: `${22 * zoom}px ${22 * zoom}px, ${44 * zoom}px ${44 * zoom}px, ${44 * zoom}px ${44 * zoom}px`
          }}
          className="w-full h-auto block select-none"
        >
          <defs>
            {/* SFD Soft Gradient - Ocean Blue */}
            <linearGradient id="vpSfdGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0284C7" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#0284C7" stopOpacity="0.03" />
            </linearGradient>

            {/* BMD Soft Gradient - High-Contrast Orange */}
            <linearGradient id="vpBmdGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#EA580C" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#EA580C" stopOpacity="0.03" />
            </linearGradient>

            {/* Deflection Soft Gradient - Violet */}
            <linearGradient id="vpDefGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#7C3AED" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#7C3AED" stopOpacity="0.03" />
            </linearGradient>

            <marker id="vpArrowDown" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#E11D48" />
            </marker>
            <marker id="vpArrowAmber" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#D97706" />
            </marker>
            <marker id="vpArrowUp" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill={isDark ? '#38BDF8' : '#0284C7'} />
            </marker>
          </defs>

          {/* Background catch-all for mouse interaction & explicit PDF snapshot fill */}
          <rect
            data-bg="true"
            x={viewBoxX}
            y={viewBoxY}
            width={viewWidth}
            height={viewHeight}
            fill={isDark ? '#0B1120' : 'transparent'}
          />

          {/* Grid Rulers across full height (clean integer ticks in active unit system) */}
          <g opacity="0.7" pointerEvents="none">
            {(() => {
              const displayLen = convertLength(safeLength);
              const step = displayLen > 35 ? 5 : displayLen > 14 ? 2 : 1;
              const ticks: number[] = [];
              for (let t = 0; t <= displayLen + 1e-6; t += step) {
                ticks.push(t);
              }
              return ticks.map(tickDisp => {
                const posMeters = toSILength(tickDisp);
                const mx = toCanvasX(posMeters);
                return (
                  <g key={`grid-tick-${tickDisp}`}>
                    <line x1={mx} y1={beamY - 60} x2={mx} y2={baseHeight + 14} stroke={isDark ? '#334155' : '#CBD5E1'} strokeWidth="0.6" strokeDasharray="3 3" />
                    <text x={mx} y={beamY + 75} fill={isDark ? '#94A3B8' : '#64748B'} fontSize="9" fontFamily="monospace" textAnchor="middle">
                      {fmtDisp(tickDisp, 1)}{symbols.length}
                    </text>
                  </g>
                );
              });
            })()}
          </g>

          {/* ================= 0B. MOVING VEHICLE SILHOUETTE (BEHIND STRUCTURAL LINES) ================= */}
          {movingLoad?.enabled && !movingLoad.isResetBaseline && length > 0 && (() => {
            const activeVehicle = getMovingVehicleById(movingLoad.vehicleId);
            const axles = getVehicleAxlesOnSpan(movingLoad.xFront, 0, length, activeVehicle);
            return (
              <MovingVehicleSvg
                vehicle={activeVehicle}
                frontCanvasX={toCanvasX(axles.xFront)}
                rearCanvasX={toCanvasX(axles.xRear)}
                contactY={beamY - 5}
                isFrontActive={axles.isFrontOnSpan}
                isRearActive={axles.isRearOnSpan}
                p1Label={`P₁=${fmtDisp(convertForce(activeVehicle.frontAxleKn), 1)}${symbols.force}`}
                p2Label={`P₂=${fmtDisp(convertForce(activeVehicle.rearAxleKn), 1)}${symbols.force}`}
                arrowMarkerId="vpArrowAmber"
                wheelClearance={loads.length > 0 ? 48 : 20}
                renderLayer="vehicle"
              />
            );
          })()}

          {/* ================= 1. PHYSICAL BEAM MEMBER ================= */}
          {length > 0 ? (
            <g className="cursor-pointer" onClick={handleBeamClick}>
              {/* Invisible wide hit area for easy tapping on mobile and clicking */}
              <line
                x1={toCanvasX(0)}
                y1={beamY}
                x2={toCanvasX(length)}
                y2={beamY}
                stroke="transparent"
                strokeWidth="36"
              />
              {/* Visible Beam Line - Structural Slate */}
              <line
                x1={toCanvasX(0)}
                y1={beamY}
                x2={toCanvasX(length)}
                y2={beamY}
                stroke={selectedId === 'main-beam' ? (isDark ? '#38BDF8' : '#0284C7') : (isDark ? '#CBD5E1' : '#334155')}
                strokeWidth={selectedId === 'main-beam' ? '12' : '10'}
                strokeLinecap="round"
              />
              {/* Dimension Line under beam */}
              <line x1={toCanvasX(0)} y1={beamY + 28} x2={toCanvasX(length)} y2={beamY + 28} stroke={isDark ? '#64748B' : '#94A3B8'} strokeWidth="1" />
              <text x={toCanvasX(length / 2)} y={beamY + 24} fill={isDark ? '#E2E8F0' : '#334155'} fontSize="10" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
                L = {fmtDisp(convertLength(length), 2)} {symbols.length} {controlMode === 'inspect' ? tr('(Klik batang untuk menu opsi)', '(Click beam for quick menu)') : ''}
              </text>
            </g>
          ) : (
            <g transform={`translate(${baseWidth / 2}, ${baseHeight / 2 - 30})`} pointerEvents="none">
              <rect x="-240" y="-45" width="480" height="90" rx="14" fill={isDark ? '#0F172A' : '#FFFFFF'} fillOpacity="0.96" stroke={isDark ? '#334155' : '#CBD5E1'} strokeWidth="1.2" />
              <text x="0" y="-12" fill={isDark ? '#38BDF8' : '#0284C7'} fontSize="13" fontWeight="bold" textAnchor="middle">
                {tr('Ruang Kerja Analisis Struktur Siap Digunakan', 'Structural Analysis Workspace Ready')}
              </text>
              <text x="0" y="10" fill={isDark ? '#CBD5E1' : '#475569'} fontSize="11" textAnchor="middle">
                {tr(`Silakan masukkan panjang bentang L (${symbols.length}) pada menu samping,`, `Enter the beam span length L (${symbols.length}) in the side panel,`)}
              </text>
              <text x="0" y="28" fill={isDark ? '#94A3B8' : '#64748B'} fontSize="10" textAnchor="middle">
                {tr('lalu tentukan tumpuan dan beban untuk memulai kalkulasi rekayasa.', 'then define supports and loads to start the engineering calculation.')}
              </text>
            </g>
          )}

          {/* ================= 2. SUPPORTS ================= */}
          {supports.map((s, idx) => {
            const sx = toCanvasX(s.position);
            const sy = beamY + 5;
            const isSelected = selectedId === s.id;

            return (
              <g
                key={s.id || idx}
                className="cursor-pointer group"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectObject('support', s.id);
                  setQuickActionPos(null);
                }}
              >
                {s.type === 'pin' && (
                  <g transform={`translate(${sx}, ${sy})`}>
                    <polygon
                      points="0,0 -12,18 12,18"
                      fill={isSelected ? '#0284C7' : '#0369A1'}
                      stroke={isSelected ? (isDark ? '#F8FAFC' : '#0F172A') : '#38BDF8'}
                      strokeWidth="1.5"
                    />
                    <line x1="-15" y1="18" x2="15" y2="18" stroke={isDark ? '#94A3B8' : '#64748B'} strokeWidth="2" />
                    <line x1="-12" y1="22" x2="-8" y2="18" stroke={isDark ? '#94A3B8' : '#64748B'} strokeWidth="1" />
                    <line x1="-4" y1="22" x2="0" y2="18" stroke={isDark ? '#94A3B8' : '#64748B'} strokeWidth="1" />
                    <line x1="4" y1="22" x2="8" y2="18" stroke={isDark ? '#94A3B8' : '#64748B'} strokeWidth="1" />
                  </g>
                )}
                {s.type === 'roller' && (
                  <g transform={`translate(${sx}, ${sy})`}>
                    <polygon
                      points="0,0 -12,14 12,14"
                      fill={isSelected ? '#0284C7' : '#0369A1'}
                      stroke={isSelected ? (isDark ? '#F8FAFC' : '#0F172A') : '#38BDF8'}
                      strokeWidth="1.5"
                    />
                    <circle cx="-6" cy="18" r="3" fill={isDark ? '#94A3B8' : '#64748B'} />
                    <circle cx="6" cy="18" r="3" fill={isDark ? '#94A3B8' : '#64748B'} />
                    <line x1="-15" y1="22" x2="15" y2="22" stroke={isDark ? '#94A3B8' : '#64748B'} strokeWidth="2" />
                  </g>
                )}
                {s.type === 'fixed' && (
                  <g transform={`translate(${sx}, ${beamY})`}>
                    <rect
                      x="-8"
                      y="-20"
                      width="8"
                      height="40"
                      fill={isSelected ? '#0284C7' : (isDark ? '#64748B' : '#475569')}
                      stroke={isSelected ? (isDark ? '#F8FAFC' : '#0F172A') : (isDark ? '#94A3B8' : '#334155')}
                    />
                    <line x1="-14" y1="-15" x2="-8" y2="-20" stroke={isDark ? '#94A3B8' : '#64748B'} strokeWidth="1" />
                    <line x1="-14" y1="-5" x2="-8" y2="-10" stroke={isDark ? '#94A3B8' : '#64748B'} strokeWidth="1" />
                    <line x1="-14" y1="5" x2="-8" y2="0" stroke={isDark ? '#94A3B8' : '#64748B'} strokeWidth="1" />
                    <line x1="-14" y1="15" x2="-8" y2="10" stroke={isDark ? '#94A3B8' : '#64748B'} strokeWidth="1" />
                  </g>
                )}
                <text x={sx} y={sy + 36} fill={isSelected ? (isDark ? '#38BDF8' : '#0284C7') : (isDark ? '#F1F5F9' : '#0F172A')} fontSize="11" fontWeight="bold" textAnchor="middle">
                  {s.label || String.fromCharCode(65 + idx)} ({fmtDisp(convertLength(s.position), 2)}{symbols.length})
                </text>
              </g>
            );
          })}

          {/* ================= 3. REACTIONS ================= */}
          {reactions.map((r, idx) => {
            const rx = toCanvasX(r.position);
            return (
              <g key={`reac-${idx}`} pointerEvents="none">
                <line
                  x1={rx}
                  y1={beamY + 58}
                  x2={rx}
                  y2={beamY + 12}
                  stroke={isDark ? '#38BDF8' : '#0284C7'}
                  strokeWidth="2.5"
                  markerEnd="url(#vpArrowUp)"
                />
                <rect x={rx - 34} y={beamY + 54} width="68" height="15" rx="3" fill={isDark ? '#0F172A' : '#FFFFFF'} stroke={isDark ? '#38BDF8' : '#0284C7'} strokeWidth="1" />
                <text x={rx} y={beamY + 65} fill={isDark ? '#7DD3FC' : '#0369A1'} fontSize="10" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
                  R={convertForce(r.Ry).toFixed(1)}{symbols.force}
                </text>
              </g>
            );
          })}

          {/* ================= 4. STRUCTURAL LOADS (+ LIVE PREVIEW) ================= */}
          {(activeViewMode === 'all' || activeViewMode === 'loads') &&
            (previewLoad ? [...loads, previewLoad] : loads).map((load, idx) => {
              const isPreview = load.id === '__preview_load__';
              const lx = toCanvasX(load.startPos);
              const isSelected = !isPreview && selectedId === load.id;
              const isUp = load.direction === 'up';
              const strokeColor = isPreview
                ? (isDark ? '#38BDF8' : '#0284C7')
                : isSelected
                  ? (isDark ? '#F8FAFC' : '#0F172A')
                  : '#E11D48';
              const labelColor = isPreview
                ? (isDark ? '#7DD3FC' : '#0369A1')
                : (isDark ? '#FDA4AF' : '#BE123C');
              const markerEndId = isPreview ? 'url(#vpArrowUp)' : 'url(#vpArrowDown)';

              if (load.type === 'point') {
                return (
                  <g
                    key={load.id || idx}
                    className={isPreview ? 'pointer-events-none' : 'cursor-pointer group'}
                    opacity={isPreview ? 0.92 : 1}
                    onClick={isPreview ? undefined : (e) => {
                      e.stopPropagation();
                      onSelectObject('load', load.id);
                      setQuickActionPos(null);
                    }}
                  >
                    <line
                      x1={lx}
                      y1={isUp ? beamY - 6 : beamY - 45}
                      x2={lx}
                      y2={isUp ? beamY - 45 : beamY - 6}
                      stroke={strokeColor}
                      strokeWidth={isSelected ? '3.5' : '2.5'}
                      strokeDasharray={isPreview ? '4 3' : undefined}
                      markerEnd={markerEndId}
                    />
                    <circle
                      cx={lx}
                      cy={isUp ? beamY - 6 : beamY - 45}
                      r="5"
                      fill={strokeColor}
                    />
                    <text x={lx} y={beamY - 52} fill={labelColor} fontSize="11" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
                      {load.label || 'P'} = {fmtDisp(convertForce(load.magnitude), 2)} {symbols.force}{isPreview ? ` (${tr('Pratinjau', 'Preview')})` : ''}
                    </text>
                  </g>
                );
              } else if (load.type === 'distributed') {
                const endX = toCanvasX(load.endPos ?? safeLength);
                const arrows = Math.max(3, Math.round((endX - lx) / 25));
                return (
                  <g
                    key={load.id || idx}
                    className={isPreview ? 'pointer-events-none' : 'cursor-pointer'}
                    opacity={isPreview ? 0.92 : 1}
                    onClick={isPreview ? undefined : (e) => {
                      e.stopPropagation();
                      onSelectObject('load', load.id);
                      setQuickActionPos(null);
                    }}
                  >
                    <line
                      x1={lx}
                      y1={beamY - 32}
                      x2={endX}
                      y2={beamY - 32}
                      stroke={strokeColor}
                      strokeWidth={isSelected ? '2.5' : '1.5'}
                      strokeDasharray={isPreview ? '4 3' : undefined}
                    />
                    {Array.from({ length: arrows }).map((_, aIdx) => {
                      const ax = lx + (aIdx / (arrows - 1 || 1)) * (endX - lx);
                      return (
                        <line
                          key={aIdx}
                          x1={ax}
                          y1={isUp ? beamY - 6 : beamY - 32}
                          x2={ax}
                          y2={isUp ? beamY - 32 : beamY - 6}
                          stroke={strokeColor}
                          strokeWidth="1.5"
                          markerEnd={markerEndId}
                        />
                      );
                    })}
                    <text x={(lx + endX) / 2} y={beamY - 38} fill={labelColor} fontSize="11" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
                      q = {fmtDisp(convertDistLoad(load.magnitude), 2)} {symbols.distLoad} [{fmtDisp(convertLength(load.startPos), 2)}{symbols.length} - {fmtDisp(convertLength(load.endPos ?? safeLength), 2)}{symbols.length}]{isPreview ? ` (${tr('Pratinjau', 'Preview')})` : ''}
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
                const innerArrows = Math.max(3, Math.round((endX - lx) / 34));

                return (
                  <g
                    key={load.id || idx}
                    className={isPreview ? 'pointer-events-none' : 'cursor-pointer'}
                    opacity={isPreview ? 0.92 : 1}
                    onClick={isPreview ? undefined : (e) => {
                      e.stopPropagation();
                      onSelectObject('load', load.id);
                      setQuickActionPos(null);
                    }}
                  >
                    <polygon
                      points={polyPoints}
                      fill={isPreview ? (isDark ? '#38BDF8' : '#0284C7') : '#E11D48'}
                      fillOpacity={isPreview ? '0.2' : '0.18'}
                      stroke={strokeColor}
                      strokeWidth={isSelected ? '2.2' : '1.5'}
                      strokeDasharray={isPreview ? '4 3' : undefined}
                    />
                    {endX - lx > 2 &&
                      Array.from({ length: innerArrows }).map((_, aIdx) => {
                        const t = innerArrows === 1 ? 0.5 : aIdx / (innerArrows - 1);
                        const ax = lx + t * (endX - lx);
                        const ah = h1 + t * (h2 - h1);
                        if (ah <= 2) return null;
                        return (
                          <line
                            key={aIdx}
                            x1={ax}
                            y1={isUp ? beamY - 6 : beamY - 6 - ah}
                            x2={ax}
                            y2={isUp ? beamY - 6 - ah : beamY - 6}
                            stroke={strokeColor}
                            strokeWidth="1.4"
                            markerEnd={markerEndId}
                          />
                        );
                      })}
                    <text x={(lx + endX) / 2} y={beamY - 46} fill={labelColor} fontSize="10" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
                      {load.type === 'triangular'
                        ? `${tr('Segitiga', 'Triangular')} (${fmtDisp(convertDistLoad(q1), 2)} → ${fmtDisp(convertDistLoad(q2), 2)} ${symbols.distLoad})`
                        : `${tr('Trapesium', 'Trapezoidal')} (${fmtDisp(convertDistLoad(q1), 2)} → ${fmtDisp(convertDistLoad(q2), 2)} ${symbols.distLoad})`}
                      {isPreview ? ` (${tr('Pratinjau', 'Preview')})` : ''}
                    </text>
                  </g>
                );
              } else if (load.type === 'moment') {
                return (
                  <g
                    key={load.id || idx}
                    className={isPreview ? 'pointer-events-none' : 'cursor-pointer'}
                    onClick={isPreview ? undefined : (e) => {
                      e.stopPropagation();
                      onSelectObject('load', load.id);
                      setQuickActionPos(null);
                    }}
                  >
                    <circle
                      cx={lx}
                      cy={beamY}
                      r="16"
                      fill="none"
                      stroke={isSelected ? (isDark ? '#F8FAFC' : '#0F172A') : (isDark ? '#F59E0B' : '#D97706')}
                      strokeWidth={isSelected ? '2.5' : '2'}
                      strokeDasharray="6 3"
                    />
                    <text x={lx} y={beamY - 22} fill={isDark ? '#FBBF24' : '#B45309'} fontSize="10" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
                      M = {fmtDisp(convertMoment(load.magnitude), 2)} {symbols.moment} ({load.direction === 'ccw' ? 'CCW' : 'CW'})
                    </text>
                  </g>
                );
              }
              return null;
            })}

          {/* ================= 5. SFD (GAYA GESER) - OCEAN BLUE THEME ================= */}
          {(activeViewMode === 'all' || activeViewMode === 'sfd') && diagramPoints.length > 0 && (
            <g className="transition-opacity duration-200">
              {/* Baseline */}
              <line x1={toCanvasX(0)} y1={sfdBaseY} x2={toCanvasX(safeLength)} y2={sfdBaseY} stroke={isDark ? '#475569' : '#94A3B8'} strokeWidth="1.5" strokeDasharray="3 3" />
              <text x={paddingX - 10} y={sfdBaseY + 4} fill={isDark ? '#38BDF8' : '#0284C7'} fontSize="11" fontFamily="monospace" fontWeight="bold" textAnchor="end">
                SFD (V)
              </text>

              {/* Shaded Area and Exact Curve */}
              <path d={sfdPath} fill="url(#vpSfdGrad)" stroke="none" />
              <path d={sfdStrokePath} fill="none" stroke={isDark ? '#38BDF8' : '#0284C7'} strokeWidth="2.4" />

              {/* Zero Shear Indicator Line (strictly inside 0 < x < L, leads to extreme moment) */}
              {zeroVPoints.map((zp, i) => {
                const zx = toCanvasX(zp.x);
                const bmdTargetY = activeViewMode === 'all' ? bmdBaseY + zp.M * bmdScale : sfdBaseY + 45;
                return (
                  <g key={`zero-v-${i}`}>
                    <circle cx={zx} cy={sfdBaseY} r="3.5" fill={isDark ? '#F59E0B' : '#D97706'} stroke={isDark ? '#0F172A' : '#FFFFFF'} strokeWidth="1" />
                    <line x1={zx} y1={sfdBaseY} x2={zx} y2={bmdTargetY} stroke={isDark ? '#F59E0B' : '#D97706'} strokeWidth="1.1" strokeDasharray="2 2" opacity="0.8" />
                    <rect x={zx - 46} y={sfdBaseY - 20} width="92" height="14" rx="3" fill={isDark ? '#451A03' : '#FFFBEB'} fillOpacity="0.96" stroke={isDark ? '#F59E0B' : '#D97706'} strokeWidth="0.9" />
                    <text x={zx} y={sfdBaseY - 10} fill={isDark ? '#FDE68A' : '#92400E'} fontSize="8.5" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
                      {tr('V=0 (M maks)', 'V=0 (M max)')}
                    </text>
                  </g>
                );
              })}

              {/* Peak Values Badges */}
              {showValues && maxV && Math.abs(maxV.V) > 0.05 && (
                <g transform={`translate(${toCanvasX(maxV.x)}, ${sfdBaseY - maxV.V * sfdScale})`}>
                  <line x1="0" y1="0" x2="0" y2={maxV.V * sfdScale} stroke={isDark ? '#38BDF8' : '#0284C7'} strokeWidth="1" strokeDasharray="2 2" opacity="0.6" />
                  <rect x="-44" y="-19" width="88" height="15" rx="4" fill={isDark ? '#0F172A' : '#FFFFFF'} stroke={isDark ? '#38BDF8' : '#0284C7'} strokeWidth="1" />
                  <text x="0" y="-8" fill={isDark ? '#7DD3FC' : '#0369A1'} fontSize="9.5" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
                    V={maxV.V > 0 ? '+' : ''}{convertForce(maxV.V).toFixed(2)}{symbols.force}
                  </text>
                  <circle cx="0" cy="0" r="3.5" fill={isDark ? '#38BDF8' : '#0284C7'} stroke={isDark ? '#0F172A' : '#FFFFFF'} strokeWidth="1.2" />
                </g>
              )}

              {showValues && minV && Math.abs(minV.V) > 0.05 && minV.x !== maxV?.x && (
                <g transform={`translate(${toCanvasX(minV.x)}, ${sfdBaseY - minV.V * sfdScale})`}>
                  <line x1="0" y1="0" x2="0" y2={minV.V * sfdScale} stroke={isDark ? '#38BDF8' : '#0284C7'} strokeWidth="1" strokeDasharray="2 2" opacity="0.6" />
                  <rect x="-44" y="4" width="88" height="15" rx="4" fill={isDark ? '#0F172A' : '#FFFFFF'} stroke={isDark ? '#38BDF8' : '#0284C7'} strokeWidth="1" />
                  <text x="0" y="15" fill={isDark ? '#7DD3FC' : '#0369A1'} fontSize="9.5" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
                    V={convertForce(minV.V).toFixed(2)}{symbols.force}
                  </text>
                  <circle cx="0" cy="0" r="3.5" fill={isDark ? '#38BDF8' : '#0284C7'} stroke={isDark ? '#0F172A' : '#FFFFFF'} strokeWidth="1.2" />
                </g>
              )}

              {/* Intermediate Value Labels along the SFD curve when zoomed in */}
              {showValues && diagramPoints.filter((_, i) => i % sampleStep === 0).map((pt, i) => {
                const cx = toCanvasX(pt.x);
                const cy = sfdBaseY - pt.V * sfdScale;
                const isNearMax = maxV && Math.abs(pt.x - maxV.x) < 0.2;
                const isNearMin = minV && Math.abs(pt.x - minV.x) < 0.2;
                if (isNearMax || isNearMin) return null;

                return (
                  <g key={`sfd-sample-${i}`} className="opacity-90">
                    <circle cx={cx} cy={cy} r="2" fill={isDark ? '#38BDF8' : '#0284C7'} />
                    {zoom >= 1.0 && (
                      <text
                        x={cx}
                        y={cy + (pt.V >= 0 ? -6 : 12)}
                        fill={isDark ? '#7DD3FC' : '#0369A1'}
                        fontSize="8.5"
                        fontFamily="monospace"
                        fontWeight="bold"
                        textAnchor="middle"
                      >
                        {pt.V > 0 ? '+' : ''}{convertForce(pt.V).toFixed(1)}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          )}

          {/* ================= 6. BMD (MOMEN LENTUR) - HIGH-CONTRAST ORANGE THEME ================= */}
          {(activeViewMode === 'all' || activeViewMode === 'bmd') && diagramPoints.length > 0 && (
            <g className="transition-opacity duration-200">
              {/* Baseline */}
              <line x1={toCanvasX(0)} y1={bmdBaseY} x2={toCanvasX(safeLength)} y2={bmdBaseY} stroke={isDark ? '#475569' : '#94A3B8'} strokeWidth="1.5" strokeDasharray="3 3" />
              <text x={paddingX - 10} y={bmdBaseY + 4} fill={isDark ? '#FB923C' : '#EA580C'} fontSize="11" fontFamily="monospace" fontWeight="bold" textAnchor="end">
                BMD (M)
              </text>

              {/* Shaded Area and Exact Curve */}
              <path d={bmdPath} fill="url(#vpBmdGrad)" stroke="none" />
              <path d={bmdStrokePath} fill="none" stroke={isDark ? '#FB923C' : '#EA580C'} strokeWidth="2.4" />

              {/* Peak Maximum Moment Badge */}
              {showValues && maxM && Math.abs(maxM.M) > 0.05 && (
                <g transform={`translate(${toCanvasX(maxM.x)}, ${bmdBaseY + maxM.M * bmdScale})`}>
                  <line x1="0" y1="0" x2="0" y2={-maxM.M * bmdScale} stroke={isDark ? '#FB923C' : '#EA580C'} strokeWidth="1" strokeDasharray="2 2" opacity="0.6" />
                  <rect x="-52" y="4" width="104" height="16" rx="4" fill={isDark ? '#0F172A' : '#FFFFFF'} stroke={isDark ? '#FB923C' : '#EA580C'} strokeWidth="1" />
                  <text x="0" y="16" fill={isDark ? '#FDBA74' : '#C2410C'} fontSize="9.5" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
                    {tr('M maks', 'M max')} = {maxM.M > 0 ? '+' : ''}{convertMoment(maxM.M).toFixed(2)} {symbols.moment}
                  </text>
                  <circle cx="0" cy="0" r="3.5" fill={isDark ? '#FB923C' : '#EA580C'} stroke={isDark ? '#0F172A' : '#FFFFFF'} strokeWidth="1.2" />
                </g>
              )}

              {/* Negative Moment Badge (e.g. at supports in continuous beams) */}
              {showValues && minM && minM.M < -0.05 && (
                <g transform={`translate(${toCanvasX(minM.x)}, ${bmdBaseY + minM.M * bmdScale})`}>
                  <line x1="0" y1="0" x2="0" y2={-minM.M * bmdScale} stroke={isDark ? '#FB923C' : '#EA580C'} strokeWidth="1" strokeDasharray="2 2" opacity="0.6" />
                  <rect x="-56" y="-19" width="112" height="16" rx="4" fill={isDark ? '#0F172A' : '#FFFFFF'} stroke={isDark ? '#FB923C' : '#EA580C'} strokeWidth="1" />
                  <text x="0" y="-7" fill={isDark ? '#FDBA74' : '#C2410C'} fontSize="9.5" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
                    {tr('M tumpuan', 'M support')} = {convertMoment(minM.M).toFixed(2)} {symbols.moment}
                  </text>
                  <circle cx="0" cy="0" r="3.5" fill={isDark ? '#FB923C' : '#EA580C'} stroke={isDark ? '#0F172A' : '#FFFFFF'} strokeWidth="1.2" />
                </g>
              )}

              {/* Intermediate Value Labels along the BMD curve when zoomed in */}
              {showValues && diagramPoints.filter((_, i) => i % sampleStep === 0).map((pt, i) => {
                const cx = toCanvasX(pt.x);
                const cy = bmdBaseY + pt.M * bmdScale;
                const isNearMax = maxM && Math.abs(pt.x - maxM.x) < 0.2;
                const isNearMin = minM && Math.abs(pt.x - minM.x) < 0.2;
                if (isNearMax || isNearMin) return null;

                return (
                  <g key={`bmd-sample-${i}`} className="opacity-90">
                    <circle cx={cx} cy={cy} r="2" fill={isDark ? '#FB923C' : '#EA580C'} />
                    {zoom >= 1.0 && (
                      <text
                        x={cx}
                        y={cy + (pt.M >= 0 ? 12 : -6)}
                        fill={isDark ? '#FDBA74' : '#C2410C'}
                        fontSize="8.5"
                        fontFamily="monospace"
                        fontWeight="bold"
                        textAnchor="middle"
                      >
                        {pt.M > 0 ? '+' : ''}{convertMoment(pt.M).toFixed(1)}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          )}

          {/* ================= 6B. DEFLECTION (KURVA LENDUTAN ELASTIS) - VIOLET THEME ================= */}
          {(activeViewMode === 'all' || activeViewMode === 'deflection') && hasDeflectionData && diagramPoints.length > 0 && (
            <g className="transition-opacity duration-200">
              {/* Undeformed Reference Axis */}
              <line x1={toCanvasX(0)} y1={defBaseY} x2={toCanvasX(safeLength)} y2={defBaseY} stroke={isDark ? '#475569' : '#94A3B8'} strokeWidth="1.5" strokeDasharray="4 3" />
              <text x={paddingX - 10} y={defBaseY + 4} fill={isDark ? '#A78BFA' : '#7C3AED'} fontSize="10.5" fontFamily="monospace" fontWeight="bold" textAnchor="end">
                {tr('Defleksi (Δ)', 'Deflection (Δ)')}
              </text>

              {/* Shaded Elastic Area and Curve */}
              <path d={defPath} fill="url(#vpDefGrad)" stroke="none" />
              <path d={defStrokePath} fill="none" stroke={isDark ? '#A78BFA' : '#7C3AED'} strokeWidth="2.4" strokeLinecap="round" />

              {/* Peak Maximum Deflection Badge */}
              {showValues && maxD && (maxD.deflection ?? 0) > 0.001 && (
                <g transform={`translate(${toCanvasX(maxD.x)}, ${defBaseY + (maxD.deflection ?? 0) * defScale})`}>
                  <line x1="0" y1="0" x2="0" y2={-(maxD.deflection ?? 0) * defScale} stroke={isDark ? '#A78BFA' : '#7C3AED'} strokeWidth="1" strokeDasharray="2 2" opacity="0.6" />
                  <rect x="-54" y="5" width="108" height="16" rx="4" fill={isDark ? '#0F172A' : '#FFFFFF'} stroke={isDark ? '#A78BFA' : '#7C3AED'} strokeWidth="1" />
                  <text x="0" y="16.5" fill={isDark ? '#C4B5FD' : '#6D28D9'} fontSize="9.5" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
                    {tr('Δ maks', 'Δ max')} = {convertDim(maxD.deflection ?? 0).toFixed(2)} {symbols.dim}
                  </text>
                  <circle cx="0" cy="0" r="3.5" fill={isDark ? '#A78BFA' : '#7C3AED'} stroke={isDark ? '#0F172A' : '#FFFFFF'} strokeWidth="1.2" />
                </g>
              )}
            </g>
          )}

          {/* ================= 7. INTERACTIVE TRACKING CROSSHAIR ================= */}
          {hoverMeterX !== null && (
            <g pointerEvents="none">
              {/* Full height vertical guide line */}
              <line
                x1={toCanvasX(hoverMeterX)}
                y1={beamY - 45}
                x2={toCanvasX(hoverMeterX)}
                y2={baseHeight + 14}
                stroke={isDark ? '#38BDF8' : '#0284C7'}
                strokeWidth="1.2"
                strokeDasharray="3 3"
              />

              {/* Dot on physical beam */}
              <circle cx={toCanvasX(hoverMeterX)} cy={beamY} r="4.5" fill={isDark ? '#38BDF8' : '#0284C7'} stroke={isDark ? '#0F172A' : '#FFFFFF'} strokeWidth="1.2" />

              {/* Interactive Tooltips on Diagrams */}
              {hoveredPoint && (activeViewMode === 'all' || activeViewMode === 'sfd') && (
                <g transform={`translate(${toCanvasX(hoverMeterX)}, ${sfdBaseY - hoveredPoint.V * sfdScale})`}>
                  <circle cx="0" cy="0" r="4" fill={isDark ? '#38BDF8' : '#0284C7'} stroke={isDark ? '#0F172A' : '#FFFFFF'} strokeWidth="1.5" />
                  <rect x="7" y="-12" width="108" height="18" rx="4" fill={isDark ? '#0F172A' : '#FFFFFF'} stroke={isDark ? '#38BDF8' : '#0284C7'} strokeWidth="1" />
                  <text x="12" y="1" fill={isDark ? '#7DD3FC' : '#0369A1'} fontSize="9.5" fontFamily="monospace" fontWeight="bold">
                    V: {hoveredPoint.V > 0 ? '+' : ''}{convertForce(hoveredPoint.V).toFixed(2)} {symbols.force}
                  </text>
                </g>
              )}

              {hoveredPoint && (activeViewMode === 'all' || activeViewMode === 'bmd') && (
                <g transform={`translate(${toCanvasX(hoverMeterX)}, ${bmdBaseY + hoveredPoint.M * bmdScale})`}>
                  <circle cx="0" cy="0" r="4" fill={isDark ? '#FB923C' : '#EA580C'} stroke={isDark ? '#0F172A' : '#FFFFFF'} strokeWidth="1.5" />
                  <rect x="7" y="-12" width="124" height="18" rx="4" fill={isDark ? '#0F172A' : '#FFFFFF'} stroke={isDark ? '#FB923C' : '#EA580C'} strokeWidth="1" />
                  <text x="12" y="1" fill={isDark ? '#FDBA74' : '#C2410C'} fontSize="9.5" fontFamily="monospace" fontWeight="bold">
                    M: {hoveredPoint.M > 0 ? '+' : ''}{convertMoment(hoveredPoint.M).toFixed(2)} {symbols.moment}
                  </text>
                </g>
              )}

              {hoveredPoint && hasDeflectionData && (activeViewMode === 'all' || activeViewMode === 'deflection') && (
                <g transform={`translate(${toCanvasX(hoverMeterX)}, ${defBaseY + (hoveredPoint.deflection ?? 0) * defScale})`}>
                  <circle cx="0" cy="0" r="4" fill={isDark ? '#A78BFA' : '#7C3AED'} stroke={isDark ? '#0F172A' : '#FFFFFF'} strokeWidth="1.5" />
                  <rect x="7" y="-12" width="98" height="18" rx="4" fill={isDark ? '#0F172A' : '#FFFFFF'} stroke={isDark ? '#A78BFA' : '#7C3AED'} strokeWidth="1" />
                  <text x="12" y="1" fill={isDark ? '#C4B5FD' : '#6D28D9'} fontSize="9.5" fontFamily="monospace" fontWeight="bold">
                    Δ: {convertDim(hoveredPoint.deflection ?? 0).toFixed(2)} {symbols.dim}
                  </text>
                </g>
              )}
            </g>
          )}

          {/* ================= 8. MOVING VEHICLE DUAL WHEEL ARROWS & BADGES ================= */}
          {movingLoad?.enabled && !movingLoad.isResetBaseline && length > 0 && (() => {
            const activeVehicle = getMovingVehicleById(movingLoad.vehicleId);
            const axles = getVehicleAxlesOnSpan(movingLoad.xFront, 0, length, activeVehicle);
            return (
              <MovingVehicleSvg
                vehicle={activeVehicle}
                frontCanvasX={toCanvasX(axles.xFront)}
                rearCanvasX={toCanvasX(axles.xRear)}
                contactY={beamY - 5}
                isFrontActive={axles.isFrontOnSpan}
                isRearActive={axles.isRearOnSpan}
                p1Label={`P₁=${fmtDisp(convertForce(activeVehicle.frontAxleKn), 1)}${symbols.force}`}
                p2Label={`P₂=${fmtDisp(convertForce(activeVehicle.rearAxleKn), 1)}${symbols.force}`}
                arrowMarkerId="vpArrowAmber"
                wheelClearance={loads.length > 0 ? 48 : 20}
                renderLayer="loads"
              />
            );
          })()}
        </svg>

        {/* Quick Action Floating Menu on Beam Click */}
        {quickActionPos && (
          <div
            className="absolute z-30 bg-white dark:bg-slate-900/95 border border-[#E2E8F0] dark:border-slate-700 rounded-2xl shadow-xl p-3 text-xs text-[#0F172A] dark:text-slate-100 space-y-2 animate-in fade-in zoom-in-95 duration-150 backdrop-blur-xl"
            style={{
              left: Math.max(16, Math.min(baseWidth - 240, quickActionPos.screenX - 80)),
              top: Math.max(40, quickActionPos.screenY + 10)
            }}
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] dark:border-slate-800 pb-1.5 font-bold text-[#0284C7] dark:text-sky-400">
              <span>{tr('Posisi Terpilih:', 'Selected Position:')} x = {fmtDisp(convertLength(quickActionPos.xMeter), 2)} {symbols.length}</span>
              <button
                onClick={() => setQuickActionPos(null)}
                className="text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white p-0.5"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex flex-col gap-1.5 min-w-[210px]">
              {onOpenAddLoadDrawer && (
                <button
                  onClick={() => {
                    const pos = quickActionPos.xMeter;
                    setQuickActionPos(null);
                    onOpenAddLoadDrawer(pos);
                  }}
                  className="px-2.5 py-1.5 bg-[#0284C7] hover:bg-[#0369A1] dark:bg-sky-600 dark:hover:bg-sky-500 text-white rounded-xl text-left text-[11px] font-semibold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> {tr('Buka Drawer Beban', 'Open Load Drawer')} (x = {fmtDisp(convertLength(quickActionPos.xMeter), 2)} {symbols.length})
                </button>
              )}
              {onAddLoadAt && (
                <>
                  <button
                    onClick={() => {
                      onAddLoadAt(quickActionPos.xMeter, 'point', 20);
                      setQuickActionPos(null);
                    }}
                    className="px-2.5 py-1.5 bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 rounded-xl text-left text-[11px] font-medium flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" /> {tr('+ Beban Terpusat P', '+ Point Load P')} ({fmtDisp(convertForce(20), 1)} {symbols.force})
                  </button>
                  <button
                    onClick={() => {
                      onAddLoadAt(quickActionPos.xMeter, 'distributed', 10);
                      setQuickActionPos(null);
                    }}
                    className="px-2.5 py-1.5 bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 rounded-xl text-left text-[11px] font-medium flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" /> {tr('+ Beban Merata q', '+ Uniform Load q')} ({fmtDisp(convertDistLoad(10), 2)} {symbols.distLoad})
                  </button>
                </>
              )}
              {onAddSupportAt && (
                <>
                  <button
                    onClick={() => {
                      onAddSupportAt(quickActionPos.xMeter, 'pin');
                      setQuickActionPos(null);
                    }}
                    className="px-2.5 py-1.5 bg-sky-50 dark:bg-sky-500/15 hover:bg-sky-100 dark:hover:bg-sky-500/25 text-[#0369A1] dark:text-sky-300 border border-sky-200 dark:border-sky-500/30 rounded-xl text-left text-[11px] font-medium flex items-center gap-1.5 transition"
                  >
                    <Anchor className="w-3.5 h-3.5" /> {tr('+ Tumpuan Sendi (Pin)', '+ Pin Support')}
                  </button>
                  <button
                    onClick={() => {
                      onAddSupportAt(quickActionPos.xMeter, 'roller');
                      setQuickActionPos(null);
                    }}
                    className="px-2.5 py-1.5 bg-sky-50 dark:bg-sky-500/15 hover:bg-sky-100 dark:hover:bg-sky-500/25 text-[#0369A1] dark:text-sky-300 border border-sky-200 dark:border-sky-500/30 rounded-xl text-left text-[11px] font-medium flex items-center gap-1.5 transition"
                  >
                    <CircleDot className="w-3.5 h-3.5" /> {tr('+ Tumpuan Rol (Roller)', '+ Roller Support')}
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Viewport Footer Console Info */}
      <div className="bg-slate-50 dark:bg-slate-900/90 border-t border-[#E2E8F0] dark:border-slate-800 px-4 py-2 flex flex-wrap items-center justify-between text-[11px] text-[#475569] dark:text-slate-300 font-mono gap-2">
        <div className="flex items-center gap-3">
          <span className="text-[#0284C7] dark:text-sky-400 font-semibold">MODE: {activeViewMode.toUpperCase()}</span>
          <span className="text-slate-300 dark:text-slate-600">|</span>
          <span className="flex items-center gap-1">
            <Move className="w-3 h-3 text-[#0284C7] dark:text-sky-400" />
            <span>
              {controlMode === 'inspect'
                ? tr('Mode Inspeksi aktif: Geser kursor/sentuh untuk membaca gaya.', 'Inspect Mode active: Move cursor/touch to read forces.')
                : tr('Mode Pan aktif: Tarik kanvas untuk menggeser view.', 'Pan Mode active: Drag canvas to pan view.')}
            </span>
          </span>
        </div>
        <div className="text-[#64748B] dark:text-slate-400 text-[10px] hidden sm:block">
          {tr(
            'Konvensi: Momen positif diplot di serat tarik (bawah). SFD (Biru) · BMD (Oranye) · Defleksi Δ (Ungu).',
            'Convention: Positive moment plotted on tension side (bottom). SFD (Blue) · BMD (Orange) · Deflection Δ (Purple).'
          )}
        </div>
      </div>
    </div>
  );
};
