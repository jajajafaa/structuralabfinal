import React, { useState, useRef } from 'react';
import {
  TrussNode,
  TrussMember,
  TrussNodeLoad,
  TrussAnalysisResult,
  SupportType
} from '../types/structural';
import {
  MousePointer,
  Plus,
  GitCommit,
  Anchor,
  ArrowDown,
  Trash2,
  Maximize2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Sparkles,
  Info,
  Cpu,
  AlertTriangle,
  Activity,
  Truck
} from 'lucide-react';
import { useUnits } from '../context/UnitContext';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { MovingLoadControlPanel, MovingLoadBadgeMetric } from './MovingLoadControlPanel';
import { MovingVehicleSvg } from './MovingVehicleSvg';
import {
  getMovingVehicleById,
  getVehicleAxlesOnSpan,
  identifyTrussDeckNodes,
  MovingVehicleId
} from '../services/movingLoadEngine';

interface TrussCADViewportProps {
  nodes: TrussNode[];
  members: TrussMember[];
  loads: TrussNodeLoad[];
  result?: TrussAnalysisResult | null;
  onUpdateNodes: (nodes: TrussNode[]) => void;
  onUpdateMembers: (members: TrussMember[]) => void;
  onUpdateLoads: (loads: TrussNodeLoad[]) => void;
  onRunAnalysis: () => void;
  onLoadPreset?: (presetName: 'warren' | 'pratt' | 'howe' | 'roof' | 'cantilever') => void;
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
    includeStaticLoads: boolean;
    onToggleIncludeStaticLoads: (include: boolean) => void;
    equivalentLoads: TrussNodeLoad[];
  };
}

