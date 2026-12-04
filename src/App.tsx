import React, { useState, useEffect, useRef } from 'react';
import { UserProfile, CalculationRecord } from './types/auth';
import { AuthService, DatabaseService } from './services/db';
import { AdminDashboard } from './components/AdminDashboard';
import { ConcreteDesignModule } from './components/ConcreteDesignModule';
import { StructuralAnalysisModule } from './components/StructuralAnalysisModule';
import { HistoryView } from './components/HistoryView';
import { DocumentationView } from './components/DocumentationView';
import { GlobalSearchBar } from './components/GlobalSearchBar';
import { UnitToggle } from './components/UnitToggle';
import { LanguageToggle } from './components/LanguageToggle';
import { ArchitecturalHeroArtwork } from './components/ArchitecturalHeroArtwork';
import { useUnits } from './context/UnitContext';
import { useTheme } from './context/ThemeContext';
import { useLanguage } from './context/LanguageContext';
import { ConcreteSectionType } from './types/concrete';
import {
  Layers,
  LayoutGrid,
  Compass,
  Columns,
  History,
  BookOpen,
  Activity,
  ArrowRight,
  Key,
  Lock,
  Unlock,
  X,
  Menu,
  RotateCcw,
  GitFork,
  ShieldCheck,
  FileText,
  Play,
  Calculator,
  FileStack,
  Sun,
  Moon,
  Shuffle,
  Crosshair
} from 'lucide-react';

const STORAGE_OWNER_AUTH_KEY = 'structuralab_owner_unlocked';
const OWNER_SECRET_PIN = 'admin2026';

