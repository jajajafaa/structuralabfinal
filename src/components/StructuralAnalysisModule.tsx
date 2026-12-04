import React, { useState, useRef, useMemo, useEffect } from 'react';
import {
  Support,
  StructuralLoad,
  BeamSpan,
  BeamAnalysisResult,
  TrussNode,
  TrussMember,
  TrussNodeLoad,
  TrussAnalysisResult,
  LoadType,
  SupportType
} from '../types/structural';
import {
  solveUnifiedBeam,
  solveTruss2D
} from '../services/structuralEngine';
import {
  MovingVehicleId,
  getMovingVehicleById,
  buildBeamMovingLoads,
  identifyTrussDeckNodes,
  computeTrussEquivalentNodalLoads,
  mergeTrussLoads
} from '../services/movingLoadEngine';
import { AnalysisToolbar } from './AnalysisToolbar';
import { ModelExplorer } from './ModelExplorer';
import { StructuralViewport } from './StructuralViewport';
import { PropertiesPanel } from './PropertiesPanel';
import { LoadManager } from './LoadManager';
import { AddLoadDrawer } from './AddLoadDrawer';
import { ResultsPanel } from './ResultsPanel';
import { TrussCADViewport } from './TrussCADViewport';
import { TrussModelExplorer } from './TrussModelExplorer';
import { DatabaseService } from '../services/db';
import { UserProfile } from '../types/auth';
import { useUnits } from '../context/UnitContext';
import { useLanguage } from '../context/LanguageContext';
import {
  Compass,
  BookmarkCheck,
  CheckCircle2,
  Sliders,
  FileSpreadsheet,
  Layers,
  Sparkles,
  BookOpen,
  Cpu,
  GitCommit
} from 'lucide-react';

interface StructuralAnalysisModuleProps {
  currentUser: UserProfile | null;
  onBackToDashboard: () => void;
  initialType?: 'beam' | 'truss';
  initialPreset?: string;
}