export const TrussCADViewport: React.FC<TrussCADViewportProps> = ({
  nodes,
  members,
  loads,
  result,
  onUpdateNodes,
  onUpdateMembers,
  onUpdateLoads,
  onRunAnalysis,
  onLoadPreset,
  movingLoad
}) => {
  const {
    symbols,
    convertLength,
    convertDim,
    convertForce,
    convertStress,
    toSIForce
  } = useUnits();
  const { isDark } = useTheme();
  const { tr } = useLanguage();

  const fmtDisp = (val: number, decimals = 2): string => {
    if (!Number.isFinite(val)) return '0';
    return String(Number(val.toFixed(decimals)));
  };

  // CAD Tools: 'select' | 'add_node' | 'add_member' | 'add_support' | 'add_load'
  const [activeTool, setActiveTool] = useState<'select' | 'add_node' | 'add_member' | 'add_support' | 'add_load'>('select');
  const [displayMode, setDisplayMode] = useState<'model' | 'forces' | 'stress' | 'all'>('all');
  const [showDeformed, setShowDeformed] = useState<boolean>(true);
  const [supportToolSubMode, setSupportToolSubMode] = useState<'cycle' | 'pin' | 'roller' | 'none'>('cycle');

  // Selection & hover
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);

  // Member drawing state (Node A -> Node B)
  const [drawingStartNodeId, setDrawingStartNodeId] = useState<string | null>(null);

  // Mouse hover coordinates (in physical meters)
  const [hoverCoord, setHoverCoord] = useState<{ x: number; y: number } | null>(null);
  const [loadModalNodeId, setLoadModalNodeId] = useState<string | null>(null);
  const [tempFy, setTempFy] = useState<number>(() => Number(convertForce(-20).toFixed(2)));
  const [tempFx, setTempFx] = useState<number>(0);

  const openLoadModal = (nodeId: string) => {
    const existing = loads.find(l => l.nodeId === nodeId);
    setTempFy(Number(convertForce(existing ? existing.Fy : -20).toFixed(2)));
    setTempFx(Number(convertForce(existing ? existing.Fx : 0).toFixed(2)));
    setLoadModalNodeId(nodeId);
  };

  // View transform
  const [zoom, setZoom] = useState<number>(1.0);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const svgRef = useRef<SVGSVGElement | null>(null);

  // Viewport dimensions
  const width = 880;
  const height = 440;
  const margin = 60;

  // Compute bounding box of current nodes
  const allX = nodes.length > 0 ? nodes.map(n => n.x) : [0, 8];
  const allY = nodes.length > 0 ? nodes.map(n => n.y) : [0, 3];
  const minModelX = Math.min(0, ...allX);
  const maxModelX = Math.max(8, ...allX);
  const minModelY = Math.min(0, ...allY);
  const maxModelY = Math.max(3, ...allY);

  const spanX = Math.max(6, maxModelX - minModelX);
  const spanY = Math.max(3, maxModelY - minModelY);

  const usableW = width - 2 * margin;
  const usableH = height - 2 * margin;

  // Scale: pixels per meter (keep aspect ratio square)
  const scale = Math.min(usableW / (spanX + 1), usableH / (spanY + 1)) * zoom;

  const originCanvasX = margin + 62 + pan.x;
  const originCanvasY = height - margin - 24 + pan.y;

  const toCanvasX = (x: number) => originCanvasX + (x - minModelX) * scale;
  const toCanvasY = (y: number) => originCanvasY - (y - minModelY) * scale;

  const toModelX = (canvasX: number) => minModelX + (canvasX - originCanvasX) / scale;
  const toModelY = (canvasY: number) => minModelY + (originCanvasY - canvasY) / scale;

  // Snap to 0.5m grid
  const snap = (val: number, step = 0.5) => Math.round(val / step) * step;

  // Handle canvas mouse move
  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const cX = ((e.clientX - rect.left) / rect.width) * width;
    const cY = ((e.clientY - rect.top) / rect.height) * height;

    const rawX = toModelX(cX);
    const rawY = toModelY(cY);
    setHoverCoord({
      x: snap(rawX, 0.5),
      y: Math.max(0, snap(rawY, 0.5))
    });
  };

  const handleMouseLeave = () => {
    setHoverCoord(null);
  };

  // Helper to locate any node within tolerance distance
  const findNodeNear = (x: number, y: number, tol = 0.35): TrussNode | undefined => {
    return nodes.find(n => Math.hypot(n.x - x, n.y - y) <= tol);
  };

  // Canvas Click (Placing nodes, drawing members, toggling supports)
  const handleCanvasClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!hoverCoord) return;
    const clickedNearNode = findNodeNear(hoverCoord.x, hoverCoord.y, 0.35);

    if (activeTool === 'add_node') {
      if (clickedNearNode) {
        // Node already exists near click -> select it
        setSelectedNodeId(clickedNearNode.id);
        setSelectedMemberId(null);
      } else {
        // Create new buhul
        const nextId = `node-${Date.now().toString(36)}`;
        const newNode: TrussNode = {
          id: nextId,
          x: hoverCoord.x,
          y: hoverCoord.y,
          support: undefined
        };
        const updatedNodes = [...nodes, newNode];
        onUpdateNodes(updatedNodes);
        setSelectedNodeId(nextId);
        setSelectedMemberId(null);
      }
    } else if (activeTool === 'add_member') {
      if (!drawingStartNodeId) {
        if (clickedNearNode) {
          setDrawingStartNodeId(clickedNearNode.id);
          setSelectedNodeId(clickedNearNode.id);
        } else {
          // Smart CAD: Create first node on click, then start drawing!
          const nextId = `node-${Date.now().toString(36)}`;
          const newNode: TrussNode = {
            id: nextId,
            x: hoverCoord.x,
            y: hoverCoord.y,
            support: undefined
          };
          onUpdateNodes([...nodes, newNode]);
          setDrawingStartNodeId(nextId);
          setSelectedNodeId(nextId);
        }
      } else {
        // We already have a start node
        let targetNodeId = clickedNearNode?.id;
        let updatedNodes = [...nodes];

        if (!targetNodeId) {
          // User clicked on empty grid: create a new node and connect member to it!
          const nextId = `node-${Date.now().toString(36)}`;
          const newNode: TrussNode = {
            id: nextId,
            x: hoverCoord.x,
            y: hoverCoord.y,
            support: undefined
          };
          updatedNodes.push(newNode);
          onUpdateNodes(updatedNodes);
          targetNodeId = nextId;
        }

        if (targetNodeId && targetNodeId !== drawingStartNodeId) {
          const exists = members.some(
            m =>
              (m.nodeStartId === drawingStartNodeId && m.nodeEndId === targetNodeId) ||
              (m.nodeStartId === targetNodeId && m.nodeEndId === drawingStartNodeId)
          );
          if (!exists) {
            const newMem: TrussMember = {
              id: `mem-${Date.now().toString(36)}`,
              nodeStartId: drawingStartNodeId,
              nodeEndId: targetNodeId,
              E: 200000,
              A: 1500
            };
            onUpdateMembers([...members, newMem]);
          }
          // Set new target node as start node for continuous drafting!
          setDrawingStartNodeId(targetNodeId);
          setSelectedNodeId(targetNodeId);
        }
      }
    } else if (activeTool === 'add_support') {
      if (clickedNearNode) {
        const cycleSupport = (curr?: SupportType): SupportType | undefined => {
          if (!curr) return 'pin';
          if (curr === 'pin') return 'roller';
          return undefined;
        };
        const nextSupp = supportToolSubMode === 'cycle'
          ? cycleSupport(clickedNearNode.support)
          : supportToolSubMode === 'none'
          ? undefined
          : supportToolSubMode;
        const updated = nodes.map(n => (n.id === clickedNearNode.id ? { ...n, support: nextSupp } : n));
        onUpdateNodes(updated);
        setSelectedNodeId(clickedNearNode.id);
      } else {
        // Create node WITH support right here on click
        const initialSupport: SupportType = supportToolSubMode === 'cycle' || supportToolSubMode === 'pin' ? 'pin' : 'roller';
        const nextId = `node-${Date.now().toString(36)}`;
        const newNode: TrussNode = {
          id: nextId,
          x: hoverCoord.x,
          y: hoverCoord.y,
          support: initialSupport
        };
        onUpdateNodes([...nodes, newNode]);
        setSelectedNodeId(nextId);
      }
    } else if (activeTool === 'add_load') {
      if (clickedNearNode) {
        openLoadModal(clickedNearNode.id);
      }
    } else if (activeTool === 'select') {
      if (clickedNearNode) {
        setSelectedNodeId(clickedNearNode.id);
        setSelectedMemberId(null);
      } else {
        setSelectedNodeId(null);
        setSelectedMemberId(null);
        setDrawingStartNodeId(null);
      }
    }
  };

  // Node Click handler
  const handleNodeClick = (node: TrussNode, e: React.MouseEvent) => {
    e.stopPropagation();

    if (activeTool === 'select') {
      setSelectedNodeId(node.id);
      setSelectedMemberId(null);
    } else if (activeTool === 'add_member') {
      if (!drawingStartNodeId) {
        // Start member from this node
        setDrawingStartNodeId(node.id);
        setSelectedNodeId(node.id);
      } else if (drawingStartNodeId !== node.id) {
        // Finish member
        const exists = members.some(
          m =>
            (m.nodeStartId === drawingStartNodeId && m.nodeEndId === node.id) ||
            (m.nodeStartId === node.id && m.nodeEndId === drawingStartNodeId)
        );
        if (!exists) {
          const newMem: TrussMember = {
            id: `mem-${Date.now().toString(36)}`,
            nodeStartId: drawingStartNodeId,
            nodeEndId: node.id,
            E: 200000,
            A: 1500
          };
          onUpdateMembers([...members, newMem]);
        }
        setDrawingStartNodeId(node.id);
        setSelectedNodeId(node.id);
      } else {
        // Clicked same node -> cancel drawing
        setDrawingStartNodeId(null);
      }
    } else if (activeTool === 'add_support') {
      const cycleSupport = (curr?: SupportType): SupportType | undefined => {
        if (!curr) return 'pin';
        if (curr === 'pin') return 'roller';
        return undefined;
      };
      const nextSupp = supportToolSubMode === 'cycle'
        ? cycleSupport(node.support)
        : supportToolSubMode === 'none'
        ? undefined
        : supportToolSubMode;
      const updated = nodes.map(n => (n.id === node.id ? { ...n, support: nextSupp } : n));
      onUpdateNodes(updated);
      setSelectedNodeId(node.id);
    } else if (activeTool === 'add_load') {
      openLoadModal(node.id);
    }
  };

  // Member Click handler
  const handleMemberClick = (mem: TrussMember, e: React.MouseEvent) => {
    e.stopPropagation();
    if (activeTool === 'select') {
      setSelectedMemberId(mem.id);
      setSelectedNodeId(null);
    }
  };

  // Delete selected item
  const handleDeleteSelected = () => {
    if (selectedNodeId) {
      onUpdateNodes(nodes.filter(n => n.id !== selectedNodeId));
      onUpdateMembers(members.filter(m => m.nodeStartId !== selectedNodeId && m.nodeEndId !== selectedNodeId));
      onUpdateLoads(loads.filter(l => l.nodeId !== selectedNodeId));
      setSelectedNodeId(null);
    } else if (selectedMemberId) {
      onUpdateMembers(members.filter(m => m.id !== selectedMemberId));
      setSelectedMemberId(null);
    }
  };

  // Clear all
  const handleClearAll = () => {
    onUpdateNodes([]);
    onUpdateMembers([]);
    onUpdateLoads([]);
    setSelectedNodeId(null);
    setSelectedMemberId(null);
    setDrawingStartNodeId(null);
  };

  // Save joint load
  const handleSaveLoad = () => {
    if (!loadModalNodeId) return;
    const existingIdx = loads.findIndex(l => l.nodeId === loadModalNodeId);
    const fxSI = toSIForce(tempFx);
    const fySI = toSIForce(tempFy);
    if (fySI === 0 && fxSI === 0) {
      if (existingIdx >= 0) onUpdateLoads(loads.filter(l => l.nodeId !== loadModalNodeId));
    } else {
      const newLoad: TrussNodeLoad = {
        id: `load-${Date.now().toString(36)}`,
        nodeId: loadModalNodeId,
        Fx: fxSI,
        Fy: fySI
      };
      if (existingIdx >= 0) {
        const copy = [...loads];
        copy[existingIdx] = newLoad;
        onUpdateLoads(copy);
      } else {
        onUpdateLoads([...loads, newLoad]);
      }
    }
    setLoadModalNodeId(null);
  };

  // Grid lines generation (0m to maxModelX+2m, 0m to maxModelY+2m)
  const gridLinesX: number[] = [];
  for (let x = Math.floor(minModelX); x <= Math.ceil(maxModelX) + 2; x += 1) {
    gridLinesX.push(x);
  }
  const gridLinesY: number[] = [];
  for (let y = 0; y <= Math.ceil(maxModelY) + 2; y += 1) {
    gridLinesY.push(y);
  }

  const drawingStartNode = nodes.find(n => n.id === drawingStartNodeId);

  return (
    <div className="w-full bg-white dark:bg-slate-900/95 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 shadow-sm dark:shadow-xl overflow-hidden font-sans select-none flex flex-col relative">
      {/* Top CAD Header & Tool Bar */}
      <div className="bg-slate-50 dark:bg-slate-900/90 border-b border-[#E2E8F0] dark:border-slate-800 px-4 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[#0284C7] dark:text-sky-400 font-bold uppercase tracking-wider flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#0284C7] dark:bg-sky-400"></span>
            2D TRUSS CAD WORKSPACE
          </span>
          <span className="text-[#64748B] dark:text-slate-400 font-mono text-[11px]">
            ({nodes.length} {tr('Buhul', 'Nodes')}, {members.length} {tr('Batang', 'Members')}, {loads.length} {tr('Beban', 'Loads')})
          </span>
        </div>

        {/* Display Mode Toggle */}
        <div className="flex flex-wrap bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700 gap-0.5">
          <button
            onClick={() => setDisplayMode('all')}
            className={`px-2.5 py-1 rounded text-xs transition ${
              displayMode === 'all' ? 'bg-[#0284C7] dark:bg-sky-600 text-white font-bold shadow-xs' : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
            }`}
          >
            {tr('Semua (Lengkap)', 'All (Complete)')}
          </button>
          <button
            onClick={() => setDisplayMode('forces')}
            className={`px-2.5 py-1 rounded text-xs transition ${
              displayMode === 'forces' ? 'bg-emerald-600 text-white font-bold shadow-xs' : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
            }`}
          >
            {tr('Diagram Gaya (T / C)', 'Force Diagram (T / C)')}
          </button>
          <button
            onClick={() => setDisplayMode('stress')}
            className={`px-2.5 py-1 rounded text-xs transition ${
              displayMode === 'stress' ? 'bg-amber-600 text-white font-bold shadow-xs' : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
            }`}
          >
            {tr('Tegangan', 'Stress')} ({symbols.stress})
          </button>
          <button
            onClick={() => setDisplayMode('model')}
            className={`px-2.5 py-1 rounded text-xs transition ${
              displayMode === 'model' ? 'bg-slate-700 text-white font-bold shadow-xs' : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
            }`}
          >
            {tr('Geometri Saja', 'Geometry Only')}
          </button>
        </div>
      </div>

      {/* Preset Benchmarks for Truss */}
      {onLoadPreset && (
        <div className="bg-white dark:bg-slate-900/80 border-b border-[#E2E8F0] dark:border-slate-800 px-4 py-1.5 flex flex-wrap items-center justify-between text-xs gap-2">
          <span className="text-[#0369A1] dark:text-sky-400 font-medium flex items-center gap-1.5 text-[11px]">
            <Sparkles className="w-3.5 h-3.5 text-[#0284C7] dark:text-sky-400" />
            {tr('Preset Struktur Rangka Standar:', 'Standard Truss Presets:')}
          </span>
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => onLoadPreset('warren')}
              className="px-2 py-0.5 bg-sky-50 dark:bg-sky-500/15 hover:bg-sky-100 dark:hover:bg-sky-500/25 text-[#0369A1] dark:text-sky-300 rounded border border-sky-200 dark:border-sky-500/30 text-[11px] font-mono font-medium transition"
            >
              ★ Warren Truss (8m, 4 Panel)
            </button>
            <button
              onClick={() => onLoadPreset('pratt')}
              className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[#0F172A] dark:text-slate-200 rounded border border-[#E2E8F0] dark:border-slate-700 text-[11px] font-mono transition"
            >
              Pratt Truss (12m, 6 Panel)
            </button>
            <button
              onClick={() => onLoadPreset('howe')}
              className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[#0F172A] dark:text-slate-200 rounded border border-[#E2E8F0] dark:border-slate-700 text-[11px] font-mono transition"
            >
              Howe Truss (12m, 6 Panel)
            </button>
            <button
              onClick={() => onLoadPreset('roof')}
              className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[#0F172A] dark:text-slate-200 rounded border border-[#E2E8F0] dark:border-slate-700 text-[11px] font-mono transition"
            >
              {tr('Kuda-Kuda Atap (8m x 2m)', 'Roof Truss (8m x 2m)')}
            </button>
            <button
              onClick={() => onLoadPreset('cantilever')}
              className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[#0F172A] dark:text-slate-200 rounded border border-[#E2E8F0] dark:border-slate-700 text-[11px] font-mono transition"
            >
              {tr('Truss Kantilever (6m)', 'Cantilever Truss (6m)')}
            </button>
          </div>
        </div>
      )}

      {/* CAD Interactive Toolbar */}
      <div className="bg-slate-50/70 dark:bg-slate-900/70 border-b border-[#E2E8F0] dark:border-slate-800 px-4 py-2 flex flex-wrap items-center justify-between text-xs gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => {
              setActiveTool('select');
              setDrawingStartNodeId(null);
            }}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 transition border ${
              activeTool === 'select' ? 'bg-[#0284C7] dark:bg-sky-600 text-white border-[#0284C7] dark:border-sky-500 font-bold shadow-xs' : 'bg-white dark:bg-slate-800 text-[#475569] dark:text-slate-300 border-[#E2E8F0] dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
            title={tr('Pilih & seleksi elemen pada kanvas', 'Select & inspect elements on canvas')}
          >
            <MousePointer className="w-3.5 h-3.5" /> {tr('Pilih (Select)', 'Select')}
          </button>
          <button
            onClick={() => {
              setActiveTool('add_node');
              setDrawingStartNodeId(null);
            }}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 transition border ${
              activeTool === 'add_node' ? 'bg-[#0284C7] dark:bg-sky-600 text-white border-[#0284C7] dark:border-sky-500 font-bold shadow-xs' : 'bg-white dark:bg-slate-800 text-[#475569] dark:text-slate-300 border-[#E2E8F0] dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
            title={tr('Klik pada grid kanvas untuk menambahkan titik buhul baru (snap 0.5m)', 'Click canvas grid to place a new node (0.5m snap)')}
          >
            <Plus className="w-3.5 h-3.5" /> {tr('+ Buhul (Node)', '+ Add Node')}
          </button>
          <button
            onClick={() => {
              setActiveTool('add_member');
              setDrawingStartNodeId(null);
            }}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 transition border ${
              activeTool === 'add_member' ? 'bg-emerald-600 text-white border-emerald-600 font-bold shadow-xs' : 'bg-white dark:bg-slate-800 text-[#475569] dark:text-slate-300 border-[#E2E8F0] dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
            title={tr('Klik buhul awal lalu klik buhul akhir untuk menarik batang seperti CAD', 'Click start node then end node to draw a member like CAD')}
          >
            <GitCommit className="w-3.5 h-3.5" /> {tr('+ Batang (Draw Member)', '+ Draw Member')}
          </button>
          <button
            onClick={() => {
              setActiveTool('add_support');
              setDrawingStartNodeId(null);
            }}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 transition border ${
              activeTool === 'add_support' ? 'bg-[#0369A1] dark:bg-sky-700 text-white border-[#0369A1] dark:border-sky-600 font-bold shadow-xs' : 'bg-white dark:bg-slate-800 text-[#475569] dark:text-slate-300 border-[#E2E8F0] dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
            title={tr('Klik pada titik buhul untuk mengatur tumpuan: Sendi -> Rol -> Bebas', 'Click a node to cycle support: Pin -> Roller -> Free')}
          >
            <Anchor className="w-3.5 h-3.5" /> {tr('+ Tumpuan (Support)', '+ Add Support')}
          </button>
          <button
            onClick={() => {
              setActiveTool('add_load');
              setDrawingStartNodeId(null);
            }}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 transition border ${
              activeTool === 'add_load' ? 'bg-amber-600 text-white border-amber-600 font-bold shadow-xs' : 'bg-white dark:bg-slate-800 text-[#475569] dark:text-slate-300 border-[#E2E8F0] dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
            title={tr('Klik pada titik buhul untuk memberi beban titik Fx / Fy', 'Click a node to apply Fx / Fy point loads')}
          >
            <ArrowDown className="w-3.5 h-3.5" /> {tr('+ Beban (Load)', '+ Add Load')}
          </button>

          {(selectedNodeId || selectedMemberId) && (
            <button
              onClick={handleDeleteSelected}
              className="px-2.5 py-1 rounded-lg text-xs font-medium bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 flex items-center gap-1 border border-rose-200 dark:border-rose-500/30 transition"
              title={tr('Hapus elemen yang dipilih', 'Delete selected element')}
            >
              <Trash2 className="w-3.5 h-3.5" /> {tr('Hapus Terpilih', 'Delete Selected')}
            </button>
          )}

          <button
            onClick={handleClearAll}
            className="px-2.5 py-1 rounded-lg text-xs font-medium text-[#64748B] dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 border border-transparent hover:border-[#E2E8F0] dark:hover:border-slate-700 transition inline-flex items-center gap-1 whitespace-nowrap"
            title={tr('Bersihkan model', 'Clear model')}
          >
            <RotateCcw className="w-3.5 h-3.5" /> <span>Reset</span>
          </button>

          {/* Deformed Shape Toggle (Appears automatically when analysis result is available) */}
          {result && result.nodalDisplacements && result.nodalDisplacements.length > 0 && (
            <button
              onClick={() => setShowDeformed(prev => !prev)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition border ${
                showDeformed
                  ? 'bg-violet-600 text-white border-violet-600 shadow-xs'
                  : 'bg-white dark:bg-slate-800 text-[#475569] dark:text-slate-300 border-[#E2E8F0] dark:border-slate-700 hover:bg-violet-50 dark:hover:bg-violet-500/15 hover:text-violet-700 dark:hover:text-violet-300'
              }`}
              title={tr('Tampilkan atau sembunyikan simulasi bentuk terdeformasi rangka batang', 'Show or hide deformed truss shape overlay')}
            >
              <Activity className="w-3.5 h-3.5" /> {tr('Simulasi Deformasi', 'Deformed Shape')}
            </button>
          )}

          {/* Moving Vehicle Simulation Mode Toggle */}
          {movingLoad && (
            <button
              type="button"
              onClick={movingLoad.onToggleEnabled}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition border cursor-pointer ${
                movingLoad.enabled
                  ? 'bg-[#D97706] text-white border-[#B45309] shadow-xs'
                  : 'bg-white dark:bg-slate-800 text-[#475569] dark:text-slate-300 border-[#E2E8F0] dark:border-slate-700 hover:bg-amber-50 dark:hover:bg-amber-500/15 hover:text-[#B45309] dark:hover:text-amber-300 hover:border-amber-200 dark:hover:border-amber-500/30'
              }`}
              title={tr('Aktifkan/Matikan Simulasi Beban Kendaraan Bergerak melintasi lantai jembatan', 'Toggle Moving Vehicle Load Simulation across bridge deck')}
            >
              <Truck className="w-3.5 h-3.5" /> {tr('Simulasi Kendaraan', 'Vehicle Simulation')}
            </button>
          )}

          {/* Direct Run Calculation Button */}
          <div className="flex items-center gap-1.5 ml-auto">
            {onRunAnalysis && (
              <button
                onClick={onRunAnalysis}
                className="px-3 py-1 rounded-lg text-xs font-bold bg-[#0284C7] hover:bg-[#0369A1] dark:bg-sky-600 dark:hover:bg-sky-500 text-white flex items-center gap-1.5 shadow-xs transition cursor-pointer"
                title={tr('Jalankan perhitungan reaksi tumpuan dan gaya batang titik buhul', 'Run support reaction and member force calculation')}
              >
                <Cpu className="w-3.5 h-3.5" /> {tr('Hitung Rangka Batang', 'Analyze Truss')}
              </button>
            )}
          </div>
        </div>

        {/* Zoom controls */}
        <div className="flex items-center gap-1">
          <button
            onClick={() => setZoom(z => Math.max(0.6, z - 0.15))}
            className="p-1 rounded bg-white dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-[#475569] dark:text-slate-300"
            title="Zoom Out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono text-[11px] text-[#0F172A] dark:text-slate-100 font-semibold px-1">{Math.round(zoom * 100)}%</span>
          <button
            onClick={() => setZoom(z => Math.min(2.0, z + 0.15))}
            className="p-1 rounded bg-white dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-[#475569] dark:text-slate-300"
            title="Zoom In"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => {
              setZoom(1.0);
              setPan({ x: 0, y: 0 });
            }}
            className="p-1 rounded bg-white dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-[#475569] dark:text-slate-300"
            title="Fit View"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Moving Vehicle Control Panel for 2D Truss Bridge Deck */}
      {movingLoad?.enabled && (() => {
        const deckInfo = identifyTrussDeckNodes(nodes);
        const activeVehicle = getMovingVehicleById(movingLoad.vehicleId);
        const canSimulate = deckInfo.deckNodes.length >= 2 && deckInfo.spanLength > 0 && members.length > 0;

        let maxTension = 0;
        let maxCompression = 0;
        let maxDeflection = 0;
        if (result) {
          result.memberForces.forEach(mf => {
            if (mf.force > maxTension) maxTension = mf.force;
            if (mf.force < maxCompression) maxCompression = mf.force;
          });
          maxDeflection = result.nodalDisplacements.reduce((mx, d) => Math.max(mx, Math.hypot(d.ux, d.uy)), 0);
        }

        const trussMetrics: MovingLoadBadgeMetric[] = canSimulate && result
          ? [
              {
                label: tr('Tarik Maks (+)', 'Max Tension (+)'),
                value: `+${convertForce(maxTension).toFixed(2)} ${symbols.force}`,
                tone: 'emerald'
              },
              {
                label: tr('Tekan Maks (-)', 'Max Compression (-)'),
                value: `${convertForce(maxCompression).toFixed(2)} ${symbols.force}`,
                tone: 'rose'
              },
              {
                label: tr('Deformasi |δ| maks', 'Max Disp. |δ|'),
                value: `${convertDim(maxDeflection).toFixed(3)} ${symbols.dim}`,
                tone: 'violet'
              }
            ]
          : [];

        const distChips = !movingLoad.isResetBaseline && movingLoad.equivalentLoads.length > 0
          ? movingLoad.equivalentLoads
              .map(el => {
                const nIdx = nodes.findIndex(n => n.id === el.nodeId) + 1;
                return `N${nIdx}=${convertForce(el.Fy).toFixed(1)}${symbols.force}`;
              })
              .join(' · ')
          : undefined;

        return (
          <MovingLoadControlPanel
            mode="truss"
            vehicleId={movingLoad.vehicleId}
            onSelectVehicle={movingLoad.onSelectVehicle}
            isPlaying={movingLoad.isPlaying}
            onTogglePlay={movingLoad.onTogglePlay}
            onReset={movingLoad.onReset}
            xFront={movingLoad.xFront}
            minX={deckInfo.minX}
            maxX={deckInfo.maxX}
            onChangeX={movingLoad.onChangeX}
            vehicle={activeVehicle}
            isResetBaseline={movingLoad.isResetBaseline}
            disabled={!canSimulate}
            disabledReason={tr(
              'Buat minimal 2 titik buhul lantai dengan batang penghubung (atau muat preset Warren/Pratt Truss) untuk memulai simulasi kendaraan.',
              'Create at least 2 deck nodes with connecting members (or load a Warren/Pratt Truss preset) to start vehicle simulation.'
            )}
            includeStaticLoads={movingLoad.includeStaticLoads}
            onToggleIncludeStaticLoads={movingLoad.onToggleIncludeStaticLoads}
            metrics={trussMetrics}
            nodalDistributionNote={distChips ? `${tr('Beban Buhul Ekuivalen:', 'Equivalent Nodal Loads:')} ${distChips}` : undefined}
            onClose={movingLoad.onToggleEnabled}
          />
        );
      })()}

      {/* Interactive Helper Banners */}
      {activeTool === 'add_node' && (
        <div className="bg-sky-50 dark:bg-sky-500/15 border-b border-sky-200 dark:border-sky-500/30 px-4 py-1.5 text-xs text-[#0369A1] dark:text-sky-300 flex items-center justify-between font-mono animate-fadeIn">
          <span>
            {tr(
              `▶ Mode Tambah Titik Buhul: Klik pada koordinat grid kanvas untuk menempatkan buhul baru (snap ${fmtDisp(convertLength(0.5), 2)}${symbols.length}).`,
              `▶ Add Node Mode: Click canvas grid coordinates to place a new node (snap ${fmtDisp(convertLength(0.5), 2)}${symbols.length}).`
            )}
          </span>
          {hoverCoord && (
            <span className="font-bold text-[#0284C7] dark:text-sky-400">
              {tr('Kursor:', 'Cursor:')} ({convertLength(hoverCoord.x).toFixed(1)}{symbols.length}, {convertLength(hoverCoord.y).toFixed(1)}{symbols.length})
            </span>
          )}
        </div>
      )}

      {activeTool === 'add_member' && (
        <div className="bg-emerald-50 dark:bg-emerald-500/15 border-b border-emerald-200 dark:border-emerald-500/30 px-4 py-1.5 text-xs text-emerald-800 dark:text-emerald-300 flex items-center justify-between font-mono animate-fadeIn">
          <span>
            {drawingStartNodeId
              ? tr(
                  `▶ Buhul awal N${nodes.findIndex(n => n.id === drawingStartNodeId) + 1} terpilih. Klik buhul tujuan untuk menghubungkan batang, atau klik grid kosong untuk memperpanjang rangka.`,
                  `▶ Start node N${nodes.findIndex(n => n.id === drawingStartNodeId) + 1} selected. Click target node to connect member, or click empty grid to extend truss.`
                )
              : tr(
                  '▶ Mode Gambar Batang Aktif: Klik pada buhul awal (atau klik grid kosong untuk membuat buhul sekaligus), lalu tarik ke buhul tujuan.',
                  '▶ Draw Member Mode Active: Click a start node (or empty grid to create a node), then click a target node.'
                )}
          </span>
          {drawingStartNodeId && (
            <button
              onClick={() => setDrawingStartNodeId(null)}
              className="text-emerald-700 dark:text-emerald-300 hover:text-emerald-950 dark:hover:text-white font-bold underline text-[11px]"
            >
              {tr('Selesai / Lepas', 'Done / Release')}
            </button>
          )}
        </div>
      )}

      {activeTool === 'add_support' && (
        <div className="bg-sky-50 dark:bg-sky-500/15 border-b border-sky-200 dark:border-sky-500/30 px-4 py-1.5 text-xs text-[#0369A1] dark:text-sky-300 flex flex-wrap items-center justify-between font-mono gap-2 animate-fadeIn">
          <span>
            {tr(
              '▶ Mode Pasang Tumpuan: Klik pada titik buhul untuk mengatur tumpuan, atau klik pada grid kosong untuk membuat buhul bertumpuan.',
              '▶ Add Support Mode: Click a node to assign a support, or click empty grid to create a supported node.'
            )}
          </span>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setSupportToolSubMode('cycle')}
              className={`px-2 py-0.5 rounded text-[11px] transition border ${
                supportToolSubMode === 'cycle' ? 'bg-[#0284C7] dark:bg-sky-600 text-white border-[#0284C7] dark:border-sky-500 font-bold' : 'bg-white dark:bg-slate-800 text-[#475569] dark:text-slate-300 border-[#E2E8F0] dark:border-slate-700'
              }`}
            >
              🔄 {tr('Siklus', 'Cycle')}
            </button>
            <button
              onClick={() => setSupportToolSubMode('pin')}
              className={`px-2 py-0.5 rounded text-[11px] transition border ${
                supportToolSubMode === 'pin' ? 'bg-[#0284C7] dark:bg-sky-600 text-white border-[#0284C7] dark:border-sky-500 font-bold' : 'bg-white dark:bg-slate-800 text-[#475569] dark:text-slate-300 border-[#E2E8F0] dark:border-slate-700'
              }`}
            >
              ▲ {tr('Sendi', 'Pin')}
            </button>
            <button
              onClick={() => setSupportToolSubMode('roller')}
              className={`px-2 py-0.5 rounded text-[11px] transition border ${
                supportToolSubMode === 'roller' ? 'bg-[#0369A1] dark:bg-sky-700 text-white border-[#0369A1] dark:border-sky-600 font-bold' : 'bg-white dark:bg-slate-800 text-[#475569] dark:text-slate-300 border-[#E2E8F0] dark:border-slate-700'
              }`}
            >
              ◓ {tr('Rol', 'Roller')}
            </button>
            <button
              onClick={() => setSupportToolSubMode('none')}
              className={`px-2 py-0.5 rounded text-[11px] transition border ${
                supportToolSubMode === 'none' ? 'bg-rose-600 text-white border-rose-600 font-bold' : 'bg-white dark:bg-slate-800 text-[#475569] dark:text-slate-300 border-[#E2E8F0] dark:border-slate-700'
              }`}
            >
              ✕ {tr('Hapus', 'Remove')}
            </button>
          </div>
        </div>
      )}

      {/* Floating Node Inspector HUD when a node is selected */}
      {(() => {
        const selectedNode = nodes.find(n => n.id === selectedNodeId);
        if (!selectedNode) return null;
        const nIdx = nodes.findIndex(n => n.id === selectedNode.id) + 1;
        return (
          <div className="bg-sky-50/70 dark:bg-sky-950/50 border-b border-sky-200 dark:border-sky-500/30 px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs backdrop-blur-md">
            <div className="flex items-center gap-2">
              <span className="font-bold text-[#0369A1] dark:text-sky-300 font-mono flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#0284C7] dark:bg-sky-400"></span>
                {tr('Buhul', 'Node')} N{nIdx}
              </span>
              <span className="text-[#475569] dark:text-slate-300 font-mono text-[11px]">
                (X = {fmtDisp(convertLength(selectedNode.x), 2)}{symbols.length}, Y = {fmtDisp(convertLength(selectedNode.y), 2)}{symbols.length})
              </span>
              <span className="text-[11px] text-[#0F172A] dark:text-slate-100 font-medium px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700">
                {tr('Tumpuan:', 'Support:')}{' '}
                {selectedNode.support === 'pin'
                  ? tr('▲ Sendi (2 Reaksi)', '▲ Pin (2 Reactions)')
                  : selectedNode.support === 'roller'
                  ? tr('◓ Rol (1 Reaksi)', '◓ Roller (1 Reaction)')
                  : tr('Bebas', 'Free')}
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] text-[#475569] dark:text-slate-400 font-mono mr-1">{tr('Tumpuan:', 'Support:')}</span>
              <button
                onClick={() => onUpdateNodes(nodes.map(n => n.id === selectedNode.id ? { ...n, support: undefined } : n))}
                className={`px-2 py-1 rounded text-[11px] transition border ${
                  !selectedNode.support ? 'bg-[#0284C7] dark:bg-sky-600 text-white border-[#0284C7] dark:border-sky-500 font-bold' : 'bg-white dark:bg-slate-800 text-[#475569] dark:text-slate-300 border-[#E2E8F0] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
              >
                {tr('Bebas', 'Free')}
              </button>
              <button
                onClick={() => onUpdateNodes(nodes.map(n => n.id === selectedNode.id ? { ...n, support: 'pin' } : n))}
                className={`px-2 py-1 rounded text-[11px] transition border ${
                  selectedNode.support === 'pin' ? 'bg-[#0284C7] dark:bg-sky-600 text-white border-[#0284C7] dark:border-sky-500 font-bold' : 'bg-white dark:bg-slate-800 text-[#475569] dark:text-slate-300 border-[#E2E8F0] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
              >
                ▲ {tr('Sendi', 'Pin')}
              </button>
              <button
                onClick={() => onUpdateNodes(nodes.map(n => n.id === selectedNode.id ? { ...n, support: 'roller' } : n))}
                className={`px-2 py-1 rounded text-[11px] transition border ${
                  selectedNode.support === 'roller' ? 'bg-[#0369A1] dark:bg-sky-700 text-white border-[#0369A1] dark:border-sky-600 font-bold' : 'bg-white dark:bg-slate-800 text-[#475569] dark:text-slate-300 border-[#E2E8F0] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
              >
                ◓ {tr('Rol', 'Roller')}
              </button>

              <div className="h-4 w-px bg-slate-300 dark:bg-slate-700 mx-1"></div>

              <button
                onClick={() => {
                  setActiveTool('add_member');
                  setDrawingStartNodeId(selectedNode.id);
                }}
                className="px-2.5 py-1 rounded text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center gap-1"
                title={tr('Tarik batang baru dari buhul ini', 'Draw new member from this node')}
              >
                <GitCommit className="w-3 h-3" /> {tr('+ Tarik Batang', '+ Draw Member')}
              </button>

              <button
                onClick={() => openLoadModal(selectedNode.id)}
                className="px-2.5 py-1 rounded text-[11px] bg-amber-600 hover:bg-amber-700 text-white font-semibold flex items-center gap-1"
                title={tr('Beri beban titik Fx/Fy pada buhul ini', 'Assign Fx/Fy point load to this node')}
              >
                <ArrowDown className="w-3 h-3" /> {tr('+ Beban', '+ Load')}
              </button>

              <button
                onClick={handleDeleteSelected}
                className="px-2.5 py-1 rounded text-[11px] bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 ml-1 flex items-center gap-1"
                title={tr('Hapus buhul ini', 'Delete this node')}
              >
                <Trash2 className="w-3 h-3" /> {tr('Hapus', 'Delete')}
              </button>

              <button
                onClick={() => setSelectedNodeId(null)}
                className="px-1.5 py-1 rounded text-[11px] text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white"
                title={tr('Tutup panel buhul', 'Close node inspector')}
              >
                ✕
              </button>
            </div>
          </div>
        );
      })()}

      {/* Stability Warning & Instant Stiffener Recommendation Banner */}
      {result?.suggestedMembers && result.suggestedMembers.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-500/15 border-b border-amber-200 dark:border-amber-500/30 px-4 py-2 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2 animate-fadeIn">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <div>
              <span className="font-bold text-amber-900 dark:text-amber-200">
                {tr('Peringatan Kestabilan Titik Buhul:', 'Nodal Stability Warning:')}{' '}
              </span>
              <span>
                {result.stabilityWarnings && result.stabilityWarnings.length > 0
                  ? result.stabilityWarnings.join(' ')
                  : tr(
                      'Beberapa buhul memikul beban namun belum memiliki batang penahan vertikal/diagonal.',
                      'Some loaded nodes lack vertical/diagonal bracing members.'
                    )}
              </span>
            </div>
          </div>
          <button
            onClick={() => {
              const newMems = [...members];
              result.suggestedMembers?.forEach(sm => {
                const exists = newMems.some(
                  m =>
                    (m.nodeStartId === sm.nodeStartId && m.nodeEndId === sm.nodeEndId) ||
                    (m.nodeStartId === sm.nodeEndId && m.nodeEndId === sm.nodeStartId)
                );
                if (!exists) {
                  newMems.push({
                    id: `mem-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`,
                    nodeStartId: sm.nodeStartId,
                    nodeEndId: sm.nodeEndId,
                    E: 200000,
                    A: 1500
                  });
                }
              });
              onUpdateMembers(newMems);
            }}
            className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold transition shadow-xs flex items-center gap-1.5"
            title={tr('Klik untuk memasang batang pengaku vertikal yang disarankan', 'Click to add recommended vertical bracing members')}
          >
            <Plus className="w-3.5 h-3.5" /> {tr('Pasang Batang Pengaku', 'Add Bracing Members')} ({result.suggestedMembers.map(s => s.label).join(', ')})
          </button>
        </div>
      )}

      {/* SVG CAD Canvas */}
      <div className="relative w-full overflow-hidden bg-[#F8FAFC] dark:bg-[#0B1120] cursor-crosshair">
        <svg
          ref={svgRef}
          data-pdf-svg="truss-viewport"
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto min-h-[380px] select-none"
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          onClick={handleCanvasClick}
        >
          <defs>
            {/* Grid Pattern */}
            <pattern id="trussSmallGrid" width="20" height="20" patternUnits="userSpaceOnUse">
              <path d="M 20 0 L 0 0 0 20" fill="none" stroke={isDark ? '#1E293B' : '#E2E8F0'} strokeWidth="0.6" />
            </pattern>
            {/* Load Arrow Marker */}
            <marker
              id="trussLoadArrowGold"
              viewBox="0 0 10 10"
              refX="5"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill={isDark ? '#F59E0B' : '#D97706'} />
            </marker>
            {/* Reaction Arrow Marker */}
            <marker
              id="trussReactionArrowCyan"
              viewBox="0 0 10 10"
              refX="5"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill={isDark ? '#38BDF8' : '#0284C7'} />
            </marker>
          </defs>

          {/* Background fine grid */}
          <rect width={width} height={height} fill={isDark ? '#0B1120' : '#F8FAFC'} />
          <rect width={width} height={height} fill="url(#trussSmallGrid)" />

          {/* Major Grid Lines with coordinates */}
          {gridLinesX.map(gx => {
            const cx = toCanvasX(gx);
            if (cx < 0 || cx > width) return null;
            return (
              <g key={`glx-${gx}`}>
                <line x1={cx} y1={0} x2={cx} y2={height} stroke={isDark ? '#334155' : '#CBD5E1'} strokeWidth="0.7" strokeDasharray="3 3" />
                <text x={cx + 3} y={originCanvasY + 14} fill={isDark ? '#94A3B8' : '#64748B'} fontSize="9" fontFamily="monospace">
                  {fmtDisp(convertLength(gx), 1)}{symbols.length}
                </text>
              </g>
            );
          })}
          {gridLinesY.map(gy => {
            const cy = toCanvasY(gy);
            if (cy < 0 || cy > height) return null;
            return (
              <g key={`gly-${gy}`}>
                <line x1={0} y1={cy} x2={width} y2={cy} stroke={isDark ? '#334155' : '#CBD5E1'} strokeWidth="0.7" strokeDasharray="3 3" />
                <text x={originCanvasX - 24} y={cy - 3} fill={isDark ? '#94A3B8' : '#64748B'} fontSize="9" fontFamily="monospace">
                  {fmtDisp(convertLength(gy), 1)}{symbols.length}
                </text>
              </g>
            );
          })}

          {/* Origin Axes Indicator (X in Red, Y in Green) */}
          <g transform={`translate(${originCanvasX}, ${originCanvasY})`} pointerEvents="none">
            <line x1="0" y1="0" x2="35" y2="0" stroke={isDark ? '#F87171' : '#DC2626'} strokeWidth="2" markerEnd="url(#trussLoadArrowGold)" />
            <line x1="0" y1="0" x2="0" y2="-35" stroke={isDark ? '#34D399' : '#059669'} strokeWidth="2" markerEnd="url(#trussLoadArrowGold)" />
            <text x="38" y="4" fill={isDark ? '#F87171' : '#DC2626'} fontSize="9" fontFamily="monospace" fontWeight="bold">
              +X
            </text>
            <text x="-4" y="-38" fill={isDark ? '#34D399' : '#059669'} fontSize="9" fontFamily="monospace" fontWeight="bold">
              +Y
            </text>
            <circle cx="0" cy="0" r="3" fill={isDark ? '#94A3B8' : '#475569'} />
          </g>

          {/* Rubberband line preview while drawing member */}
          {drawingStartNode && hoverCoord && (
            <g pointerEvents="none">
              <line
                x1={toCanvasX(drawingStartNode.x)}
                y1={toCanvasY(drawingStartNode.y)}
                x2={toCanvasX(hoverCoord.x)}
                y2={toCanvasY(hoverCoord.y)}
                stroke={isDark ? '#38BDF8' : '#0284C7'}
                strokeWidth="2.5"
                strokeDasharray="4 4"
              />
              {/* Length readout */}
              {(() => {
                const midX = (toCanvasX(drawingStartNode.x) + toCanvasX(hoverCoord.x)) / 2;
                const midY = (toCanvasY(drawingStartNode.y) + toCanvasY(hoverCoord.y)) / 2;
                return (
                  <rect
                    x={midX - 28}
                    y={midY - 14}
                    width="56"
                    height="16"
                    rx="4"
                    fill={isDark ? '#0F172A' : '#FFFFFF'}
                    stroke={isDark ? '#38BDF8' : '#0284C7'}
                    strokeWidth="1"
                  />
                );
              })()}
              <text
                x={(toCanvasX(drawingStartNode.x) + toCanvasX(hoverCoord.x)) / 2}
                y={(toCanvasY(drawingStartNode.y) + toCanvasY(hoverCoord.y)) / 2 - 2}
                fill={isDark ? '#7DD3FC' : '#0369A1'}
                fontSize="10"
                fontFamily="monospace"
                fontWeight="bold"
                textAnchor="middle"
              >
                {convertLength(
                  Math.sqrt(
                    Math.pow(hoverCoord.x - drawingStartNode.x, 2) + Math.pow(hoverCoord.y - drawingStartNode.y, 2)
                  )
                ).toFixed(2)}{symbols.length}
              </text>
            </g>
          )}

          {/* ================= 0B. MOVING VEHICLE SILHOUETTE (BEHIND BRIDGE TRUSS LINES) ================= */}
          {movingLoad?.enabled && !movingLoad.isResetBaseline && (() => {
            const deckInfo = identifyTrussDeckNodes(nodes);
            if (deckInfo.deckNodes.length < 2 || deckInfo.spanLength <= 0) return null;

            const activeVehicle = getMovingVehicleById(movingLoad.vehicleId);
            const axles = getVehicleAxlesOnSpan(movingLoad.xFront, deckInfo.minX, deckInfo.maxX, activeVehicle);
            const deckCanvasY = toCanvasY(deckInfo.deckElevation);

            return (
              <MovingVehicleSvg
                vehicle={activeVehicle}
                frontCanvasX={toCanvasX(axles.xFront)}
                rearCanvasX={toCanvasX(axles.xRear)}
                contactY={deckCanvasY}
                isFrontActive={axles.isFrontOnSpan}
                isRearActive={axles.isRearOnSpan}
                p1Label={`P₁=${fmtDisp(convertForce(activeVehicle.frontAxleKn), 1)}${symbols.force}`}
                p2Label={`P₂=${fmtDisp(convertForce(activeVehicle.rearAxleKn), 1)}${symbols.force}`}
                arrowMarkerId="trussLoadArrowGold"
                renderLayer="vehicle"
              />
            );
          })()}

          {/* ================= 1. MEMBERS RENDERING ================= */}
          {members.map((mem, idx) => {
            const n1 = nodes.find(n => n.id === mem.nodeStartId);
            const n2 = nodes.find(n => n.id === mem.nodeEndId);
            if (!n1 || !n2) return null;

            const x1 = toCanvasX(n1.x);
            const y1 = toCanvasY(n1.y);
            const x2 = toCanvasX(n2.x);
            const y2 = toCanvasY(n2.y);
            const isSelected = selectedMemberId === mem.id;

            // Result force
            const forceObj = result?.memberForces.find(mf => mf.memberId === mem.id);
            const isTension = forceObj?.type === 'Tension';
            const isCompression = forceObj?.type === 'Compression';
            const isZeroForce = forceObj?.type === 'Zero-force';

            let strokeColor = isDark ? '#94A3B8' : '#475569'; // default slate
            let strokeW = isSelected ? 4 : 2.5;

            if (forceObj && (displayMode === 'forces' || displayMode === 'all' || displayMode === 'stress')) {
              if (isTension) {
                strokeColor = isDark ? '#34D399' : '#059669'; // Green for Tension
                strokeW = isSelected ? 5 : 3.5;
              } else if (isCompression) {
                strokeColor = isDark ? '#F87171' : '#DC2626'; // Red for Compression
                strokeW = isSelected ? 5 : 3.5;
              } else if (isZeroForce) {
                strokeColor = isDark ? '#64748B' : '#94A3B8'; // Muted Gray for Zero-force member
                strokeW = isSelected ? 4 : 2.2;
              }
            }

            const midX = (x1 + x2) / 2;
            const midY = (y1 + y2) / 2;
            const len = Math.sqrt(Math.pow(n2.x - n1.x, 2) + Math.pow(n2.y - n1.y, 2));

            const badgeLabel = forceObj
              ? displayMode === 'stress'
                ? isZeroForce
                  ? `0.0 ${symbols.stress} (0)`
                  : `${isTension ? '+' : '-'}${convertStress(forceObj.stress).toFixed(1)} ${symbols.stress}`
                : isZeroForce
                ? `0.0 ${symbols.force} (0)`
                : `${Math.abs(convertForce(forceObj.force)).toFixed(1)} ${symbols.force} ${isTension ? '(T)' : '(C)'}`
              : '';
            const badgeWidth = Math.max(66, badgeLabel.length * 6.2 + 12);

            return (
              <g
                key={mem.id}
                className="cursor-pointer group"
                onClick={e => handleMemberClick(mem, e)}
              >
                {/* Wide invisible hit line */}
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth="20" />
                {/* Visible Member Line */}
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={isSelected ? (isDark ? '#38BDF8' : '#0284C7') : strokeColor}
                  strokeWidth={strokeW}
                  strokeLinecap="round"
                />

                {/* Force / Stress Badge / Member Label */}
                {forceObj && (displayMode === 'forces' || displayMode === 'all' || displayMode === 'stress') ? (
                  <g pointerEvents="none">
                    <rect
                      x={midX - badgeWidth / 2}
                      y={midY - 10}
                      width={badgeWidth}
                      height="18"
                      rx="4"
                      fill={isDark ? '#0F172A' : '#FFFFFF'}
                      fillOpacity="0.95"
                      stroke={strokeColor}
                      strokeWidth="1"
                    />
                    <text
                      x={midX}
                      y={midY + 3}
                      fill={isZeroForce ? (isDark ? '#94A3B8' : '#64748B') : strokeColor}
                      fontSize="9.5"
                      fontFamily="monospace"
                      fontWeight="bold"
                      textAnchor="middle"
                    >
                      {badgeLabel}
                    </text>
                  </g>
                ) : (
                  <g pointerEvents="none">
                    <text
                      x={midX}
                      y={midY - 6}
                      fill={isDark ? '#CBD5E1' : '#475569'}
                      fontSize="9"
                      fontFamily="monospace"
                      fontWeight="bold"
                      textAnchor="middle"
                    >
                      M{idx + 1} ({convertLength(len).toFixed(2)}{symbols.length})
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* ================= 1B. DEFORMED SHAPE OVERLAY (SAP2000 GHOST) ================= */}
          {(() => {
            if (!showDeformed || !result?.nodalDisplacements?.length) return null;
            const dispMap = new Map(result.nodalDisplacements.map(d => [d.nodeId, d]));
            const maxDispMm = Math.max(...result.nodalDisplacements.map(d => Math.hypot(d.ux, d.uy)), 0);
            if (maxDispMm < 1e-6 || scale <= 0) return null;

            const maxSpan = Math.max(spanX, spanY);
            const targetShiftPx = Math.min(32, Math.max(18, 0.08 * maxSpan * scale));
            const dispScaleFactor = (targetShiftPx / scale) / (maxDispMm / 1000);

            const getDefCoord = (n: TrussNode) => {
              const d = dispMap.get(n.id);
              if (!d) return { x: n.x, y: n.y };
              return {
                x: n.x + (d.ux / 1000) * dispScaleFactor,
                y: n.y + (d.uy / 1000) * dispScaleFactor
              };
            };

            return (
              <g pointerEvents="none">
                {members.map(mem => {
                  const n1 = nodes.find(n => n.id === mem.nodeStartId);
                  const n2 = nodes.find(n => n.id === mem.nodeEndId);
                  if (!n1 || !n2) return null;
                  const p1 = getDefCoord(n1);
                  const p2 = getDefCoord(n2);
                  return (
                    <line
                      key={`def-mem-${mem.id}`}
                      x1={toCanvasX(p1.x)}
                      y1={toCanvasY(p1.y)}
                      x2={toCanvasX(p2.x)}
                      y2={toCanvasY(p2.y)}
                      stroke="#8B5CF6"
                      strokeWidth="2.2"
                      strokeDasharray="5 4"
                      strokeOpacity="0.88"
                    />
                  );
                })}
                {nodes.map(node => {
                  const d = dispMap.get(node.id);
                  if (!d || Math.hypot(d.ux, d.uy) < 1e-6) return null;
                  const p = getDefCoord(node);
                  return (
                    <circle
                      key={`def-node-${node.id}`}
                      cx={toCanvasX(p.x)}
                      cy={toCanvasY(p.y)}
                      r="3.2"
                      fill="#A855F7"
                      stroke="#FFFFFF"
                      strokeWidth="1"
                      fillOpacity="0.9"
                    />
                  );
                })}
              </g>
            );
          })()}

          {/* ================= 2. SUPPORT REACTIONS ================= */}
          {(displayMode === 'all' || displayMode === 'forces' || displayMode === 'stress') &&
            result?.supportReactions.map(sr => {
              const targetNode = nodes.find(n => n.id === sr.nodeId);
              if (!targetNode) return null;
              const nx = toCanvasX(targetNode.x);
              const ny = toCanvasY(targetNode.y);
              const ryUp = sr.Ry > 0;
              const rxRight = sr.Rx > 0;
              const rxText = `Rx=${convertForce(sr.Rx).toFixed(1)}${symbols.force}`;
              const ryText = `Ry=${convertForce(sr.Ry).toFixed(1)}${symbols.force}`;
              const rxW = Math.max(58, rxText.length * 6 + 10);
              const ryW = Math.max(64, ryText.length * 6 + 10);

              return (
                <g key={`truss-reac-${sr.nodeId}`} pointerEvents="none">
                  {/* Dynamic Vertical Reaction Arrow (Ry > 0 points UP, Ry < 0 points DOWN) */}
                  {Math.abs(sr.Ry) > 0.01 && (
                    <g>
                      <line
                        x1={nx}
                        y1={ryUp ? ny + 52 : ny + 22}
                        x2={nx}
                        y2={ryUp ? ny + 22 : ny + 52}
                        stroke={isDark ? '#38BDF8' : '#0284C7'}
                        strokeWidth="2.5"
                        markerEnd="url(#trussReactionArrowCyan)"
                      />
                      <rect
                        x={nx - ryW / 2}
                        y={ny + 56}
                        width={ryW}
                        height="15"
                        rx="3"
                        fill={isDark ? '#0F172A' : '#FFFFFF'}
                        fillOpacity="0.95"
                        stroke={isDark ? '#38BDF8' : '#0284C7'}
                        strokeWidth="0.9"
                      />
                      <text
                        x={nx}
                        y={ny + 67}
                        fill={isDark ? '#7DD3FC' : '#0369A1'}
                        fontSize="9.5"
                        fontFamily="monospace"
                        fontWeight="bold"
                        textAnchor="middle"
                      >
                        {ryText}
                      </text>
                    </g>
                  )}
                  {/* Dynamic Horizontal Reaction Arrow (Rx > 0 points RIGHT, Rx < 0 points LEFT) */}
                  {Math.abs(sr.Rx) > 0.01 && (
                    <g>
                      <line
                        x1={rxRight ? nx - 48 : nx - 16}
                        y1={ny}
                        x2={rxRight ? nx - 16 : nx - 48}
                        y2={ny}
                        stroke={isDark ? '#38BDF8' : '#0284C7'}
                        strokeWidth="2.5"
                        markerEnd="url(#trussReactionArrowCyan)"
                      />
                      <rect
                        x={Math.max(4, nx - 52 - rxW)}
                        y={ny - 8}
                        width={rxW}
                        height="15"
                        rx="3"
                        fill={isDark ? '#0F172A' : '#FFFFFF'}
                        fillOpacity="0.95"
                        stroke={isDark ? '#38BDF8' : '#0284C7'}
                        strokeWidth="0.9"
                      />
                      <text
                        x={Math.max(4 + rxW / 2, nx - 52 - rxW / 2)}
                        y={ny + 3}
                        fill={isDark ? '#7DD3FC' : '#0369A1'}
                        fontSize="9.5"
                        fontFamily="monospace"
                        fontWeight="bold"
                        textAnchor="middle"
                      >
                        {rxText}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

          {/* ================= 3. JOINT LOADS ================= */}
          {loads.map(load => {
            const targetNode = nodes.find(n => n.id === load.nodeId);
            if (!targetNode) return null;
            const nx = toCanvasX(targetNode.x);
            const ny = toCanvasY(targetNode.y);

            return (
              <g key={load.id} pointerEvents="none">
                {/* Fy load arrow */}
                {load.Fy !== 0 && (
                  <g>
                    <line
                      x1={nx}
                      y1={ny - (load.Fy < 0 ? 45 : -45)}
                      x2={nx}
                      y2={ny - (load.Fy < 0 ? 8 : -8)}
                      stroke={isDark ? '#F59E0B' : '#D97706'}
                      strokeWidth="2.5"
                      markerEnd="url(#trussLoadArrowGold)"
                    />
                    <rect
                      x={nx - 32}
                      y={ny - (load.Fy < 0 ? 62 : -48)}
                      width="64"
                      height="16"
                      rx="3"
                      fill={isDark ? '#451A03' : '#FFFBEB'}
                      stroke={isDark ? '#F59E0B' : '#D97706'}
                      strokeWidth="1"
                    />
                    <text
                      x={nx}
                      y={ny - (load.Fy < 0 ? 50 : -60)}
                      fill={isDark ? '#FDE68A' : '#B45309'}
                      fontSize="10"
                      fontFamily="monospace"
                      fontWeight="bold"
                      textAnchor="middle"
                    >
                      P = {fmtDisp(convertForce(Math.abs(load.Fy)), 2)} {symbols.force}
                    </text>
                  </g>
                )}
                {/* Fx load arrow */}
                {load.Fx !== 0 && (
                  <g>
                    <line
                      x1={nx - (load.Fx > 0 ? 45 : -45)}
                      y1={ny}
                      x2={nx - (load.Fx > 0 ? 8 : -8)}
                      y2={ny}
                      stroke={isDark ? '#F59E0B' : '#D97706'}
                      strokeWidth="2.5"
                      markerEnd="url(#trussLoadArrowGold)"
                    />
                    <text
                      x={nx - (load.Fx > 0 ? 50 : -50)}
                      y={ny + 4}
                      fill={isDark ? '#FDE68A' : '#B45309'}
                      fontSize="10"
                      fontFamily="monospace"
                      fontWeight="bold"
                      textAnchor={load.Fx > 0 ? 'end' : 'start'}
                    >
                      Fx={fmtDisp(convertForce(load.Fx), 2)}{symbols.force}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* ================= 4. NODES & SUPPORTS ================= */}
          {nodes.map((node, idx) => {
            const cx = toCanvasX(node.x);
            const cy = toCanvasY(node.y);
            const isSelected = selectedNodeId === node.id;
            const isStartDrawing = drawingStartNodeId === node.id;

            return (
              <g
                key={node.id}
                className="cursor-pointer group"
                onMouseEnter={() => setHoveredNodeId(node.id)}
                onMouseLeave={() => setHoveredNodeId(prev => (prev === node.id ? null : prev))}
                onClick={e => handleNodeClick(node, e)}
              >
                {/* Supports */}
                {node.support === 'pin' && (
                  <g transform={`translate(${cx}, ${cy})`} pointerEvents="none">
                    <polygon
                      points="0,0 -12,18 12,18"
                      fill="#0284C7"
                      stroke={isDark ? '#38BDF8' : '#0369A1'}
                      strokeWidth="1.5"
                    />
                    <line x1="-15" y1="18" x2="15" y2="18" stroke={isDark ? '#94A3B8' : '#475569'} strokeWidth="2" />
                    <line x1="-12" y1="22" x2="-8" y2="18" stroke={isDark ? '#94A3B8' : '#64748B'} strokeWidth="1" />
                    <line x1="-4" y1="22" x2="0" y2="18" stroke={isDark ? '#94A3B8' : '#64748B'} strokeWidth="1" />
                    <line x1="4" y1="22" x2="8" y2="18" stroke={isDark ? '#94A3B8' : '#64748B'} strokeWidth="1" />
                  </g>
                )}
                {node.support === 'roller' && (
                  <g transform={`translate(${cx}, ${cy})`} pointerEvents="none">
                    <polygon
                      points="0,0 -12,14 12,14"
                      fill="#0284C7"
                      stroke={isDark ? '#38BDF8' : '#0369A1'}
                      strokeWidth="1.5"
                    />
                    <circle cx="-5" cy="18" r="3" fill={isDark ? '#94A3B8' : '#64748B'} />
                    <circle cx="5" cy="18" r="3" fill={isDark ? '#94A3B8' : '#64748B'} />
                    <line x1="-15" y1="22" x2="15" y2="22" stroke={isDark ? '#94A3B8' : '#475569'} strokeWidth="2" />
                  </g>
                )}

                {/* Generous invisible hit target circle for effortless clicking */}
                <circle
                  cx={cx}
                  cy={cy}
                  r="20"
                  fill="transparent"
                  className="cursor-pointer"
                />

                {/* Node circle */}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isSelected || isStartDrawing ? 7 : 5}
                  fill={isStartDrawing ? '#0284C7' : isSelected ? '#0EA5E9' : (isDark ? '#0F172A' : '#FFFFFF')}
                  stroke={isSelected || isStartDrawing ? (isDark ? '#38BDF8' : '#0369A1') : (isDark ? '#F1F5F9' : '#0F172A')}
                  strokeWidth="2"
                  className="transition-transform hover:scale-125"
                />

                {/* Pulsing ring when drawing starts here */}
                {isStartDrawing && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r="12"
                    fill="none"
                    stroke={isDark ? '#38BDF8' : '#0284C7'}
                    strokeWidth="1.5"
                    strokeDasharray="3 3"
                    className="animate-spin"
                  />
                )}

                {/* Node ID Label */}
                <text
                  x={cx}
                  y={node.support ? cy - 10 : cy - 8}
                  fill={isSelected ? (isDark ? '#38BDF8' : '#0369A1') : (isDark ? '#F1F5F9' : '#0F172A')}
                  fontSize="10"
                  fontFamily="monospace"
                  fontWeight="bold"
                  textAnchor="middle"
                  pointerEvents="none"
                >
                  N{idx + 1} ({fmtDisp(convertLength(node.x), 2)}, {fmtDisp(convertLength(node.y), 2)})
                </text>

                {/* Unstable Node Indicator */}
                {result?.unstableNodeIds?.includes(node.id) && (
                  <g pointerEvents="none">
                    <circle
                      cx={cx}
                      cy={cy}
                      r="13"
                      fill="none"
                      stroke={isDark ? '#F59E0B' : '#D97706'}
                      strokeWidth="1.5"
                      strokeDasharray="3 3"
                    />
                    <rect
                      x={cx - 38}
                      y={cy + 8}
                      width="76"
                      height="15"
                      rx="3"
                      fill={isDark ? '#451A03' : '#FFFBEB'}
                      stroke={isDark ? '#F59E0B' : '#D97706'}
                      strokeWidth="0.9"
                    />
                    <text
                      x={cx}
                      y={cy + 19}
                      fill={isDark ? '#FDE68A' : '#B45309'}
                      fontSize="8"
                      fontFamily="monospace"
                      fontWeight="bold"
                      textAnchor="middle"
                    >
                      {tr('⚠️ Perlu Pengaku', '⚠️ Needs Bracing')}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Mouse coordinate cursor crosshair indicator */}
          {hoverCoord && (
            <g pointerEvents="none">
              <circle
                cx={toCanvasX(hoverCoord.x)}
                cy={toCanvasY(hoverCoord.y)}
                r="6"
                fill="none"
                stroke={isDark ? '#38BDF8' : '#0284C7'}
                strokeWidth="1.5"
                strokeDasharray="2 2"
              />
              <circle
                cx={toCanvasX(hoverCoord.x)}
                cy={toCanvasY(hoverCoord.y)}
                r="2"
                fill={isDark ? '#38BDF8' : '#0284C7'}
              />
              <rect
                x={toCanvasX(hoverCoord.x) + 10}
                y={toCanvasY(hoverCoord.y) - 20}
                width="72"
                height="16"
                rx="3"
                fill={isDark ? '#0F172A' : '#FFFFFF'}
                stroke={isDark ? '#38BDF8' : '#0284C7'}
                strokeWidth="0.9"
              />
              <text
                x={toCanvasX(hoverCoord.x) + 46}
                y={toCanvasY(hoverCoord.y) - 8}
                fill={isDark ? '#7DD3FC' : '#0369A1'}
                fontSize="9"
                fontFamily="monospace"
                fontWeight="bold"
                textAnchor="middle"
              >
                {convertLength(hoverCoord.x).toFixed(1)}{symbols.length}, {convertLength(hoverCoord.y).toFixed(1)}{symbols.length}
              </text>
            </g>
          )}

          {/* Nodal Displacement Hover Tooltip (Δx, Δy) */}
          {(() => {
            if (!hoveredNodeId || !result?.nodalDisplacements?.length) return null;
            const hIdx = nodes.findIndex(n => n.id === hoveredNodeId);
            const hNode = hIdx >= 0 ? nodes[hIdx] : undefined;
            const hDisp = result.nodalDisplacements.find(d => d.nodeId === hoveredNodeId);
            if (!hNode || !hDisp) return null;

            const ncx = toCanvasX(hNode.x);
            const ncy = toCanvasY(hNode.y);
            const boxW = 148;
            const boxH = 54;
            const tx = Math.min(width - boxW - 8, Math.max(8, ncx + 12));
            const ty = Math.min(height - boxH - 8, Math.max(8, ncy - boxH - 12));

            return (
              <g pointerEvents="none">
                <rect
                  x={tx}
                  y={ty}
                  width={boxW}
                  height={boxH}
                  rx="6"
                  fill="#0F172A"
                  fillOpacity="0.94"
                  stroke="#8B5CF6"
                  strokeWidth="1.2"
                />
                <text x={tx + 8} y={ty + 15} fill="#C4B5FD" fontSize="9.5" fontFamily="monospace" fontWeight="bold">
                  {tr('Deformasi Buhul', 'Node Displacement')} N{hIdx + 1}
                </text>
                <text x={tx + 8} y={ty + 30} fill="#F8FAFC" fontSize="9.5" fontFamily="monospace">
                  Δx = {fmtDisp(convertDim(hDisp.ux), 3)} {symbols.dim}
                </text>
                <text x={tx + 8} y={ty + 44} fill="#F8FAFC" fontSize="9.5" fontFamily="monospace">
                  Δy = {fmtDisp(convertDim(hDisp.uy), 3)} {symbols.dim}
                </text>
              </g>
            );
          })()}

          {/* ================= 5. MOVING VEHICLE & EQUIVALENT NODAL LOADS ================= */}
          {movingLoad?.enabled && !movingLoad.isResetBaseline && (() => {
            const deckInfo = identifyTrussDeckNodes(nodes);
            if (deckInfo.deckNodes.length < 2 || deckInfo.spanLength <= 0) return null;

            const activeVehicle = getMovingVehicleById(movingLoad.vehicleId);
            const axles = getVehicleAxlesOnSpan(movingLoad.xFront, deckInfo.minX, deckInfo.maxX, activeVehicle);
            const deckCanvasY = toCanvasY(deckInfo.deckElevation);

            return (
              <g pointerEvents="none">
                {/* Equivalent Nodal Force Distribution Badges on Affected Floor Nodes */}
                {movingLoad.equivalentLoads.map(eq => {
                  const targetNode = nodes.find(n => n.id === eq.nodeId);
                  if (!targetNode || Math.abs(eq.Fy) < 0.01) return null;
                  const nx = toCanvasX(targetNode.x);
                  const ny = toCanvasY(targetNode.y);
                  const nIdx = nodes.findIndex(n => n.id === eq.nodeId) + 1;
                  const label = `N${nIdx}: ${convertForce(eq.Fy).toFixed(1)}${symbols.force}`;
                  const badgeW = Math.max(66, label.length * 5.6 + 10);

                  if (!targetNode.support) {
                    return (
                      <g key={`eq-nodal-${eq.nodeId}`}>
                        <line
                          x1={nx}
                          y1={ny + 6}
                          x2={nx}
                          y2={ny + 28}
                          stroke={isDark ? '#F59E0B' : '#D97706'}
                          strokeWidth="2"
                          strokeDasharray="3 2"
                          markerEnd="url(#trussLoadArrowGold)"
                        />
                        <rect
                          x={nx - badgeW / 2}
                          y={ny + 31}
                          width={badgeW}
                          height="14"
                          rx="3"
                          fill={isDark ? '#451A03' : '#FFFBEB'}
                          stroke={isDark ? '#F59E0B' : '#D97706'}
                          strokeWidth="0.9"
                        />
                        <text
                          x={nx}
                          y={ny + 41}
                          fill={isDark ? '#FDE68A' : '#B45309'}
                          fontSize="8.5"
                          fontFamily="monospace"
                          fontWeight="bold"
                          textAnchor="middle"
                        >
                          {label}
                        </text>
                      </g>
                    );
                  }
                  return null;
                })}

                {/* Axle Load Arrows & Badges driving along bridge floor deck (kept legible in front) */}
                <MovingVehicleSvg
                  vehicle={activeVehicle}
                  frontCanvasX={toCanvasX(axles.xFront)}
                  rearCanvasX={toCanvasX(axles.xRear)}
                  contactY={deckCanvasY}
                  isFrontActive={axles.isFrontOnSpan}
                  isRearActive={axles.isRearOnSpan}
                  p1Label={`P₁=${fmtDisp(convertForce(activeVehicle.frontAxleKn), 1)}${symbols.force}`}
                  p2Label={`P₂=${fmtDisp(convertForce(activeVehicle.rearAxleKn), 1)}${symbols.force}`}
                  arrowMarkerId="trussLoadArrowGold"
                  renderLayer="loads"
                />
              </g>
            );
          })()}
        </svg>

        {/* Empty State Banner */}
        {nodes.length === 0 && (
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-[#E2E8F0] dark:border-slate-800 p-6 rounded-2xl shadow-xl text-center max-w-md pointer-events-auto">
              <Sparkles className="w-8 h-8 text-[#0284C7] dark:text-sky-400 mx-auto mb-2" />
              <h3 className="text-[#0F172A] dark:text-slate-100 font-bold text-sm">
                {tr('Kanvas CAD Rangka Batang (2D Truss) Siap', '2D Truss CAD Canvas Ready')}
              </h3>
              <p className="text-xs text-[#475569] dark:text-slate-300 mt-1">
                {tr(
                  'Pilih tool + Buhul untuk menambah titik dengan klik mouse, atau gunakan preset standar di atas untuk memuat model benchmark instan.',
                  'Select the + Add Node tool to place joints by clicking, or use the standard presets above to load a benchmark truss immediately.'
                )}
              </p>
              {onLoadPreset && (
                <div className="mt-3 flex gap-2 justify-center">
                  <button
                    onClick={() => onLoadPreset('warren')}
                    className="px-3 py-1.5 bg-[#0284C7] hover:bg-[#0369A1] dark:bg-sky-600 dark:hover:bg-sky-500 text-white rounded-lg text-xs font-bold transition shadow-sm"
                  >
                    {tr('Muat Warren Truss', 'Load Warren Truss')} ({fmtDisp(convertLength(8), 1)}{symbols.length})
                  </button>
                  <button
                    onClick={() => onLoadPreset('roof')}
                    className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-[#0F172A] dark:text-slate-200 rounded-lg text-xs font-medium border border-[#E2E8F0] dark:border-slate-700 transition"
                  >
                    {tr('Muat Rangka Atap', 'Load Roof Truss')}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Bottom CAD Status Bar */}
      <div className="bg-slate-50 dark:bg-slate-900/90 border-t border-[#E2E8F0] dark:border-slate-800 px-4 py-2 flex flex-wrap items-center justify-between text-xs font-mono text-[#475569] dark:text-slate-300">
        <div className="flex items-center gap-4">
          <span className="text-[#0369A1] dark:text-sky-400 font-medium flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#0284C7] dark:bg-sky-400"></span>
            {tr('Kursor:', 'Cursor:')}{' '}
            {hoverCoord
              ? `X = ${convertLength(hoverCoord.x).toFixed(2)} ${symbols.length}, Y = ${convertLength(hoverCoord.y).toFixed(2)} ${symbols.length}`
              : tr('Di luar kanvas', 'Outside canvas')}
          </span>
          <span className="text-slate-300 dark:text-slate-600">|</span>
          <span className="text-[#475569] dark:text-slate-300">
            Snap Grid: {fmtDisp(convertLength(0.5), 2)} {symbols.length} ({tr('Aktif', 'Active')})
          </span>
          <span className="text-slate-300 dark:text-slate-600">|</span>
          <span className="text-[#475569] dark:text-slate-300">
            {tr('Tool Aktif:', 'Active Tool:')}{' '}
            <span className="text-[#0369A1] dark:text-sky-400 font-bold uppercase">{activeTool.replace('_', ' ')}</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <span className="text-emerald-700 dark:text-emerald-400 font-medium flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 dark:bg-emerald-400"></span> {tr('Batang Tarik (Tension, +)', 'Tension (+)')}
          </span>
          <span className="text-rose-700 dark:text-rose-400 font-medium flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-600 dark:bg-rose-400"></span> {tr('Batang Tekan (Compression, -)', 'Compression (-)')}
          </span>
          <span className="text-[#64748B] dark:text-slate-400 flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#94A3B8] dark:bg-slate-500"></span> {tr('Batang Nol (0)', 'Zero-Force (0)')}
          </span>
          {showDeformed && result?.nodalDisplacements?.length ? (
            <span className="text-violet-700 dark:text-violet-400 font-medium flex items-center gap-1.5">
              <span className="w-4 border-t-2 border-dashed border-violet-500 dark:border-violet-400 inline-block"></span>
              {tr('Deformasi (Putus-putus)', 'Deformed (Dashed)')}
            </span>
          ) : null}
        </div>
      </div>

      {/* Modal / Popover for Adding Joint Load */}
      {loadModalNodeId && (
        <div className="fixed inset-0 bg-slate-900/40 dark:bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 rounded-2xl p-5 max-w-sm w-full shadow-2xl">
            <h3 className="text-sm font-bold text-[#0F172A] dark:text-slate-100 flex items-center gap-2 mb-3">
              <ArrowDown className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              {tr('Atur Beban Titik Buhul:', 'Set Joint Load:')} {nodes.find(n => n.id === loadModalNodeId)?.id}
            </h3>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-[#0F172A] dark:text-slate-200 block mb-1 font-semibold">
                  {tr('Beban Vertikal Fy', 'Vertical Load Fy')} ({symbols.force}):
                </label>
                <div className="flex gap-2 items-center">
                  <input
                    type="number"
                    step="any"
                    value={tempFy}
                    onChange={e => setTempFy(parseFloat(e.target.value.replace(',', '.')) || 0)}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 text-[#0F172A] dark:text-white font-mono focus:outline-none focus:border-[#0284C7] dark:focus:border-[#38BDF8]"
                    placeholder={tr('-20 (arah ke bawah)', '-20 (downward)')}
                  />
                  <span className="text-[#64748B] dark:text-slate-400 font-mono text-[11px]">{symbols.force}</span>
                </div>
                <p className="text-[10px] text-[#64748B] dark:text-slate-400 mt-1">
                  {tr('Nilai negatif (-) berarti arah ke bawah (gravitasi).', 'Negative (-) value indicates downward gravity direction.')}
                </p>
              </div>

              <div>
                <label className="text-[#0F172A] dark:text-slate-200 block mb-1 font-semibold">
                  {tr('Beban Horisontal Fx', 'Horizontal Load Fx')} ({symbols.force}):
                </label>
                <div className="flex gap-2 items-center">
                  <input
                    type="number"
                    step="any"
                    value={tempFx}
                    onChange={e => setTempFx(parseFloat(e.target.value.replace(',', '.')) || 0)}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 text-[#0F172A] dark:text-white font-mono focus:outline-none focus:border-[#0284C7] dark:focus:border-[#38BDF8]"
                    placeholder="0"
                  />
                  <span className="text-[#64748B] dark:text-slate-400 font-mono text-[11px]">{symbols.force}</span>
                </div>
              </div>

              {/* Quick Presets for Load */}
              <div className="pt-1">
                <span className="text-[11px] text-[#64748B] dark:text-slate-400 block mb-1">{tr('Preset Cepat:', 'Quick Presets:')}</span>
                <div className="flex gap-1.5 flex-wrap">
                  <button
                    onClick={() => {
                      setTempFy(Number(convertForce(-10).toFixed(2)));
                      setTempFx(0);
                    }}
                    className="px-2 py-0.5 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-[#0F172A] dark:text-slate-200 rounded text-[11px] border border-[#E2E8F0] dark:border-slate-700 font-mono"
                  >
                    -{fmtDisp(convertForce(10), 1)} {symbols.force}
                  </button>
                  <button
                    onClick={() => {
                      setTempFy(Number(convertForce(-20).toFixed(2)));
                      setTempFx(0);
                    }}
                    className="px-2 py-0.5 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-[#0F172A] dark:text-slate-200 rounded text-[11px] border border-[#E2E8F0] dark:border-slate-700 font-mono"
                  >
                    -{fmtDisp(convertForce(20), 1)} {symbols.force}
                  </button>
                  <button
                    onClick={() => {
                      setTempFy(Number(convertForce(-40).toFixed(2)));
                      setTempFx(0);
                    }}
                    className="px-2 py-0.5 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-[#0F172A] dark:text-slate-200 rounded text-[11px] border border-[#E2E8F0] dark:border-slate-700 font-mono"
                  >
                    -{fmtDisp(convertForce(40), 1)} {symbols.force}
                  </button>
                  <button
                    onClick={() => {
                      setTempFy(0);
                      setTempFx(0);
                    }}
                    className="px-2 py-0.5 bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 rounded text-[11px] border border-rose-200 dark:border-rose-500/30 font-mono"
                  >
                    {tr('Hapus Beban (0)', 'Clear Load (0)')}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 mt-5">
              <button
                onClick={() => setLoadModalNodeId(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[#475569] dark:text-slate-300 text-xs font-medium"
              >
                {tr('Batal', 'Cancel')}
              </button>
              <button
                onClick={handleSaveLoad}
                className="px-4 py-1.5 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] dark:bg-sky-600 dark:hover:bg-sky-500 text-white text-xs font-bold shadow-sm"
              >
                {tr('Simpan Beban', 'Save Load')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