export function App() {
  const { isDark, toggleTheme } = useTheme();
  const { language, tr } = useLanguage();
  const {
    unitSystem,
    symbols,
    convertLength,
    convertDistLoad,
    convertMoment,
    convertForce,
    convertDim,
    toSILength,
    toSIForce,
    toSIDistLoad
  } = useUnits();

  const [currentUser, setCurrentUser] = useState<UserProfile>(AuthService.getCurrentUser());
  const [activeView, setActiveView] = useState<'dashboard' | 'structural' | 'concrete' | 'history' | 'docs' | 'admin'>('dashboard');
  const [heroPreviewCase, setHeroPreviewCase] = useState<'simple' | 'fixed'>('simple');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Quick Beam Calculator interactive SI state (Demo Preview)
  const [quickLoadMode, setQuickLoadMode] = useState<'udl' | 'point' | 'cantilever'>('udl');
  const [quickSpanM, setQuickSpanM] = useState<number>(6);
  const [quickLoadKNm, setQuickLoadKNm] = useState<number>(12);
  const [quickPointKN, setQuickPointKN] = useState<number>(36);
  const [quickPointRatio, setQuickPointRatio] = useState<number>(0.5);
  const [quickDemoIndex, setQuickDemoIndex] = useState<number>(0);
  const [spanInput, setSpanInput] = useState<string>(() => convertLength(6).toFixed(1));
  const [loadInput, setLoadInput] = useState<string>(() => convertDistLoad(12).toFixed(1));
  const [pointInput, setPointInput] = useState<string>(() => convertForce(36).toFixed(1));

  // Interactive SVG probe & canvas drag state
  const quickSvgRef = useRef<SVGSVGElement | null>(null);
  const [probeRatio, setProbeRatio] = useState<number | null>(null);
  const [activeCanvasDrag, setActiveCanvasDrag] = useState<'pointX' | 'udlY' | null>(null);
  const dragStartRef = useRef<{ clientY: number; startLoad: number } | null>(null);

  // Sync Quick Beam Calculator inputs when active unit system changes
  useEffect(() => {
    setSpanInput(convertLength(quickSpanM).toFixed(1));
    setLoadInput(convertDistLoad(quickLoadKNm).toFixed(1));
    setPointInput(convertForce(quickPointKN).toFixed(1));
  }, [unitSystem]);

  // Persisted calculation records
  const [records, setRecords] = useState<CalculationRecord[]>(() => DatabaseService.getCalculationRecords());

  useEffect(() => {
    setRecords(DatabaseService.getCalculationRecords());
  }, [activeView]);

  // Live hero structural force telemetry state (1.2s ease-out count-up + subtle live fluctuation)
  const [telemetry, setTelemetry] = useState<{ mu: number; vu: number; dc: number }>({
    mu: 0,
    vu: 0,
    dc: 0
  });

  useEffect(() => {
    const TARGET_MU = 142.5;
    const TARGET_VU = 86.4;
    const TARGET_DC = 0.64;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      setTelemetry({ mu: TARGET_MU, vu: TARGET_VU, dc: TARGET_DC });
      return;
    }

    const durationMs = 1200;
    let startTime: number | null = null;
    let rafId = 0;
    let pulseInterval: ReturnType<typeof setInterval> | undefined;
    let step = 0;

    const tick = (now: number) => {
      if (startTime === null) startTime = now;
      const elapsed = Math.max(0, now - startTime);
      const progress = Math.max(0, Math.min(elapsed / durationMs, 1));
      const eased = 1 - Math.pow(1 - progress, 3);

      setTelemetry({
        mu: TARGET_MU * eased,
        vu: TARGET_VU * eased,
        dc: TARGET_DC * eased
      });

      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setTelemetry({ mu: TARGET_MU, vu: TARGET_VU, dc: TARGET_DC });
        pulseInterval = setInterval(() => {
          step = (step + 1) % 4;
          const deltaMu = step === 1 ? 0.1 : step === 3 ? -0.1 : 0;
          const deltaVu = step === 1 ? -0.1 : step === 2 ? 0.1 : 0;
          const deltaDc = step === 2 ? 0.01 : step === 3 ? -0.01 : 0;
          setTelemetry({
            mu: Number((TARGET_MU + deltaMu).toFixed(1)),
            vu: Number((TARGET_VU + deltaVu).toFixed(1)),
            dc: Number((TARGET_DC + deltaDc).toFixed(2))
          });
        }, 2800);
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (pulseInterval) clearInterval(pulseInterval);
    };
  }, []);

  // Global search navigation target states
  const [structuralInitialType, setStructuralInitialType] = useState<'beam' | 'truss' | undefined>(undefined);
  const [beamInitialPreset, setBeamInitialPreset] = useState<string | undefined>(undefined);
  const [concreteInitialSubModule, setConcreteInitialSubModule] = useState<'analysis' | 'design' | 'shear' | undefined>(undefined);
  const [concreteInitialSectionType, setConcreteInitialSectionType] = useState<ConcreteSectionType | undefined>(undefined);

  const handleGlobalSearchNavigate = (
    view: 'dashboard' | 'structural' | 'concrete' | 'history' | 'docs' | 'admin',
    params?: any
  ) => {
    if (params?.structuralType) setStructuralInitialType(params.structuralType);
    if (params?.beamPreset) setBeamInitialPreset(params.beamPreset);
    if (params?.concreteSubModule) setConcreteInitialSubModule(params.concreteSubModule);
    if (params?.concreteSectionType) setConcreteInitialSectionType(params.concreteSectionType);
    setActiveView(view);
    setMobileMenuOpen(false);
  };

  const scrollToSection = (sectionId: string, focusInputId?: string) => {
    if (activeView !== 'dashboard') {
      setActiveView('dashboard');
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        if (focusInputId) document.getElementById(focusInputId)?.focus();
      }, 120);
      return;
    }
    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (focusInputId) {
      setTimeout(() => document.getElementById(focusInputId)?.focus(), 350);
    }
  };

  // Owner Mode Authentication State (Hidden from general visitors)
  const [isOwnerUnlocked, setIsOwnerUnlocked] = useState<boolean>(() => {
    return localStorage.getItem(STORAGE_OWNER_AUTH_KEY) === 'true';
  });
  const [showOwnerModal, setShowOwnerModal] = useState<boolean>(false);
  const [ownerPinInput, setOwnerPinInput] = useState<string>('');
  const [ownerPinError, setOwnerPinError] = useState<string | null>(null);

  const logoClickCountRef = useRef<number>(0);
  const logoClickTimerRef = useRef<any>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      const ownerParam = urlParams.get('owner') || urlParams.get('admin');
      if (ownerParam && (ownerParam.toLowerCase() === OWNER_SECRET_PIN.toLowerCase() || ownerParam === 'true')) {
        localStorage.setItem(STORAGE_OWNER_AUTH_KEY, 'true');
        setIsOwnerUnlocked(true);
        const adm = AuthService.switchToAdmin();
        setCurrentUser(adm);
        setActiveView('admin');
        const cleanUrl = window.location.pathname;
        window.history.replaceState({}, document.title, cleanUrl);
      }
    }
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey && e.shiftKey && (e.key === 'A' || e.key === 'a')) || (e.altKey && (e.key === 'a' || e.key === 'A'))) {
        e.preventDefault();
        setShowOwnerModal(prev => !prev);
        setOwnerPinError(null);
        setOwnerPinInput('');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleLogoClick = () => {
    setActiveView('dashboard');
    setMobileMenuOpen(false);
    logoClickCountRef.current += 1;
    if (logoClickTimerRef.current) clearTimeout(logoClickTimerRef.current);

    if (logoClickCountRef.current >= 3) {
      logoClickCountRef.current = 0;
      setShowOwnerModal(true);
      setOwnerPinError(null);
      setOwnerPinInput('');
    } else {
      logoClickTimerRef.current = setTimeout(() => {
        logoClickCountRef.current = 0;
      }, 1500);
    }
  };

  const handleVerifyOwnerPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (ownerPinInput.trim() === OWNER_SECRET_PIN || ownerPinInput.trim() === 'admin123') {
      localStorage.setItem(STORAGE_OWNER_AUTH_KEY, 'true');
      setIsOwnerUnlocked(true);
      setShowOwnerModal(false);
      setOwnerPinError(null);
      const adm = AuthService.switchToAdmin();
      setCurrentUser(adm);
      setActiveView('admin');
    } else {
      setOwnerPinError(tr('PIN salah! Akses khusus pemilik ditolak.', 'Invalid PIN! Owner-only access denied.'));
    }
  };

  const handleLockOwnerMode = () => {
    localStorage.removeItem(STORAGE_OWNER_AUTH_KEY);
    setIsOwnerUnlocked(false);
    const guest = AuthService.switchToUser();
    setCurrentUser(guest);
    setActiveView('dashboard');
  };

  const handleSpanInputChange = (val: string) => {
    setSpanInput(val);
    const parsed = parseFloat(val);
    if (!Number.isNaN(parsed) && parsed > 0) {
      const clampedSI = Math.min(Math.max(toSILength(parsed), 0.5), 100);
      setQuickSpanM(clampedSI);
    }
  };

  const handleLoadInputChange = (val: string) => {
    if (quickLoadMode === 'point') {
      setPointInput(val);
      const parsed = parseFloat(val);
      if (!Number.isNaN(parsed) && parsed >= 0) {
        const clampedSI = Math.min(toSIForce(parsed), 10000);
        setQuickPointKN(clampedSI);
      }
      return;
    }
    setLoadInput(val);
    const parsed = parseFloat(val);
    if (!Number.isNaN(parsed) && parsed >= 0) {
      const clampedSI = Math.min(toSIDistLoad(parsed), 5000);
      setQuickLoadKNm(clampedSI);
    }
  };

  const quickDemoPresets: Array<{
    title: string;
    loadMode: 'udl' | 'point' | 'cantilever';
    support: 'simple' | 'fixed';
    spanM: number;
    loadKNm: number;
    pointKN: number;
    pointRatio: number;
  }> = [
    { title: 'Balok Lantai UDL', loadMode: 'udl', support: 'simple', spanM: 6.0, loadKNm: 12.0, pointKN: 36.0, pointRatio: 0.5 },
    { title: 'Beban Titik Eksentris', loadMode: 'point', support: 'simple', spanM: 7.5, loadKNm: 12.0, pointKN: 48.0, pointRatio: 0.35 },
    { title: 'Balok Kantilever', loadMode: 'cantilever', support: 'fixed', spanM: 3.5, loadKNm: 10.0, pointKN: 30.0, pointRatio: 0.5 },
    { title: 'Balok Jepit Bentang Lebar', loadMode: 'udl', support: 'fixed', spanM: 8.0, loadKNm: 18.0, pointKN: 54.0, pointRatio: 0.5 },
    { title: 'Portal Jepit Beban Terpusat', loadMode: 'point', support: 'fixed', spanM: 6.5, loadKNm: 14.0, pointKN: 56.0, pointRatio: 0.65 }
  ];

  const handleCycleQuickDemo = () => {
    const nextIdx = (quickDemoIndex + 1) % quickDemoPresets.length;
    const preset = quickDemoPresets[nextIdx];
    setQuickDemoIndex(nextIdx);
    setQuickLoadMode(preset.loadMode);
    setHeroPreviewCase(preset.support);
    setQuickSpanM(preset.spanM);
    setQuickLoadKNm(preset.loadKNm);
    setQuickPointKN(preset.pointKN);
    setQuickPointRatio(preset.pointRatio);
    setSpanInput(convertLength(preset.spanM).toFixed(1));
    setLoadInput(convertDistLoad(preset.loadKNm).toFixed(1));
    setPointInput(convertForce(preset.pointKN).toFixed(1));
  };

  const handleResetQuickDemo = () => {
    setQuickDemoIndex(0);
    setQuickLoadMode('udl');
    setHeroPreviewCase('simple');
    setQuickSpanM(6);
    setQuickLoadKNm(12);
    setQuickPointKN(36);
    setQuickPointRatio(0.5);
    setSpanInput(convertLength(6).toFixed(1));
    setLoadInput(convertDistLoad(12).toFixed(1));
    setPointInput(convertForce(36).toFixed(1));
  };

  // Real-time analytical Quick Beam Calculator equations across UDL, Point Load, and Cantilever
  const refEI = 25000; // kN·m² (typical 300×550 mm RC beam)
  const quickCalc = (() => {
    const L = quickSpanM;
    const q = quickLoadKNm;
    const P = quickPointKN;
    const a = quickPointRatio * L;
    const b = L - a;

    if (quickLoadMode === 'cantilever') {
      const ra = q * L;
      const ma = -(q * L * L) / 2;
      const deflMm = ((q * Math.pow(L, 4)) / (8 * refEI)) * 1000;
      const allowMm = (L * 1000) / 180;
      return {
        ra,
        rb: 0,
        ma,
        mb: 0,
        vLeft: ra,
        vRight: 0,
        vMax: Math.abs(ra),
        mPos: 0,
        mNegA: Math.abs(ma),
        mNegB: 0,
        mExtremeSigned: ma,
        deflMaxMm: deflMm,
        allowDeflMm: allowMm,
        allowLabel: tr('Batas L/180', 'Limit L/180'),
        evalAt: (uRaw: number) => {
          const u = Math.max(0, Math.min(1, uRaw));
          const x = u * L;
          return {
            x,
            V: q * (L - x),
            M: -0.5 * q * Math.pow(L - x, 2),
            deflMm: ((q * x * x) / (24 * refEI)) * (6 * L * L - 4 * L * x + x * x) * 1000
          };
        }
      };
    }

    if (quickLoadMode === 'point') {
      if (heroPreviewCase === 'simple') {
        const ra = (P * b) / L;
        const rb = (P * a) / L;
        const mPos = (P * a * b) / L;
        const shortSeg = Math.min(a, b);
        const deflMm = ((P * shortSeg * Math.pow(L * L - shortSeg * shortSeg, 1.5)) / (9 * Math.sqrt(3) * refEI * L)) * 1000;
        const allowMm = (L * 1000) / 360;
        return {
          ra,
          rb,
          ma: 0,
          mb: 0,
          vLeft: ra,
          vRight: -rb,
          vMax: Math.max(ra, rb),
          mPos,
          mNegA: 0,
          mNegB: 0,
          mExtremeSigned: mPos,
          deflMaxMm: deflMm,
          allowDeflMm: allowMm,
          allowLabel: 'Batas L/360',
          evalAt: (uRaw: number) => {
            const u = Math.max(0, Math.min(1, uRaw));
            const x = u * L;
            const V = u <= quickPointRatio ? ra : -rb;
            const M = u <= quickPointRatio ? ra * x : rb * (L - x);
            const defl =
              u <= quickPointRatio
                ? ((P * b * x) / (6 * refEI * L)) * (L * L - b * b - x * x) * 1000
                : ((P * a * (L - x)) / (6 * refEI * L)) * (L * L - a * a - (L - x) * (L - x)) * 1000;
            return { x, V, M, deflMm: defl };
          }
        };
      }

      // Point load on Fixed-Fixed beam
      const L2 = L * L;
      const L3 = L2 * L;
      const ra = (P * b * b * (3 * a + b)) / L3;
      const rb = (P * a * a * (a + 3 * b)) / L3;
      const ma = -(P * a * b * b) / L2;
      const mb = -(P * a * a * b) / L2;
      const mNegA = Math.abs(ma);
      const mNegB = Math.abs(mb);
      const mPos = (2 * P * a * a * b * b) / L3;
      const maxNeg = Math.max(mNegA, mNegB);
      const mExtremeSigned = maxNeg >= mPos ? -maxNeg : mPos;
      const deflMm =
        a >= b
          ? ((2 * P * Math.pow(a, 3) * b * b) / (3 * refEI * Math.pow(3 * a + b, 2))) * 1000
          : ((2 * P * Math.pow(b, 3) * a * a) / (3 * refEI * Math.pow(3 * b + a, 2))) * 1000;
      const allowMm = (L * 1000) / 360;
      return {
        ra,
        rb,
        ma,
        mb,
        vLeft: ra,
        vRight: -rb,
        vMax: Math.max(ra, rb),
        mPos,
        mNegA,
        mNegB,
        mExtremeSigned,
        deflMaxMm: deflMm,
        allowDeflMm: allowMm,
        allowLabel: tr('Batas L/360', 'Limit L/360'),
        evalAt: (uRaw: number) => {
          const u = Math.max(0, Math.min(1, uRaw));
          const x = u * L;
          const V = u <= quickPointRatio ? ra : -rb;
          const M = u <= quickPointRatio ? ma + ra * x : ma + ra * x - P * (x - a);
          const defl =
            u <= quickPointRatio
              ? ((P * b * b * x * x) / (6 * refEI * L3)) * (3 * a * L - (3 * a + b) * x) * 1000
              : ((P * a * a * Math.pow(L - x, 2)) / (6 * refEI * L3)) * (3 * b * L - (a + 3 * b) * (L - x)) * 1000;
          return { x, V, M, deflMm: defl };
        }
      };
    }

    // Default: UDL on Simple or Fixed beam
    const ra = (q * L) / 2;
    const rb = ra;
    const isSimple = heroPreviewCase === 'simple';
    const mPos = isSimple ? (q * L * L) / 8 : (q * L * L) / 24;
    const mNeg = isSimple ? 0 : (q * L * L) / 12;
    const deflMm = isSimple
      ? ((5 * q * Math.pow(L, 4)) / (384 * refEI)) * 1000
      : ((q * Math.pow(L, 4)) / (384 * refEI)) * 1000;
    const allowMm = (L * 1000) / 360;
    return {
      ra,
      rb,
      ma: -mNeg,
      mb: -mNeg,
      vLeft: ra,
      vRight: -rb,
      vMax: Math.abs(ra),
      mPos,
      mNegA: mNeg,
      mNegB: mNeg,
      mExtremeSigned: isSimple ? mPos : -mNeg,
      deflMaxMm: deflMm,
      allowDeflMm: allowMm,
      allowLabel: 'Batas L/360',
      evalAt: (uRaw: number) => {
        const u = Math.max(0, Math.min(1, uRaw));
        const x = u * L;
        const V = q * (L / 2 - x);
        const M = isSimple
          ? ((q * x) / 2) * (L - x)
          : (q / 12) * (6 * L * x - 6 * x * x - L * L);
        const defl = isSimple
          ? ((q * x) / (24 * refEI)) * (L * L * L - 2 * L * x * x + x * x * x) * 1000
          : ((q * x * x) / (24 * refEI)) * Math.pow(L - x, 2) * 1000;
        return { x, V, M, deflMm: defl };
      }
    };
  })();

  const deflectionRatioPct = quickCalc.allowDeflMm > 0
    ? Math.round((quickCalc.deflMaxMm / quickCalc.allowDeflMm) * 100)
    : 0;

  const previewL = convertLength(quickSpanM).toFixed(1);
  const previewQ = convertDistLoad(quickLoadKNm).toFixed(1);
  const previewP = convertForce(quickPointKN).toFixed(1);
  const previewPointA = convertLength(quickPointRatio * quickSpanM).toFixed(2);
  const previewRa = convertForce(quickCalc.ra).toFixed(1);
  const previewRb = convertForce(quickCalc.rb).toFixed(1);
  const previewVmax = convertForce(quickCalc.vMax).toFixed(1);
  const previewMpos = convertMoment(quickCalc.mPos).toFixed(1);
  const previewMnegA = convertMoment(quickCalc.mNegA).toFixed(1);
  const previewMnegB = convertMoment(quickCalc.mNegB).toFixed(1);
  const previewMextremeAbs = convertMoment(Math.abs(quickCalc.mExtremeSigned)).toFixed(1);
  const previewMextremePrefix = quickCalc.mExtremeSigned < -1e-6 ? '-' : '+';
  const previewDeflection = convertDim(quickCalc.deflMaxMm).toFixed(2);
  const previewAllowDefl = convertDim(quickCalc.allowDeflMm).toFixed(2);

  // Underdamped spring animation targets for Quick Beam Calculator SFD + BMD
  const scaleMomentPx = (m: number) => {
    const ratio = m / 54; // ref L=6m, q=12 -> 54 kN·m
    if (ratio <= 0 || !Number.isFinite(ratio)) return 0;
    if (ratio <= 1) return Math.pow(ratio, 0.55);
    return 1 + 0.12 * (1 - Math.exp(-(ratio - 1) * 0.7));
  };

  const scaleShearPx = (v: number) => {
    const ratio = v / 36; // ref L=6m, q=12 -> 36 kN
    if (ratio <= 0 || !Number.isFinite(ratio)) return 0;
    if (ratio <= 1) return Math.pow(ratio, 0.55);
    return 1 + 0.14 * (1 - Math.exp(-(ratio - 1) * 0.7));
  };

  const mGov = Math.max(quickCalc.mPos, quickCalc.mNegA, quickCalc.mNegB, 0);
  const mFactor = scaleMomentPx(mGov);
  const vFactor = scaleShearPx(quickCalc.vMax);
  const vPeakPx = 21 * vFactor;

  const targetVLeft = quickCalc.vMax > 0 ? vPeakPx * (Math.abs(quickCalc.vLeft) / quickCalc.vMax) : 0;
  const targetVRight = quickCalc.vMax > 0 ? vPeakPx * (Math.abs(quickCalc.vRight) / quickCalc.vMax) : 0;

  let targetBmdSag = 0;
  let targetBmdHogA = 0;
  let targetBmdHogB = 0;
  let targetPeakX = 180;

  if (quickLoadMode === 'cantilever') {
    targetBmdSag = 0;
    targetBmdHogA = 22 * mFactor;
    targetBmdHogB = 0;
    targetPeakX = 34;
  } else if (quickLoadMode === 'point') {
    targetPeakX = 34 + quickPointRatio * 292;
    if (heroPreviewCase === 'simple') {
      targetBmdSag = 28 * mFactor;
    } else {
      const mMaxPx = 22 * mFactor;
      targetBmdSag = mGov > 0 ? mMaxPx * (quickCalc.mPos / mGov) : 0;
      targetBmdHogA = mGov > 0 ? mMaxPx * (quickCalc.mNegA / mGov) : 0;
      targetBmdHogB = mGov > 0 ? mMaxPx * (quickCalc.mNegB / mGov) : 0;
    }
  } else {
    targetPeakX = 180;
    targetBmdSag = (heroPreviewCase === 'simple' ? 28 : 12) * mFactor;
    targetBmdHogA = (heroPreviewCase === 'simple' ? 0 : 22) * mFactor;
    targetBmdHogB = targetBmdHogA;
  }

  interface SpringCanvasState {
    sag: number;
    hogA: number;
    hogB: number;
    peakX: number;
    vLeft: number;
    vRight: number;
  }

  const [springCanvas, setSpringCanvas] = useState<SpringCanvasState>({
    sag: targetBmdSag,
    hogA: targetBmdHogA,
    hogB: targetBmdHogB,
    peakX: targetPeakX,
    vLeft: targetVLeft,
    vRight: targetVRight
  });
  const springCanvasRef = useRef<SpringCanvasState & {
    vSag: number;
    vHogA: number;
    vHogB: number;
    vPeakX: number;
    vVLeft: number;
    vVRight: number;
  }>({
    sag: targetBmdSag,
    hogA: targetBmdHogA,
    hogB: targetBmdHogB,
    peakX: targetPeakX,
    vLeft: targetVLeft,
    vRight: targetVRight,
    vSag: 0,
    vHogA: 0,
    vHogB: 0,
    vPeakX: 0,
    vVLeft: 0,
    vVRight: 0
  });

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion || activeCanvasDrag !== null) {
      springCanvasRef.current = {
        sag: targetBmdSag,
        hogA: targetBmdHogA,
        hogB: targetBmdHogB,
        peakX: targetPeakX,
        vLeft: targetVLeft,
        vRight: targetVRight,
        vSag: 0,
        vHogA: 0,
        vHogB: 0,
        vPeakX: 0,
        vVLeft: 0,
        vVRight: 0
      };
      setSpringCanvas({
        sag: targetBmdSag,
        hogA: targetBmdHogA,
        hogB: targetBmdHogB,
        peakX: targetPeakX,
        vLeft: targetVLeft,
        vRight: targetVRight
      });
      return;
    }

    let rafId = 0;
    let lastTime: number | null = null;
    const stiffness = 240;
    const damping = 16;

    const tickSpring = (now: number) => {
      if (lastTime === null) lastTime = now;
      const dt = Math.min((now - lastTime) / 1000, 0.04);
      lastTime = now;

      const s = springCanvasRef.current;
      const stepAxis = (curr: number, vel: number, target: number, k = stiffness, c = damping) => {
        const acc = k * (target - curr) - c * vel;
        const nextVel = vel + acc * dt;
        const nextCurr = curr + nextVel * dt;
        return [nextCurr, nextVel] as const;
      };

      const [nextSag, nextVSag] = stepAxis(s.sag, s.vSag, targetBmdSag);
      const [nextHogA, nextVHogA] = stepAxis(s.hogA, s.vHogA, targetBmdHogA);
      const [nextHogB, nextVHogB] = stepAxis(s.hogB, s.vHogB, targetBmdHogB);
      const [nextPeakX, nextVPeakX] = stepAxis(s.peakX, s.vPeakX, targetPeakX, 300, 22);
      const [nextVLeft, nextVVLeft] = stepAxis(s.vLeft, s.vVLeft, targetVLeft);
      const [nextVRight, nextVVRight] = stepAxis(s.vRight, s.vVRight, targetVRight);

      s.sag = nextSag;
      s.vSag = nextVSag;
      s.hogA = nextHogA;
      s.vHogA = nextVHogA;
      s.hogB = nextHogB;
      s.vHogB = nextVHogB;
      s.peakX = nextPeakX;
      s.vPeakX = nextVPeakX;
      s.vLeft = nextVLeft;
      s.vVLeft = nextVVLeft;
      s.vRight = nextVRight;
      s.vVRight = nextVVRight;

      const settled =
        Math.abs(targetBmdSag - s.sag) < 0.03 &&
        Math.abs(s.vSag) < 0.05 &&
        Math.abs(targetBmdHogA - s.hogA) < 0.03 &&
        Math.abs(s.vHogA) < 0.05 &&
        Math.abs(targetBmdHogB - s.hogB) < 0.03 &&
        Math.abs(s.vHogB) < 0.05 &&
        Math.abs(targetPeakX - s.peakX) < 0.05 &&
        Math.abs(s.vPeakX) < 0.1 &&
        Math.abs(targetVLeft - s.vLeft) < 0.03 &&
        Math.abs(s.vVLeft) < 0.05 &&
        Math.abs(targetVRight - s.vRight) < 0.03 &&
        Math.abs(s.vVRight) < 0.05;

      if (settled) {
        s.sag = targetBmdSag;
        s.hogA = targetBmdHogA;
        s.hogB = targetBmdHogB;
        s.peakX = targetPeakX;
        s.vLeft = targetVLeft;
        s.vRight = targetVRight;
        s.vSag = 0;
        s.vHogA = 0;
        s.vHogB = 0;
        s.vPeakX = 0;
        s.vVLeft = 0;
        s.vVRight = 0;
        setSpringCanvas({
          sag: targetBmdSag,
          hogA: targetBmdHogA,
          hogB: targetBmdHogB,
          peakX: targetPeakX,
          vLeft: targetVLeft,
          vRight: targetVRight
        });
        return;
      }

      setSpringCanvas({
        sag: s.sag,
        hogA: s.hogA,
        hogB: s.hogB,
        peakX: s.peakX,
        vLeft: s.vLeft,
        vRight: s.vRight
      });
      rafId = requestAnimationFrame(tickSpring);
    };

    rafId = requestAnimationFrame(tickSpring);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [targetBmdSag, targetBmdHogA, targetBmdHogB, targetPeakX, targetVLeft, targetVRight, activeCanvasDrag]);

  const bmdAxisY = 184;
  const sfdAxisY = 114;
  const simplePeakY = bmdAxisY + springCanvas.sag;
  const simpleCtrlY = bmdAxisY + 2 * springCanvas.sag;
  const fixedHogAY = bmdAxisY - springCanvas.hogA;
  const fixedHogBY = bmdAxisY - springCanvas.hogB;
  const fixedSagY = bmdAxisY + springCanvas.sag;
  const fixedCtrlY = 2 * fixedSagY - 0.5 * (fixedHogAY + fixedHogBY);
  const sfdLeftY = sfdAxisY - springCanvas.vLeft;
  const sfdRightY = sfdAxisY + springCanvas.vRight;
  const pointLoadX = springCanvas.peakX;
  const udlVisualHeight = Math.max(9, Math.min(20, 9 + scaleShearPx(quickLoadKNm * 3) * 7));

  const getSvgCoords = (clientX: number, clientY: number) => {
    const svg = quickSvgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const svgX = ((clientX - rect.left) / rect.width) * 360;
    const svgY = ((clientY - rect.top) / rect.height) * 225;
    const u = Math.max(0, Math.min(1, (svgX - 34) / 292));
    return { svgX, svgY, u };
  };

  const handleQuickSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const coords = getSvgCoords(e.clientX, e.clientY);
    if (!coords) return;
    setProbeRatio(coords.u);
    if (quickLoadMode === 'point' && coords.svgY <= 72) {
      e.currentTarget.setPointerCapture(e.pointerId);
      setActiveCanvasDrag('pointX');
      const clampedU = Math.max(0.15, Math.min(0.85, coords.u));
      setQuickPointRatio(Number(clampedU.toFixed(2)));
    } else if (quickLoadMode !== 'point' && coords.svgY <= 52) {
      e.currentTarget.setPointerCapture(e.pointerId);
      setActiveCanvasDrag('udlY');
      dragStartRef.current = { clientY: e.clientY, startLoad: quickLoadKNm };
    }
  };

  const handleQuickSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const coords = getSvgCoords(e.clientX, e.clientY);
    if (!coords) return;
    setProbeRatio(coords.u);
    if (activeCanvasDrag === 'pointX') {
      const clampedU = Math.max(0.15, Math.min(0.85, coords.u));
      setQuickPointRatio(Number(clampedU.toFixed(2)));
    } else if (activeCanvasDrag === 'udlY' && dragStartRef.current) {
      const deltaY = dragStartRef.current.clientY - e.clientY;
      const nextQ = Math.max(2, Math.min(80, Math.round((dragStartRef.current.startLoad + deltaY * 0.25) * 2) / 2));
      setQuickLoadKNm(nextQ);
      setLoadInput(convertDistLoad(nextQ).toFixed(1));
    }
  };

  const handleQuickSvgPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (activeCanvasDrag) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {}
      setActiveCanvasDrag(null);
      dragStartRef.current = null;
    }
  };

  const probeData = probeRatio !== null ? quickCalc.evalAt(probeRatio) : null;
  const probeSvgX = probeRatio !== null ? 34 + probeRatio * 292 : 180;
  const probeSfdY = (() => {
    if (probeRatio === null) return sfdAxisY;
    if (quickLoadMode === 'cantilever') {
      return sfdAxisY - springCanvas.vLeft * (1 - probeRatio);
    }
    if (quickLoadMode === 'point') {
      const aU = (pointLoadX - 34) / 292;
      return probeRatio <= aU ? sfdLeftY : sfdRightY;
    }
    return sfdLeftY + probeRatio * (sfdRightY - sfdLeftY);
  })();
  const probeBmdY = (() => {
    if (probeRatio === null) return bmdAxisY;
    const u = probeRatio;
    if (quickLoadMode === 'cantilever') {
      return bmdAxisY - springCanvas.hogA * Math.pow(1 - u, 2);
    }
    if (quickLoadMode === 'point') {
      const aU = (pointLoadX - 34) / 292;
      if (u <= aU) {
        const t = aU > 0 ? u / aU : 0;
        return (1 - t) * (bmdAxisY - springCanvas.hogA) + t * (bmdAxisY + springCanvas.sag);
      }
      const t = aU < 1 ? (u - aU) / (1 - aU) : 1;
      return (1 - t) * (bmdAxisY + springCanvas.sag) + t * (bmdAxisY - springCanvas.hogB);
    }
    if (heroPreviewCase === 'simple') {
      return bmdAxisY + 4 * u * (1 - u) * springCanvas.sag;
    }
    return (1 - u) * (1 - u) * fixedHogAY + 2 * u * (1 - u) * fixedCtrlY + u * u * fixedHogBY;
  })();

  const navItems: Array<{
    key: 'dashboard' | 'structural' | 'concrete' | 'history' | 'docs';
    label: string;
    icon: React.ReactNode;
  }> = [
    { key: 'dashboard', label: tr('Beranda', 'Home'), icon: <LayoutGrid className="w-3.5 h-3.5" /> },
    { key: 'structural', label: tr('Analisis Struktur', 'Structural Analysis'), icon: <Compass className="w-3.5 h-3.5" /> },
    { key: 'concrete', label: tr('Beton Bertulang', 'Reinforced Concrete'), icon: <Columns className="w-3.5 h-3.5" /> },
    { key: 'history', label: tr('Riwayat', 'History'), icon: <History className="w-3.5 h-3.5" /> },
    { key: 'docs', label: tr('Dokumentasi', 'Documentation'), icon: <BookOpen className="w-3.5 h-3.5" /> }
  ];

  const cadBeamStroke = isDark ? '#E2E8F0' : '#0F172A';
  const cadAccentBlue = isDark ? '#38BDF8' : '#2563EB';
  const cadAxisStroke = isDark ? '#334155' : '#CBD5E1';
  const cadSfdLabel = isDark ? '#38BDF8' : '#0284C7';
  const cadMomentFill = isDark ? 'rgba(56, 189, 248, 0.14)' : 'rgba(15, 23, 42, 0.08)';

  return (
    <div className="min-h-screen bg-[var(--sl-canvas)] text-[var(--sl-ink)] font-sans selection:bg-[#2563EB] selection:text-white flex flex-col transition-colors duration-300">
      {/* Translucent Glassmorphism Top Navigation Bar */}
      <header
        className={`sticky top-0 z-40 backdrop-blur-md border-b shadow-[0_4px_24px_rgba(31,38,135,0.04)] dark:shadow-[0_4px_24px_rgba(0,0,0,0.45)] transition-colors duration-300 ${
          activeView === 'dashboard'
            ? 'bg-white/45 border-white/50 dark:bg-[#060B19]/65 dark:border-white/10'
            : 'bg-white/75 border-white/70 dark:bg-[#060B19]/85 dark:border-white/10'
        }`}
      >
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 xl:px-8 h-16 flex items-center justify-between gap-3 xl:gap-5">
          {/* Left: Brand Lockup + Navigation Links */}
          <div className="flex items-center gap-4 xl:gap-6 shrink-0">
            <div
              onClick={handleLogoClick}
              className="flex items-center gap-2.5 cursor-pointer group select-none shrink-0"
              title={tr('StructuraLab — Workspace Rekayasa Struktur', 'StructuraLab — Structural Engineering Workspace')}
            >
              <div className="w-8 h-8 rounded-[10px] bg-[#1E1E1E] text-white group-hover:bg-[#2563EB] dark:bg-white dark:text-slate-950 dark:group-hover:bg-[#38BDF8] dark:group-hover:text-slate-950 flex items-center justify-center transition-colors duration-300 shadow-xs">
                <Layers className="w-4 h-4" strokeWidth={2.1} />
              </div>
              <span className="font-bold text-[16px] tracking-tight text-[var(--sl-ink)] dark:text-white whitespace-nowrap transition-colors duration-300">
                StructuraLab
              </span>
            </div>

            {/* Clean Typography Navigation Links with Active Indicator Dot */}
            <nav className="hidden lg:flex items-center gap-4" aria-label={tr('Navigasi Utama', 'Main Navigation')}>
              {navItems.map(item => {
                const isActive = activeView === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setActiveView(item.key)}
                    className={`relative py-1.5 text-[13px] xl:text-sm transition-colors duration-300 cursor-pointer whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'font-semibold text-[var(--sl-ink)] dark:text-slate-200'
                        : 'font-medium text-[var(--sl-ink-secondary)] hover:text-[var(--sl-ink)] dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    <span>{item.label}</span>
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute left-1/2 -translate-x-1/2 -bottom-0.5 w-1.5 h-1.5 rounded-full bg-[var(--sl-ink)] dark:bg-[#38BDF8]"
                      />
                    )}
                  </button>
                );
              })}

              {isOwnerUnlocked && (
                <button
                  type="button"
                  onClick={() => {
                    const adm = AuthService.switchToAdmin();
                    setCurrentUser(adm);
                    setActiveView('admin');
                  }}
                  className={`relative py-1.5 text-[13px] xl:text-sm transition-colors duration-300 cursor-pointer whitespace-nowrap shrink-0 ${
                    activeView === 'admin'
                      ? 'font-semibold text-[#2563EB] dark:text-[#38BDF8]'
                      : 'font-medium text-[var(--sl-ink-secondary)] hover:text-[#2563EB] dark:text-slate-400 dark:hover:text-[#38BDF8]'
                  }`}
                >
                  <span>Monitoring</span>
                  {activeView === 'admin' && (
                    <span
                      aria-hidden="true"
                      className="absolute left-1/2 -translate-x-1/2 -bottom-0.5 w-1.5 h-1.5 rounded-full bg-[#2563EB] dark:bg-[#38BDF8]"
                    />
                  )}
                </button>
              )}
            </nav>
          </div>

          {/* Right: Search, Language Toggle, Unit Toggle, Theme Toggle, Primary Pill CTA & Mobile Trigger */}
          <div className="flex items-center gap-1.5 sm:gap-2 xl:gap-2.5 shrink-0">
            <GlobalSearchBar variant="bar" onNavigate={handleGlobalSearchNavigate} />

            <LanguageToggle compact={true} />

            <div className="hidden xl:block">
              <UnitToggle compact={false} />
            </div>
            <div className="xl:hidden">
              <UnitToggle compact={true} />
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? tr('Aktifkan Mode Terang', 'Enable Light Mode') : tr('Aktifkan Mode Gelap', 'Enable Dark Mode')}
              title={isDark ? tr('Beralih ke Light Mode', 'Switch to Light Mode') : tr('Beralih ke Dark Mode', 'Switch to Dark Mode')}
              aria-pressed={isDark}
              className="w-8 h-8 rounded-full bg-white/65 hover:bg-white/90 dark:bg-white/10 dark:hover:bg-white/15 backdrop-blur-md border border-white/75 dark:border-white/15 flex items-center justify-center text-[#334155] hover:text-[#0F172A] dark:text-amber-300 dark:hover:text-amber-200 shadow-[0_4px_16px_rgba(31,38,135,0.04)] dark:shadow-none transition-all duration-300 cursor-pointer shrink-0"
            >
              {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            {isOwnerUnlocked && (
              <button
                type="button"
                onClick={handleLockOwnerMode}
                title={tr('Kunci Akses Pemilik', 'Lock Owner Access')}
                className="w-8 h-8 rounded-full bg-white/70 dark:bg-white/10 backdrop-blur-md border border-white/75 dark:border-white/15 hover:border-[#2563EB]/40 dark:hover:border-[#38BDF8]/40 flex items-center justify-center text-[#475569] hover:text-[#0F172A] dark:text-slate-300 dark:hover:text-white transition-all duration-300 cursor-pointer shrink-0"
              >
                <Lock className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={() => handleGlobalSearchNavigate('structural', { structuralType: 'beam' })}
              className="hidden md:inline-flex items-center gap-1.5 px-3 xl:px-4 py-2 rounded-full bg-[#1E1E1E] hover:bg-[#0F172A] text-white dark:bg-white dark:text-slate-950 dark:hover:bg-slate-100 text-xs font-semibold transition-all duration-300 hover:scale-[1.02] active:scale-[0.98] shadow-[0_6px_18px_rgba(15,23,42,0.16)] dark:shadow-[0_6px_18px_rgba(255,255,255,0.12)] cursor-pointer whitespace-nowrap shrink-0"
            >
              <span className="hidden xl:inline">{tr('Jelajahi', 'Explore')}&nbsp;</span><span>Workspace</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen(prev => !prev)}
              aria-label={tr('Menu navigasi', 'Navigation menu')}
              className="lg:hidden w-9 h-9 rounded-full bg-white/75 dark:bg-white/10 backdrop-blur-md border border-white/80 dark:border-white/15 flex items-center justify-center text-[var(--sl-ink)] dark:text-white cursor-pointer shrink-0 transition-colors duration-300"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Glass Dropdown Nav */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-white/60 dark:border-white/10 bg-white/88 dark:bg-[#0B1222]/95 backdrop-blur-xl px-4 py-3 space-y-1.5 transition-colors duration-300">
            {navItems.map(item => {
              const isActive = activeView === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setActiveView(item.key);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-medium cursor-pointer transition-colors ${
                    isActive
                      ? 'bg-[#0F172A] text-white dark:bg-white dark:text-slate-950 font-semibold'
                      : 'text-[#334155] hover:bg-white/80 hover:text-[#0F172A] dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white'
                  }`}
                >
                  <span>{item.icon}</span>
                  <span>{item.label}</span>
                </button>
              );
            })}
            {isOwnerUnlocked && (
              <button
                type="button"
                onClick={() => {
                  const adm = AuthService.switchToAdmin();
                  setCurrentUser(adm);
                  setActiveView('admin');
                  setMobileMenuOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-[#2563EB] dark:text-[#38BDF8] hover:bg-white/80 dark:hover:bg-white/10 cursor-pointer"
              >
                <Activity className="w-3.5 h-3.5" />
                <span>{tr('Monitoring Pemilik', 'Owner Monitoring')}</span>
              </button>
            )}
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col">
        {activeView === 'dashboard' && (
          <>
            {/* HERO SECTION: Full-Viewport 100vh Architectural Skyscraper & Frosted Glassmorphism */}
            <section
              id="hero-section"
              aria-label="Beranda Utama StructuraLab"
              className="relative -mt-16 pt-16 min-h-screen flex flex-col justify-between overflow-hidden border-b border-white/70 dark:border-white/10 transition-colors duration-300"
            >
              <ArchitecturalHeroArtwork />

              <div className="relative z-10 flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-8 pt-6 pb-5 sm:pt-8 sm:pb-7 flex flex-col justify-between gap-6">
                <div className="flex-1 flex items-center">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-6 items-center w-full">
                    {/* Left Hero Typography & Actions */}
                    <div className="lg:col-span-6 space-y-5 sm:space-y-6">
                      <h1 className="animate-sl-enter text-[clamp(2.35rem,4.3vw,4.05rem)] font-extrabold leading-[1.02] tracking-tight text-[var(--sl-ink)] dark:text-white transition-colors duration-300">
                        <span className="block">STRUCTURAL.</span>
                        <span className="block">REIMAGINED.</span>
                        <span className="block bg-gradient-to-r from-[#2563EB] to-[#0EA5E9] dark:from-[#38BDF8] dark:via-[#3B82F6] dark:to-[#60A5FA] bg-clip-text text-transparent">
                          FUTURE.
                        </span>
                      </h1>

                      <div className="animate-sl-enter animate-sl-enter-d2 flex flex-wrap items-center gap-4 pt-1">
                        <button
                          type="button"
                          onClick={() => handleGlobalSearchNavigate('structural', { structuralType: 'beam' })}
                          className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-[#1E1E1E] hover:bg-[#0F172A] text-white dark:bg-white dark:text-slate-950 dark:hover:bg-slate-100 text-sm font-semibold transition-all duration-300 hover:-translate-y-0.5 hover:scale-[1.02] active:scale-[0.98] shadow-[0_12px_28px_rgba(15,23,42,0.2)] dark:shadow-[0_12px_28px_rgba(0,0,0,0.45)] cursor-pointer whitespace-nowrap"
                        >
                          <span>{tr('Mulai Analisis', 'Start Analysis')}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => scrollToSection('quick-calculator-section', 'quick-span-input')}
                          className="inline-flex items-center gap-2.5 pl-1.5 pr-4 py-1.5 rounded-full bg-white/70 hover:bg-white/90 dark:bg-white/10 dark:hover:bg-white/15 backdrop-blur-md border border-white/85 dark:border-white/15 shadow-[0_6px_18px_rgba(31,38,135,0.08)] dark:shadow-[0_8px_24px_rgba(0,0,0,0.4)] text-sm font-semibold text-[var(--sl-ink)] hover:text-[#2563EB] dark:text-white dark:hover:text-[#38BDF8] transition-all duration-300 hover:-translate-y-0.5 group cursor-pointer whitespace-nowrap"
                        >
                          <span className="w-8 h-8 rounded-full bg-white border border-slate-200/80 dark:bg-white/15 dark:border-white/20 flex items-center justify-center text-[var(--sl-ink)] dark:text-white group-hover:text-[#2563EB] dark:group-hover:text-[#38BDF8] group-hover:scale-105 transition-all duration-300">
                            <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                          </span>
                          <span>{tr('Kalkulator Cepat', 'Quick Calculator')}</span>
                        </button>
                      </div>
                    </div>

                    {/* Right Floating Glassmorphism Overlays */}
                    <div className="lg:col-span-6 relative min-h-[290px] sm:min-h-[330px] flex flex-col justify-between gap-4">
                      {/* Top Row: Mid-Left Callout & Top-Right Live Inspection BMD */}
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
                        {/* Floating Card 1: Integrity. Simplified. */}
                        <div className="animate-sl-enter animate-sl-enter-d2 sm:col-span-5 sm:mt-14">
                          <button
                            type="button"
                            onClick={() => handleGlobalSearchNavigate('structural', { structuralType: 'truss' })}
                            className="w-full text-left rounded-[18px] backdrop-blur-md bg-white/65 hover:bg-white/85 border border-white/75 p-4 shadow-[0_8px_32px_rgba(31,38,135,0.09)] dark:bg-slate-900/55 dark:hover:bg-slate-900/75 dark:backdrop-blur-xl dark:border-white/10 dark:border-t-white/15 dark:shadow-[0_8px_32px_rgba(0,0,0,0.5)] transition-all duration-300 hover:-translate-y-0.5 animate-sl-float cursor-pointer"
                          >
                            <div className="text-xs font-bold text-[var(--sl-ink)] dark:text-white tracking-tight transition-colors duration-300">
                              {tr('Integritas. Disederhanakan.', 'Integrity. Simplified.')}
                            </div>
                            <p className="text-[11px] text-[var(--sl-ink-secondary)] dark:text-slate-300 mt-1 leading-relaxed transition-colors duration-300">
                              {tr(
                                'Prediksi, analisis, dan inspeksi model balok serta rangka batang 2D secara real-time.',
                                'Predict, analyze, and inspect 2D beam and truss models in real time.'
                              )}
                            </p>
                          </button>
                        </div>

                        {/* Floating Card 2: Live Structural Inspection with Animated Beam & BMD */}
                        <div className="animate-sl-enter animate-sl-enter-d3 sm:col-span-7">
                          <button
                            type="button"
                            onClick={() => scrollToSection('quick-calculator-section', 'quick-span-input')}
                            className="w-full text-left rounded-[20px] backdrop-blur-md bg-white/68 hover:bg-white/88 border border-white/80 p-4 shadow-[0_8px_32px_rgba(31,38,135,0.1)] dark:bg-slate-900/55 dark:hover:bg-slate-900/75 dark:backdrop-blur-xl dark:border-white/10 dark:border-t-white/15 dark:shadow-[0_8px_32px_rgba(0,0,0,0.5)] transition-all duration-300 hover:-translate-y-0.5 animate-sl-float-delayed cursor-pointer overflow-hidden"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5">
                                <span className="w-8 h-8 rounded-[10px] bg-white/90 border border-white text-[#2563EB] dark:bg-white/10 dark:border-white/15 dark:text-[#38BDF8] flex items-center justify-center shadow-xs shrink-0 transition-colors duration-300">
                                  <svg
                                    viewBox="0 0 20 20"
                                    fill="none"
                                    className="w-4 h-4"
                                    aria-hidden="true"
                                  >
                                    <line
                                      x1="2.5"
                                      y1="6.5"
                                      x2="17.5"
                                      y2="6.5"
                                      stroke="currentColor"
                                      strokeWidth="1.75"
                                      strokeLinecap="round"
                                    />
                                    <path
                                      d="M2.5 6.5 L1.5 9 H3.5 Z"
                                      fill="currentColor"
                                    />
                                    <circle cx="17.5" cy="8" r="1.15" fill="currentColor" />
                                    <path
                                      d="M3 6.5 Q 10 17.5 17 6.5"
                                      stroke="currentColor"
                                      strokeWidth="1.75"
                                      strokeLinecap="round"
                                      fill="currentColor"
                                      fillOpacity="0.14"
                                    />
                                    <circle cx="10" cy="12" r="1.4" fill="currentColor" />
                                  </svg>
                                </span>
                                <div>
                                  <div className="text-xs font-bold text-[var(--sl-ink)] dark:text-white leading-tight transition-colors duration-300">
                                    Live Structural Inspection
                                  </div>
                                  <div className="text-[10px] font-mono text-[var(--sl-ink-muted)] dark:text-slate-400 mt-0.5 tabular-nums transition-colors duration-300">
                                    L={previewL}{symbols.length} • M={previewMextremePrefix}{previewMextremeAbs} {symbols.moment}
                                  </div>
                                </div>
                              </div>
                            </div>

                            {/* Animated Beam Deflection & Bending Moment Diagram (BMD) */}
                            <div className="mt-2.5 w-full relative">
                              <svg
                                viewBox="0 0 280 68"
                                className="w-full h-[64px] overflow-visible"
                                role="img"
                                aria-label="Diagram Momen Lentur dan Lendutan Balok Sederhana"
                              >
                                <defs>
                                  <linearGradient id="bmdStrokeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                                    <stop offset="0%" stopColor={isDark ? '#38BDF8' : '#2563EB'} />
                                    <stop offset="50%" stopColor="#0EA5E9" />
                                    <stop offset="100%" stopColor="#2563EB" />
                                  </linearGradient>
                                  <linearGradient id="bmdGradient" x1="0%" y1="0%" x2="0%" y2="100%">
                                    <stop
                                      offset="0%"
                                      stopColor={isDark ? '#38BDF8' : '#2563EB'}
                                      stopOpacity={isDark ? 0.28 : 0.18}
                                    />
                                    <stop
                                      offset="100%"
                                      stopColor={isDark ? '#2563EB' : '#0EA5E9'}
                                      stopOpacity={isDark ? 0.05 : 0.06}
                                    />
                                  </linearGradient>
                                  <filter id="bmdPeakGlow" x="-60%" y="-60%" width="220%" height="220%">
                                    <feGaussianBlur stdDeviation={isDark ? '3.2' : '2.5'} result="blur" />
                                    <feMerge>
                                      <feMergeNode in="blur" />
                                      <feMergeNode in="SourceGraphic" />
                                    </feMerge>
                                  </filter>
                                </defs>

                                {/* Subtle Downward Distributed-Load Arrows */}
                                <g className="animate-sl-udl dark:stroke-slate-400" stroke="#94A3B8" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" fill="none">
                                  <line x1="24" y1="7" x2="256" y2="7" strokeOpacity="0.6" />
                                  {[24, 53, 82, 111, 140, 169, 198, 227, 256].map((ax) => (
                                    <g key={ax}>
                                      <line x1={ax} y1="7" x2={ax} y2="19" />
                                      <path d={`M ${ax - 2.2} 16.5 L ${ax} 19.5 L ${ax + 2.2} 16.5`} />
                                    </g>
                                  ))}
                                </g>

                                {/* Translucent Parabolic BMD Area Fill */}
                                <path
                                  d="M 16 24 Q 140 68 264 24 Z"
                                  fill="url(#bmdGradient)"
                                >
                                  <animate
                                    attributeName="d"
                                    values="M 16 24 Q 140 44 264 24 Z; M 16 24 Q 140 68 264 24 Z; M 16 24 Q 140 44 264 24 Z"
                                    dur="3.5s"
                                    keyTimes="0;0.5;1"
                                    calcMode="spline"
                                    keySplines="0.42 0 0.58 1;0.42 0 0.58 1"
                                    repeatCount="indefinite"
                                  />
                                </path>

                                {/* Animated Parabolic Moment / Deflection Curve */}
                                <path
                                  d="M 16 24 Q 140 68 264 24"
                                  fill="none"
                                  stroke="url(#bmdStrokeGrad)"
                                  strokeWidth="2.5"
                                  strokeLinecap="round"
                                >
                                  <animate
                                    attributeName="d"
                                    values="M 16 24 Q 140 44 264 24; M 16 24 Q 140 68 264 24; M 16 24 Q 140 44 264 24"
                                    dur="3.5s"
                                    keyTimes="0;0.5;1"
                                    calcMode="spline"
                                    keySplines="0.42 0 0.58 1;0.42 0 0.58 1"
                                    repeatCount="indefinite"
                                  />
                                </path>

                                {/* Top Baseline Beam & Architectural Pin / Roller Supports */}
                                <line
                                  x1="16"
                                  y1="24"
                                  x2="264"
                                  y2="24"
                                  stroke="#334155"
                                  className="dark:stroke-slate-300 transition-colors duration-300"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                />
                                {/* Left Pin Support (Triangle + Ground) */}
                                <g className="sl-support-hover text-[#334155] hover:text-[#2563EB] dark:text-slate-300 dark:hover:text-[#38BDF8]" stroke="currentColor" strokeWidth="1.35" strokeLinejoin="round" strokeLinecap="round" fill="none">
                                  <title>Tumpuan Sendi (Pin)</title>
                                  <circle cx="16" cy="29" r="10" fill="transparent" stroke="none" />
                                  <polygon points="16,25 11.5,32 20.5,32" fill="#F8FAFC" className="dark:fill-slate-900" />
                                  <line x1="9.5" y1="33.5" x2="22.5" y2="33.5" />
                                </g>
                                {/* Right Roller Support (Circle + Ground) */}
                                <g className="sl-support-hover text-[#334155] hover:text-[#2563EB] dark:text-slate-300 dark:hover:text-[#38BDF8]" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" fill="none">
                                  <title>Tumpuan Rol (Roller)</title>
                                  <circle cx="264" cy="29" r="10" fill="transparent" stroke="none" />
                                  <circle cx="264" cy="28.5" r="3" fill="#F8FAFC" className="dark:fill-slate-900" />
                                  <line x1="257.5" y1="33.5" x2="270.5" y2="33.5" />
                                </g>

                                {/* Mid-Span Glowing Peak Moment Node (Exact Bezier Vertex y = 12 + 0.5*cy) */}
                                <circle
                                  cx="140"
                                  cy="46"
                                  r="7"
                                  fill={isDark ? '#38BDF8' : '#0EA5E9'}
                                  className="animate-sl-bmd-halo pointer-events-none"
                                >
                                  <animate
                                    attributeName="cy"
                                    values="34;46;34"
                                    dur="3.5s"
                                    keyTimes="0;0.5;1"
                                    calcMode="spline"
                                    keySplines="0.42 0 0.58 1;0.42 0 0.58 1"
                                    repeatCount="indefinite"
                                  />
                                </circle>
                                <circle
                                  cx="140"
                                  cy="46"
                                  r="3.8"
                                  fill={isDark ? '#38BDF8' : '#2563EB'}
                                  stroke="#FFFFFF"
                                  strokeWidth="1.4"
                                  filter="url(#bmdPeakGlow)"
                                  className="sl-peak-node-hover hover:fill-[#0EA5E9] dark:hover:fill-amber-400"
                                >
                                  <title>Momen Puncak Maksimum (M_max)</title>
                                  <animate
                                    attributeName="cy"
                                    values="34;46;34"
                                    dur="3.5s"
                                    keyTimes="0;0.5;1"
                                    calcMode="spline"
                                    keySplines="0.42 0 0.58 1;0.42 0 0.58 1"
                                    repeatCount="indefinite"
                                  />
                                </circle>

                                {/* Monospace End & Mid-Span Moment Labels */}
                                <text
                                  x="16"
                                  y="45"
                                  textAnchor="middle"
                                  fill="#64748B"
                                  fontSize="9"
                                  className="font-mono dark:fill-slate-400"
                                >
                                  0
                                </text>
                                <text
                                  x="264"
                                  y="45"
                                  textAnchor="middle"
                                  fill="#64748B"
                                  fontSize="9"
                                  className="font-mono dark:fill-slate-400"
                                >
                                  0
                                </text>
                                <text
                                  x="140"
                                  y="61"
                                  textAnchor="middle"
                                  fill="#64748B"
                                  fontSize="9"
                                  fontWeight="600"
                                  className="font-mono dark:fill-slate-300"
                                >
                                  +54.0
                                  <animate
                                    attributeName="y"
                                    values="49;61;49"
                                    dur="3.5s"
                                    keyTimes="0;0.5;1"
                                    calcMode="spline"
                                    keySplines="0.42 0 0.58 1;0.42 0 0.58 1"
                                    repeatCount="indefinite"
                                  />
                                </text>
                              </svg>
                            </div>
                          </button>
                        </div>
                      </div>

                      {/* Bottom-Right Floating Live Structural Force Telemetry Cards */}
                      <div className="animate-sl-enter animate-sl-enter-d4">
                        <div className="grid grid-cols-3 gap-2.5 sm:gap-3 animate-sl-float-slow">
                          {/* Card 1: Max Bending Moment (Mu) */}
                          <button
                            type="button"
                            onClick={() => scrollToSection('quick-calculator-section', 'quick-span-input')}
                            className="text-left rounded-[16px] backdrop-blur-md bg-white/60 hover:bg-white/80 border border-white/70 p-3 sm:p-3.5 shadow-[0_8px_32px_rgba(31,38,135,0.08)] dark:bg-slate-900/55 dark:hover:bg-slate-900/75 dark:backdrop-blur-xl dark:border-white/10 dark:border-t-white/15 dark:shadow-[0_8px_32px_rgba(0,0,0,0.5)] transition-all duration-300 hover:-translate-y-0.5 cursor-pointer flex flex-col justify-between"
                          >
                            <div className="flex items-start justify-between gap-1.5">
                              <div className="text-[17px] sm:text-[22px] font-bold text-[#0F172A] dark:text-white tabular-nums leading-none whitespace-nowrap transition-colors duration-300">
                                {telemetry.mu.toFixed(1)}
                                <span className="text-[10px] sm:text-xs font-semibold text-[#475569] dark:text-slate-400 ml-1">
                                  kNm
                                </span>
                              </div>
                              <svg
                                viewBox="0 0 20 20"
                                fill="none"
                                aria-hidden="true"
                                className="w-4 h-4 text-[#2563EB]/80 dark:text-[#38BDF8] shrink-0 mt-0.5 transition-colors duration-300"
                              >
                                <path
                                  d="M3 7.5C6.5 14 13.5 14 17 7.5"
                                  stroke="currentColor"
                                  strokeWidth="1.75"
                                  strokeLinecap="round"
                                />
                                <path
                                  d="M4.5 5.5L3 7.5L5.2 8.7"
                                  stroke="currentColor"
                                  strokeWidth="1.5"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                                <path
                                  d="M15.5 5.5L17 7.5L14.8 8.7"
                                  stroke="currentColor"
                                  strokeWidth="1.5"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              </svg>
                            </div>
                            <div className="text-[11px] font-medium text-[#475569] dark:text-slate-400 mt-2 leading-tight transition-colors duration-300">
                              {tr('Momen Lentur Maks. (Mu)', 'Max Bending Moment (Mu)')}
                            </div>
                          </button>

                          {/* Card 2: Critical Shear Force (Vu) */}
                          <button
                            type="button"
                            onClick={() => handleGlobalSearchNavigate('structural', { structuralType: 'beam' })}
                            className="text-left rounded-[16px] backdrop-blur-md bg-white/60 hover:bg-white/80 border border-white/70 p-3 sm:p-3.5 shadow-[0_8px_32px_rgba(31,38,135,0.08)] dark:bg-slate-900/55 dark:hover:bg-slate-900/75 dark:backdrop-blur-xl dark:border-white/10 dark:border-t-white/15 dark:shadow-[0_8px_32px_rgba(0,0,0,0.5)] transition-all duration-300 hover:-translate-y-0.5 cursor-pointer flex flex-col justify-between"
                          >
                            <div className="flex items-start justify-between gap-1.5">
                              <div className="text-[17px] sm:text-[22px] font-bold text-[#0F172A] dark:text-white tabular-nums leading-none whitespace-nowrap transition-colors duration-300">
                                {telemetry.vu.toFixed(1)}
                                <span className="text-[10px] sm:text-xs font-semibold text-[#475569] dark:text-slate-400 ml-1">
                                  kN
                                </span>
                              </div>
                              <svg
                                viewBox="0 0 20 20"
                                fill="none"
                                aria-hidden="true"
                                className="w-4 h-4 text-[#0EA5E9]/85 dark:text-[#38BDF8] shrink-0 mt-0.5 transition-colors duration-300"
                              >
                                <path
                                  d="M6.5 15.5V4.5M6.5 4.5L4.2 6.8"
                                  stroke="currentColor"
                                  strokeWidth="1.75"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                                <path
                                  d="M13.5 4.5V15.5M13.5 15.5L15.8 13.2"
                                  stroke="currentColor"
                                  strokeWidth="1.75"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                                <line
                                  x1="10"
                                  y1="4"
                                  x2="10"
                                  y2="16"
                                  stroke="currentColor"
                                  strokeWidth="1.2"
                                  strokeDasharray="2 2"
                                  strokeOpacity="0.55"
                                />
                              </svg>
                            </div>
                            <div className="text-[11px] font-medium text-[#475569] dark:text-slate-400 mt-2 leading-tight transition-colors duration-300">
                              {tr('Gaya Geser Kritis (Vu)', 'Critical Shear Force (Vu)')}
                            </div>
                          </button>

                          {/* Card 3: Capacity Ratio (D/C) */}
                          <button
                            type="button"
                            onClick={() =>
                              handleGlobalSearchNavigate('concrete', {
                                concreteSubModule: 'analysis',
                                concreteSectionType: 'rectangular_single'
                              })
                            }
                            className="text-left rounded-[16px] backdrop-blur-md bg-white/60 hover:bg-white/80 border border-white/70 p-3 sm:p-3.5 shadow-[0_8px_32px_rgba(31,38,135,0.08)] dark:bg-slate-900/55 dark:hover:bg-slate-900/75 dark:backdrop-blur-xl dark:border-white/10 dark:border-t-white/15 dark:shadow-[0_8px_32px_rgba(0,0,0,0.5)] transition-all duration-300 hover:-translate-y-0.5 cursor-pointer flex flex-col justify-between"
                          >
                            <div className="flex items-center justify-between gap-1.5 flex-wrap">
                              <div className="text-[17px] sm:text-[22px] font-bold text-[#0F172A] dark:text-white tabular-nums leading-none transition-colors duration-300">
                                {telemetry.dc.toFixed(2)}
                              </div>
                              <span className="inline-flex items-center gap-1 bg-emerald-500/15 text-emerald-700 border border-emerald-500/30 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-400/30 rounded-full px-2 py-0.5 text-[11px] font-semibold leading-none shrink-0 transition-colors duration-300">
                                <span
                                  aria-hidden="true"
                                  className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-pulse"
                                />
                                OK
                              </span>
                            </div>
                            <div className="text-[11px] font-medium text-[#475569] dark:text-slate-400 mt-2 leading-tight transition-colors duration-300">
                              {tr('Rasio Kapasitas (D/C)', 'Capacity Ratio (D/C)')}
                            </div>
                          </button>
                        </div>
                      </div>

                      {/* Right Edge Vertical Step Index (01 - 02 - 03) */}
                      <div
                        aria-label="Navigasi bagian halaman"
                        className="hidden xl:flex flex-col items-center gap-2 absolute -right-5 top-1/2 -translate-y-1/2 text-[11px] font-mono"
                      >
                        <button
                          type="button"
                          onClick={() => scrollToSection('hero-section')}
                          className="font-bold text-[var(--sl-ink)] dark:text-white cursor-pointer hover:text-[#2563EB] dark:hover:text-[#38BDF8] transition-colors"
                        >
                          01
                        </button>
                        <span className="w-px h-8 bg-[#0F172A]/25 dark:bg-white/25 transition-colors duration-300" />
                        <button
                          type="button"
                          onClick={() => scrollToSection('quick-calculator-section')}
                          className="text-[var(--sl-ink-muted)] dark:text-slate-400 cursor-pointer hover:text-[#2563EB] dark:hover:text-[#38BDF8] transition-colors"
                        >
                          02
                        </button>
                        <button
                          type="button"
                          onClick={() => scrollToSection('templates-section')}
                          className="text-[var(--sl-ink-muted)] dark:text-slate-400 cursor-pointer hover:text-[#2563EB] dark:hover:text-[#38BDF8] transition-colors"
                        >
                          03
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* BOTTOM FEATURE TRAY: Anchored Frosted-Glass Feature Dock */}
                <div className="animate-sl-enter animate-sl-enter-d4 bg-white/60 backdrop-blur-lg border border-white/50 rounded-[24px] shadow-[0_8px_32px_rgba(31,38,135,0.08)] dark:bg-slate-900/55 dark:backdrop-blur-xl dark:border-white/10 dark:border-t-white/15 dark:shadow-[0_8px_32px_rgba(0,0,0,0.5)] p-2 sm:p-2.5 transition-colors duration-300">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 lg:divide-x divide-slate-900/10 dark:divide-white/10">
                    {/* Dock Item 1: Structural Analysis */}
                    <button
                      type="button"
                      onClick={() => handleGlobalSearchNavigate('structural', { structuralType: 'beam' })}
                      className="group flex items-center gap-3.5 p-3.5 rounded-[18px] hover:bg-white/60 border border-transparent hover:border-white/80 dark:hover:bg-white/5 dark:hover:border-white/10 hover:-translate-y-1 transition-all duration-300 text-left cursor-pointer"
                    >
                      <span className="w-10 h-10 rounded-full bg-white/85 border border-white flex items-center justify-center text-[var(--sl-ink)] dark:bg-white/10 dark:border-white/15 dark:text-slate-100 shrink-0 shadow-xs group-hover:scale-110 group-hover:text-[#2563EB] dark:group-hover:text-[#38BDF8] transition-all duration-300">
                        <Compass className="w-4 h-4" strokeWidth={1.9} />
                      </span>
                      <div className="min-w-0">
                        <div className="text-[13px] font-bold text-[var(--sl-ink)] dark:text-slate-100 truncate">
                          Structural Analysis
                        </div>
                        <div className="text-[11px] text-[var(--sl-ink-muted)] dark:text-slate-400 truncate">
                          {tr('(FEM & Metode Cross)', '(FEM & Cross Method)')}
                        </div>
                      </div>
                    </button>

                    {/* Dock Item 2: Reinforced Concrete */}
                    <button
                      type="button"
                      onClick={() =>
                        handleGlobalSearchNavigate('concrete', {
                          concreteSubModule: 'analysis',
                          concreteSectionType: 'rectangular_single'
                        })
                      }
                      className="group flex items-center gap-3.5 p-3.5 rounded-[18px] hover:bg-white/60 border border-transparent hover:border-white/80 dark:hover:bg-white/5 dark:hover:border-white/10 hover:-translate-y-1 transition-all duration-300 text-left cursor-pointer"
                    >
                      <span className="w-10 h-10 rounded-full bg-white/85 border border-white flex items-center justify-center text-[var(--sl-ink)] dark:bg-white/10 dark:border-white/15 dark:text-slate-100 shrink-0 shadow-xs group-hover:scale-110 group-hover:text-[#2563EB] dark:group-hover:text-[#38BDF8] transition-all duration-300">
                        <Columns className="w-4 h-4" strokeWidth={1.9} />
                      </span>
                      <div className="min-w-0">
                        <div className="text-[13px] font-bold text-[var(--sl-ink)] dark:text-slate-100 truncate">
                          Reinforced Concrete
                        </div>
                        <div className="text-[11px] text-[var(--sl-ink-muted)] dark:text-slate-400 truncate">
                          {tr('(Balok & SNI 2847:2013)', '(Beams & SNI 2847:2013)')}
                        </div>
                      </div>
                    </button>

                    {/* Dock Item 3: Quick Calculators */}
                    <button
                      type="button"
                      onClick={() => scrollToSection('quick-calculator-section', 'quick-span-input')}
                      className="group flex items-center gap-3.5 p-3.5 rounded-[18px] hover:bg-white/60 border border-transparent hover:border-white/80 dark:hover:bg-white/5 dark:hover:border-white/10 hover:-translate-y-1 transition-all duration-300 text-left cursor-pointer"
                    >
                      <span className="w-10 h-10 rounded-full bg-white/85 border border-white flex items-center justify-center text-[var(--sl-ink)] dark:bg-white/10 dark:border-white/15 dark:text-slate-100 shrink-0 shadow-xs group-hover:scale-110 group-hover:text-[#2563EB] dark:group-hover:text-[#38BDF8] transition-all duration-300">
                        <Calculator className="w-4 h-4" strokeWidth={1.9} />
                      </span>
                      <div className="min-w-0">
                        <div className="text-[13px] font-bold text-[var(--sl-ink)] dark:text-slate-100 truncate">
                          Quick Calculators
                        </div>
                        <div className="text-[11px] text-[var(--sl-ink-muted)] dark:text-slate-400 truncate">
                          {tr('(SFD, BMD & Defleksi)', '(SFD, BMD & Deflection)')}
                        </div>
                      </div>
                    </button>

                    {/* Dock Item 4: Template Workspace */}
                    <button
                      type="button"
                      onClick={() => scrollToSection('templates-section')}
                      className="group flex items-center gap-3.5 p-3.5 rounded-[18px] hover:bg-white/60 border border-transparent hover:border-white/80 dark:hover:bg-white/5 dark:hover:border-white/10 hover:-translate-y-1 transition-all duration-300 text-left cursor-pointer"
                    >
                      <span className="w-10 h-10 rounded-full bg-white/85 border border-white flex items-center justify-center text-[var(--sl-ink)] dark:bg-white/10 dark:border-white/15 dark:text-slate-100 shrink-0 shadow-xs group-hover:scale-110 group-hover:text-[#2563EB] dark:group-hover:text-[#38BDF8] transition-all duration-300">
                        <FileStack className="w-4 h-4" strokeWidth={1.9} />
                      </span>
                      <div className="min-w-0">
                        <div className="text-[13px] font-bold text-[var(--sl-ink)] dark:text-slate-100 truncate">
                          Template Workspace
                        </div>
                        <div className="text-[11px] text-[var(--sl-ink-muted)] dark:text-slate-400 truncate">
                          {tr('(Balok Menerus & Truss)', '(Continuous Beam & Truss)')}
                        </div>
                      </div>
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* INTERACTIVE WORKSPACE SECTION BELOW HERO */}
            <section className="w-full max-w-[1440px] mx-auto px-4 sm:px-8 py-8 lg:py-10">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* LEFT COLUMN: Primary Modules, Quick Templates, and Recent Calculations */}
                <div className="lg:col-span-7 space-y-6">
                  {/* Featured Primary Modules Glass Panel */}
                  <section
                    aria-label="Modul Utama"
                    className="rounded-[24px] bg-white/80 backdrop-blur-md border border-white/85 shadow-[0_8px_32px_rgba(31,38,135,0.06)] dark:bg-slate-900/65 dark:backdrop-blur-xl dark:border-white/10 dark:border-t-white/15 dark:shadow-[0_8px_32px_rgba(0,0,0,0.45)] overflow-hidden transition-all duration-300"
                  >
                    <div className="px-5 py-3.5 bg-white/60 dark:bg-slate-950/60 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between transition-colors duration-300">
                      <span className="text-xs font-semibold text-[var(--sl-ink)] dark:text-white">
                        {tr('Modul Rekayasa Utama', 'Core Engineering Modules')}
                      </span>
                      <span className="text-[11px] font-mono text-[var(--sl-ink-muted)] dark:text-slate-400">
                        {tr('FEM · Metode Cross · SNI 2847', 'FEM · Cross Method · SNI 2847')}
                      </span>
                    </div>

                    <div className="divide-y divide-slate-200/70 dark:divide-white/10">
                      {/* Module 1: Structural Analysis */}
                      <div className="p-5 hover:bg-white/70 dark:hover:bg-white/5 transition-all duration-300 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 rounded-[12px] border border-sky-100 bg-sky-50/80 dark:border-sky-400/25 dark:bg-sky-500/15 flex items-center justify-center text-[#2563EB] dark:text-[#38BDF8] shrink-0">
                              <Compass className="w-4 h-4" />
                            </div>
                            <h2 className="text-[15px] font-bold text-[var(--sl-ink)] dark:text-white">
                              Structural Analysis
                            </h2>
                          </div>
                          <p className="text-xs text-[var(--sl-ink-secondary)] dark:text-slate-300 leading-relaxed">
                            {tr(
                              'Analisis balok statis tertentu, balok menerus Metode Cross, rangka batang 2D (CAD), diagram SFD/BMD/defleksi, dan simulasi beban kendaraan bergerak.',
                              'Statical beam analysis, Cross Method continuous beams, 2D Truss CAD modeling, SFD/BMD/deflection diagrams, and moving vehicle load simulation.'
                            )}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-0.5 text-[11px] font-mono text-[var(--sl-ink-muted)] dark:text-slate-400">
                            <span>{tr('Balok & Portal', 'Beams & Frames')}</span>
                            <span aria-hidden="true">·</span>
                            <span>{tr('Rangka Batang 2D', '2D Truss')}</span>
                            <span aria-hidden="true">·</span>
                            <span>Moving Load</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleGlobalSearchNavigate('structural', { structuralType: 'beam' })}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#1E1E1E] hover:bg-[#2563EB] text-white dark:bg-white dark:text-slate-950 dark:hover:bg-[#38BDF8] text-xs font-semibold transition-all duration-300 hover:scale-[1.02] active:scale-[0.98] cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          <span>{tr('Buka Ruang Kerja', 'Open Workspace')}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Module 2: Reinforced Concrete Design */}
                      <div className="p-5 hover:bg-white/70 dark:hover:bg-white/5 transition-all duration-300 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 rounded-[12px] border border-sky-100 bg-sky-50/80 dark:border-sky-400/25 dark:bg-sky-500/15 flex items-center justify-center text-[#2563EB] dark:text-[#38BDF8] shrink-0">
                              <Columns className="w-4 h-4" />
                            </div>
                            <h2 className="text-[15px] font-bold text-[var(--sl-ink)] dark:text-white">
                              Reinforced Concrete Design
                            </h2>
                          </div>
                          <p className="text-xs text-[var(--sl-ink-secondary)] dark:text-slate-300 leading-relaxed">
                            {tr(
                              'Perancangan dan pemeriksaan penampang balok persegi tunggal/rangkap, balok T & L monolit, serta desain tulangan geser sengkang sesuai SNI 2847:2013.',
                              'Flexural analysis and section design for singly/doubly reinforced rectangular beams, monolithic T & L beams, and shear stirrup design per SNI 2847:2013.'
                            )}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-0.5 text-[11px] font-mono text-[var(--sl-ink-muted)] dark:text-slate-400">
                            <span>SNI 2847:2013</span>
                            <span aria-hidden="true">·</span>
                            <span>{tr('Lentur & Kapasitas', 'Flexure & Capacity')}</span>
                            <span aria-hidden="true">·</span>
                            <span>{tr('Geser Sengkang', 'Shear Stirrups')}</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            handleGlobalSearchNavigate('concrete', {
                              concreteSubModule: 'analysis',
                              concreteSectionType: 'rectangular_single'
                            })
                          }
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#1E1E1E] hover:bg-[#2563EB] text-white dark:bg-white dark:text-slate-950 dark:hover:bg-[#38BDF8] text-xs font-semibold transition-all duration-300 hover:scale-[1.02] active:scale-[0.98] cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          <span>{tr('Buka Ruang Kerja', 'Open Workspace')}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </section>

                  {/* Quick Start Templates */}
                  <section id="templates-section" aria-label={tr('Mulai Cepat dari Template', 'Quick Start Templates')} className="space-y-3">
                    <div className="flex items-center justify-between px-1">
                      <h2 className="text-sm font-bold text-[var(--sl-ink)] dark:text-white">
                        {tr('Mulai Cepat dari Template', 'Quick Start Templates')}
                      </h2>
                      <button
                        type="button"
                        onClick={() => setActiveView('docs')}
                        className="text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8] dark:text-[#38BDF8] dark:hover:text-sky-300 transition-colors cursor-pointer"
                      >
                        {tr('Lihat Referensi SNI →', 'View SNI Reference →')}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                      <button
                        type="button"
                        onClick={() =>
                          handleGlobalSearchNavigate('structural', {
                            structuralType: 'beam',
                            beamPreset: 'continuous_2span'
                          })
                        }
                        className="group text-left rounded-[20px] bg-white/75 backdrop-blur-md border border-white/80 hover:border-[#2563EB]/40 hover:bg-white/95 shadow-[0_8px_24px_rgba(31,38,135,0.05)] dark:bg-slate-900/55 dark:hover:bg-slate-900/80 dark:backdrop-blur-xl dark:border-white/10 dark:border-t-white/15 dark:hover:border-[#38BDF8]/40 dark:shadow-[0_8px_32px_rgba(0,0,0,0.45)] p-4 transition-all duration-300 hover:-translate-y-1 cursor-pointer flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-2.5">
                            <span className="w-8 h-8 rounded-[10px] bg-sky-50 dark:bg-sky-500/15 flex items-center justify-center text-[#2563EB] dark:text-[#38BDF8] group-hover:scale-110 transition-transform duration-300">
                              <Compass className="w-4 h-4" />
                            </span>
                            <span className="text-[10px] font-mono text-[var(--sl-ink-muted)] dark:text-slate-400">{tr('Metode Cross', 'Cross Method')}</span>
                          </div>
                          <h3 className="text-xs font-bold text-[var(--sl-ink)] dark:text-white">
                            {tr('Balok Menerus 2 Bentang', '2-Span Continuous Beam')}
                          </h3>
                          <p className="text-[11px] font-mono text-[var(--sl-ink-muted)] dark:text-slate-400 mt-1 tabular-nums">
                            L={convertLength(10).toFixed(0)}{symbols.length}, q={convertDistLoad(15).toFixed(0)}{symbols.distLoad}
                          </p>
                        </div>
                        <span className="text-[11px] font-semibold text-[#2563EB] dark:text-[#38BDF8] inline-flex items-center gap-1">
                          {tr('Muat Model', 'Load Model')} <ArrowRight className="w-3 h-3" />
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleGlobalSearchNavigate('structural', { structuralType: 'truss' })}
                        className="group text-left rounded-[20px] bg-white/75 backdrop-blur-md border border-white/80 hover:border-[#2563EB]/40 hover:bg-white/95 shadow-[0_8px_24px_rgba(31,38,135,0.05)] dark:bg-slate-900/55 dark:hover:bg-slate-900/80 dark:backdrop-blur-xl dark:border-white/10 dark:border-t-white/15 dark:hover:border-[#38BDF8]/40 dark:shadow-[0_8px_32px_rgba(0,0,0,0.45)] p-4 transition-all duration-300 hover:-translate-y-1 cursor-pointer flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-2.5">
                            <span className="w-8 h-8 rounded-[10px] bg-sky-50 dark:bg-sky-500/15 flex items-center justify-center text-[#2563EB] dark:text-[#38BDF8] group-hover:scale-110 transition-transform duration-300">
                              <GitFork className="w-4 h-4" />
                            </span>
                            <span className="text-[10px] font-mono text-[var(--sl-ink-muted)] dark:text-slate-400">Truss CAD</span>
                          </div>
                          <h3 className="text-xs font-bold text-[var(--sl-ink)] dark:text-white">
                            {tr('Rangka Batang Warren 2D', '2D Warren Truss')}
                          </h3>
                          <p className="text-[11px] font-mono text-[var(--sl-ink-muted)] dark:text-slate-400 mt-1">
                            {tr('Tarik/Tekan & Moving Load', 'Tension/Comp. & Moving Load')}
                          </p>
                        </div>
                        <span className="text-[11px] font-semibold text-[#2563EB] dark:text-[#38BDF8] inline-flex items-center gap-1">
                          {tr('Muat Model', 'Load Model')} <ArrowRight className="w-3 h-3" />
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleGlobalSearchNavigate('concrete', {
                            concreteSubModule: 'shear',
                            concreteSectionType: 'rectangular_single'
                          })
                        }
                        className="group text-left rounded-[20px] bg-white/75 backdrop-blur-md border border-white/80 hover:border-[#2563EB]/40 hover:bg-white/95 shadow-[0_8px_24px_rgba(31,38,135,0.05)] dark:bg-slate-900/55 dark:hover:bg-slate-900/80 dark:backdrop-blur-xl dark:border-white/10 dark:border-t-white/15 dark:hover:border-[#38BDF8]/40 dark:shadow-[0_8px_32px_rgba(0,0,0,0.45)] p-4 transition-all duration-300 hover:-translate-y-1 cursor-pointer flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-2.5">
                            <span className="w-8 h-8 rounded-[10px] bg-sky-50 dark:bg-sky-500/15 flex items-center justify-center text-[#2563EB] dark:text-[#38BDF8] group-hover:scale-110 transition-transform duration-300">
                              <ShieldCheck className="w-4 h-4" />
                            </span>
                            <span className="text-[10px] font-mono text-[var(--sl-ink-muted)] dark:text-slate-400">SNI 2847:2013</span>
                          </div>
                          <h3 className="text-xs font-bold text-[var(--sl-ink)] dark:text-white">
                            {tr('Desain Tulangan Geser', 'Shear Stirrup Design')}
                          </h3>
                          <p className="text-[11px] font-mono text-[var(--sl-ink-muted)] dark:text-slate-400 mt-1">
                            {tr('Vs, Vc & Spasi Sengkang', 'Vs, Vc & Stirrup Spacing')}
                          </p>
                        </div>
                        <span className="text-[11px] font-semibold text-[#2563EB] dark:text-[#38BDF8] inline-flex items-center gap-1">
                          {tr('Muat Modul', 'Open Module')} <ArrowRight className="w-3 h-3" />
                        </span>
                      </button>
                    </div>
                  </section>

                  {/* Recent Calculation History List */}
                  <section
                    aria-label={tr('Riwayat Perhitungan Terbaru', 'Recent Calculations')}
                    className="rounded-[24px] bg-white/80 backdrop-blur-md border border-white/85 shadow-[0_8px_32px_rgba(31,38,135,0.05)] dark:bg-slate-900/65 dark:backdrop-blur-xl dark:border-white/10 dark:border-t-white/15 dark:shadow-[0_8px_32px_rgba(0,0,0,0.45)] overflow-hidden transition-colors duration-300"
                  >
                    <div className="px-5 py-3.5 bg-white/60 dark:bg-slate-950/60 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between">
                      <span className="text-xs font-semibold text-[var(--sl-ink)] dark:text-white">
                        {tr('Riwayat Perhitungan Terbaru', 'Recent Calculations')}
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveView('history')}
                        className="text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8] dark:text-[#38BDF8] dark:hover:text-sky-300 transition-colors cursor-pointer"
                      >
                        {tr(`Semua Dokumen (${records.length}) →`, `All Documents (${records.length}) →`)}
                      </button>
                    </div>

                    <div className="divide-y divide-slate-200/70 dark:divide-white/10">
                      {records.slice(0, 3).map(rec => (
                        <button
                          key={rec.id}
                          type="button"
                          onClick={() =>
                            setActiveView(rec.category === 'structural_analysis' ? 'structural' : 'concrete')
                          }
                          className="w-full text-left px-5 py-3.5 hover:bg-white/75 dark:hover:bg-white/5 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <FileText className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#38BDF8] shrink-0" />
                              <span className="text-xs font-semibold text-[var(--sl-ink)] dark:text-white truncate">
                                {rec.title}
                              </span>
                            </div>
                            <p className="text-[11px] text-[var(--sl-ink-muted)] dark:text-slate-400 truncate mt-0.5 pl-5.5">
                              {rec.summary}
                            </p>
                          </div>
                          <span className="text-[10px] font-mono text-[var(--sl-ink-secondary)] dark:text-slate-300 shrink-0 whitespace-nowrap">
                            {rec.standard}
                          </span>
                        </button>
                      ))}
                    </div>
                  </section>
                </div>

                {/* RIGHT COLUMN: Interactive Quick Beam Calculator & CAD Diagram Panel */}
                <aside
                  id="quick-calculator-section"
                  aria-label={tr('Kalkulator Balok Cepat', 'Quick Beam Calculator')}
                  className="lg:col-span-5 rounded-[24px] bg-white/85 backdrop-blur-md border border-white/90 shadow-[0_8px_32px_rgba(31,38,135,0.07)] dark:bg-slate-900/65 dark:backdrop-blur-xl dark:border-white/10 dark:border-t-white/15 dark:shadow-[0_8px_32px_rgba(0,0,0,0.45)] overflow-hidden transition-all duration-300"
                >
                  {/* Panel Header */}
                  <div className="px-5 py-4 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2 bg-white/65 dark:bg-slate-950/60 transition-colors duration-300">
                    <div>
                      <h2 className="text-sm font-bold text-[var(--sl-ink)] dark:text-white">
                        {tr('Kalkulator Balok Cepat', 'Quick Beam Calculator')}
                      </h2>
                      <p className="text-[11px] font-mono text-[var(--sl-ink-muted)] dark:text-slate-400">
                        {tr('Demo Interaktif SFD, BMD & Defleksi', 'Interactive SFD, BMD & Deflection Demo')}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <div className="inline-flex p-0.5 rounded-full bg-[#F1F5F9] dark:bg-white/5 border border-[#E2E8F0] dark:border-white/10 text-[11px]">
                        <button
                          type="button"
                          onClick={() => {
                            setHeroPreviewCase('simple');
                            if (quickLoadMode === 'cantilever') setQuickLoadMode('udl');
                          }}
                          className={`px-3 py-1 rounded-full font-medium transition-all duration-200 cursor-pointer whitespace-nowrap ${
                            quickLoadMode !== 'cantilever' && heroPreviewCase === 'simple'
                              ? 'bg-[#1E1E1E] text-white dark:bg-white dark:text-slate-950 font-semibold'
                              : 'text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white'
                          }`}
                        >
                          {tr('Sendi-Rol', 'Pin-Roller')}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setHeroPreviewCase('fixed');
                            if (quickLoadMode === 'cantilever') setQuickLoadMode('udl');
                          }}
                          className={`px-3 py-1 rounded-full font-medium transition-all duration-200 cursor-pointer whitespace-nowrap ${
                            quickLoadMode !== 'cantilever' && heroPreviewCase === 'fixed'
                              ? 'bg-[#1E1E1E] text-white dark:bg-white dark:text-slate-950 font-semibold'
                              : 'text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white'
                          }`}
                        >
                          {tr('Jepit-Jepit', 'Fixed-Fixed')}
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={handleResetQuickDemo}
                        title={tr('Reset parameter demo', 'Reset demo parameters')}
                        className="w-8 h-8 rounded-full border border-[#E2E8F0] dark:border-white/10 bg-white dark:bg-white/5 hover:bg-[#F1F5F9] dark:hover:bg-white/10 flex items-center justify-center text-[#64748B] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="p-5 space-y-4">
                    {/* Monospace Inputs */}
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="quick-span-input"
                          className="block text-[11px] font-medium text-[#475569] dark:text-slate-300 mb-1"
                        >
                          {tr('Bentang', 'Span')} L ({symbols.length})
                        </label>
                        <input
                          id="quick-span-input"
                          type="number"
                          min="0.5"
                          step="0.5"
                          value={spanInput}
                          onChange={e => handleSpanInputChange(e.target.value)}
                          className="w-full rounded-xl border border-[#E2E8F0] dark:border-white/15 bg-[#F8FAFC] dark:bg-slate-950/70 focus:bg-white dark:focus:bg-slate-950 focus:border-[#2563EB] dark:focus:border-[#38BDF8] focus:outline-none px-3 py-2 text-sm font-mono font-semibold text-[#0F172A] dark:text-white tabular-nums transition-all duration-200"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="quick-load-input"
                          className="block text-[11px] font-medium text-[#475569] dark:text-slate-300 mb-1"
                        >
                          {quickLoadMode === 'point'
                            ? `${tr('Beban Terpusat', 'Point Load')} P (${symbols.force})`
                            : `${tr('Beban Merata', 'Uniform Load')} q (${symbols.distLoad})`}
                        </label>
                        <input
                          id="quick-load-input"
                          type="number"
                          min="0"
                          step={quickLoadMode === 'point' ? '2' : '1'}
                          value={quickLoadMode === 'point' ? pointInput : loadInput}
                          onChange={e => handleLoadInputChange(e.target.value)}
                          className="w-full rounded-xl border border-[#E2E8F0] dark:border-white/15 bg-[#F8FAFC] dark:bg-slate-950/70 focus:bg-white dark:focus:bg-slate-950 focus:border-[#2563EB] dark:focus:border-[#38BDF8] focus:outline-none px-3 py-2 text-sm font-mono font-semibold text-[#0F172A] dark:text-white tabular-nums transition-all duration-200"
                        />
                      </div>
                    </div>

                    {/* Interactive CAD Dot-Grid SVG Preview Canvas (Focused Demo Component) */}
                    <div className="bg-cad-dots border border-[#E2E8F0] dark:border-white/10 rounded-2xl p-3 transition-colors duration-300 space-y-2">
                      {/* Compact Demo Scenario Toolbar */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-slate-200/70 dark:border-white/10">
                        <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100/90 dark:bg-slate-950/70 border border-slate-200/80 dark:border-white/10 text-[10.5px]">
                          <button
                            type="button"
                            onClick={() => setQuickLoadMode('udl')}
                            className={`px-2 py-1 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
                              quickLoadMode === 'udl'
                                ? 'bg-white dark:bg-slate-800 text-[#0F172A] dark:text-white font-semibold shadow-2xs'
                                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {tr('Merata (q)', 'Uniform (q)')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setQuickLoadMode('point')}
                            className={`px-2 py-1 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
                              quickLoadMode === 'point'
                                ? 'bg-white dark:bg-slate-800 text-[#0F172A] dark:text-white font-semibold shadow-2xs'
                                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {tr('Terpusat (P)', 'Point (P)')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setQuickLoadMode('cantilever')}
                            className={`px-2 py-1 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
                              quickLoadMode === 'cantilever'
                                ? 'bg-white dark:bg-slate-800 text-[#0F172A] dark:text-white font-semibold shadow-2xs'
                                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {tr('Kantilever', 'Cantilever')}
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={handleCycleQuickDemo}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10.5px] font-medium bg-white/90 hover:bg-sky-50 dark:bg-slate-950/60 dark:hover:bg-sky-500/15 text-[#2563EB] dark:text-[#38BDF8] border border-slate-200/80 dark:border-white/10 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Shuffle className="w-3 h-3" />
                          <span>{tr('Ganti Contoh', 'Next Example')}</span>
                        </button>
                      </div>

                      <svg
                        ref={quickSvgRef}
                        viewBox="0 0 360 225"
                        onPointerDown={handleQuickSvgPointerDown}
                        onPointerMove={handleQuickSvgPointerMove}
                        onPointerUp={handleQuickSvgPointerUp}
                        onPointerCancel={handleQuickSvgPointerUp}
                        onPointerLeave={() => {
                          if (!activeCanvasDrag) setProbeRatio(null);
                        }}
                        className={`w-full h-auto select-none touch-none ${
                          activeCanvasDrag === 'pointX'
                            ? 'cursor-ew-resize'
                            : activeCanvasDrag === 'udlY'
                            ? 'cursor-ns-resize'
                            : 'cursor-crosshair'
                        }`}
                      >
                        {/* 1. Beam & Load Model */}
                        <text x="12" y="15" fontSize="8.5" fontFamily="JetBrains Mono, monospace" fill={isDark ? '#94A3B8' : '#64748B'}>
                          {quickLoadMode === 'point'
                            ? `${tr('MODEL BALOK', 'BEAM MODEL')} (L = ${previewL} ${symbols.length}, P = ${previewP} ${symbols.force} @ ${previewPointA} ${symbols.length})`
                            : quickLoadMode === 'cantilever'
                            ? `${tr('KANTILEVER', 'CANTILEVER')} (L = ${previewL} ${symbols.length}, q = ${previewQ} ${symbols.distLoad})`
                            : `${tr('MODEL BALOK', 'BEAM MODEL')} (L = ${previewL} ${symbols.length}, q = ${previewQ} ${symbols.distLoad})`}
                        </text>

                        {quickLoadMode === 'point' ? (
                          <g className="cursor-ew-resize">
                            <title>Seret mendatar untuk menggeser posisi beban P</title>
                            {/* Dimension guide from left support to P */}
                            <line
                              x1="34"
                              y1="28"
                              x2={Number(pointLoadX.toFixed(2))}
                              y2="28"
                              stroke={isDark ? '#64748B' : '#94A3B8'}
                              strokeWidth="0.9"
                              strokeDasharray="2 2"
                            />
                            <text
                              x={Number(((34 + pointLoadX) / 2).toFixed(2))}
                              y="25"
                              textAnchor="middle"
                              fontSize="7.5"
                              fontFamily="JetBrains Mono, monospace"
                              fill={isDark ? '#94A3B8' : '#64748B'}
                            >
                              a = {previewPointA} {symbols.length}
                            </text>
                            {/* Draggable Point Load Arrow */}
                            <rect
                              x={Number((pointLoadX - 16).toFixed(2))}
                              y="18"
                              width="32"
                              height="32"
                              fill="transparent"
                            />
                            <line
                              x1={Number(pointLoadX.toFixed(2))}
                              y1="21"
                              x2={Number(pointLoadX.toFixed(2))}
                              y2="42"
                              stroke="#F97316"
                              strokeWidth="2.4"
                              strokeLinecap="round"
                            />
                            <polygon
                              points={`${(pointLoadX - 4.5).toFixed(2)},38 ${(pointLoadX + 4.5).toFixed(2)},38 ${pointLoadX.toFixed(2)},46`}
                              fill="#F97316"
                            />
                            <circle
                              cx={Number(pointLoadX.toFixed(2))}
                              cy="21"
                              r="3.2"
                              fill="#F97316"
                              stroke="#FFFFFF"
                              strokeWidth="1"
                            />
                          </g>
                        ) : (
                          <g className="cursor-ns-resize">
                            <title>Seret vertikal untuk mengubah intensitas beban q</title>
                            {/* UDL Box + Dynamic Height + Arrows */}
                            <rect
                              x="34"
                              y={Number((44 - udlVisualHeight).toFixed(2))}
                              width="292"
                              height={Number(udlVisualHeight.toFixed(2))}
                              fill={isDark ? 'rgba(56, 189, 248, 0.14)' : 'rgba(37, 99, 235, 0.12)'}
                              stroke={cadAccentBlue}
                              strokeWidth="1"
                            />
                            {[34, 82, 131, 180, 229, 278, 326].map(x => (
                              <g key={x}>
                                <line
                                  x1={x}
                                  y1={Number((44 - udlVisualHeight).toFixed(2))}
                                  x2={x}
                                  y2="44"
                                  stroke={cadAccentBlue}
                                  strokeWidth="1.1"
                                />
                                <polygon points={`${x - 2.5},40 ${x + 2.5},40 ${x},45`} fill={cadAccentBlue} />
                              </g>
                            ))}
                          </g>
                        )}

                        {/* Beam Line */}
                        <line x1="34" y1="48" x2="326" y2="48" stroke={cadBeamStroke} strokeWidth="3.5" strokeLinecap="round" />

                        {/* Supports */}
                        {quickLoadMode === 'cantilever' ? (
                          <>
                            <g className="sl-support-hover text-[#0F172A] hover:text-[#2563EB] dark:text-slate-200 dark:hover:text-[#38BDF8]">
                              <title>Tumpuan Jepit (A)</title>
                              <circle cx="32" cy="49" r="14" fill="transparent" />
                              <line x1="34" y1="36" x2="34" y2="62" stroke="currentColor" strokeWidth="2.5" />
                              <line x1="28" y1="40" x2="34" y2="44" stroke="currentColor" strokeWidth="1" strokeOpacity="0.7" />
                              <line x1="28" y1="48" x2="34" y2="52" stroke="currentColor" strokeWidth="1" strokeOpacity="0.7" />
                              <line x1="28" y1="56" x2="34" y2="60" stroke="currentColor" strokeWidth="1" strokeOpacity="0.7" />
                            </g>
                            <circle
                              cx="326"
                              cy="48"
                              r="3"
                              fill={isDark ? '#0B1222' : '#FFFFFF'}
                              stroke={cadBeamStroke}
                              strokeWidth="1.5"
                            />
                          </>
                        ) : heroPreviewCase === 'simple' ? (
                          <>
                            <g className="sl-support-hover text-[#0F172A] hover:text-[#2563EB] dark:text-slate-200 dark:hover:text-[#38BDF8]">
                              <title>Tumpuan Sendi (A)</title>
                              <circle cx="34" cy="56" r="12" fill="transparent" />
                              <polygon points="34,49 27,61 41,61" fill="none" stroke="currentColor" strokeWidth="1.5" />
                              <line x1="25" y1="63" x2="43" y2="63" stroke="currentColor" strokeWidth="1.2" />
                            </g>
                            <g className="sl-support-hover text-[#0F172A] hover:text-[#2563EB] dark:text-slate-200 dark:hover:text-[#38BDF8]">
                              <title>Tumpuan Rol (B)</title>
                              <circle cx="326" cy="56" r="12" fill="transparent" />
                              <circle cx="326" cy="54" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                              <line x1="317" y1="61" x2="335" y2="61" stroke="currentColor" strokeWidth="1.2" />
                            </g>
                          </>
                        ) : (
                          <>
                            <g className="sl-support-hover text-[#0F172A] hover:text-[#2563EB] dark:text-slate-200 dark:hover:text-[#38BDF8]">
                              <title>Tumpuan Jepit Kiri (A)</title>
                              <circle cx="32" cy="49" r="14" fill="transparent" />
                              <line x1="34" y1="36" x2="34" y2="62" stroke="currentColor" strokeWidth="2.5" />
                              <line x1="28" y1="40" x2="34" y2="44" stroke="currentColor" strokeWidth="1" strokeOpacity="0.7" />
                              <line x1="28" y1="48" x2="34" y2="52" stroke="currentColor" strokeWidth="1" strokeOpacity="0.7" />
                              <line x1="28" y1="56" x2="34" y2="60" stroke="currentColor" strokeWidth="1" strokeOpacity="0.7" />
                            </g>
                            <g className="sl-support-hover text-[#0F172A] hover:text-[#2563EB] dark:text-slate-200 dark:hover:text-[#38BDF8]">
                              <title>Tumpuan Jepit Kanan (B)</title>
                              <circle cx="328" cy="49" r="14" fill="transparent" />
                              <line x1="326" y1="36" x2="326" y2="62" stroke="currentColor" strokeWidth="2.5" />
                              <line x1="326" y1="40" x2="332" y2="44" stroke="currentColor" strokeWidth="1" strokeOpacity="0.7" />
                              <line x1="326" y1="48" x2="332" y2="52" stroke="currentColor" strokeWidth="1" strokeOpacity="0.7" />
                              <line x1="326" y1="56" x2="332" y2="60" stroke="currentColor" strokeWidth="1" strokeOpacity="0.7" />
                            </g>
                          </>
                        )}

                        {/* 2. Shear Force Diagram (SFD) — Dynamically Scaled */}
                        <text x="12" y="84" fontSize="9" fontFamily="JetBrains Mono, monospace" fill={cadAccentBlue} fontWeight="600">
                          SFD (V_max = {quickLoadMode === 'cantilever' ? `+${previewVmax}` : `±${previewVmax}`} {symbols.force})
                        </text>
                        <line x1="34" y1={sfdAxisY} x2="326" y2={sfdAxisY} stroke={cadAxisStroke} strokeWidth="1" />

                        {quickLoadMode === 'cantilever' ? (
                          <>
                            <polygon
                              points={`34,${sfdAxisY} 34,${sfdLeftY.toFixed(2)} 326,${sfdAxisY}`}
                              fill="rgba(14, 165, 233, 0.16)"
                              stroke="#0EA5E9"
                              strokeWidth="1.6"
                            />
                            <text x="40" y={Math.max(95, sfdLeftY + 9)} fontSize="8.5" fontFamily="JetBrains Mono, monospace" fill={cadSfdLabel} fontWeight="600">
                              +{previewRa}
                            </text>
                          </>
                        ) : quickLoadMode === 'point' ? (
                          <>
                            <polygon
                              points={`34,${sfdAxisY} 34,${sfdLeftY.toFixed(2)} ${pointLoadX.toFixed(2)},${sfdLeftY.toFixed(2)} ${pointLoadX.toFixed(2)},${sfdRightY.toFixed(2)} 326,${sfdRightY.toFixed(2)} 326,${sfdAxisY}`}
                              fill="rgba(14, 165, 233, 0.16)"
                              stroke="#0EA5E9"
                              strokeWidth="1.6"
                            />
                            <text x="40" y={Number((sfdLeftY - 4).toFixed(2))} fontSize="8.5" fontFamily="JetBrains Mono, monospace" fill={cadSfdLabel} fontWeight="600">
                              +{previewRa}
                            </text>
                            <text x="322" y={Number((sfdRightY + 9).toFixed(2))} textAnchor="end" fontSize="8.5" fontFamily="JetBrains Mono, monospace" fill={cadSfdLabel} fontWeight="600">
                              -{previewRb}
                            </text>
                          </>
                        ) : (
                          <>
                            <polygon
                              points={`34,${sfdAxisY} 34,${sfdLeftY.toFixed(2)} 180,${sfdAxisY} 326,${sfdRightY.toFixed(2)} 326,${sfdAxisY}`}
                              fill="rgba(14, 165, 233, 0.16)"
                              stroke="#0EA5E9"
                              strokeWidth="1.6"
                            />
                            <text x="40" y={Number((sfdLeftY + 7).toFixed(2))} fontSize="8.5" fontFamily="JetBrains Mono, monospace" fill={cadSfdLabel} fontWeight="600">
                              +{previewRa}
                            </text>
                            <text x="322" y={Number((sfdRightY - 4).toFixed(2))} textAnchor="end" fontSize="8.5" fontFamily="JetBrains Mono, monospace" fill={cadSfdLabel} fontWeight="600">
                              -{previewRb}
                            </text>
                          </>
                        )}

                        {/* 3. Bending Moment Diagram (BMD) — Spring Animated */}
                        <text x="12" y="154" fontSize="9" fontFamily="JetBrains Mono, monospace" fill={cadBeamStroke} fontWeight="600">
                          BMD (M_max = {previewMextremePrefix}{previewMextremeAbs} {symbols.moment})
                        </text>
                        <line x1="34" y1={bmdAxisY} x2="326" y2={bmdAxisY} stroke={cadAxisStroke} strokeWidth="1" />

                        {quickLoadMode === 'cantilever' ? (
                          <>
                            <path
                              d={`M 34 ${fixedHogAY.toFixed(2)} Q 180 ${bmdAxisY} 326 ${bmdAxisY} L 34 ${bmdAxisY} Z`}
                              fill={cadMomentFill}
                              stroke={cadBeamStroke}
                              strokeWidth="1.8"
                            />
                            <text
                              x="43"
                              y={Number(Math.min(bmdAxisY - 6, fixedHogAY + 10).toFixed(2))}
                              fontSize="8.5"
                              fontFamily="JetBrains Mono, monospace"
                              fill={cadBeamStroke}
                              fontWeight="700"
                            >
                              -{previewMnegA} {symbols.moment}
                            </text>
                            <g className="sl-peak-node-hover group">
                              <title>Momen Jepit Maksimum: -{previewMnegA} {symbols.moment}</title>
                              <circle cx="34" cy={Number(fixedHogAY.toFixed(2))} r="11" fill="transparent" />
                              <circle
                                cx="34"
                                cy={Number(fixedHogAY.toFixed(2))}
                                r="5.5"
                                className="fill-[#2563EB]/20 group-hover:fill-[#0EA5E9]/35 dark:fill-[#38BDF8]/25 dark:group-hover:fill-amber-400/35 transition-colors duration-200"
                              />
                              <circle
                                cx="34"
                                cy={Number(fixedHogAY.toFixed(2))}
                                r="3.4"
                                stroke="#FFFFFF"
                                strokeWidth="1.2"
                                className="fill-[#2563EB] group-hover:fill-[#0EA5E9] dark:fill-[#38BDF8] dark:group-hover:fill-amber-400 transition-colors duration-200"
                              />
                            </g>
                          </>
                        ) : quickLoadMode === 'point' && heroPreviewCase === 'simple' ? (
                          <>
                            <polygon
                              points={`34,${bmdAxisY} ${pointLoadX.toFixed(2)},${simplePeakY.toFixed(2)} 326,${bmdAxisY}`}
                              fill={cadMomentFill}
                              stroke={cadBeamStroke}
                              strokeWidth="1.8"
                            />
                            <text
                              x={Number(pointLoadX.toFixed(2))}
                              y={Number((simplePeakY - 9).toFixed(2))}
                              textAnchor="middle"
                              fontSize="9"
                              fontFamily="JetBrains Mono, monospace"
                              fill={cadBeamStroke}
                              fontWeight="700"
                            >
                              +{previewMpos} {symbols.moment}
                            </text>
                            <g className="sl-peak-node-hover group">
                              <title>Puncak Momen di Titik Beban: +{previewMpos} {symbols.moment}</title>
                              <circle cx={Number(pointLoadX.toFixed(2))} cy={Number(simplePeakY.toFixed(2))} r="11" fill="transparent" />
                              <circle
                                cx={Number(pointLoadX.toFixed(2))}
                                cy={Number(simplePeakY.toFixed(2))}
                                r="6"
                                className="fill-[#2563EB]/20 group-hover:fill-[#0EA5E9]/35 dark:fill-[#38BDF8]/25 dark:group-hover:fill-amber-400/35 transition-colors duration-200"
                              />
                              <circle
                                cx={Number(pointLoadX.toFixed(2))}
                                cy={Number(simplePeakY.toFixed(2))}
                                r="3.4"
                                stroke="#FFFFFF"
                                strokeWidth="1.2"
                                className="fill-[#2563EB] group-hover:fill-[#0EA5E9] dark:fill-[#38BDF8] dark:group-hover:fill-amber-400 transition-colors duration-200"
                              />
                            </g>
                          </>
                        ) : quickLoadMode === 'point' && heroPreviewCase === 'fixed' ? (
                          <>
                            <polygon
                              points={`34,${fixedHogAY.toFixed(2)} ${pointLoadX.toFixed(2)},${fixedSagY.toFixed(2)} 326,${fixedHogBY.toFixed(2)} 326,${bmdAxisY} 34,${bmdAxisY}`}
                              fill={cadMomentFill}
                              stroke={cadBeamStroke}
                              strokeWidth="1.8"
                            />
                            <text
                              x="42"
                              y={Number(Math.min(bmdAxisY - 6, fixedHogAY + 10).toFixed(2))}
                              fontSize="8"
                              fontFamily="JetBrains Mono, monospace"
                              fill={cadBeamStroke}
                              fontWeight="700"
                            >
                              -{previewMnegA}
                            </text>
                            <text
                              x="318"
                              y={Number(Math.min(bmdAxisY - 6, fixedHogBY + 10).toFixed(2))}
                              textAnchor="end"
                              fontSize="8"
                              fontFamily="JetBrains Mono, monospace"
                              fill={cadBeamStroke}
                              fontWeight="700"
                            >
                              -{previewMnegB}
                            </text>
                            <text
                              x={Number(pointLoadX.toFixed(2))}
                              y={Number((fixedSagY + 13).toFixed(2))}
                              textAnchor="middle"
                              fontSize="8.5"
                              fontFamily="JetBrains Mono, monospace"
                              fill={cadBeamStroke}
                              fontWeight="700"
                            >
                              +{previewMpos}
                            </text>
                            <g className="sl-peak-node-hover group">
                              <title>Momen Lapangan Positif: +{previewMpos} {symbols.moment}</title>
                              <circle cx={Number(pointLoadX.toFixed(2))} cy={Number(fixedSagY.toFixed(2))} r="11" fill="transparent" />
                              <circle
                                cx={Number(pointLoadX.toFixed(2))}
                                cy={Number(fixedSagY.toFixed(2))}
                                r="5.5"
                                className="fill-[#2563EB]/20 group-hover:fill-[#0EA5E9]/35 dark:fill-[#38BDF8]/25 dark:group-hover:fill-amber-400/35 transition-colors duration-200"
                              />
                              <circle
                                cx={Number(pointLoadX.toFixed(2))}
                                cy={Number(fixedSagY.toFixed(2))}
                                r="3.2"
                                stroke="#FFFFFF"
                                strokeWidth="1.2"
                                className="fill-[#2563EB] group-hover:fill-[#0EA5E9] dark:fill-[#38BDF8] dark:group-hover:fill-amber-400 transition-colors duration-200"
                              />
                            </g>
                            <g className="sl-peak-node-hover group">
                              <title>Momen Tumpuan A: -{previewMnegA} {symbols.moment}</title>
                              <circle cx="34" cy={Number(fixedHogAY.toFixed(2))} r="10" fill="transparent" />
                              <circle
                                cx="34"
                                cy={Number(fixedHogAY.toFixed(2))}
                                r="3.2"
                                stroke="#FFFFFF"
                                strokeWidth="1.1"
                                className="fill-[#2563EB] group-hover:fill-amber-500 dark:fill-[#38BDF8] dark:group-hover:fill-amber-400 transition-colors duration-200"
                              />
                            </g>
                            <g className="sl-peak-node-hover group">
                              <title>Momen Tumpuan B: -{previewMnegB} {symbols.moment}</title>
                              <circle cx="326" cy={Number(fixedHogBY.toFixed(2))} r="10" fill="transparent" />
                              <circle
                                cx="326"
                                cy={Number(fixedHogBY.toFixed(2))}
                                r="3.2"
                                stroke="#FFFFFF"
                                strokeWidth="1.1"
                                className="fill-[#2563EB] group-hover:fill-amber-500 dark:fill-[#38BDF8] dark:group-hover:fill-amber-400 transition-colors duration-200"
                              />
                            </g>
                          </>
                        ) : heroPreviewCase === 'simple' ? (
                          <>
                            <path
                              d={`M 34 ${bmdAxisY} Q 180 ${simpleCtrlY.toFixed(2)} 326 ${bmdAxisY} Z`}
                              fill={cadMomentFill}
                              stroke={cadBeamStroke}
                              strokeWidth="1.8"
                            />
                            <text
                              x="180"
                              y={Number((simplePeakY - 9).toFixed(2))}
                              textAnchor="middle"
                              fontSize="9"
                              fontFamily="JetBrains Mono, monospace"
                              fill={cadBeamStroke}
                              fontWeight="700"
                            >
                              +{previewMpos} {symbols.moment}
                            </text>
                            <g className="sl-peak-node-hover group">
                              <title>Puncak Momen Maksimum: +{previewMpos} {symbols.moment}</title>
                              <circle cx="180" cy={Number(simplePeakY.toFixed(2))} r="11" fill="transparent" />
                              <circle
                                cx="180"
                                cy={Number(simplePeakY.toFixed(2))}
                                r="6"
                                className="fill-[#2563EB]/20 group-hover:fill-[#0EA5E9]/35 dark:fill-[#38BDF8]/25 dark:group-hover:fill-amber-400/35 transition-colors duration-200"
                              />
                              <circle
                                cx="180"
                                cy={Number(simplePeakY.toFixed(2))}
                                r="3.4"
                                stroke="#FFFFFF"
                                strokeWidth="1.2"
                                className="fill-[#2563EB] group-hover:fill-[#0EA5E9] dark:fill-[#38BDF8] dark:group-hover:fill-amber-400 transition-colors duration-200"
                              />
                            </g>
                          </>
                        ) : (
                          <>
                            <path
                              d={`M 34 ${fixedHogAY.toFixed(2)} Q 180 ${fixedCtrlY.toFixed(2)} 326 ${fixedHogBY.toFixed(2)} L 326 ${bmdAxisY} L 34 ${bmdAxisY} Z`}
                              fill={cadMomentFill}
                              stroke={cadBeamStroke}
                              strokeWidth="1.8"
                            />
                            <text
                              x="42"
                              y={Number(Math.min(bmdAxisY - 6, fixedHogAY + 10).toFixed(2))}
                              fontSize="8.5"
                              fontFamily="JetBrains Mono, monospace"
                              fill={cadBeamStroke}
                              fontWeight="700"
                            >
                              -{previewMnegA}
                            </text>
                            <text
                              x="180"
                              y={Number((fixedSagY + 14).toFixed(2))}
                              textAnchor="middle"
                              fontSize="8.5"
                              fontFamily="JetBrains Mono, monospace"
                              fill={cadBeamStroke}
                              fontWeight="700"
                            >
                              +{previewMpos}
                            </text>
                            <g className="sl-peak-node-hover group">
                              <title>Momen Lapangan Positif: +{previewMpos} {symbols.moment}</title>
                              <circle cx="180" cy={Number(fixedSagY.toFixed(2))} r="11" fill="transparent" />
                              <circle
                                cx="180"
                                cy={Number(fixedSagY.toFixed(2))}
                                r="5.5"
                                className="fill-[#2563EB]/20 group-hover:fill-[#0EA5E9]/35 dark:fill-[#38BDF8]/25 dark:group-hover:fill-amber-400/35 transition-colors duration-200"
                              />
                              <circle
                                cx="180"
                                cy={Number(fixedSagY.toFixed(2))}
                                r="3.2"
                                stroke="#FFFFFF"
                                strokeWidth="1.2"
                                className="fill-[#2563EB] group-hover:fill-[#0EA5E9] dark:fill-[#38BDF8] dark:group-hover:fill-amber-400 transition-colors duration-200"
                              />
                            </g>
                            <g className="sl-peak-node-hover group">
                              <title>Momen Tumpuan Negatif: -{previewMnegA} {symbols.moment}</title>
                              <circle cx="34" cy={Number(fixedHogAY.toFixed(2))} r="10" fill="transparent" />
                              <circle
                                cx="34"
                                cy={Number(fixedHogAY.toFixed(2))}
                                r="3.2"
                                stroke="#FFFFFF"
                                strokeWidth="1.1"
                                className="fill-[#2563EB] group-hover:fill-amber-500 dark:fill-[#38BDF8] dark:group-hover:fill-amber-400 transition-colors duration-200"
                              />
                            </g>
                            <g className="sl-peak-node-hover group">
                              <title>Momen Tumpuan Negatif: -{previewMnegB} {symbols.moment}</title>
                              <circle cx="326" cy={Number(fixedHogBY.toFixed(2))} r="10" fill="transparent" />
                              <circle
                                cx="326"
                                cy={Number(fixedHogBY.toFixed(2))}
                                r="3.2"
                                stroke="#FFFFFF"
                                strokeWidth="1.1"
                                className="fill-[#2563EB] group-hover:fill-amber-500 dark:fill-[#38BDF8] dark:group-hover:fill-amber-400 transition-colors duration-200"
                              />
                            </g>
                          </>
                        )}

                        {/* Interactive Crosshair Probe Line & Live Tracking Nodes */}
                        {probeRatio !== null && (
                          <g pointerEvents="none">
                            <line
                              x1={Number(probeSvgX.toFixed(2))}
                              y1="24"
                              x2={Number(probeSvgX.toFixed(2))}
                              y2="216"
                              stroke={isDark ? '#38BDF8' : '#2563EB'}
                              strokeWidth="1"
                              strokeDasharray="3 2.5"
                              strokeOpacity="0.75"
                            />
                            <circle
                              cx={Number(probeSvgX.toFixed(2))}
                              cy={Number(probeSfdY.toFixed(2))}
                              r="3.2"
                              fill="#0EA5E9"
                              stroke="#FFFFFF"
                              strokeWidth="1.1"
                            />
                            <circle
                              cx={Number(probeSvgX.toFixed(2))}
                              cy={Number(probeBmdY.toFixed(2))}
                              r="3.4"
                              fill={isDark ? '#F59E0B' : '#2563EB'}
                              stroke="#FFFFFF"
                              strokeWidth="1.1"
                            />
                          </g>
                        )}
                      </svg>

                      {/* Live Cursor Crosshair Telemetry & Demo Scope Footer */}
                      <div className="pt-1.5 border-t border-slate-200/70 dark:border-white/10 space-y-1">
                        {probeData ? (
                          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[10.5px] font-mono tabular-nums text-[#0F172A] dark:text-slate-100">
                            <span className="inline-flex items-center gap-1 text-[#2563EB] dark:text-[#38BDF8] font-semibold">
                              <Crosshair className="w-3 h-3 shrink-0" />
                              x = {convertLength(probeData.x).toFixed(2)} {symbols.length}
                            </span>
                            <div className="flex flex-wrap items-center gap-2.5">
                              <span>
                                V = {probeData.V >= 0 ? '+' : ''}
                                {convertForce(probeData.V).toFixed(1)} {symbols.force}
                              </span>
                              <span>
                                M = {probeData.M >= 0 ? '+' : ''}
                                {convertMoment(probeData.M).toFixed(1)} {symbols.moment}
                              </span>
                              <span>
                                δ = {convertDim(probeData.deflMm).toFixed(2)} {symbols.dim}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono text-[#64748B] dark:text-slate-400">
                            <span className="inline-flex items-center gap-1">
                              <Crosshair className="w-3 h-3 text-[#2563EB] dark:text-[#38BDF8] shrink-0" />
                              {quickLoadMode === 'point'
                                ? tr('Arahkan kursor untuk cek titik x · Seret panah P untuk geser posisi', 'Hover to inspect point x · Drag arrow P to move position')
                                : tr('Arahkan kursor ke diagram untuk cek V(x), M(x) & δ(x)', 'Hover over diagram to inspect V(x), M(x) & δ(x)')}
                            </span>
                          </div>
                        )}
                        <div className="text-[10px] text-[#64748B] dark:text-slate-400 flex items-center justify-between gap-2">
                          <span>
                            {tr(
                              'Mode demo pratinjau (1 beban) · Multi-beban, trapesium & moving load ada di Analisis Penuh',
                              'Preview demo mode (1 load) · Multi-load, trapezoidal & moving load available in Full Analysis'
                            )}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Precision Monospace Results Readout */}
                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <div className="p-3 rounded-xl border border-slate-200/80 dark:border-white/10 bg-[#F8FAFC]/80 dark:bg-white/5">
                        <div className="text-[10px] font-mono uppercase text-[#64748B] dark:text-slate-400">
                          {quickLoadMode === 'cantilever'
                            ? tr('Reaksi & Momen Jepit', 'Reaction & Fixed Moment')
                            : Math.abs(quickCalc.ra - quickCalc.rb) < 0.05
                            ? tr('Reaksi Ra = Rb', 'Reaction Ra = Rb')
                            : tr('Reaksi Ra | Rb', 'Reactions Ra | Rb')}
                        </div>
                        <div className="font-mono font-bold text-sm text-[#0F172A] dark:text-white mt-0.5 tabular-nums">
                          {quickLoadMode === 'cantilever'
                            ? `${previewRa} ${symbols.force}`
                            : Math.abs(quickCalc.ra - quickCalc.rb) < 0.05
                            ? `${previewRa} ${symbols.force}`
                            : `${previewRa} | ${previewRb} ${symbols.force}`}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl border border-slate-200/80 dark:border-white/10 bg-[#F8FAFC]/80 dark:bg-white/5">
                        <div className="text-[10px] font-mono uppercase text-[#64748B] dark:text-slate-400">
                          {tr('Momen Ekstrem', 'Extreme Moment')}
                        </div>
                        <div className="font-mono font-bold text-sm text-[#0F172A] dark:text-white mt-0.5 tabular-nums">
                          {previewMextremePrefix}{previewMextremeAbs} {symbols.moment}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl border border-slate-200/80 dark:border-white/10 bg-[#F8FAFC]/80 dark:bg-white/5 col-span-2 flex items-center justify-between">
                        <div>
                          <div className="text-[10px] font-mono uppercase text-[#64748B] dark:text-slate-400">
                            {tr('Defleksi Maks (EI = 25.000 kN·m²)', 'Max Deflection (EI = 25,000 kN·m²)')}
                          </div>
                          <div className="font-mono font-bold text-sm text-[#0F172A] dark:text-white mt-0.5 tabular-nums">
                            {previewDeflection} {symbols.dim}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-[10px] font-mono text-[#64748B] dark:text-slate-400">{quickCalc.allowLabel}</div>
                          <div
                            className={`text-xs font-mono font-bold tabular-nums ${
                              deflectionRatioPct <= 100
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-rose-700 dark:text-rose-400'
                            }`}
                          >
                            {deflectionRatioPct}% ({previewAllowDefl} {symbols.dim})
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Primary Workspace CTAs */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setStructuralInitialType('beam');
                          setBeamInitialPreset(
                            quickLoadMode === 'cantilever'
                              ? 'cantilever'
                              : heroPreviewCase === 'fixed'
                              ? 'fixed_fixed_udl'
                              : undefined
                          );
                          setActiveView('structural');
                        }}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#1E1E1E] hover:bg-[#2563EB] text-white dark:bg-white dark:text-slate-950 dark:hover:bg-[#38BDF8] text-xs font-semibold transition-all duration-300 hover:scale-[1.02] active:scale-[0.98] cursor-pointer whitespace-nowrap"
                      >
                        <span>{tr('Buka di Analisis Penuh', 'Open in Full Analysis')}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleGlobalSearchNavigate('concrete', {
                            concreteSubModule: 'analysis',
                            concreteSectionType: 'rectangular_single'
                          })
                        }
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-white hover:bg-[#F1F5F9] dark:bg-white/10 dark:hover:bg-white/15 border border-[#E2E8F0] dark:border-white/15 text-[#0F172A] dark:text-white text-xs font-semibold transition-all duration-300 hover:scale-[1.02] active:scale-[0.98] cursor-pointer whitespace-nowrap"
                      >
                        <Columns className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#38BDF8]" />
                        <span>{tr('Desain Penampang', 'Section Design')}</span>
                      </button>
                    </div>
                  </div>
                </aside>
              </div>
            </section>
          </>
        )}

        {/* Sub-Views (100% Preserved inside clean workspace container) */}
        {activeView !== 'dashboard' && (
          <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-8 py-6">
            {activeView === 'structural' && (
              <StructuralAnalysisModule
                currentUser={currentUser}
                onBackToDashboard={() => setActiveView('dashboard')}
                initialType={structuralInitialType}
                initialPreset={beamInitialPreset}
              />
            )}

            {activeView === 'concrete' && (
              <ConcreteDesignModule
                currentUser={currentUser}
                onBackToDashboard={() => setActiveView('dashboard')}
                initialSubModule={concreteInitialSubModule}
                initialSectionType={concreteInitialSectionType}
              />
            )}

            {activeView === 'history' && (
              <HistoryView
                currentUser={currentUser}
                onOpenRecord={rec => {
                  if (rec.category === 'structural_analysis') setActiveView('structural');
                  else setActiveView('concrete');
                }}
              />
            )}

            {activeView === 'docs' && <DocumentationView />}

            {activeView === 'admin' && (
              <AdminDashboard
                currentUser={currentUser}
                onClose={() => setActiveView('dashboard')}
              />
            )}
          </div>
        )}
      </main>

      {/* Secret Owner Authentication Modal */}
      {showOwnerModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/35 dark:bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-white/80 dark:border-white/15 rounded-[24px] p-6 max-w-md w-full shadow-[0_20px_60px_rgba(15,23,42,0.18)] dark:shadow-[0_20px_60px_rgba(0,0,0,0.65)] relative text-[#0F172A] dark:text-slate-100 space-y-4 transition-all duration-300">
            <button
              onClick={() => setShowOwnerModal(false)}
              className="absolute top-4 right-4 text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-[14px] bg-sky-50 dark:bg-sky-500/15 border border-sky-200 dark:border-sky-400/30 flex items-center justify-center text-[#2563EB] dark:text-[#38BDF8]">
                <Key className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#0F172A] dark:text-white">{tr('Verifikasi Pemilik Web', 'Web Owner Verification')}</h3>
                <p className="text-xs text-[#64748B] dark:text-slate-400">{tr('Akses khusus pemilik untuk memantau pengunjung & analitik', 'Owner-only access to monitor visitors & analytics')}</p>
              </div>
            </div>

            {ownerPinError && (
              <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-400/30 text-rose-700 dark:text-rose-300 text-xs">
                {ownerPinError}
              </div>
            )}

            <form onSubmit={handleVerifyOwnerPin} className="space-y-4">
              <div>
                <label className="block text-xs font-mono text-[#475569] dark:text-slate-300 mb-1">
                  {tr('Masukkan PIN / Sandi Pemilik:', 'Enter Owner PIN / Password:')}
                </label>
                <input
                  type="password"
                  autoFocus
                  value={ownerPinInput}
                  onChange={e => {
                    setOwnerPinInput(e.target.value);
                    setOwnerPinError(null);
                  }}
                  placeholder={language === 'en' ? 'Default PIN: admin2026' : 'PIN Default: admin2026'}
                  className="w-full bg-white dark:bg-slate-950/70 border border-[#E2E8F0] dark:border-white/15 rounded-xl px-3 py-2 text-[#0F172A] dark:text-white font-mono text-sm focus:outline-none focus:border-[#2563EB] dark:focus:border-[#38BDF8] transition-colors"
                />
              </div>

              <div className="bg-[#F8FAFC] dark:bg-white/5 p-3 rounded-xl border border-[#E2E8F0] dark:border-white/10 text-[11px] text-[#64748B] dark:text-slate-400 space-y-1">
                <p className="font-semibold text-[#0F172A] dark:text-white">{tr('Akses Rahasia Pemilik:', 'Private Owner Access:')}</p>
                <p>• {tr('PIN Default:', 'Default PIN:')} <code className="text-[#2563EB] dark:text-[#38BDF8] font-mono font-bold bg-white dark:bg-slate-950 px-1.5 py-0.5 rounded border border-[#E2E8F0] dark:border-white/15">admin2026</code></p>
                <p>• {tr('Setelah diverifikasi, perangkat Anda otomatis mengingat status Pemilik.', 'Once verified, your device automatically remembers Owner status.')}</p>
                <p>• {tr('Pengunjung umum yang membuka web tidak akan melihat tombol monitoring.', 'General visitors will not see the monitoring button.')}</p>
              </div>

              <div className="flex gap-2 justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setShowOwnerModal(false)}
                  className="px-4 py-2 rounded-full bg-[#F1F5F9] hover:bg-[#E2E8F0] dark:bg-white/10 dark:hover:bg-white/15 text-[#475569] dark:text-slate-300 text-xs font-medium transition-colors cursor-pointer"
                >
                  {tr('Batal', 'Cancel')}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-full bg-[#1E1E1E] hover:bg-[#2563EB] text-white dark:bg-white dark:text-slate-950 dark:hover:bg-[#38BDF8] font-semibold text-xs transition-all duration-300 flex items-center gap-1.5 cursor-pointer"
                >
                  <Unlock className="w-4 h-4" /> {tr('Buka Akses Pemilik', 'Unlock Owner Access')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