export const StructuralAnalysisModule: React.FC<StructuralAnalysisModuleProps> = ({
  currentUser,
  onBackToDashboard,
  initialType,
  initialPreset
}) => {
  const units = useUnits();
  const { symbols, convertLength } = units;
  const { language, tr } = useLanguage();
  // Primary Engineering Modules:
  // 'beam': Unified Statis Tertentu & Tak Tentu (Metode Cross otomatis jika reaksi > 3)
  // 'truss': 2D Truss CAD Workspace ala SAP2000
  const [analysisType, setAnalysisType] = useState<'beam' | 'truss'>(initialType || 'beam');
  const [activeToolbarTool, setActiveToolbarTool] = useState<'select' | 'move' | 'add_node' | 'add_member' | 'add_support' | 'add_load'>('select');
  const [activeViewMode, setActiveViewMode] = useState<'model' | 'loads' | 'sfd' | 'bmd' | 'deflection' | 'all'>('all');

  // Selection state
  const [selectedType, setSelectedType] = useState<'support' | 'load' | 'beam' | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Material & Section Properties
  const [materialE, setMaterialE] = useState<number>(200000); // MPa
  const [sectionI, setSectionI] = useState<number>(4000); // x10^6 mm^4

  // Unified Beam State (Starts empty, user enters values or clicks Run/Presets)
  const [beamLength, setBeamLength] = useState<number>(0);
  const [supports, setSupports] = useState<Support[]>([]);
  const [loads, setLoads] = useState<StructuralLoad[]>([]);
  const [beamResult, setBeamResult] = useState<BeamAnalysisResult | null>(null);

  const beamLengthRef = useRef(beamLength);
  beamLengthRef.current = beamLength;
  const supportsRef = useRef(supports);
  supportsRef.current = supports;
  const loadsRef = useRef(loads);
  loadsRef.current = loads;
  const materialERef = useRef(materialE);
  materialERef.current = materialE;
  const sectionIRef = useRef(sectionI);
  sectionIRef.current = sectionI;

  // 2D Truss State (CAD Mode)
  const [trussNodes, setTrussNodes] = useState<TrussNode[]>([]);
  const [trussMembers, setTrussMembers] = useState<TrussMember[]>([]);
  const [trussLoads, setTrussLoads] = useState<TrussNodeLoad[]>([]);
  const [trussResult, setTrussResult] = useState<TrussAnalysisResult | null>(null);

  const trussNodesRef = useRef(trussNodes);
  trussNodesRef.current = trussNodes;
  const trussMembersRef = useRef(trussMembers);
  trussMembersRef.current = trussMembers;
  const trussLoadsRef = useRef(trussLoads);
  trussLoadsRef.current = trussLoads;

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [savedNotif, setSavedNotif] = useState(false);
  const [validationMessage, setValidationMessage] = useState<string | null>(null);
  const [isAddLoadDrawerOpen, setIsAddLoadDrawerOpen] = useState(false);
  const [addLoadInitialPos, setAddLoadInitialPos] = useState<number | null>(null);
  const [previewLoad, setPreviewLoad] = useState<StructuralLoad | null>(null);

  // Moving Vehicle Simulation State — Beam
  const [beamMovingEnabled, setBeamMovingEnabled] = useState(false);
  const [beamVehicleId, setBeamVehicleId] = useState<MovingVehicleId>('medium_truck');
  const [beamMovingPlaying, setBeamMovingPlaying] = useState(false);
  const [beamMovingX, setBeamMovingX] = useState<number>(2.5);
  const [beamMovingResetBaseline, setBeamMovingResetBaseline] = useState(false);

  // Moving Vehicle Simulation State — 2D Truss
  const [trussMovingEnabled, setTrussMovingEnabled] = useState(false);
  const [trussVehicleId, setTrussVehicleId] = useState<MovingVehicleId>('medium_truck');
  const [trussMovingPlaying, setTrussMovingPlaying] = useState(false);
  const [trussMovingX, setTrussMovingX] = useState<number>(3.0);
  const [trussMovingResetBaseline, setTrussMovingResetBaseline] = useState(false);
  const [trussIncludeStatic, setTrussIncludeStatic] = useState(false);

  const beamMovingVehicle = useMemo(() => getMovingVehicleById(beamVehicleId), [beamVehicleId]);
  const trussMovingVehicle = useMemo(() => getMovingVehicleById(trussVehicleId), [trussVehicleId]);
  const trussDeckInfo = useMemo(() => identifyTrussDeckNodes(trussNodes), [trussNodes]);

  // Smooth requestAnimationFrame playback for Beam Moving Load
  useEffect(() => {
    if (analysisType !== 'beam' || !beamMovingEnabled || !beamMovingPlaying || beamLength <= 0 || supports.length === 0) {
      return;
    }
    let rafId = 0;
    let lastTime = performance.now();
    const maxTravelX = beamLength + beamMovingVehicle.axleSpacing;
    const speedMetersPerSec = Math.max(1.2, maxTravelX / 6.0);

    const tick = (now: number) => {
      const dt = (now - lastTime) / 1000;
      if (dt >= 0.032) {
        lastTime = now;
        setBeamMovingX(prev => {
          const next = prev + dt * speedMetersPerSec;
          return next > maxTravelX ? 0 : Number(next.toFixed(3));
        });
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [analysisType, beamMovingEnabled, beamMovingPlaying, beamLength, supports.length, beamMovingVehicle.axleSpacing]);

  // Smooth requestAnimationFrame playback for 2D Truss Moving Load
  useEffect(() => {
    if (
      analysisType !== 'truss' ||
      !trussMovingEnabled ||
      !trussMovingPlaying ||
      trussDeckInfo.deckNodes.length < 2 ||
      trussDeckInfo.spanLength <= 0 ||
      trussMembers.length === 0
    ) {
      return;
    }
    let rafId = 0;
    let lastTime = performance.now();
    const minTravelX = trussDeckInfo.minX;
    const maxTravelX = trussDeckInfo.maxX + trussMovingVehicle.axleSpacing;
    const speedMetersPerSec = Math.max(1.2, (maxTravelX - minTravelX) / 6.0);

    const tick = (now: number) => {
      const dt = (now - lastTime) / 1000;
      if (dt >= 0.032) {
        lastTime = now;
        setTrussMovingX(prev => {
          const next = prev + dt * speedMetersPerSec;
          return next > maxTravelX ? minTravelX : Number(next.toFixed(3));
        });
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    analysisType,
    trussMovingEnabled,
    trussMovingPlaying,
    trussDeckInfo.deckNodes.length,
    trussDeckInfo.spanLength,
    trussDeckInfo.minX,
    trussDeckInfo.maxX,
    trussMembers.length,
    trussMovingVehicle.axleSpacing
  ]);

  // Synchronous Live Beam Loads & Analysis Result during Moving Load Simulation or Add Load Drawer Preview (static `loads` untouched)
  const effectiveBeamLoads = useMemo(() => {
    const baseLoads = previewLoad ? [...loads, previewLoad] : loads;
    if (!beamMovingEnabled || beamMovingResetBaseline || beamLength <= 0) {
      return baseLoads;
    }
    return buildBeamMovingLoads(baseLoads, beamLength, beamMovingX, beamMovingVehicle);
  }, [beamMovingEnabled, beamMovingResetBaseline, beamLength, loads, previewLoad, beamMovingX, beamMovingVehicle]);

  const displayedBeamResult = useMemo(() => {
    const isLivePreviewActive = Boolean(previewLoad) || (beamMovingEnabled && !beamMovingResetBaseline);
    if (!isLivePreviewActive) {
      return beamResult;
    }
    if (!Number.isFinite(beamLength) || beamLength <= 0 || supports.length === 0 || materialE <= 0 || sectionI <= 0) {
      return beamResult;
    }
    return solveUnifiedBeam(beamLength, supports, effectiveBeamLoads, sectionI * 1e6, materialE, 360, 300, 500, language);
  }, [previewLoad, beamMovingEnabled, beamMovingResetBaseline, beamResult, beamLength, supports, effectiveBeamLoads, materialE, sectionI, language]);

  // Synchronous Live Truss Equivalent Nodal Loads & Analysis Result during Moving Load Simulation
  const trussMovingDistribution = useMemo(() => {
    if (!trussMovingEnabled || trussMovingResetBaseline) {
      return { deckInfo: trussDeckInfo, equivalentLoads: [] as TrussNodeLoad[] };
    }
    return computeTrussEquivalentNodalLoads(trussNodes, trussMovingX, trussMovingVehicle);
  }, [trussMovingEnabled, trussMovingResetBaseline, trussDeckInfo, trussNodes, trussMovingX, trussMovingVehicle]);

  const effectiveTrussLoads = useMemo(() => {
    if (!trussMovingEnabled || trussMovingResetBaseline) {
      return trussLoads;
    }
    return mergeTrussLoads(trussLoads, trussMovingDistribution.equivalentLoads, trussIncludeStatic);
  }, [trussMovingEnabled, trussMovingResetBaseline, trussLoads, trussMovingDistribution.equivalentLoads, trussIncludeStatic]);

  const displayedTrussResult = useMemo(() => {
    if (!trussMovingEnabled || trussMovingResetBaseline) {
      return trussResult;
    }
    if (trussNodes.length === 0 || trussMembers.length === 0) {
      return trussResult;
    }
    return solveTruss2D(trussNodes, trussMembers, effectiveTrussLoads, language);
  }, [trussMovingEnabled, trussMovingResetBaseline, trussResult, trussNodes, trussMembers, effectiveTrussLoads, language]);

  // Execute Unified Beam Analysis (Auto Detects Statis Tertentu vs Statis Tak Tentu Cross)
  const runBeamAnalysis = (
    customLen?: number,
    customSupps?: Support[],
    customLoads?: StructuralLoad[],
    customE?: number,
    customI?: number
  ) => {
    const len = customLen !== undefined ? customLen : beamLengthRef.current;
    const supps = customSupps !== undefined ? customSupps : supportsRef.current;
    const lds = customLoads !== undefined ? customLoads : loadsRef.current;
    const matE = customE !== undefined ? customE : materialERef.current;
    const secI = customI !== undefined ? customI : sectionIRef.current;

    if (!Number.isFinite(len) || len <= 0 || supps.length === 0) {
      setValidationMessage(tr(
        'Harap tentukan panjang bentang balok (L > 0 m) dan minimal satu tumpuan sebelum menjalankan analisis.',
        'Please specify the beam span length (L > 0 m) and at least one support before running the analysis.'
      ));
      setTimeout(() => setValidationMessage(null), 4000);
      return;
    }
    if (!Number.isFinite(matE) || matE <= 0 || !Number.isFinite(secI) || secI <= 0) {
      setValidationMessage(tr(
        'Modulus elastisitas (E) dan momen inersia (I) harus bernilai lebih besar dari 0.',
        'Modulus of elasticity (E) and moment of inertia (I) must be greater than 0.'
      ));
      setTimeout(() => setValidationMessage(null), 4000);
      return;
    }
    setValidationMessage(null);
    setIsAnalyzing(true);
    setTimeout(() => {
      const res = solveUnifiedBeam(len, supps, lds, secI * 1e6, matE, 360, 300, 500, language);
      setBeamResult(res);
      setIsAnalyzing(false);
    }, 60);
  };

  // Execute 2D Truss Analysis (Direct Stiffness Method & Method of Joints)
  const runTrussAnalysis = (customNodes?: TrussNode[], customMembers?: TrussMember[], customLoads?: TrussNodeLoad[]) => {
    const nds = customNodes !== undefined ? customNodes : trussNodesRef.current;
    const mems = customMembers !== undefined ? customMembers : trussMembersRef.current;
    const lds = customLoads !== undefined ? customLoads : trussLoadsRef.current;

    if (nds.length === 0 || mems.length === 0) {
      setValidationMessage(tr(
        'Harap buat titik buhul dan batang rangka sebelum menjalankan analisis.',
        'Please create truss nodes and members before running the analysis.'
      ));
      setTimeout(() => setValidationMessage(null), 4000);
      return;
    }
    setValidationMessage(null);
    setIsAnalyzing(true);
    setTimeout(() => {
      const res = solveTruss2D(nds, mems, lds, language);
      setTrussResult(res);
      setIsAnalyzing(false);
    }, 60);
  };

  // Refresh active static beam/truss solver steps & labels when language switches
  const isFirstLangRenderRef = useRef(true);
  useEffect(() => {
    if (isFirstLangRenderRef.current) {
      isFirstLangRenderRef.current = false;
      return;
    }
    if (
      beamResult &&
      Number.isFinite(beamLengthRef.current) &&
      beamLengthRef.current > 0 &&
      supportsRef.current.length > 0 &&
      materialERef.current > 0 &&
      sectionIRef.current > 0
    ) {
      setBeamResult(
        solveUnifiedBeam(
          beamLengthRef.current,
          supportsRef.current,
          loadsRef.current,
          sectionIRef.current * 1e6,
          materialERef.current,
          360,
          300,
          500,
          language
        )
      );
    }
    if (trussResult && trussNodesRef.current.length > 0 && trussMembersRef.current.length > 0) {
      setTrussResult(solveTruss2D(trussNodesRef.current, trussMembersRef.current, trussLoadsRef.current, language));
    }
  }, [language]);

  // Object Selection Handler
  const handleSelectObject = (type: 'support' | 'load' | 'beam' | null, id: string | null) => {
    setSelectedType(type);
    setSelectedId(id);
  };

  // Beam Presets (Determinate & Indeterminate Benchmarks)
  const loadBeamPreset = (preset: 'benchmark_beam' | 'triangular_beam' | 'cantilever' | 'overhang' | 'fixed_fixed' | 'fixed_fixed_udl' | 'propped_cantilever' | 'continuous_2span' | 'continuous_3span') => {
    let pLen = 6.0;
    let pSupps: Support[] = [];
    let pLoads: StructuralLoad[] = [];

    if (preset === 'benchmark_beam') {
      pLen = 6.0;
      pSupps = [
        { id: 'supp-1', nodeId: 'A', type: 'pin', position: 0, label: tr('Tumpuan A (Sendi)', 'Support A (Pin)') },
        { id: 'supp-2', nodeId: 'B', type: 'roller', position: 6.0, label: tr('Tumpuan B (Rol)', 'Support B (Roller)') }
      ];
      pLoads = [
        { id: 'load-1', type: 'point', startPos: 3.0, magnitude: 25, direction: 'down', label: 'P1' },
        { id: 'load-2', type: 'distributed', startPos: 0, endPos: 6.0, magnitude: 10, direction: 'down', label: 'q1' }
      ];
    } else if (preset === 'triangular_beam') {
      pLen = 6.0;
      pSupps = [
        { id: 'tb-1', nodeId: 'A', type: 'pin', position: 0, label: tr('A (Sendi)', 'A (Pin)') },
        { id: 'tb-2', nodeId: 'B', type: 'roller', position: 6.0, label: tr('B (Rol)', 'B (Roller)') }
      ];
      pLoads = [
        { id: 'tbl-1', type: 'triangular', startPos: 0, endPos: 6.0, magnitude: 0, magnitudeEnd: 24, direction: 'down', label: tr('q segitiga', 'q triangular') }
      ];
    } else if (preset === 'cantilever') {
      pLen = 4.0;
      pSupps = [{ id: 'c-1', nodeId: 'A', type: 'fixed', position: 0, label: tr('Jepit A', 'Fixed A') }];
      pLoads = [
        { id: 'cl-1', type: 'point', startPos: 4.0, magnitude: 20, direction: 'down', label: tr('P ujung', 'P tip') },
        { id: 'cl-2', type: 'distributed', startPos: 0, endPos: 4.0, magnitude: 10, direction: 'down', label: tr('q merata', 'q uniform') }
      ];
    } else if (preset === 'overhang') {
      pLen = 8.0;
      pSupps = [
        { id: 'ov-1', nodeId: 'A', type: 'pin', position: 0, label: tr('A (Sendi)', 'A (Pin)') },
        { id: 'ov-2', nodeId: 'B', type: 'roller', position: 6.0, label: tr('B (Rol)', 'B (Roller)') }
      ];
      pLoads = [
        { id: 'ol-1', type: 'distributed', startPos: 0, endPos: 6.0, magnitude: 15, direction: 'down', label: tr('q bentang', 'q span') },
        { id: 'ol-2', type: 'point', startPos: 8.0, magnitude: 25, direction: 'down', label: 'P overhang' }
      ];
    } else if (preset === 'fixed_fixed') {
      // Indeterminate: Fixed-Fixed (R=6, n=3)
      pLen = 6.0;
      pSupps = [
        { id: 'ff-1', nodeId: 'A', type: 'fixed', position: 0, label: tr('Jepit A', 'Fixed A') },
        { id: 'ff-2', nodeId: 'B', type: 'fixed', position: 6.0, label: tr('Jepit B', 'Fixed B') }
      ];
      pLoads = [
        { id: 'ffl-1', type: 'distributed', startPos: 0, endPos: 6.0, magnitude: 15, direction: 'down', label: tr('q merata', 'q uniform') },
        { id: 'ffl-2', type: 'point', startPos: 3.0, magnitude: 20, direction: 'down', label: tr('P tengah', 'P midspan') }
      ];
    } else if (preset === 'fixed_fixed_udl') {
      // Indeterminate: Fixed-Fixed pure uniform distributed load (R=6, n=3)
      pLen = 6.0;
      pSupps = [
        { id: 'ffu-1', nodeId: 'A', type: 'fixed', position: 0, label: tr('Jepit A', 'Fixed A') },
        { id: 'ffu-2', nodeId: 'B', type: 'fixed', position: 6.0, label: tr('Jepit B', 'Fixed B') }
      ];
      pLoads = [
        { id: 'fful-1', type: 'distributed', startPos: 0, endPos: 6.0, magnitude: 12, direction: 'down', label: tr('q merata', 'q uniform') }
      ];
    } else if (preset === 'propped_cantilever') {
      // Indeterminate: Propped Cantilever Fixed-Roller (R=4, n=1)
      pLen = 6.0;
      pSupps = [
        { id: 'pc-1', nodeId: 'A', type: 'fixed', position: 0, label: tr('Jepit A', 'Fixed A') },
        { id: 'pc-2', nodeId: 'B', type: 'roller', position: 6.0, label: tr('Rol B', 'Roller B') }
      ];
      pLoads = [
        { id: 'pcl-1', type: 'point', startPos: 3.0, magnitude: 30, direction: 'down', label: tr('P beban', 'P load') },
        { id: 'pcl-2', type: 'distributed', startPos: 0, endPos: 6.0, magnitude: 10, direction: 'down', label: tr('q merata', 'q uniform') }
      ];
    } else if (preset === 'continuous_2span') {
      // Indeterminate: Continuous 2 Spans Pin-Rol-Rol (R=4, n=1)
      pLen = 10.0;
      pSupps = [
        { id: 'c2-1', nodeId: 'A', type: 'pin', position: 0, label: tr('Tumpuan A', 'Support A') },
        { id: 'c2-2', nodeId: 'B', type: 'roller', position: 5.0, label: tr('Tumpuan B', 'Support B') },
        { id: 'c2-3', nodeId: 'C', type: 'roller', position: 10.0, label: tr('Tumpuan C', 'Support C') }
      ];
      pLoads = [
        { id: 'c2l-1', type: 'distributed', startPos: 0, endPos: 10.0, magnitude: 15, direction: 'down', label: tr('q beban menerus', 'q continuous') }
      ];
    } else if (preset === 'continuous_3span') {
      // Indeterminate: Continuous 3 Spans Pin-Rol-Rol-Rol (R=5, n=2)
      pLen = 15.0;
      pSupps = [
        { id: 'c3-1', nodeId: 'A', type: 'pin', position: 0, label: tr('Tumpuan A', 'Support A') },
        { id: 'c3-2', nodeId: 'B', type: 'roller', position: 5.0, label: tr('Tumpuan B', 'Support B') },
        { id: 'c3-3', nodeId: 'C', type: 'roller', position: 10.0, label: tr('Tumpuan C', 'Support C') },
        { id: 'c3-4', nodeId: 'D', type: 'roller', position: 15.0, label: tr('Tumpuan D', 'Support D') }
      ];
      pLoads = [
        { id: 'c3l-1', type: 'distributed', startPos: 0, endPos: 15.0, magnitude: 12, direction: 'down', label: tr('q merata', 'q uniform') },
        { id: 'c3l-2', type: 'point', startPos: 7.5, magnitude: 25, direction: 'down', label: tr('P bentang tengah', 'P center span') }
      ];
    }

    setBeamLength(pLen);
    setSupports(pSupps);
    setLoads(pLoads);
    if (beamMovingEnabled) {
      setBeamMovingPlaying(false);
      setBeamMovingX(Number((pLen * 0.4).toFixed(2)));
      setBeamMovingResetBaseline(false);
    }
    runBeamAnalysis(pLen, pSupps, pLoads);
  };

  React.useEffect(() => {
    if (initialType) setAnalysisType(initialType);
    if (initialPreset) loadBeamPreset(initialPreset as any);
  }, [initialType, initialPreset]);

  // Truss Presets (SAP2000 Benchmarks)
  const loadTrussPreset = (preset: 'warren' | 'pratt' | 'howe' | 'roof' | 'cantilever') => {
    let nds: TrussNode[] = [];
    let mems: TrussMember[] = [];
    let lds: TrussNodeLoad[] = [];

    if (preset === 'warren') {
      // Warren Truss: Span 8m, 4 panels, height 2.5m
      nds = [
        { id: 'n1', x: 0, y: 0, support: 'pin' },
        { id: 'n2', x: 2, y: 0 },
        { id: 'n3', x: 4, y: 0 },
        { id: 'n4', x: 6, y: 0 },
        { id: 'n5', x: 8, y: 0, support: 'roller' },
        { id: 'n6', x: 1, y: 2.5 },
        { id: 'n7', x: 3, y: 2.5 },
        { id: 'n8', x: 5, y: 2.5 },
        { id: 'n9', x: 7, y: 2.5 }
      ];
      mems = [
        // Bottom chord
        { id: 'm1', nodeStartId: 'n1', nodeEndId: 'n2', E: 200000, A: 1500 },
        { id: 'm2', nodeStartId: 'n2', nodeEndId: 'n3', E: 200000, A: 1500 },
        { id: 'm3', nodeStartId: 'n3', nodeEndId: 'n4', E: 200000, A: 1500 },
        { id: 'm4', nodeStartId: 'n4', nodeEndId: 'n5', E: 200000, A: 1500 },
        // Top chord
        { id: 'm5', nodeStartId: 'n6', nodeEndId: 'n7', E: 200000, A: 1500 },
        { id: 'm6', nodeStartId: 'n7', nodeEndId: 'n8', E: 200000, A: 1500 },
        { id: 'm7', nodeStartId: 'n8', nodeEndId: 'n9', E: 200000, A: 1500 },
        // Web diagonals
        { id: 'm8', nodeStartId: 'n1', nodeEndId: 'n6', E: 200000, A: 1200 },
        { id: 'm9', nodeStartId: 'n6', nodeEndId: 'n2', E: 200000, A: 1200 },
        { id: 'm10', nodeStartId: 'n2', nodeEndId: 'n7', E: 200000, A: 1200 },
        { id: 'm11', nodeStartId: 'n7', nodeEndId: 'n3', E: 200000, A: 1200 },
        { id: 'm12', nodeStartId: 'n3', nodeEndId: 'n8', E: 200000, A: 1200 },
        { id: 'm13', nodeStartId: 'n8', nodeEndId: 'n4', E: 200000, A: 1200 },
        { id: 'm14', nodeStartId: 'n4', nodeEndId: 'n9', E: 200000, A: 1200 },
        { id: 'm15', nodeStartId: 'n9', nodeEndId: 'n5', E: 200000, A: 1200 }
      ];
      lds = [
        { id: 'l1', nodeId: 'n2', Fx: 0, Fy: -20 },
        { id: 'l2', nodeId: 'n3', Fx: 0, Fy: -30 },
        { id: 'l3', nodeId: 'n4', Fx: 0, Fy: -20 }
      ];
    } else if (preset === 'pratt') {
      // Pratt Truss: 12m span, 4 panels, height 3m
      nds = [
        { id: 'p1', x: 0, y: 0, support: 'pin' },
        { id: 'p2', x: 3, y: 0 },
        { id: 'p3', x: 6, y: 0 },
        { id: 'p4', x: 9, y: 0 },
        { id: 'p5', x: 12, y: 0, support: 'roller' },
        { id: 'p6', x: 3, y: 3 },
        { id: 'p7', x: 6, y: 3 },
        { id: 'p8', x: 9, y: 3 }
      ];
      mems = [
        { id: 'pm1', nodeStartId: 'p1', nodeEndId: 'p2', E: 200000, A: 1500 },
        { id: 'pm2', nodeStartId: 'p2', nodeEndId: 'p3', E: 200000, A: 1500 },
        { id: 'pm3', nodeStartId: 'p3', nodeEndId: 'p4', E: 200000, A: 1500 },
        { id: 'pm4', nodeStartId: 'p4', nodeEndId: 'p5', E: 200000, A: 1500 },
        { id: 'pm5', nodeStartId: 'p6', nodeEndId: 'p7', E: 200000, A: 1500 },
        { id: 'pm6', nodeStartId: 'p7', nodeEndId: 'p8', E: 200000, A: 1500 },
        { id: 'pm7', nodeStartId: 'p1', nodeEndId: 'p6', E: 200000, A: 1500 },
        { id: 'pm8', nodeStartId: 'p2', nodeEndId: 'p6', E: 200000, A: 1200 },
        { id: 'pm9', nodeStartId: 'p2', nodeEndId: 'p7', E: 200000, A: 1200 },
        { id: 'pm10', nodeStartId: 'p3', nodeEndId: 'p7', E: 200000, A: 1200 },
        { id: 'pm11', nodeStartId: 'p4', nodeEndId: 'p7', E: 200000, A: 1200 },
        { id: 'pm12', nodeStartId: 'p4', nodeEndId: 'p8', E: 200000, A: 1200 },
        { id: 'pm13', nodeStartId: 'p5', nodeEndId: 'p8', E: 200000, A: 1500 }
      ];
      lds = [
        { id: 'pl1', nodeId: 'p2', Fx: 0, Fy: -25 },
        { id: 'pl2', nodeId: 'p3', Fx: 0, Fy: -35 },
        { id: 'pl3', nodeId: 'p4', Fx: 0, Fy: -25 }
      ];
    } else if (preset === 'roof') {
      // Pitched Roof Truss: 8m span x 2m height
      nds = [
        { id: 'r1', x: 0, y: 0, support: 'pin' },
        { id: 'r2', x: 2, y: 0 },
        { id: 'r3', x: 4, y: 0 },
        { id: 'r4', x: 6, y: 0 },
        { id: 'r5', x: 8, y: 0, support: 'roller' },
        { id: 'r6', x: 2, y: 1 },
        { id: 'r7', x: 4, y: 2 },
        { id: 'r8', x: 6, y: 1 }
      ];
      mems = [
        // Bottom Tie
        { id: 'rm1', nodeStartId: 'r1', nodeEndId: 'r2', E: 200000, A: 1200 },
        { id: 'rm2', nodeStartId: 'r2', nodeEndId: 'r3', E: 200000, A: 1200 },
        { id: 'rm3', nodeStartId: 'r3', nodeEndId: 'r4', E: 200000, A: 1200 },
        { id: 'rm4', nodeStartId: 'r4', nodeEndId: 'r5', E: 200000, A: 1200 },
        // Top Rafters
        { id: 'rm5', nodeStartId: 'r1', nodeEndId: 'r6', E: 200000, A: 1500 },
        { id: 'rm6', nodeStartId: 'r6', nodeEndId: 'r7', E: 200000, A: 1500 },
        { id: 'rm7', nodeStartId: 'r7', nodeEndId: 'r8', E: 200000, A: 1500 },
        { id: 'rm8', nodeStartId: 'r8', nodeEndId: 'r5', E: 200000, A: 1500 },
        // Web posts & struts
        { id: 'rm9', nodeStartId: 'r2', nodeEndId: 'r6', E: 200000, A: 1000 },
        { id: 'rm10', nodeStartId: 'r3', nodeEndId: 'r7', E: 200000, A: 1000 },
        { id: 'rm11', nodeStartId: 'r4', nodeEndId: 'r8', E: 200000, A: 1000 },
        { id: 'rm12', nodeStartId: 'r2', nodeEndId: 'r7', E: 200000, A: 1000 },
        { id: 'rm13', nodeStartId: 'r4', nodeEndId: 'r7', E: 200000, A: 1000 }
      ];
      lds = [
        { id: 'rl1', nodeId: 'r6', Fx: 0, Fy: -15 },
        { id: 'rl2', nodeId: 'r7', Fx: 0, Fy: -20 },
        { id: 'rl3', nodeId: 'r8', Fx: 0, Fy: -15 }
      ];
    } else if (preset === 'cantilever') {
      // Cantilever Truss
      nds = [
        { id: 'c1', x: 0, y: 0, support: 'pin' },
        { id: 'c2', x: 0, y: 2, support: 'pin' },
        { id: 'c3', x: 3, y: 0 },
        { id: 'c4', x: 3, y: 2 },
        { id: 'c5', x: 6, y: 0 }
      ];
      mems = [
        { id: 'cm1', nodeStartId: 'c1', nodeEndId: 'c2', E: 200000, A: 1500 },
        { id: 'cm2', nodeStartId: 'c1', nodeEndId: 'c3', E: 200000, A: 1500 },
        { id: 'cm3', nodeStartId: 'c2', nodeEndId: 'c4', E: 200000, A: 1500 },
        { id: 'cm4', nodeStartId: 'c3', nodeEndId: 'c4', E: 200000, A: 1500 },
        { id: 'cm5', nodeStartId: 'c1', nodeEndId: 'c4', E: 200000, A: 1200 },
        { id: 'cm6', nodeStartId: 'c3', nodeEndId: 'c5', E: 200000, A: 1500 },
        { id: 'cm7', nodeStartId: 'c4', nodeEndId: 'c5', E: 200000, A: 1500 }
      ];
      lds = [{ id: 'cl1', nodeId: 'c5', Fx: 0, Fy: -25 }];
    } else {
      // Howe Truss default
      nds = [
        { id: 'h1', x: 0, y: 0, support: 'pin' },
        { id: 'h2', x: 3, y: 0 },
        { id: 'h3', x: 6, y: 0 },
        { id: 'h4', x: 9, y: 0 },
        { id: 'h5', x: 12, y: 0, support: 'roller' },
        { id: 'h6', x: 3, y: 3 },
        { id: 'h7', x: 6, y: 3 },
        { id: 'h8', x: 9, y: 3 }
      ];
      mems = [
        { id: 'hm1', nodeStartId: 'h1', nodeEndId: 'h2', E: 200000, A: 1500 },
        { id: 'hm2', nodeStartId: 'h2', nodeEndId: 'h3', E: 200000, A: 1500 },
        { id: 'hm3', nodeStartId: 'h3', nodeEndId: 'h4', E: 200000, A: 1500 },
        { id: 'hm4', nodeStartId: 'h4', nodeEndId: 'h5', E: 200000, A: 1500 },
        { id: 'hm5', nodeStartId: 'h6', nodeEndId: 'h7', E: 200000, A: 1500 },
        { id: 'hm6', nodeStartId: 'h7', nodeEndId: 'h8', E: 200000, A: 1500 },
        { id: 'hm7', nodeStartId: 'h1', nodeEndId: 'h6', E: 200000, A: 1500 },
        { id: 'hm8', nodeStartId: 'h3', nodeEndId: 'h6', E: 200000, A: 1200 },
        { id: 'hm9', nodeStartId: 'h3', nodeEndId: 'h7', E: 200000, A: 1200 },
        { id: 'hm10', nodeStartId: 'h3', nodeEndId: 'h8', E: 200000, A: 1200 },
        { id: 'hm11', nodeStartId: 'h5', nodeEndId: 'h8', E: 200000, A: 1500 }
      ];
      lds = [
        { id: 'hl1', nodeId: 'h2', Fx: 0, Fy: -20 },
        { id: 'hl2', nodeId: 'h3', Fx: 0, Fy: -30 },
        { id: 'hl3', nodeId: 'h4', Fx: 0, Fy: -20 }
      ];
    }

    setTrussNodes(nds);
    setTrussMembers(mems);
    setTrussLoads(lds);
    if (trussMovingEnabled) {
      const nextDeck = identifyTrussDeckNodes(nds);
      setTrussMovingPlaying(false);
      setTrussMovingX(Number((nextDeck.minX + nextDeck.spanLength * 0.4).toFixed(2)));
      setTrussMovingResetBaseline(false);
    }
    runTrussAnalysis(nds, mems, lds);
  };

  const handleAddSupportAt = (pos: number, type: SupportType = 'roller') => {
    const nextChar = String.fromCharCode(65 + supports.length);
    const newSupp: Support = {
      id: 'supp-' + Date.now().toString(36),
      nodeId: nextChar,
      type,
      position: pos,
      label: tr(`Tumpuan ${nextChar}`, `Support ${nextChar}`)
    };
    setSupports([...supports, newSupp]);
    setTimeout(runBeamAnalysis, 50);
  };

  const handleAddLoadAt = (pos: number, type: LoadType = 'point', mag: number = 20) => {
    const newLoad: StructuralLoad = {
      id: 'load-' + Date.now().toString(36),
      type,
      startPos: pos,
      endPos: type === 'distributed' ? Math.min(beamLength, pos + 2) : undefined,
      magnitude: mag,
      direction: 'down',
      label: type === 'point' ? `P${loads.length + 1}` : `q${loads.length + 1}`
    };
    setLoads([...loads, newLoad]);
    setTimeout(runBeamAnalysis, 50);
  };

  const handleSaveCalculation = () => {
    if (!currentUser) return;
    if (analysisType === 'beam' && beamResult) {
      DatabaseService.saveCalculationRecord({
        userId: currentUser.uid,
        userEmail: currentUser.email,
        title: tr(
          `Analisis Struktur: Balok ${beamResult.isDeterminate ? 'Statis Tertentu' : 'Statis Tak Tentu'} (L = ${beamResult.totalLength} m)`,
          `Structural Analysis: ${beamResult.isDeterminate ? 'Statically Determinate' : 'Statically Indeterminate'} Beam (L = ${beamResult.totalLength} m)`
        ),
        category: 'structural_analysis',
        subType: 'beam',
        standard: tr('Mekanika Rekayasa / Direct Stiffness Method', 'Engineering Mechanics / Direct Stiffness Method'),
        summary: tr(
          `M maks = ${beamResult.maxMoment.value.toFixed(2)} kN·m | V maks = ${beamResult.maxShear.value.toFixed(2)} kN | ${beamResult.reactions.map(r => `R(${r.label})=${r.Ry}kN`).join(', ')}`,
          `M max = ${beamResult.maxMoment.value.toFixed(2)} kN·m | V max = ${beamResult.maxShear.value.toFixed(2)} kN | ${beamResult.reactions.map(r => `R(${r.label})=${r.Ry}kN`).join(', ')}`
        ),
        status: 'analyzed',
        inputData: { length: beamResult.totalLength, supports, loads },
        resultData: beamResult
      });
      setSavedNotif(true);
      setTimeout(() => setSavedNotif(false), 2500);
    } else if (analysisType === 'truss' && trussResult) {
      DatabaseService.saveCalculationRecord({
        userId: currentUser.uid,
        userEmail: currentUser.email,
        title: tr(
          `Analisis Rangka Batang (2D Truss): ${trussNodes.length} Buhul, ${trussMembers.length} Batang`,
          `2D Truss Analysis: ${trussNodes.length} Nodes, ${trussMembers.length} Members`
        ),
        category: 'structural_analysis',
        subType: 'truss',
        standard: 'Method of Joints / Direct Stiffness Method',
        summary: tr(
          `${trussResult.memberForces.filter(m => m.type === 'Tension').length} Batang Tarik, ${trussResult.memberForces.filter(m => m.type === 'Compression').length} Batang Tekan`,
          `${trussResult.memberForces.filter(m => m.type === 'Tension').length} Tension Members, ${trussResult.memberForces.filter(m => m.type === 'Compression').length} Compression Members`
        ),
        status: 'analyzed',
        inputData: { nodes: trussNodes, members: trussMembers, loads: trussLoads },
        resultData: trussResult
      });
      setSavedNotif(true);
      setTimeout(() => setSavedNotif(false), 2500);
    }
  };

  const totalLoadGravity = effectiveBeamLoads.reduce((sum, l) => {
    const sign = l.direction === 'up' ? -1 : 1;
    const len = Math.max(0, (l.endPos ?? beamLength) - l.startPos);
    if (l.type === 'point') return sum + l.magnitude * sign;
    if (l.type === 'distributed') return sum + l.magnitude * len * sign;
    if (l.type === 'triangular' || l.type === 'trapezoidal') {
      const q2 = l.magnitudeEnd !== undefined ? l.magnitudeEnd : l.type === 'triangular' ? 0 : l.magnitude;
      return sum + 0.5 * (l.magnitude + q2) * len * sign;
    }
    return sum;
  }, 0);

  return (
    <div className="flex flex-col space-y-3">
      {/* Top Engineering Workspace Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between bg-white dark:bg-slate-900/95 border border-[#E2E8F0] dark:border-slate-800 rounded-2xl p-4 sm:p-5 gap-3 shadow-sm dark:shadow-xl transition-colors duration-300">
        <div className="flex items-center gap-3">
          <button
            onClick={onBackToDashboard}
            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs text-[#0F172A] dark:text-slate-200 font-mono transition border border-[#E2E8F0] dark:border-slate-700 cursor-pointer"
          >
            ← Dashboard
          </button>
          <div>
            <h1 className="text-base font-bold text-[#0F172A] dark:text-slate-100 flex items-center gap-2">
              <Compass className="w-4 h-4 text-[#0284C7] dark:text-[#38BDF8]" />
              Hybrid Structural Engineering Workspace
            </h1>
          </div>
        </div>

        {/* Structure Type Tabs: Unified Beam vs 2D Truss CAD */}
        <div className="flex bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl border border-[#E2E8F0] dark:border-slate-700/70 self-start md:self-auto text-xs">
          <button
            onClick={() => setAnalysisType('beam')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer ${
              analysisType === 'beam' ? 'bg-[#0284C7] dark:bg-sky-600 text-white shadow-xs' : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white hover:bg-white/70 dark:hover:bg-slate-700/60'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            {tr('Analisis Balok (Otomatis Tertentu & Tak Tentu)', 'Beam Analysis (Auto Determinate & Indeterminate)')}
          </button>
          <button
            onClick={() => setAnalysisType('truss')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer ${
              analysisType === 'truss' ? 'bg-[#0284C7] dark:bg-sky-600 text-white shadow-xs' : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white hover:bg-white/70 dark:hover:bg-slate-700/60'
            }`}
          >
            <GitCommit className="w-3.5 h-3.5" />
            {tr('Rangka Batang (2D Truss CAD)', '2D Truss CAD')}
          </button>
        </div>
      </div>

      {/* Preset Testing Bar for Beam Mode */}
      {analysisType === 'beam' && (
        <div className="bg-white dark:bg-slate-900/95 border border-[#E2E8F0] dark:border-slate-800 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between text-xs gap-2 shadow-xs dark:shadow-xl transition-colors duration-300">
          <div className="flex flex-wrap items-center gap-1.5 w-full">
            <span className="text-[11px] font-mono text-[#64748B] dark:text-slate-400 mr-1 hidden sm:inline">{tr('Contoh Preset:', 'Preset Examples:')}</span>
            {/* Determinate Beams */}
            <button
              onClick={() => loadBeamPreset('benchmark_beam')}
              className="px-2.5 py-1 bg-slate-100 hover:bg-sky-50 dark:bg-sky-500/10 dark:hover:bg-sky-500/20 text-[#334155] dark:text-sky-300 hover:text-[#0284C7] rounded-lg border border-[#E2E8F0] dark:border-sky-500/25 hover:border-sky-300 text-[11px] font-medium transition cursor-pointer"
              title={tr('Balok Sederhana Sendi-Rol (R=3): L=6m, P=25kN, q=10kN/m', 'Simple Pin-Roller Beam (R=3): L=6m, P=25kN, q=10kN/m')}
            >
              {tr('Sendi-Rol (R=3)', 'Pin-Roller (R=3)')}
            </button>
            <button
              onClick={() => loadBeamPreset('triangular_beam')}
              className="px-2.5 py-1 bg-slate-100 hover:bg-sky-50 dark:bg-sky-500/10 dark:hover:bg-sky-500/20 text-[#334155] dark:text-sky-300 hover:text-[#0284C7] rounded-lg border border-[#E2E8F0] dark:border-sky-500/25 hover:border-sky-300 text-[11px] font-medium transition cursor-pointer"
            >
              {tr('Beban Segitiga', 'Triangular Load')}
            </button>
            <button
              onClick={() => loadBeamPreset('cantilever')}
              className="px-2.5 py-1 bg-slate-100 hover:bg-sky-50 dark:bg-sky-500/10 dark:hover:bg-sky-500/20 text-[#334155] dark:text-sky-300 hover:text-[#0284C7] rounded-lg border border-[#E2E8F0] dark:border-sky-500/25 hover:border-sky-300 text-[11px] font-medium transition cursor-pointer"
            >
              {tr('Kantilever (Jepit Bebas)', 'Cantilever (Fixed-Free)')}
            </button>
            <button
              onClick={() => loadBeamPreset('overhang')}
              className="px-2.5 py-1 bg-slate-100 hover:bg-sky-50 dark:bg-sky-500/10 dark:hover:bg-sky-500/20 text-[#334155] dark:text-sky-300 hover:text-[#0284C7] rounded-lg border border-[#E2E8F0] dark:border-sky-500/25 hover:border-sky-300 text-[11px] font-medium transition cursor-pointer"
            >
              {tr('Balok Overhang', 'Overhang Beam')}
            </button>

            <span className="text-slate-300 dark:text-slate-700 font-mono px-1">|</span>

            {/* Indeterminate Beams (Cross Method Auto) */}
            <button
              onClick={() => loadBeamPreset('fixed_fixed')}
              className="px-2.5 py-1 bg-sky-50 hover:bg-sky-100 dark:bg-sky-500/10 dark:hover:bg-sky-500/20 text-[#0369A1] dark:text-sky-300 rounded-lg border border-sky-200 dark:border-sky-500/25 text-[11px] font-semibold transition cursor-pointer"
              title={tr('Balok Statis Tak Tentu Jepit-Jepit (R=6, n=3)', 'Indeterminate Fixed-Fixed Beam (R=6, n=3)')}
            >
              {tr('Jepit-Jepit (R=6, n=3)', 'Fixed-Fixed (R=6, n=3)')}
            </button>
            <button
              onClick={() => loadBeamPreset('propped_cantilever')}
              className="px-2.5 py-1 bg-sky-50 hover:bg-sky-100 dark:bg-sky-500/10 dark:hover:bg-sky-500/20 text-[#0369A1] dark:text-sky-300 rounded-lg border border-sky-200 dark:border-sky-500/25 text-[11px] font-semibold transition cursor-pointer"
              title={tr('Balok Statis Tak Tentu Jepit-Rol (R=4, n=1)', 'Indeterminate Propped Cantilever Fixed-Roller (R=4, n=1)')}
            >
              {tr('Jepit-Rol (R=4, n=1)', 'Fixed-Roller (R=4, n=1)')}
            </button>
            <button
              onClick={() => loadBeamPreset('continuous_2span')}
              className="px-2.5 py-1 bg-sky-50 hover:bg-sky-100 dark:bg-sky-500/10 dark:hover:bg-sky-500/20 text-[#0369A1] dark:text-sky-300 rounded-lg border border-sky-200 dark:border-sky-500/25 text-[11px] font-semibold transition cursor-pointer"
              title={tr('Balok Menerus 2 Bentang (R=4, n=1)', 'Continuous 2-Span Beam (R=4, n=1)')}
            >
              {tr('Menerus 2 Bentang', 'Continuous 2-Span')}
            </button>
            <button
              onClick={() => loadBeamPreset('continuous_3span')}
              className="px-2.5 py-1 bg-sky-50 hover:bg-sky-100 dark:bg-sky-500/10 dark:hover:bg-sky-500/20 text-[#0369A1] dark:text-sky-300 rounded-lg border border-sky-200 dark:border-sky-500/25 text-[11px] font-semibold transition cursor-pointer"
              title={tr('Balok Menerus 3 Bentang (R=5, n=2)', 'Continuous 3-Span Beam (R=5, n=2)')}
            >
              {tr('Menerus 3 Bentang', 'Continuous 3-Span')}
            </button>
          </div>
        </div>
      )}

      {validationMessage && (
        <div className="bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 px-4 py-2 rounded-xl text-xs flex items-center justify-between shadow-sm">
          <span>⚠️ {validationMessage}</span>
          <button onClick={() => setValidationMessage(null)} className="text-amber-700 dark:text-amber-300 hover:text-amber-950 dark:hover:text-white font-bold ml-2">
            ✕
          </button>
        </div>
      )}

      {savedNotif && (
        <div className="bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300 px-4 py-2 rounded-xl text-xs flex items-center justify-between shadow-sm">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            {tr('Laporan kalkulasi rekayasa berhasil disimpan ke database StructuraLab!', 'Engineering calculation report successfully saved to StructuraLab database!')}
          </span>
          <button onClick={() => setSavedNotif(false)} className="text-emerald-700 dark:text-emerald-300 hover:text-emerald-950 dark:hover:text-white font-bold ml-2">
            ✕
          </button>
        </div>
      )}

      {/* WORKSPACE CONTENT: BEAM MODE VS TRUSS CAD MODE */}
      {analysisType === 'beam' ? (
        <>
          {/* Contextual Toolbar for Beam */}
          <AnalysisToolbar
            activeTool={isAddLoadDrawerOpen ? 'add_load' : activeToolbarTool}
            onSelectTool={t => {
              if (t === 'add_load') {
                setAddLoadInitialPos(null);
                setIsAddLoadDrawerOpen(true);
                return;
              }
              setActiveToolbarTool(t);
              if (t === 'add_support') {
                const nextNode = String.fromCharCode(65 + supports.length);
                const nextSupps: Support[] = [
                  ...supports,
                  {
                    id: 'supp-' + Date.now().toString(36),
                    nodeId: nextNode,
                    type: 'roller',
                    position: Number((beamLength / 2).toFixed(1)),
                    label: tr(`Tumpuan ${nextNode}`, `Support ${nextNode}`)
                  }
                ];
                setSupports(nextSupps);
                if (beamLength > 0) runBeamAnalysis(beamLength, nextSupps, loads);
              }
            }}
            onNewModel={() => {
              setBeamLength(6.0);
              setSupports([
                { id: 'supp-1', nodeId: 'A', type: 'pin', position: 0, label: tr('Tumpuan A', 'Support A') },
                { id: 'supp-2', nodeId: 'B', type: 'roller', position: 6.0, label: tr('Tumpuan B', 'Support B') }
              ]);
              setLoads([]);
              setBeamResult(null);
            }}
            onSaveModel={handleSaveCalculation}
            onRunAnalysis={() => runBeamAnalysis()}
            isAnalyzing={isAnalyzing}
            modelSummaryText={`L=${Number(convertLength(beamLength).toFixed(2))}${symbols.length} | ${supports.length} ${tr('Tumpuan', 'Supports')} | ${loads.length} ${tr('Beban', 'Loads')}`}
          />

          {/* Main Grid: Viewport on top for mobile (order-1), Sidebar on left for desktop (lg:order-1) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            {/* CENTER: Structural Viewport */}
            <div className="order-1 lg:order-2 lg:col-span-9 space-y-3">
              <StructuralViewport
                length={beamLength}
                supports={supports}
                loads={loads}
                reactions={displayedBeamResult?.reactions || []}
                diagramPoints={displayedBeamResult?.diagramPoints || []}
                criticalValues={displayedBeamResult?.criticalValues || []}
                selectedId={selectedId}
                onSelectObject={handleSelectObject}
                activeViewMode={activeViewMode}
                onChangeViewMode={setActiveViewMode}
                onAddSupportAt={handleAddSupportAt}
                onAddLoadAt={handleAddLoadAt}
                previewLoad={previewLoad}
                onOpenAddLoadDrawer={presetPos => {
                  setAddLoadInitialPos(presetPos !== undefined ? presetPos : null);
                  setIsAddLoadDrawerOpen(true);
                }}
                movingLoad={{
                  enabled: beamMovingEnabled,
                  onToggleEnabled: () => {
                    if (beamMovingEnabled) {
                      setBeamMovingPlaying(false);
                      setBeamMovingEnabled(false);
                      setBeamMovingResetBaseline(false);
                    } else {
                      setBeamMovingEnabled(true);
                      setBeamMovingPlaying(false);
                      setBeamMovingResetBaseline(false);
                      const initialX = beamLength > 0 ? Number((beamLength * 0.4).toFixed(2)) : 0;
                      setBeamMovingX(initialX);
                    }
                  },
                  vehicleId: beamVehicleId,
                  onSelectVehicle: id => {
                    setBeamVehicleId(id);
                    setBeamMovingResetBaseline(false);
                  },
                  isPlaying: beamMovingPlaying,
                  onTogglePlay: () => {
                    setBeamMovingResetBaseline(false);
                    setBeamMovingPlaying(prev => {
                      const nextPlay = !prev;
                      if (nextPlay && beamMovingX >= beamLength + beamMovingVehicle.axleSpacing - 0.05) {
                        setBeamMovingX(0);
                      }
                      return nextPlay;
                    });
                  },
                  onReset: () => {
                    setBeamMovingPlaying(false);
                    setBeamMovingX(0);
                    setBeamMovingResetBaseline(true);
                  },
                  xFront: beamMovingX,
                  onChangeX: nextX => {
                    setBeamMovingResetBaseline(false);
                    setBeamMovingPlaying(false);
                    setBeamMovingX(nextX);
                  },
                  isResetBaseline: beamMovingResetBaseline
                }}
              />

              {/* Properties Panel (appears when an element is clicked) */}
              {selectedId && (
                <PropertiesPanel
                  selectedType={selectedType}
                  selectedId={selectedId}
                  supports={supports}
                  onUpdateSupport={updated => {
                    setSupports(supports.map(s => (s.id === updated.id ? updated : s)));
                    setTimeout(runBeamAnalysis, 50);
                  }}
                  onDeleteSupport={id => {
                    setSupports(supports.filter(s => s.id !== id));
                    setSelectedId(null);
                    setTimeout(runBeamAnalysis, 50);
                  }}
                  loads={loads}
                  onUpdateLoad={updated => {
                    setLoads(loads.map(l => (l.id === updated.id ? updated : l)));
                    setTimeout(runBeamAnalysis, 50);
                  }}
                  onDeleteLoad={id => {
                    setLoads(loads.filter(l => l.id !== id));
                    setSelectedId(null);
                    setTimeout(runBeamAnalysis, 50);
                  }}
                  beamLength={beamLength}
                  onClose={() => setSelectedId(null)}
                />
              )}
            </div>

            {/* LEFT SIDEBAR: Model Explorer */}
            <div className="order-2 lg:order-1 lg:col-span-3 h-auto lg:h-[520px] rounded-2xl overflow-hidden bg-white dark:bg-slate-900/95 border border-[#E2E8F0] dark:border-slate-800 shadow-sm dark:shadow-xl">
              <ModelExplorer
                beamLength={beamLength}
                onUpdateBeamLength={newLen => {
                  setBeamLength(newLen);
                  setSupports(supports.map((s, idx) => (idx === 1 ? { ...s, position: newLen } : s)));
                  setTimeout(runBeamAnalysis, 50);
                }}
                supports={supports}
                onUpdateSupports={newSupps => {
                  setSupports(newSupps);
                  setTimeout(runBeamAnalysis, 50);
                }}
                loads={loads}
                onUpdateLoads={newLoads => {
                  setLoads(newLoads);
                  setTimeout(runBeamAnalysis, 50);
                }}
                selectedId={selectedId}
                onSelectObject={handleSelectObject}
                materialE={materialE}
                onUpdateMaterialE={newE => {
                  setMaterialE(newE);
                  materialERef.current = newE;
                  if (!Number.isFinite(newE) || newE <= 0) {
                    setValidationMessage(tr(
                      'Modulus elastisitas (E) harus bernilai lebih besar dari 0.',
                      'Modulus of elasticity (E) must be greater than 0.'
                    ));
                    return;
                  }
                  if (beamLengthRef.current > 0 && supportsRef.current.length > 0) {
                    runBeamAnalysis(beamLengthRef.current, supportsRef.current, loadsRef.current, newE, sectionIRef.current);
                  }
                }}
                sectionI={sectionI}
                onUpdateSectionI={newI => {
                  setSectionI(newI);
                  sectionIRef.current = newI;
                  if (!Number.isFinite(newI) || newI <= 0) {
                    setValidationMessage(tr(
                      'Momen inersia penampang (I) harus bernilai lebih besar dari 0.',
                      'Section moment of inertia (I) must be greater than 0.'
                    ));
                    return;
                  }
                  if (beamLengthRef.current > 0 && supportsRef.current.length > 0) {
                    runBeamAnalysis(beamLengthRef.current, supportsRef.current, loadsRef.current, materialERef.current, newI);
                  }
                }}
              />
            </div>
          </div>

          {/* Dedicated Load Manager Panel */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className="lg:col-span-12">
              <LoadManager
                loads={loads}
                onUpdateLoads={newLoads => {
                  setLoads(newLoads);
                  setTimeout(runBeamAnalysis, 50);
                }}
                beamLength={beamLength}
                onSelectLoad={id => handleSelectObject('load', id)}
              />
            </div>
          </div>

          {/* BOTTOM PANEL: Resizable Tabbed Results & Calculation */}
          <ResultsPanel
            result={displayedBeamResult}
            analysisMode="beam"
            beamLength={beamLength}
            totalLoadGravity={totalLoadGravity}
          />

          {/* Slide-Over Add Load Drawer for Real-Time Beam Load Entry */}
          <AddLoadDrawer
            isOpen={isAddLoadDrawerOpen}
            onClose={() => {
              setIsAddLoadDrawerOpen(false);
              setPreviewLoad(null);
            }}
            beamLength={beamLength}
            supportsCount={supports.length}
            loads={loads}
            initialPos={addLoadInitialPos}
            onPreviewChange={setPreviewLoad}
            onAddLoad={newLoad => {
              const updatedLoads = [...loads, newLoad];
              setLoads(updatedLoads);
              loadsRef.current = updatedLoads;
              if (beamLengthRef.current > 0 && supportsRef.current.length > 0 && materialERef.current > 0 && sectionIRef.current > 0) {
                const res = solveUnifiedBeam(
                  beamLengthRef.current,
                  supportsRef.current,
                  updatedLoads,
                  sectionIRef.current * 1e6,
                  materialERef.current,
                  360,
                  300,
                  500,
                  language
                );
                setBeamResult(res);
              }
            }}
            onDeleteLoad={id => {
              const updatedLoads = loads.filter(l => l.id !== id);
              setLoads(updatedLoads);
              loadsRef.current = updatedLoads;
              if (selectedId === id) setSelectedId(null);
              if (beamLengthRef.current > 0 && supportsRef.current.length > 0 && materialERef.current > 0 && sectionIRef.current > 0) {
                const res = solveUnifiedBeam(
                  beamLengthRef.current,
                  supportsRef.current,
                  updatedLoads,
                  sectionIRef.current * 1e6,
                  materialERef.current,
                  360,
                  300,
                  500,
                  language
                );
                setBeamResult(res);
              }
            }}
            onInitializeBeam={() => {
              const defaultSupps: Support[] = [
                { id: 'supp-1', nodeId: 'A', type: 'pin', position: 0, label: tr('Tumpuan A (Sendi)', 'Support A (Pin)') },
                { id: 'supp-2', nodeId: 'B', type: 'roller', position: 6.0, label: tr('Tumpuan B (Rol)', 'Support B (Roller)') }
              ];
              setBeamLength(6.0);
              setSupports(defaultSupps);
              beamLengthRef.current = 6.0;
              supportsRef.current = defaultSupps;
              const res = solveUnifiedBeam(6.0, defaultSupps, loadsRef.current, sectionIRef.current * 1e6, materialERef.current, 360, 300, 500, language);
              setBeamResult(res);
            }}
          />
        </>
      ) : (
        /* 2D TRUSS CAD MODE */
        <div className="space-y-3">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            {/* Center: Interactive Truss CAD Viewport */}
            <div className="order-1 lg:order-2 lg:col-span-9">
              <TrussCADViewport
                nodes={trussNodes}
                members={trussMembers}
                loads={trussMovingEnabled && !trussMovingResetBaseline && !trussIncludeStatic ? [] : trussLoads}
                result={displayedTrussResult}
                onUpdateNodes={nds => {
                  setTrussNodes(nds);
                  trussNodesRef.current = nds;
                  if (nds.length > 0 && trussMembersRef.current.length > 0) {
                    setTimeout(() => runTrussAnalysis(nds, trussMembersRef.current, trussLoadsRef.current), 50);
                  }
                }}
                onUpdateMembers={mems => {
                  setTrussMembers(mems);
                  trussMembersRef.current = mems;
                  if (trussNodesRef.current.length > 0 && mems.length > 0) {
                    setTimeout(() => runTrussAnalysis(trussNodesRef.current, mems, trussLoadsRef.current), 50);
                  }
                }}
                onUpdateLoads={lds => {
                  setTrussLoads(lds);
                  trussLoadsRef.current = lds;
                  if (trussNodesRef.current.length > 0 && trussMembersRef.current.length > 0) {
                    setTimeout(() => runTrussAnalysis(trussNodesRef.current, trussMembersRef.current, lds), 50);
                  }
                }}
                onRunAnalysis={() => runTrussAnalysis()}
                onLoadPreset={loadTrussPreset}
                movingLoad={{
                  enabled: trussMovingEnabled,
                  onToggleEnabled: () => {
                    if (trussMovingEnabled) {
                      setTrussMovingPlaying(false);
                      setTrussMovingEnabled(false);
                      setTrussMovingResetBaseline(false);
                    } else {
                      setTrussMovingEnabled(true);
                      setTrussMovingPlaying(false);
                      setTrussMovingResetBaseline(false);
                      const initX =
                        trussDeckInfo.spanLength > 0
                          ? Number((trussDeckInfo.minX + trussDeckInfo.spanLength * 0.4).toFixed(2))
                          : 0;
                      setTrussMovingX(initX);
                    }
                  },
                  vehicleId: trussVehicleId,
                  onSelectVehicle: id => {
                    setTrussVehicleId(id);
                    setTrussMovingResetBaseline(false);
                  },
                  isPlaying: trussMovingPlaying,
                  onTogglePlay: () => {
                    setTrussMovingResetBaseline(false);
                    setTrussMovingPlaying(prev => {
                      const nextPlay = !prev;
                      if (nextPlay && trussMovingX >= trussDeckInfo.maxX + trussMovingVehicle.axleSpacing - 0.05) {
                        setTrussMovingX(trussDeckInfo.minX);
                      }
                      return nextPlay;
                    });
                  },
                  onReset: () => {
                    setTrussMovingPlaying(false);
                    setTrussMovingX(trussDeckInfo.minX);
                    setTrussMovingResetBaseline(true);
                  },
                  xFront: trussMovingX,
                  onChangeX: nextX => {
                    setTrussMovingResetBaseline(false);
                    setTrussMovingPlaying(false);
                    setTrussMovingX(nextX);
                  },
                  isResetBaseline: trussMovingResetBaseline,
                  includeStaticLoads: trussIncludeStatic,
                  onToggleIncludeStaticLoads: inc => {
                    setTrussIncludeStatic(inc);
                    setTrussMovingResetBaseline(false);
                  },
                  equivalentLoads: trussMovingDistribution.equivalentLoads
                }}
              />
            </div>

            {/* Left Sidebar: Truss Model Explorer */}
            <div className="order-2 lg:order-1 lg:col-span-3 h-auto lg:h-[520px] rounded-2xl overflow-hidden bg-white dark:bg-slate-900/95 border border-[#E2E8F0] dark:border-slate-800 shadow-sm dark:shadow-xl">
              <TrussModelExplorer
                nodes={trussNodes}
                onUpdateNodes={nds => {
                  setTrussNodes(nds);
                  trussNodesRef.current = nds;
                  if (nds.length > 0 && trussMembersRef.current.length > 0) {
                    setTimeout(() => runTrussAnalysis(nds, trussMembersRef.current, trussLoadsRef.current), 50);
                  }
                }}
                members={trussMembers}
                onUpdateMembers={mems => {
                  setTrussMembers(mems);
                  trussMembersRef.current = mems;
                  if (trussNodesRef.current.length > 0 && mems.length > 0) {
                    setTimeout(() => runTrussAnalysis(trussNodesRef.current, mems, trussLoadsRef.current), 50);
                  }
                }}
                loads={trussLoads}
                onUpdateLoads={lds => {
                  setTrussLoads(lds);
                  trussLoadsRef.current = lds;
                  if (trussNodesRef.current.length > 0 && trussMembersRef.current.length > 0) {
                    setTimeout(() => runTrussAnalysis(trussNodesRef.current, trussMembersRef.current, lds), 50);
                  }
                }}
                onRunAnalysis={() => runTrussAnalysis()}
                onLoadPreset={loadTrussPreset}
              />
            </div>
          </div>

          {/* Bottom Panel: Truss Results & Method of Joints */}
          <ResultsPanel
            trussResult={displayedTrussResult}
            analysisMode="truss"
            trussNodes={trussNodes}
            trussMembers={trussMembers}
            trussLoads={effectiveTrussLoads}
          />
        </div>
      )}
    </div>
  );
};
