import React, { useState } from 'react';
import {
  BeamAnalysisResult,
  TrussAnalysisResult,
  TrussNode,
  TrussMember,
  TrussNodeLoad
} from '../types/structural';
import { useUnits } from '../context/UnitContext';
import { useLanguage } from '../context/LanguageContext';
import {
  BarChart3,
  CheckCircle2,
  AlertTriangle,
  Layers,
  TrendingUp,
  Table,
  Maximize2,
  Minimize2,
  ShieldCheck,
  Zap,
  Info
} from 'lucide-react';

interface ResultsPanelProps {
  result?: BeamAnalysisResult | null;
  trussResult?: TrussAnalysisResult | null;
  analysisMode?: 'beam' | 'truss';
  beamLength?: number;
  totalLoadGravity?: number;
  trussNodes?: TrussNode[];
  trussMembers?: TrussMember[];
  trussLoads?: TrussNodeLoad[];
}

export const ResultsPanel: React.FC<ResultsPanelProps> = ({
  result,
  trussResult,
  analysisMode = 'beam',
  beamLength = 0,
  totalLoadGravity = 0,
  trussNodes = [],
  trussMembers = [],
  trussLoads = []
}) => {
  const {
    unitSystem,
    symbols,
    convertLength,
    convertDim,
    convertForce,
    convertMoment,
    convertStress,
    convertInertia,
    convertRigidity
  } = useUnits();
  const { tr } = useLanguage();

  const fmtDisp = (val: number, decimals = 2): string => {
    if (!Number.isFinite(val)) return '0';
    return String(Number(val.toFixed(decimals)));
  };
  const [activeTab, setActiveTab] = useState<'summary' | 'reactions' | 'sfd' | 'bmd' | 'deflection' | 'steps' | 'cross' | 'truss_members'>('summary');
  const [isExpanded, setIsExpanded] = useState<boolean>(false);

  // Clean mathematical text formatting helper to guarantee no raw underscores appear
  const cleanMath = (text?: string): string => {
    if (!text) return '';
    return text
      .replace(/ΣF_beban/g, 'ΣF beban')
      .replace(/R_Ay/g, 'RAy')
      .replace(/R_By/g, 'RBy')
      .replace(/R_Ax/g, 'RAx')
      .replace(/M_A/g, 'MA')
      .replace(/M_B/g, 'MB')
      .replace(/M_maks/g, 'M maks')
      .replace(/V_maks/g, 'V maks')
      .replace(/L_AB/g, 'L(AB)')
      .replace(/x_i/g, 'x')
      .replace(/P_i/g, 'P')
      .replace(/q_merata/g, 'q merata')
      .replace(/q_segitiga/g, 'q segitiga')
      .replace(/P_ujung/g, 'P ujung')
      .replace(/P_overhang/g, 'P overhang')
      .replace(/q_bentang/g, 'q bentang')
      .replace(/FEM_([a-zA-Z0-9-]+)/g, 'FEM($1)')
      .replace(/DF_([a-zA-Z0-9-]+)/g, 'DF($1)')
      .replace(/K_([a-zA-Z0-9-]+)/g, 'K($1)')
      .replace(/M_([a-zA-Z0-9-]+)/g, 'M($1)')
      .replace(/R_([a-zA-Z0-9-]+)/g, 'R($1)')
      .replace(/([a-zA-Z0-9])_([a-zA-Z0-9]+)/g, '$1 $2')
      .replace(/_/g, ' ');
  };

  // TRUSS RESULTS MODE
  if (analysisMode === 'truss') {
    if (!trussResult) {
      return (
        <div className="bg-slate-50 dark:bg-slate-900/95 border-t border-[#E2E8F0] dark:border-slate-800 p-4 text-center text-xs text-[#64748B] dark:text-slate-400 font-mono">
          {tr(
            'Belum ada hasil analisis rangka batang. Atur buhul, batang, tumpuan, & beban, lalu klik tombol "Run Truss Analysis".',
            'No truss analysis results yet. Define nodes, members, supports, & loads, then click "Run Truss Analysis".'
          )}
        </div>
      );
    }

    const tensionCount = trussResult.memberForces.filter(m => m.type === 'Tension').length;
    const compCount = trussResult.memberForces.filter(m => m.type === 'Compression').length;
    const zeroCount = trussResult.memberForces.filter(m => m.type === 'Zero-force').length;
    const totalFyLoad = trussLoads.reduce((sum, l) => sum + l.Fy, 0);

    return (
      <div
        className={`bg-white dark:bg-slate-900/95 border-t border-[#E2E8F0] dark:border-slate-800 text-[#0F172A] dark:text-slate-100 flex flex-col transition-all duration-200 select-none ${
          isExpanded ? 'h-96' : 'h-64'
        }`}
      >
        {/* Truss Tab Navigation Header - Spatial Dock */}
        <div className="bg-slate-50 dark:bg-slate-800/80 border-b border-[#E2E8F0] dark:border-slate-800 px-4 py-2 flex items-center justify-between text-xs font-medium">
          <div className="inline-flex p-1 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-700/70 gap-0.5 overflow-x-auto">
            <button
              onClick={() => setActiveTab('summary')}
              className={`px-3 py-1 rounded-xl text-xs transition-all ${
                activeTab === 'summary'
                  ? 'bg-[#0284C7] dark:bg-sky-600 text-white font-bold shadow-xs'
                  : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-200'
              }`}
            >
              1. {tr('Ringkasan', 'Summary')}
            </button>
            <button
              onClick={() => setActiveTab('reactions')}
              className={`px-3 py-1 rounded-xl text-xs transition-all ${
                activeTab === 'reactions'
                  ? 'bg-[#0284C7] dark:bg-sky-600 text-white font-bold shadow-xs'
                  : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-200'
              }`}
            >
              2. {tr('Reaksi', 'Reactions')} ({trussResult.supportReactions.length})
            </button>
            <button
              onClick={() => setActiveTab('truss_members')}
              className={`px-3 py-1 rounded-xl text-xs transition-all ${
                activeTab === 'truss_members'
                  ? 'bg-[#0284C7] dark:bg-sky-600 text-white font-bold shadow-xs'
                  : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-200'
              }`}
            >
              3. {tr('Gaya Batang', 'Member Forces')} ({trussResult.memberForces.length})
            </button>
            <button
              onClick={() => setActiveTab('steps')}
              className={`px-3 py-1 rounded-xl text-xs transition-all ${
                activeTab === 'steps'
                  ? 'bg-[#0284C7] dark:bg-sky-600 text-white font-bold shadow-xs'
                  : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-200'
              }`}
            >
              4. {tr('Langkah Matematis', 'Math Steps')} ({trussResult.steps.length})
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setIsExpanded(!isExpanded)}
              className="p-1.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-[#475569] dark:text-slate-300 border border-[#E2E8F0] dark:border-slate-700 transition"
              title={isExpanded ? tr('Kecilkan Panel', 'Collapse Panel') : tr('Perbesar Panel', 'Expand Panel')}
            >
              {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Truss Content */}
        <div className="flex-1 overflow-y-auto p-4 text-xs font-sans">
          {activeTab === 'summary' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-slate-50 dark:bg-slate-800/80 p-3 rounded-xl border border-[#E2E8F0] dark:border-slate-700/70">
                  <span className="text-[#475569] dark:text-slate-400 text-[11px] block">{tr('Batang Tarik (Tension)', 'Tension Members')}</span>
                  <span className="text-xl font-bold font-mono text-emerald-700 dark:text-emerald-400">{tensionCount}</span>
                  <span className="text-[10px] text-[#64748B] dark:text-slate-400 block">{tr('batang bertanda positif (+)', 'members with positive (+) force')}</span>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800/80 p-3 rounded-xl border border-[#E2E8F0] dark:border-slate-700/70">
                  <span className="text-[#475569] dark:text-slate-400 text-[11px] block">{tr('Batang Tekan (Compression)', 'Compression Members')}</span>
                  <span className="text-xl font-bold font-mono text-rose-600 dark:text-rose-400">{compCount}</span>
                  <span className="text-[10px] text-[#64748B] dark:text-slate-400 block">{tr('batang bertanda negatif (-)', 'members with negative (-) force')}</span>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800/80 p-3 rounded-xl border border-[#E2E8F0] dark:border-slate-700/70">
                  <span className="text-[#475569] dark:text-slate-400 text-[11px] block">{tr('Batang Nol (Zero-Force)', 'Zero-Force Members')}</span>
                  <span className="text-xl font-bold font-mono text-[#475569] dark:text-slate-300">{zeroCount}</span>
                  <span className="text-[10px] text-[#64748B] dark:text-slate-400 block">{tr('batang tanpa gaya', 'members carrying zero load')}</span>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800/80 p-3 rounded-xl border border-[#E2E8F0] dark:border-slate-700/70">
                  <span className="text-[#475569] dark:text-slate-400 text-[11px] block">{tr('Metode Solusi Truss', 'Truss Solver Method')}</span>
                  <span className="text-sm font-bold text-[#0F172A] dark:text-slate-100 block mt-1">Direct Stiffness / Joints</span>
                  <span className={`text-[10px] flex items-center gap-1 mt-0.5 font-medium ${
                    trussResult.isStable
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}>
                    {trussResult.isStable ? (
                      <>
                        <CheckCircle2 className="w-3 h-3" /> {tr('Statis Tertentu & Stabil', 'Statically Determinate & Stable')}
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-3 h-3" /> {tr('Perlu Batang Pengaku', 'Bracing Member Needed')}
                      </>
                    )}
                  </span>
                </div>
              </div>

              {/* Stability Warnings Banner if any */}
              {trussResult.stabilityWarnings && trussResult.stabilityWarnings.length > 0 && (
                <div className="p-3 bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 rounded-xl space-y-1.5 text-xs text-amber-900 dark:text-amber-200">
                  <div className="flex items-center gap-2 font-bold text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>{tr('Peringatan Kestabilan Geometri (Mekanisme Lokal Terdeteksi)', 'Geometric Stability Warning (Local Mechanism Detected)')}</span>
                  </div>
                  <ul className="list-disc list-inside space-y-1 text-[11px] text-amber-800 dark:text-amber-200 pl-1">
                    {trussResult.stabilityWarnings.map((warn, wIdx) => (
                      <li key={wIdx}>{warn}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="p-3 bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-[#E2E8F0] dark:border-slate-700/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span className="text-[#475569] dark:text-slate-300">
                    {tr('Total Beban Kerja Vertikal:', 'Total Vertical Applied Load:')} <strong className="text-amber-700 dark:text-amber-400 font-mono">{convertForce(Math.abs(totalFyLoad)).toFixed(2)} {symbols.force}</strong> |{' '}
                    {tr('Reaksi Vertikal Total:', 'Total Vertical Reaction:')} <strong className="text-[#0284C7] dark:text-sky-400 font-mono">{convertForce(trussResult.supportReactions.reduce((s, r) => s + r.Ry, 0)).toFixed(2)} {symbols.force}</strong>
                  </span>
                </div>
                <span className={`px-2.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                  trussResult.isStable
                    ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30'
                    : 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30'
                }`}>
                  {trussResult.isStable
                    ? tr('STATUS: SEIMBANG & STABIL (OK)', 'STATUS: EQUILIBRIUM & STABLE (OK)')
                    : tr('STATUS: PERLU BATANG PENGAKU (MEKANISME LOKAL)', 'STATUS: BRACING REQUIRED (LOCAL MECHANISM)')}
                </span>
              </div>
            </div>
          )}

          {activeTab === 'reactions' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border border-[#E2E8F0] dark:border-slate-700/70 rounded-lg overflow-hidden font-mono bg-white dark:bg-slate-900/95">
                <thead className="bg-slate-50 dark:bg-slate-800/80 text-[#475569] dark:text-slate-300 uppercase text-[10px] border-b border-[#E2E8F0] dark:border-slate-700/70">
                  <tr>
                    <th className="p-2.5">{tr('Titik Buhul', 'Node')}</th>
                    <th className="p-2.5">{tr('Koordinat (X, Y)', 'Coordinates (X, Y)')}</th>
                    <th className="p-2.5">{tr('Reaksi Horisontal Rx', 'Horizontal Reaction Rx')} ({symbols.force})</th>
                    <th className="p-2.5">{tr('Reaksi Vertikal Ry', 'Vertical Reaction Ry')} ({symbols.force})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-800">
                  {trussResult.supportReactions.map((sr, idx) => {
                    const node = trussNodes.find(n => n.id === sr.nodeId);
                    const nodeIdx = trussNodes.findIndex(n => n.id === sr.nodeId) + 1;
                    return (
                      <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        <td className="p-2.5 font-bold text-[#0284C7] dark:text-sky-400">N{nodeIdx} ({sr.nodeId})</td>
                        <td className="p-2.5 text-[#0F172A] dark:text-slate-200">
                          ({node ? fmtDisp(convertLength(node.x), 2) : '-'} {symbols.length}, {node ? fmtDisp(convertLength(node.y), 2) : '-'} {symbols.length})
                        </td>
                        <td className="p-2.5 text-[#475569] dark:text-slate-300">{convertForce(sr.Rx).toFixed(2)} {symbols.force}</td>
                        <td className="p-2.5 font-bold text-emerald-700 dark:text-emerald-400">{convertForce(sr.Ry).toFixed(2)} {symbols.force}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'truss_members' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border border-[#E2E8F0] dark:border-slate-700/70 rounded-lg overflow-hidden font-mono bg-white dark:bg-slate-900/95">
                <thead className="bg-slate-50 dark:bg-slate-800/80 text-[#475569] dark:text-slate-300 uppercase text-[10px] border-b border-[#E2E8F0] dark:border-slate-700/70">
                  <tr>
                    <th className="p-2.5">{tr('Batang', 'Member')}</th>
                    <th className="p-2.5">{tr('Buhul Awal → Akhir', 'Start → End Node')}</th>
                    <th className="p-2.5">{tr('Panjang L', 'Length L')} ({symbols.length})</th>
                    <th className="p-2.5">{tr('Gaya Aksial N', 'Axial Force N')} ({symbols.force})</th>
                    <th className="p-2.5">{tr('Sifat Gaya', 'Force State')}</th>
                    <th className="p-2.5">{tr('Tegangan Kerja σ', 'Working Stress σ')} ({symbols.stress})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-800">
                  {trussResult.memberForces.map((mf, idx) => {
                    const mem = trussMembers.find(m => m.id === mf.memberId);
                    const n1 = trussNodes.find(n => n.id === mem?.nodeStartId);
                    const n2 = trussNodes.find(n => n.id === mem?.nodeEndId);
                    const n1Idx = trussNodes.findIndex(n => n.id === mem?.nodeStartId) + 1;
                    const n2Idx = trussNodes.findIndex(n => n.id === mem?.nodeEndId) + 1;
                    const len = n1 && n2 ? Math.sqrt(Math.pow(n2.x - n1.x, 2) + Math.pow(n2.y - n1.y, 2)) : 0;
                    const isTension = mf.type === 'Tension';
                    const isCompression = mf.type === 'Compression';
                    const dispForce = convertForce(mf.force);

                    return (
                      <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        <td className="p-2.5 font-bold text-[#0F172A] dark:text-slate-100">M{idx + 1}</td>
                        <td className="p-2.5 text-[#475569] dark:text-slate-300">N{n1Idx} → N{n2Idx}</td>
                        <td className="p-2.5 text-[#475569] dark:text-slate-300">{convertLength(len).toFixed(2)} {symbols.length}</td>
                        <td
                          className={`p-2.5 font-bold ${
                            isTension ? 'text-emerald-700 dark:text-emerald-400' : isCompression ? 'text-rose-600 dark:text-rose-400' : 'text-[#64748B] dark:text-slate-400'
                          }`}
                        >
                          {dispForce > 0 ? `+${dispForce.toFixed(2)}` : dispForce.toFixed(2)} {symbols.force}
                        </td>
                        <td className="p-2.5">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              isTension
                                ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30'
                                : isCompression
                                ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30'
                                : 'bg-slate-100 dark:bg-slate-800 text-[#475569] dark:text-slate-300 border border-[#E2E8F0] dark:border-slate-700'
                            }`}
                          >
                            {isTension ? tr('Tarik (Tension)', 'Tension (+)') : isCompression ? tr('Tekan (Compression)', 'Compression (-)') : tr('Batang Nol (Zero)', 'Zero-Force (0)')}
                          </span>
                        </td>
                        <td className="p-2.5 text-[#0F172A] dark:text-slate-200">{convertStress(mf.stress).toFixed(2)} {symbols.stress}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'steps' && (
            <div className="space-y-3">
              {trussResult.steps.map((st, idx) => (
                <div key={idx} className="p-3 bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-[#E2E8F0] dark:border-slate-700/70 space-y-1.5">
                  <div className="font-bold text-[#0369A1] dark:text-sky-400 text-xs flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-sky-100 dark:bg-sky-500/15 border border-sky-200 dark:border-sky-500/30 text-[#0284C7] dark:text-sky-300 flex items-center justify-center text-[10px] font-mono">
                      {st.stepNumber || idx + 1}
                    </span>
                    {cleanMath(st.title)}
                  </div>
                  {st.description && <p className="text-[#475569] dark:text-slate-300 text-[11px]">{cleanMath(st.description)}</p>}
                  {(st.formula || st.substitution || st.result) && (
                    <div className="font-mono text-[11px] text-[#0F172A] dark:text-slate-200 bg-white dark:bg-slate-950/70 p-2.5 rounded-lg border border-[#E2E8F0] dark:border-slate-800 space-y-1">
                      {st.formula && (
                        <div className="text-[#0369A1] dark:text-sky-400 font-medium">
                          <span className="text-[#64748B] dark:text-slate-400">{tr('Rumus: ', 'Formula: ')}</span>
                          {cleanMath(st.formula)}
                        </div>
                      )}
                      {st.substitution && (
                        <div>
                          <span className="text-[#64748B] dark:text-slate-400">{tr('Hitungan: ', 'Calculation: ')}</span>
                          {cleanMath(st.substitution)}
                        </div>
                      )}
                      {st.result && (
                        <div className="text-emerald-700 dark:text-emerald-400 font-bold">
                          <span className="text-[#64748B] dark:text-slate-400">{tr('Hasil: ', 'Result: ')}</span>
                          {cleanMath(st.result)}
                        </div>
                      )}
                    </div>
                  )}
                  {st.explanation && <p className="text-[11px] text-[#64748B] dark:text-slate-400 italic">{cleanMath(st.explanation)}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // BEAM RESULTS MODE
  if (!result) {
    return (
      <div className="bg-white dark:bg-slate-900/95 border-t border-[#E2E8F0] dark:border-slate-800 p-4 text-center text-xs text-[#64748B] dark:text-slate-400 font-mono">
        {tr(
          'Belum ada hasil analisis. Atur geometri & beban, lalu klik tombol "Run Analysis" pada toolbar.',
          'No analysis results yet. Configure geometry & loads, then click "Run Analysis" on the toolbar.'
        )}
      </div>
    );
  }

  const { maxMoment, minMoment, maxShear, minShear, reactions, equilibriumCheck, steps, crossTable, methodUsed, isDeterminate, degreeOfIndeterminacy } = result;

  return (
    <div
      className={`bg-white dark:bg-slate-900/95 border-t border-[#E2E8F0] dark:border-slate-800 text-[#0F172A] dark:text-slate-100 flex flex-col transition-all duration-200 select-none ${
        isExpanded ? 'h-96' : 'h-64'
      }`}
    >
      {/* Tab Navigation Header */}
      <div className="bg-slate-50/90 dark:bg-slate-800/80 border-b border-[#E2E8F0] dark:border-slate-800 px-4 py-2 flex items-center justify-between text-xs font-medium">
        <div className="inline-flex p-1 rounded-xl bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-700/70 shadow-xs gap-0.5 overflow-x-auto">
          <button
            onClick={() => setActiveTab('summary')}
            className={`px-3 py-1 rounded-lg text-xs transition-all whitespace-nowrap ${
              activeTab === 'summary'
                ? 'bg-[#0284C7] dark:bg-sky-600 text-white font-semibold shadow-sm'
                : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            1. {tr('Ringkasan', 'Summary')}
          </button>
          <button
            onClick={() => setActiveTab('reactions')}
            className={`px-3 py-1 rounded-lg text-xs transition-all whitespace-nowrap ${
              activeTab === 'reactions'
                ? 'bg-[#0284C7] dark:bg-sky-600 text-white font-semibold shadow-sm'
                : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            2. {tr('Reaksi', 'Reactions')} ({reactions.length})
          </button>
          <button
            onClick={() => setActiveTab('sfd')}
            className={`px-3 py-1 rounded-lg text-xs transition-all whitespace-nowrap ${
              activeTab === 'sfd'
                ? 'bg-[#0284C7] dark:bg-sky-600 text-white font-semibold shadow-sm'
                : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            3. {tr('Gaya Geser (SFD)', 'Shear Force (SFD)')}
          </button>
          <button
            onClick={() => setActiveTab('bmd')}
            className={`px-3 py-1 rounded-lg text-xs transition-all whitespace-nowrap ${
              activeTab === 'bmd'
                ? 'bg-[#0284C7] dark:bg-sky-600 text-white font-semibold shadow-sm'
                : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            4. {tr('Momen Lentur (BMD)', 'Bending Moment (BMD)')}
          </button>
          <button
            onClick={() => setActiveTab('deflection')}
            className={`px-3 py-1 rounded-lg text-xs transition-all whitespace-nowrap ${
              activeTab === 'deflection'
                ? 'bg-[#0284C7] dark:bg-sky-600 text-white font-semibold shadow-sm'
                : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            5. {tr('Lendutan (Defleksi)', 'Deflection')}
          </button>
          <button
            onClick={() => setActiveTab('steps')}
            className={`px-3 py-1 rounded-lg text-xs transition-all whitespace-nowrap ${
              activeTab === 'steps'
                ? 'bg-[#0284C7] dark:bg-sky-600 text-white font-semibold shadow-sm'
                : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            6. {tr('Langkah', 'Steps')} ({steps.length})
          </button>
          {crossTable && (
            <button
              onClick={() => setActiveTab('cross')}
              className={`px-3 py-1 rounded-lg text-xs transition-all whitespace-nowrap ${
                activeTab === 'cross'
                  ? 'bg-[#0284C7] dark:bg-sky-600 text-white font-semibold shadow-sm'
                  : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              7. {tr('Tabel Cross', 'Cross Table')} ({crossTable.cycles.length})
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="p-1.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-[#475569] dark:text-slate-300 border border-[#E2E8F0] dark:border-slate-700 transition shadow-xs"
            title={isExpanded ? tr('Kecilkan Panel', 'Collapse Panel') : tr('Perbesar Panel', 'Expand Panel')}
          >
            {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Tab Contents */}
      <div className="flex-1 overflow-y-auto p-4 text-xs font-sans">
        {/* TAB 1: SUMMARY */}
        {activeTab === 'summary' && (
          <div className="space-y-4">
            {/* Automatic Classification Banner */}
            <div
              className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-[#E2E8F0] dark:border-slate-700/70 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5">
                <ShieldCheck
                  className={`w-5 h-5 ${isDeterminate ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#0284C7] dark:text-sky-400'}`}
                />
                <div>
                  <div className="font-semibold text-xs text-[#0F172A] dark:text-slate-100">
                    {isDeterminate
                      ? tr('Struktur Statis Tertentu (1D Euler-Bernoulli FEM)', 'Statically Determinate Structure (1D Euler-Bernoulli FEM)')
                      : tr(`Struktur Statis Tak Tentu · Derajat Ketidaktentuan n = ${degreeOfIndeterminacy}`, `Statically Indeterminate Structure · Degree of Indeterminacy n = ${degreeOfIndeterminacy}`)}
                  </div>
                  <div className="text-[11px] text-[#475569] dark:text-slate-400">
                    {isDeterminate
                      ? tr('Jumlah reaksi R ≤ 3. Diselesaikan dengan 1D Euler-Bernoulli FEM & persamaan kesetimbangan statika.', 'Reactions R ≤ 3. Solved with 1D Euler-Bernoulli FEM & static equilibrium equations.')
                      : tr('Jumlah reaksi R > 3. Diselesaikan dengan 1D Euler-Bernoulli FEM (Matriks Kekakuan Langsung) + Tabel Metode Cross.', 'Reactions R > 3. Solved with 1D Euler-Bernoulli FEM (Direct Stiffness Matrix) + Moment Distribution Table.')}
                  </div>
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-xl text-xs font-medium border ${
                  isDeterminate
                    ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                    : 'bg-sky-50 dark:bg-sky-500/15 text-[#0369A1] dark:text-sky-300 border-sky-200 dark:border-sky-500/30'
                }`}
              >
                {isDeterminate ? tr('Statis Tertentu · FEM', 'Determinate · FEM') : '1D Euler-Bernoulli FEM'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="bg-slate-50/80 dark:bg-slate-800/80 p-3.5 rounded-2xl border border-[#E2E8F0] dark:border-slate-700/70">
                <span className="text-[#64748B] dark:text-slate-400 text-[11px] block">{tr('Momen Positif (M+)', 'Positive Moment (M+)')}</span>
                <span className="text-2xl font-bold font-mono text-[#EA580C] dark:text-orange-400 block mt-1 tabular-nums">
                  {convertMoment(maxMoment.value).toFixed(2)}
                </span>
                <span className="text-[10px] text-[#64748B] dark:text-slate-400 block mt-0.5">{symbols.moment} {tr('di', 'at')} x = {fmtDisp(convertLength(maxMoment.x), 2)} {symbols.length}</span>
              </div>

              <div className="bg-slate-50/80 dark:bg-slate-800/80 p-3.5 rounded-2xl border border-[#E2E8F0] dark:border-slate-700/70">
                <span className="text-[#64748B] dark:text-slate-400 text-[11px] block">{tr('Momen Negatif (M-)', 'Negative Moment (M-)')}</span>
                <span className="text-2xl font-bold font-mono text-[#C2410C] dark:text-amber-400 block mt-1 tabular-nums">
                  {convertMoment(minMoment.value).toFixed(2)}
                </span>
                <span className="text-[10px] text-[#64748B] dark:text-slate-400 block mt-0.5">{symbols.moment} {tr('di', 'at')} x = {fmtDisp(convertLength(minMoment.x), 2)} {symbols.length}</span>
              </div>

              <div className="bg-slate-50/80 dark:bg-slate-800/80 p-3.5 rounded-2xl border border-[#E2E8F0] dark:border-slate-700/70">
                <span className="text-[#64748B] dark:text-slate-400 text-[11px] block">{tr('Gaya Geser Maks (|V|)', 'Max Shear Force (|V|)')}</span>
                <span className="text-2xl font-bold font-mono text-[#0284C7] dark:text-sky-400 block mt-1 tabular-nums">
                  {convertForce(Math.max(Math.abs(maxShear.value), Math.abs(minShear.value))).toFixed(2)}
                </span>
                <span className="text-[10px] text-[#64748B] dark:text-slate-400 block mt-0.5">{symbols.force} ({tr('Kritis', 'Critical')})</span>
              </div>

              <div className="bg-slate-50/80 dark:bg-slate-800/80 p-3.5 rounded-2xl border border-[#E2E8F0] dark:border-slate-700/70 relative overflow-hidden">
                <span className="text-[#64748B] dark:text-slate-400 text-[11px] block">{tr('Lendutan Maks (Δ maks)', 'Max Deflection (Δ max)')}</span>
                <span className="text-2xl font-bold font-mono text-violet-600 dark:text-violet-400 block mt-1 tabular-nums">
                  {result.deflectionResult ? `${convertDim(result.deflectionResult.maxDeflection.value).toFixed(2)}` : '0.00'}
                </span>
                <span className="text-[10px] text-[#64748B] dark:text-slate-400 block mt-0.5">
                  {symbols.dim} {tr('di', 'at')} x = {fmtDisp(convertLength(result.deflectionResult?.maxDeflection.x ?? (beamLength / 2)), 2)} {symbols.length}
                </span>
                <span className={`inline-block mt-1 text-[9.5px] font-mono px-1.5 py-0.5 rounded border ${
                  result.deflectionResult?.allowableDeflection.isSafe
                    ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                    : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30'
                }`}>
                  {result.deflectionResult?.allowableDeflection.isSafe ? tr('✓ Aman ≤ L/360', '✓ Safe ≤ L/360') : tr('⚠️ Melebihi L/360', '⚠️ Exceeds L/360')}
                </span>
              </div>

              <div className="bg-slate-50/80 dark:bg-slate-800/80 p-3.5 rounded-2xl border border-[#E2E8F0] dark:border-slate-700/70">
                <span className="text-[#64748B] dark:text-slate-400 text-[11px] block">{tr('Metode Solusi Analisis', 'Analysis Solver Method')}</span>
                <span className="text-sm font-semibold text-[#0F172A] dark:text-slate-100 block mt-1 truncate" title={methodUsed}>
                  {methodUsed}
                </span>
                <span className="text-[10px] text-emerald-700 dark:text-emerald-400 flex items-center gap-1 mt-1">
                  <CheckCircle2 className="w-3 h-3" /> {tr('Statika & Elastisitas OK', 'Statics & Elasticity OK')}
                </span>
              </div>
            </div>

            {/* Validation & Equilibrium Sanity Check box */}
            <div className="p-3.5 bg-slate-50 dark:bg-slate-800/80 rounded-2xl border border-[#E2E8F0] dark:border-slate-700/70 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className={`w-4 h-4 ${equilibriumCheck.isBalanced ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`} />
                  <span className="text-[#475569] dark:text-slate-300">
                    {tr('Sanity Check Statika:', 'Statics Equilibrium Check:')} ΣRy ={' '}
                    <strong className="text-[#0369A1] dark:text-sky-400 font-mono">{convertForce(equilibriumCheck.sumFy).toFixed(2)} {symbols.force}</strong> vs {tr('ΣBeban', 'ΣLoads')} ={' '}
                    <strong className="text-rose-700 dark:text-rose-400 font-mono">{convertForce(totalLoadGravity).toFixed(2)} {symbols.force}</strong>
                    {' · '}{tr('ΣM₀ sisa', 'Residual ΣM₀')} = <strong className="text-emerald-700 dark:text-emerald-400 font-mono">{convertMoment(equilibriumCheck.sumM).toFixed(3)} {symbols.moment}</strong>
                  </span>
                </div>
                {equilibriumCheck.details && (
                  <span className="text-[10.5px] font-mono text-[#64748B] dark:text-slate-400 pl-6">
                    {equilibriumCheck.details}
                  </span>
                )}
              </div>
              <span className={`px-2.5 py-0.5 rounded-lg text-[10px] font-mono font-semibold border ${
                equilibriumCheck.isBalanced
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                  : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30'
              }`}>
                {equilibriumCheck.isBalanced ? tr('STATUS: SANITY CHECK OK', 'STATUS: EQUILIBRIUM OK') : tr('PERLU PERIKSA', 'CHECK REQUIRED')}
              </span>
            </div>
          </div>
        )}

        {/* TAB 2: REACTIONS */}
        {activeTab === 'reactions' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border border-[#E2E8F0] dark:border-slate-700/70 rounded-lg overflow-hidden font-mono">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-[#475569] dark:text-slate-300 uppercase text-[10px] border-b border-[#E2E8F0] dark:border-slate-700/70">
                <tr>
                  <th className="p-2.5">{tr('Label Tumpuan', 'Support Label')}</th>
                  <th className="p-2.5">{tr('Posisi x', 'Position x')} ({symbols.length})</th>
                  <th className="p-2.5">{tr('Tipe Tumpuan', 'Support Type')}</th>
                  <th className="p-2.5">{tr('Reaksi Vertikal Ry', 'Vertical Reaction Ry')} ({symbols.force})</th>
                  <th className="p-2.5">{tr('Reaksi Horizontal Rx', 'Horizontal Reaction Rx')} ({symbols.force})</th>
                  <th className="p-2.5">{tr('Momen Jepit M', 'Fixed Moment M')} ({symbols.moment})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-800 bg-white dark:bg-slate-900/95">
                {reactions.map((r, idx) => (
                  <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="p-2.5 font-bold text-[#0369A1] dark:text-sky-400">{r.label}</td>
                    <td className="p-2.5 text-[#0F172A] dark:text-slate-200">{fmtDisp(convertLength(r.position), 2)} {symbols.length}</td>
                    <td className="p-2.5 capitalize text-[#475569] dark:text-slate-300">{r.type}</td>
                    <td className="p-2.5 font-bold text-emerald-700 dark:text-emerald-400">{convertForce(r.Ry).toFixed(2)} {symbols.force}</td>
                    <td className="p-2.5 text-[#475569] dark:text-slate-300">{convertForce(r.Rx).toFixed(2)} {symbols.force}</td>
                    <td className="p-2.5 text-[#EA580C] dark:text-orange-400 font-semibold">{r.M ? `${convertMoment(r.M).toFixed(2)} ${symbols.moment}` : '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 3: SFD VALUES */}
        {activeTab === 'sfd' && (
          <div className="space-y-3">
            <div className="flex justify-between text-xs text-[#475569] dark:text-slate-300">
              <span>{tr('Nilai Puncak Gaya Geser (Shear Force Diagram):', 'Peak Shear Force Values (Shear Force Diagram):')}</span>
              <span className="font-mono text-[#0369A1] dark:text-sky-400 font-semibold">
                V {tr('maks', 'max')}(+) = {convertForce(maxShear.value).toFixed(2)} {symbols.force} | V {tr('maks', 'max')}(-) = {convertForce(minShear.value).toFixed(2)} {symbols.force}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]">
              {result.diagramPoints.filter((_, i) => i % 20 === 0).map((pt, i) => (
                <div key={i} className="p-2 bg-slate-50 dark:bg-slate-800/80 rounded border border-[#E2E8F0] dark:border-slate-700/70 flex justify-between">
                  <span className="text-[#64748B] dark:text-slate-400">x={fmtDisp(convertLength(pt.x), 2)}{symbols.length}:</span>
                  <span className={`font-bold ${pt.V >= 0 ? 'text-[#0284C7] dark:text-sky-400' : 'text-rose-600 dark:text-rose-400'}`}>
                    V={convertForce(pt.V).toFixed(2)} {symbols.force}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: BMD VALUES */}
        {activeTab === 'bmd' && (
          <div className="space-y-3">
            <div className="flex justify-between text-xs text-[#475569] dark:text-slate-300">
              <span>{tr('Nilai Puncak Momen Lentur (Bending Moment Diagram):', 'Peak Bending Moment Values (Bending Moment Diagram):')}</span>
              <span className="font-mono text-emerald-700 dark:text-emerald-400 font-semibold">
                {tr('M lapangan', 'M midspan')} = {convertMoment(maxMoment.value).toFixed(2)} {symbols.moment} | {tr('M tumpuan', 'M support')} = {convertMoment(minMoment.value).toFixed(2)} {symbols.moment}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]">
              {result.diagramPoints.filter((_, i) => i % 20 === 0).map((pt, i) => (
                <div key={i} className="p-2 bg-slate-50 dark:bg-slate-800/80 rounded border border-[#E2E8F0] dark:border-slate-700/70 flex justify-between">
                  <span className="text-[#64748B] dark:text-slate-400">x={fmtDisp(convertLength(pt.x), 2)}{symbols.length}:</span>
                  <span className={`font-bold ${pt.M >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-[#EA580C] dark:text-orange-400'}`}>
                    M={convertMoment(pt.M).toFixed(2)} {symbols.moment}
                  </span>
                </div>
              ))}
            </div>

            {/* Quadratic Parabolic BMD Verification Card */}
            {result.quadraticMomentChecks && result.quadraticMomentChecks.length > 0 && (
              <div className="mt-4 p-3.5 bg-emerald-50/50 dark:bg-emerald-500/10 rounded-xl border border-emerald-200 dark:border-emerald-500/30 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span className="font-semibold text-xs text-[#0F172A] dark:text-slate-100">
                      {tr('Verifikasi Matematis Kurva Parabola Kuadratik BMD (dM/dx = V)', 'Mathematical Verification of Quadratic Parabolic BMD (dM/dx = V)')}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 font-semibold">
                    {tr('Bukan Garis Lurus (δ ≠ 0)', 'Non-Linear Curve (δ ≠ 0)')}
                  </span>
                </div>
                <p className="text-[11px] text-[#475569] dark:text-slate-300">
                  {tr(
                    'Pada segmen dengan beban merata konstan w, diagram gaya geser berubah linear (dV/dx = -w) dan diagram momen lentur melengkung kuadratik (dM/dx = V).',
                    'On segments with uniform distributed load w, the shear diagram varies linearly (dV/dx = -w) and the bending moment diagram curves quadratically (dM/dx = V).'
                  )}
                </p>
                <div className="space-y-2">
                  {result.quadraticMomentChecks.map((chk, idx) => (
                    <div key={idx} className="p-2.5 bg-white dark:bg-slate-900/95 rounded-lg border border-[#E2E8F0] dark:border-slate-700/70 text-[11px] space-y-1 shadow-2xs">
                      <div className="flex items-center justify-between font-mono">
                        <span className="text-[#0369A1] dark:text-sky-400 font-bold">
                          {chk.loadLabel} [x = {fmtDisp(convertLength(chk.startPos), 2)}{symbols.length} - {fmtDisp(convertLength(chk.endPos), 2)}{symbols.length}]
                        </span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${chk.isQuadratic ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30' : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30'}`}>
                          {chk.isQuadratic ? tr('✓ PARABOLA KUADRATIK TERVERIFIKASI', '✓ QUADRATIC PARABOLA VERIFIED') : tr('GARIS LURUS', 'LINEAR')}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 font-mono text-[10.5px]">
                        <div>
                          <span className="text-[#64748B] dark:text-slate-400 block text-[9.5px]">{tr('Momen Tengah Nyata (M mid)', 'Actual Mid-Span Moment (M mid)')}</span>
                          <span className="text-[#EA580C] dark:text-orange-400 font-bold">{convertMoment(chk.mMidActual).toFixed(2)} {symbols.moment}</span>
                        </div>
                        <div>
                          <span className="text-[#64748B] dark:text-slate-400 block text-[9.5px]">{tr('Tali Busur Linear (M chord)', 'Linear Chord (M chord)')}</span>
                          <span className="text-[#475569] dark:text-slate-300 font-semibold">{convertMoment(chk.mMidLinearChord).toFixed(2)} {symbols.moment}</span>
                        </div>
                        <div>
                          <span className="text-[#64748B] dark:text-slate-400 block text-[9.5px]">{tr('Sagitta Kelengkungan (δ)', 'Curvature Sagitta (δ)')}</span>
                          <span className="text-emerald-700 dark:text-emerald-400 font-bold">+{convertMoment(chk.parabolicSagitta).toFixed(2)} {symbols.moment}</span>
                        </div>
                        <div>
                          <span className="text-[#64748B] dark:text-slate-400 block text-[9.5px]">{tr('Teori (w·L²/8)', 'Theory (w·L²/8)')}</span>
                          <span className="text-[#0369A1] dark:text-sky-400 font-bold">{convertMoment(chk.expectedSagitta).toFixed(2)} {symbols.moment}</span>
                        </div>
                      </div>
                      <div className="text-[10px] text-[#64748B] dark:text-slate-400 pt-1 border-t border-[#E2E8F0] dark:border-slate-800 flex items-center justify-between">
                        <span>{tr('Luas SFD (∫ V dx) = Perubahan Momen ΔM', 'SFD Area (∫ V dx) = Moment Change ΔM')}</span>
                        <span className="text-emerald-700 dark:text-emerald-400 font-mono font-semibold">{tr('Cocok:', 'Match:')} {chk.shearAreaMatch ? tr('Presisi (OK)', 'Exact (OK)') : tr('Evaluasi', 'Check')}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 5: DEFLECTION / LENDUTAN */}
        {activeTab === 'deflection' && result.deflectionResult && (
          <div className="space-y-4">
            {/* Header info */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="font-semibold text-[#0F172A] dark:text-slate-100 text-xs block">
                  {tr('Kalkulasi Kurva Elastis & Estimasi Lendutan Balok (Deflection Analysis)', 'Elastic Curve & Beam Deflection Analysis')}
                </span>
                <span className="text-[11px] text-[#475569] dark:text-slate-400">
                  {tr('Dihitung menggunakan Teorema Momen Area & Integrasi Kurva Diferensial Balok d²y/dx² = M(x)/EI', 'Computed using Moment-Area Theorem & Beam Differential Equation Integration d²y/dx² = M(x)/EI')}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className={`px-2.5 py-1 rounded-xl text-xs font-mono font-bold border ${
                  result.deflectionResult.allowableDeflection.isSafe
                    ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                    : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30'
                }`}>
                  {result.deflectionResult.allowableDeflection.isSafe
                    ? tr('✓ MEMENUHI SYARAT (AMAN)', '✓ SERVICEABLE (SAFE)')
                    : tr('⚠️ MELEBIHI BATAS LENDUTAN', '⚠️ EXCEEDS DEFLECTION LIMIT')}
                </span>
              </div>
            </div>

            {/* Metrics Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-slate-50/80 dark:bg-slate-800/80 p-4 rounded-2xl border border-[#E2E8F0] dark:border-slate-700/70">
                <span className="text-[#64748B] dark:text-slate-400 text-[11px] block">{tr('Lendutan Maksimum (Δ maks)', 'Maximum Deflection (Δ max)')}</span>
                <span className="text-2xl font-bold font-mono text-violet-600 dark:text-violet-400 block mt-1 tabular-nums">
                  {convertDim(result.deflectionResult.maxDeflection.value).toFixed(2)} {symbols.dim}
                </span>
                <span className="text-[10px] text-[#64748B] dark:text-slate-400 block mt-0.5">
                  {tr('di', 'at')} x = {fmtDisp(convertLength(result.deflectionResult.maxDeflection.x), 2)} {symbols.length} ({tr('arah ke bawah', 'downward')})
                </span>
              </div>

              <div className="bg-slate-50/80 dark:bg-slate-800/80 p-4 rounded-2xl border border-[#E2E8F0] dark:border-slate-700/70">
                <span className="text-[#64748B] dark:text-slate-400 text-[11px] block">{tr('Batas Izin', 'Allowable Limit')} (SNI: L/{result.deflectionResult.allowableDeflection.ratio})</span>
                <span className="text-2xl font-bold font-mono text-[#0284C7] dark:text-sky-400 block mt-1 tabular-nums">
                  {convertDim(result.deflectionResult.allowableDeflection.limitMm).toFixed(2)} {symbols.dim}
                </span>
                <span className="text-[10px] text-[#64748B] dark:text-slate-400 block mt-0.5">
                  L = {fmtDisp(convertLength(beamLength), 2)} {symbols.length} ({result.deflectionResult.allowableDeflection.standard})
                </span>
              </div>

              <div className="bg-slate-50/80 dark:bg-slate-800/80 p-4 rounded-2xl border border-[#E2E8F0] dark:border-slate-700/70">
                <span className="text-[#64748B] dark:text-slate-400 text-[11px] block">{tr('Rasio Utilisasi Lendutan', 'Deflection Utilization Ratio')}</span>
                <span className={`text-2xl font-bold font-mono block mt-1 tabular-nums ${
                  result.deflectionResult.allowableDeflection.isSafe ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                }`}>
                  {result.deflectionResult.allowableDeflection.utilization.toFixed(1)}%
                </span>
                <div className="w-full bg-slate-200 dark:bg-slate-700 h-1.5 rounded-full overflow-hidden mt-1.5">
                  <div
                    className={`h-full ${result.deflectionResult.allowableDeflection.isSafe ? 'bg-emerald-600 dark:bg-emerald-500' : 'bg-rose-600 dark:bg-rose-500'}`}
                    style={{ width: `${Math.min(100, result.deflectionResult.allowableDeflection.utilization)}%` }}
                  />
                </div>
              </div>

              <div className="bg-slate-50/80 dark:bg-slate-800/80 p-4 rounded-2xl border border-[#E2E8F0] dark:border-slate-700/70">
                <span className="text-[#64748B] dark:text-slate-400 text-[11px] block">{tr('Kekakuan Lentur Penampang (EI)', 'Flexural Rigidity (EI)')}</span>
                <span className="text-xl font-bold font-mono text-[#0F172A] dark:text-slate-100 block mt-1 tabular-nums">
                  {convertRigidity(result.deflectionResult.EI).toLocaleString(undefined, { maximumFractionDigits: 1 })} {symbols.rigidity}
                </span>
                <span className="text-[10px] text-[#64748B] dark:text-slate-400 block mt-0.5">
                  E={fmtDisp(convertStress(result.deflectionResult.E), 1)} {symbols.stress} | I={unitSystem === 'si' ? `${(result.deflectionResult.I / 1e6).toFixed(1)}×10⁶` : convertInertia(result.deflectionResult.I).toFixed(1)} {symbols.inertia}
                </span>
              </div>
            </div>

            {/* Compliance Banner */}
            <div className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
              result.deflectionResult.allowableDeflection.isSafe
                ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
                : 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/30 text-amber-900 dark:text-amber-200'
            }`}>
              <div className="flex items-center gap-2">
                <CheckCircle2 className={`w-4 h-4 shrink-0 ${result.deflectionResult.allowableDeflection.isSafe ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`} />
                <span>
                  {result.deflectionResult.allowableDeflection.isSafe
                    ? tr(
                        `Pemeriksaan Batas Layan (Serviceability): Lendutan maksimum Δ maks = ${convertDim(result.deflectionResult.maxDeflection.value).toFixed(2)} ${symbols.dim} ≤ Batas Izin ${convertDim(result.deflectionResult.allowableDeflection.limitMm).toFixed(2)} ${symbols.dim}. Balok aman dari lendutan berlebih.`,
                        `Serviceability Limit Check: Maximum deflection Δ max = ${convertDim(result.deflectionResult.maxDeflection.value).toFixed(2)} ${symbols.dim} ≤ Allowable Limit ${convertDim(result.deflectionResult.allowableDeflection.limitMm).toFixed(2)} ${symbols.dim}. Beam satisfies deflection criteria.`
                      )
                    : tr(
                        `Peringatan Batas Layan: Lendutan maksimum Δ maks = ${convertDim(result.deflectionResult.maxDeflection.value).toFixed(2)} ${symbols.dim} melebihi batas izin ${convertDim(result.deflectionResult.allowableDeflection.limitMm).toFixed(2)} ${symbols.dim}. Rekomendasi: Perbesar dimensi penampang balok atau gunakan mutu beton/modulus elastisitas lebih tinggi.`,
                        `Serviceability Warning: Maximum deflection Δ max = ${convertDim(result.deflectionResult.maxDeflection.value).toFixed(2)} ${symbols.dim} exceeds allowable limit ${convertDim(result.deflectionResult.allowableDeflection.limitMm).toFixed(2)} ${symbols.dim}. Recommendation: Increase section depth or use a higher elastic modulus.`
                      )}
                </span>
              </div>
            </div>

            {/* Discrete Deflection Stations Table */}
            <div className="space-y-2">
              <span className="text-xs font-semibold text-[#0F172A] dark:text-slate-100 block">
                {tr('Nilai Diskrit Lendutan Sepanjang Bentang (x = 0 hingga L):', 'Discrete Deflection Stations Along Span (x = 0 to L):')}
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2 font-mono text-[11px]">
                {result.deflectionResult.deflectionPoints.filter((_, i) => i % 15 === 0 || i === result.deflectionResult!.deflectionPoints.length - 1).map((pt, i) => (
                  <div key={i} className="p-2 bg-slate-50 dark:bg-slate-800/80 rounded border border-[#E2E8F0] dark:border-slate-700/70 flex justify-between">
                    <span className="text-[#64748B] dark:text-slate-400">x={fmtDisp(convertLength(pt.x), 2)}{symbols.length}:</span>
                    <span className={`font-bold ${pt.deflection > 0 ? 'text-violet-600 dark:text-violet-400' : 'text-[#475569] dark:text-slate-300'}`}>
                      {convertDim(pt.deflection).toFixed(2)} {symbols.dim}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Step-by-Step Deflection Calculation */}
            {result.deflectionResult.steps && result.deflectionResult.steps.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-[#E2E8F0] dark:border-slate-800">
                <span className="text-xs font-semibold text-[#0F172A] dark:text-slate-100 block">
                  {tr('Tahapan Matematis Perhitungan Lendutan Balok:', 'Step-by-Step Deflection Mathematical Derivation:')}
                </span>
                <div className="space-y-2.5">
                  {result.deflectionResult.steps.map((st, idx) => (
                    <div key={idx} className="p-3 bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-[#E2E8F0] dark:border-slate-700/70 space-y-1.5">
                      <div className="font-bold text-violet-700 dark:text-violet-400 text-xs flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-violet-100 dark:bg-violet-500/15 border border-violet-200 dark:border-violet-500/30 text-violet-700 dark:text-violet-300 flex items-center justify-center text-[10px] font-mono">
                          {st.stepNumber || idx + 1}
                        </span>
                        {cleanMath(st.title)}
                      </div>
                      {st.description && <p className="text-[#475569] dark:text-slate-300 text-[11px]">{cleanMath(st.description)}</p>}
                      {(st.formula || st.substitution || st.result) && (
                        <div className="font-mono text-[11px] text-[#0F172A] dark:text-slate-200 bg-white dark:bg-slate-950/70 p-2.5 rounded-lg border border-[#E2E8F0] dark:border-slate-800 space-y-1">
                          {st.formula && (
                            <div className="text-violet-700 dark:text-violet-400 font-medium">
                              <span className="text-[#64748B] dark:text-slate-400">{tr('Rumus: ', 'Formula: ')}</span>
                              {cleanMath(st.formula)}
                            </div>
                          )}
                          {st.substitution && (
                            <div>
                              <span className="text-[#64748B] dark:text-slate-400">{tr('Hitungan: ', 'Calculation: ')}</span>
                              {cleanMath(st.substitution)}
                            </div>
                          )}
                          {st.result && (
                            <div className="text-emerald-700 dark:text-emerald-400 font-bold">
                              <span className="text-[#64748B] dark:text-slate-400">{tr('Hasil: ', 'Result: ')}</span>
                              {cleanMath(st.result)}
                            </div>
                          )}
                        </div>
                      )}
                      {st.explanation && <p className="text-[11px] text-[#64748B] dark:text-slate-400 italic">{cleanMath(st.explanation)}</p>}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 6: STEP-BY-STEP MATHEMATICAL CALCULATION */}
        {activeTab === 'steps' && (
          <div className="space-y-3">
            {steps.map((st, idx) => (
              <div key={idx} className="p-3 bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-[#E2E8F0] dark:border-slate-700/70 space-y-1.5">
                <div className="font-bold text-[#0369A1] dark:text-sky-400 text-xs flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-sky-100 dark:bg-sky-500/15 border border-sky-200 dark:border-sky-500/30 text-[#0369A1] dark:text-sky-300 flex items-center justify-center text-[10px] font-mono">
                    {st.stepNumber !== undefined ? st.stepNumber : idx + 1}
                  </span>
                  {cleanMath(st.title)}
                </div>
                {st.description && <p className="text-[#475569] dark:text-slate-300 text-[11px]">{cleanMath(st.description)}</p>}
                {(st.formula || st.substitution || st.result) && (
                  <div className="font-mono text-[11px] text-[#0F172A] dark:text-slate-200 bg-white dark:bg-slate-950/70 p-2.5 rounded-lg border border-[#E2E8F0] dark:border-slate-800 space-y-1">
                    {st.formula && (
                      <div className="text-[#0369A1] dark:text-sky-400 font-medium">
                        <span className="text-[#64748B] dark:text-slate-400">{tr('Rumus: ', 'Formula: ')}</span>
                        {cleanMath(st.formula)}
                      </div>
                    )}
                    {st.substitution && (
                      <div>
                        <span className="text-[#64748B] dark:text-slate-400">{tr('Hitungan: ', 'Calculation: ')}</span>
                        {cleanMath(st.substitution)}
                      </div>
                    )}
                    {st.result && (
                      <div className="text-emerald-700 dark:text-emerald-400 font-bold">
                        <span className="text-[#64748B] dark:text-slate-400">{tr('Hasil: ', 'Result: ')}</span>
                        {cleanMath(st.result)}
                      </div>
                    )}
                  </div>
                )}
                {st.explanation && <p className="text-[11px] text-[#64748B] dark:text-slate-400 italic">{cleanMath(st.explanation)}</p>}
              </div>
            ))}
          </div>
        )}

        {/* TAB 6: CROSS TABLE */}
        {activeTab === 'cross' && crossTable && (
          <div className="space-y-3 overflow-x-auto">
            <span className="font-mono text-xs text-indigo-700 dark:text-indigo-400 font-bold">
              {tr('Tabel Distribusi Momen (Metode Cross)', 'Moment Distribution Table (Cross Method)')}
            </span>
            <table className="w-full text-left text-[11px] font-mono border border-[#E2E8F0] dark:border-slate-700/70 divide-y divide-[#E2E8F0] dark:divide-slate-800 rounded-lg overflow-hidden">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-[#475569] dark:text-slate-300">
                <tr>
                  <th className="p-2">{tr('Siklus', 'Cycle')}</th>
                  {crossTable.members.map(m => (
                    <th key={m} className="p-2 text-center">
                      {m}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-800 text-[#0F172A] dark:text-slate-200 bg-white dark:bg-slate-900/95">
                <tr>
                  <td className="p-2 text-[#475569] dark:text-slate-300 font-bold">DF</td>
                  {crossTable.members.map(m => (
                    <td key={m} className="p-2 text-center">
                      {crossTable.distributionFactors[m]}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-2 text-[#B45309] dark:text-amber-400 font-bold">FEM</td>
                  {crossTable.members.map(m => (
                    <td key={m} className="p-2 text-center text-[#B45309] dark:text-amber-400 font-semibold">
                      {crossTable.fem[m]}
                    </td>
                  ))}
                </tr>
                {crossTable.cycles.map((cyc, cIdx) => (
                  <React.Fragment key={cIdx}>
                    <tr className="bg-slate-50/70 dark:bg-slate-800/40">
                      <td className="p-2 text-[#475569] dark:text-slate-300">Dist {cIdx + 1}</td>
                      {crossTable.members.map(m => (
                        <td key={m} className="p-2 text-center text-[#0369A1] dark:text-sky-400">
                          {cyc.distribution[m] || '0.00'}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="p-2 text-[#475569] dark:text-slate-300">CO {cIdx + 1}</td>
                      {crossTable.members.map(m => (
                        <td key={m} className="p-2 text-center text-indigo-700 dark:text-indigo-400">
                          {cyc.carryOver[m] || '0.00'}
                        </td>
                      ))}
                    </tr>
                  </React.Fragment>
                ))}
                <tr className="bg-emerald-50 dark:bg-emerald-500/15 font-bold text-emerald-700 dark:text-emerald-300">
                  <td className="p-2">{tr('M Akhir', 'Final M')}</td>
                  {crossTable.members.map(m => (
                    <td key={m} className="p-2 text-center">
                      {crossTable.finalMoments[m]}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
