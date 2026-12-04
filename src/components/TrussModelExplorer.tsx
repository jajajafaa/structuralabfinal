import React, { useState } from 'react';
import {
  TrussNode,
  TrussMember,
  TrussNodeLoad,
  SupportType
} from '../types/structural';
import { useUnits } from '../context/UnitContext';
import { useLanguage } from '../context/LanguageContext';
import {
  Layers,
  Plus,
  Trash2,
  Anchor,
  GitCommit,
  ArrowDown,
  Sparkles,
  ChevronRight,
  ChevronDown,
  Cpu
} from 'lucide-react';

interface TrussModelExplorerProps {
  nodes: TrussNode[];
  onUpdateNodes: (nodes: TrussNode[]) => void;
  members: TrussMember[];
  onUpdateMembers: (members: TrussMember[]) => void;
  loads: TrussNodeLoad[];
  onUpdateLoads: (loads: TrussNodeLoad[]) => void;
  onRunAnalysis: () => void;
  onLoadPreset: (preset: 'warren' | 'pratt' | 'howe' | 'roof' | 'cantilever') => void;
}

const parseNum = (val: string | number, fallback = 0): number => {
  if (typeof val === 'number') return isNaN(val) ? fallback : val;
  const cleaned = String(val).replace(',', '.');
  const num = parseFloat(cleaned);
  return isNaN(num) ? fallback : num;
};

export const TrussModelExplorer: React.FC<TrussModelExplorerProps> = ({
  nodes,
  onUpdateNodes,
  members,
  onUpdateMembers,
  loads,
  onUpdateLoads,
  onRunAnalysis,
  onLoadPreset
}) => {
  const {
    unitSystem,
    symbols,
    convertLength,
    convertArea,
    convertForce,
    convertStress,
    convertDistLoad,
    toSILength,
    toSIArea,
    toSIForce,
    toSIStress
  } = useUnits();
  const { tr } = useLanguage();

  const fmtDisp = (val: number, decimals = 2): string => {
    if (!Number.isFinite(val)) return '0';
    return String(Number(val.toFixed(decimals)));
  };

  const [activeTab, setActiveTab] = useState<'nodes' | 'members' | 'loads' | 'presets'>('nodes');

  // Add node form state (display units)
  const [newX, setNewX] = useState<string>('0');
  const [newY, setNewY] = useState<string>('0');
  const [newSupport, setNewSupport] = useState<SupportType | 'none'>('none');

  // Add member form state (display units)
  const [memberStart, setMemberStart] = useState<string>('');
  const [memberEnd, setMemberEnd] = useState<string>('');
  const [memberArea, setMemberArea] = useState<string>(() => fmtDisp(convertArea(1500), unitSystem === 'si' ? 0 : 2));
  const [memberE, setMemberE] = useState<string>(() => fmtDisp(convertStress(200000), 0));

  // Add load form state (display units)
  const [loadNodeId, setLoadNodeId] = useState<string>('');
  const [loadFy, setLoadFy] = useState<string>(() => fmtDisp(convertForce(-20), 2));
  const [loadFx, setLoadFx] = useState<string>('0');

  React.useEffect(() => {
    setMemberArea(fmtDisp(convertArea(1500), unitSystem === 'si' ? 0 : 2));
    setMemberE(fmtDisp(convertStress(200000), 0));
    setLoadFy(fmtDisp(convertForce(-20), 2));
  }, [unitSystem]);

  const handleAddNode = (e: React.FormEvent) => {
    e.preventDefault();
    const nextId = `node-${Date.now().toString(36)}`;
    const xDisp = parseNum(newX, 0);
    const yDisp = parseNum(newY, 0);
    const newNode: TrussNode = {
      id: nextId,
      x: toSILength(xDisp),
      y: toSILength(yDisp),
      support: newSupport === 'none' ? undefined : newSupport
    };
    onUpdateNodes([...nodes, newNode]);
    // increment x suggestion in display units
    setNewX(String(Number((xDisp + convertLength(2)).toFixed(2))));
  };

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberStart || !memberEnd || memberStart === memberEnd) return;
    const exists = members.some(
      m =>
        (m.nodeStartId === memberStart && m.nodeEndId === memberEnd) ||
        (m.nodeStartId === memberEnd && m.nodeEndId === memberStart)
    );
    if (exists) return;

    const areaSI = toSIArea(parseNum(memberArea, convertArea(1500)));
    const eSI = toSIStress(parseNum(memberE, convertStress(200000)));
    const newMem: TrussMember = {
      id: `m-${Date.now().toString(36)}`,
      nodeStartId: memberStart,
      nodeEndId: memberEnd,
      E: eSI > 0 ? eSI : 200000,
      A: areaSI > 0 ? areaSI : 1500
    };
    onUpdateMembers([...members, newMem]);
  };

  const handleDeleteNode = (nodeId: string) => {
    onUpdateNodes(nodes.filter(item => item.id !== nodeId));
    onUpdateMembers(members.filter(m => m.nodeStartId !== nodeId && m.nodeEndId !== nodeId));
    onUpdateLoads(loads.filter(l => l.nodeId !== nodeId));
    if (memberStart === nodeId) setMemberStart('');
    if (memberEnd === nodeId) setMemberEnd('');
    if (loadNodeId === nodeId) setLoadNodeId('');
  };

  const handleAddLoad = (e: React.FormEvent) => {
    e.preventDefault();
    if (!loadNodeId) return;
    const newLd: TrussNodeLoad = {
      id: `load-${Date.now().toString(36)}`,
      nodeId: loadNodeId,
      Fx: toSIForce(parseNum(loadFx, 0)),
      Fy: toSIForce(parseNum(loadFy, 0))
    };
    onUpdateLoads([...loads, newLd]);
  };

  return (
    <div className="w-full h-full bg-white dark:bg-slate-900/95 rounded-2xl border border-[#E2E8F0] dark:border-slate-800 shadow-xs dark:shadow-xl flex flex-col overflow-hidden text-xs text-[#334155] dark:text-slate-300 transition-colors duration-300">
      {/* Explorer Header */}
      <div className="bg-slate-50 dark:bg-slate-800/80 border-b border-[#E2E8F0] dark:border-slate-800 p-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#0284C7] dark:text-[#38BDF8]" />
          <h2 className="font-bold text-[#0F172A] dark:text-slate-100 uppercase tracking-wider text-[11px] font-mono">
            {tr('Model Explorer (Rangka Batang 2D)', 'Model Explorer (2D Truss)')}
          </h2>
        </div>
        <span className="text-[10px] font-mono bg-sky-50 dark:bg-sky-500/15 text-[#0284C7] dark:text-sky-300 px-1.5 py-0.5 rounded border border-sky-200 dark:border-sky-500/30 font-semibold">
          TRUSS CAD
        </span>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-4 bg-slate-100 dark:bg-slate-800/80 border-b border-[#E2E8F0] dark:border-slate-800 p-1 gap-1 text-[11px] font-medium">
        <button
          onClick={() => setActiveTab('nodes')}
          className={`py-1 rounded-md text-center transition cursor-pointer ${
            activeTab === 'nodes' ? 'bg-[#0284C7] dark:bg-sky-600 text-white font-semibold shadow-xs' : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
          }`}
        >
          {tr('Buhul', 'Nodes')} ({nodes.length})
        </button>
        <button
          onClick={() => setActiveTab('members')}
          className={`py-1 rounded-md text-center transition cursor-pointer ${
            activeTab === 'members' ? 'bg-emerald-600 text-white font-semibold shadow-xs' : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
          }`}
        >
          {tr('Batang', 'Members')} ({members.length})
        </button>
        <button
          onClick={() => setActiveTab('loads')}
          className={`py-1 rounded-md text-center transition cursor-pointer ${
            activeTab === 'loads' ? 'bg-amber-600 text-white font-semibold shadow-xs' : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
          }`}
        >
          {tr('Beban', 'Loads')} ({loads.length})
        </button>
        <button
          onClick={() => setActiveTab('presets')}
          className={`py-1 rounded-md text-center transition cursor-pointer ${
            activeTab === 'presets' ? 'bg-violet-600 text-white font-semibold shadow-xs' : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
          }`}
        >
          {tr('Preset', 'Presets')}
        </button>
      </div>

      {/* Tab Contents */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {/* TAB 1: NODES */}
        {activeTab === 'nodes' && (
          <div className="space-y-3">
            {/* Add Node Form */}
            <form onSubmit={handleAddNode} className="bg-slate-50 dark:bg-slate-800/80 border border-[#E2E8F0] dark:border-slate-700/70 p-2.5 rounded-xl space-y-2">
              <span className="text-[11px] font-bold text-[#0284C7] dark:text-[#38BDF8] flex items-center gap-1">
                <Plus className="w-3.5 h-3.5" /> {tr('Tambah Titik Buhul (Node)', 'Add Joint Node')}
              </span>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-[#475569] dark:text-slate-300 block">X ({symbols.length})</label>
                  <input
                    type="number"
                    step="any"
                    value={newX}
                    onChange={e => setNewX(e.target.value)}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1 text-[#0F172A] dark:text-white font-mono text-xs focus:border-[#0284C7] dark:focus:border-[#38BDF8] outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-[#475569] dark:text-slate-300 block">Y ({symbols.length})</label>
                  <input
                    type="number"
                    step="any"
                    value={newY}
                    onChange={e => setNewY(e.target.value)}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1 text-[#0F172A] dark:text-white font-mono text-xs focus:border-[#0284C7] dark:focus:border-[#38BDF8] outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="text-[10px] text-[#475569] dark:text-slate-300 block">{tr('Tumpuan', 'Support')}</label>
                <select
                  value={newSupport}
                  onChange={e => setNewSupport(e.target.value as any)}
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1 text-[#0F172A] dark:text-white font-mono text-xs focus:border-[#0284C7] dark:focus:border-[#38BDF8] outline-none"
                >
                  <option value="none">{tr('Bebas (Tidak ada tumpuan)', 'Free (No support)')}</option>
                  <option value="pin">{tr('Sendi (Pin Support - 2 Reaksi)', 'Pin Support (2 Reactions)')}</option>
                  <option value="roller">{tr('Rol (Roller Support - 1 Reaksi)', 'Roller Support (1 Reaction)')}</option>
                </select>
              </div>
              <button
                type="submit"
                className="w-full py-1.5 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] dark:bg-sky-600 dark:hover:bg-sky-500 text-white font-semibold text-xs transition cursor-pointer"
              >
                {tr('+ Tambah Buhul', '+ Add Node')}
              </button>
            </form>

            {/* Nodes List */}
            <div className="space-y-1.5">
              <span className="text-[10px] font-mono text-[#64748B] dark:text-slate-400 uppercase tracking-wider block">
                {tr('Daftar Titik Buhul', 'Joint Nodes List')} ({nodes.length}):
              </span>
              {nodes.length === 0 ? (
                <p className="text-[11px] text-[#64748B] dark:text-slate-400 italic p-2 text-center">
                  {tr('Belum ada titik buhul. Tambahkan buhul melalui formulir di atas atau klik langsung pada kanvas CAD.', 'No nodes yet. Add a node via the form above or click directly on the CAD canvas.')}
                </p>
              ) : (
                nodes.map((n, idx) => (
                  <div
                    key={n.id}
                    className="p-2 rounded-xl bg-slate-50/70 dark:bg-slate-800/80 border border-[#E2E8F0] dark:border-slate-700/70 hover:border-sky-300 dark:hover:border-sky-500/40 space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-[#0284C7] dark:text-[#38BDF8] font-mono text-xs">N{idx + 1}</span>
                        <span className="text-[#334155] dark:text-slate-300 font-mono text-[11px]">
                          ({fmtDisp(convertLength(n.x), 2)}{symbols.length}, {fmtDisp(convertLength(n.y), 2)}{symbols.length})
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => {
                            setMemberStart(n.id);
                            setActiveTab('members');
                          }}
                          className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 transition flex items-center gap-0.5 cursor-pointer"
                          title={tr('Tarik batang baru dari buhul ini', 'Draw a new member from this node')}
                        >
                          <GitCommit className="w-2.5 h-2.5" /> {tr('+Batang', '+Member')}
                        </button>
                        <button
                          onClick={() => handleDeleteNode(n.id)}
                          className="text-[#64748B] dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 p-0.5 cursor-pointer"
                          title={tr('Hapus buhul beserta batang & beban terkait', 'Delete node and connected members & loads')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {/* Support Switcher for this Node */}
                    <div className="flex items-center justify-between text-[10px] bg-white dark:bg-slate-900 px-2 py-1 rounded-lg border border-[#E2E8F0] dark:border-slate-700">
                      <span className="text-[#64748B] dark:text-slate-400 font-mono">{tr('Tumpuan:', 'Support:')}</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateNodes(nodes.map(item => item.id === n.id ? { ...item, support: undefined } : item));
                          }}
                          className={`px-1.5 py-0.5 rounded transition cursor-pointer ${
                            !n.support ? 'bg-slate-200 dark:bg-slate-700 text-[#0F172A] dark:text-white font-bold' : 'text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
                          }`}
                        >
                          {tr('Bebas', 'Free')}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateNodes(nodes.map(item => item.id === n.id ? { ...item, support: 'pin' } : item));
                          }}
                          className={`px-1.5 py-0.5 rounded transition cursor-pointer ${
                            n.support === 'pin' ? 'bg-[#0284C7] dark:bg-sky-600 text-white font-bold shadow-xs' : 'text-[#64748B] dark:text-slate-400 hover:text-[#0284C7] dark:hover:text-[#38BDF8]'
                          }`}
                        >
                          ▲ {tr('Sendi', 'Pin')}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateNodes(nodes.map(item => item.id === n.id ? { ...item, support: 'roller' } : item));
                          }}
                          className={`px-1.5 py-0.5 rounded transition cursor-pointer ${
                            n.support === 'roller' ? 'bg-sky-600 text-white font-bold shadow-xs' : 'text-[#64748B] dark:text-slate-400 hover:text-sky-600 dark:hover:text-[#38BDF8]'
                          }`}
                        >
                          ◓ {tr('Rol', 'Roller')}
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB 2: MEMBERS */}
        {activeTab === 'members' && (
          <div className="space-y-3">
            {/* Add Member Form */}
            <form onSubmit={handleAddMember} className="bg-slate-50 dark:bg-slate-800/80 border border-[#E2E8F0] dark:border-slate-700/70 p-2.5 rounded-xl space-y-2">
              <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                <GitCommit className="w-3.5 h-3.5" /> {tr('Hubungkan Batang (Member)', 'Connect Member')}
              </span>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-[#475569] dark:text-slate-400 block">{tr('Buhul Awal', 'Start Node')}</label>
                  <select
                    value={memberStart}
                    onChange={e => setMemberStart(e.target.value)}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1 text-[#0F172A] dark:text-white font-mono text-xs focus:border-[#0284C7] dark:focus:border-[#38BDF8] outline-none"
                  >
                    <option value="">{tr('Pilih...', 'Select...')}</option>
                    {nodes.map((n, idx) => (
                      <option key={n.id} value={n.id}>
                        N{idx + 1} ({fmtDisp(convertLength(n.x), 2)}, {fmtDisp(convertLength(n.y), 2)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-[#475569] dark:text-slate-400 block">{tr('Buhul Akhir', 'End Node')}</label>
                  <select
                    value={memberEnd}
                    onChange={e => setMemberEnd(e.target.value)}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1 text-[#0F172A] dark:text-white font-mono text-xs focus:border-[#0284C7] dark:focus:border-[#38BDF8] outline-none"
                  >
                    <option value="">{tr('Pilih...', 'Select...')}</option>
                    {nodes.map((n, idx) => (
                      <option key={n.id} value={n.id}>
                        N{idx + 1} ({fmtDisp(convertLength(n.x), 2)}, {fmtDisp(convertLength(n.y), 2)})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {/* Member preview length */}
              {(() => {
                const nA = nodes.find(n => n.id === memberStart);
                const nB = nodes.find(n => n.id === memberEnd);
                if (nA && nB && nA.id !== nB.id) {
                  const len = Math.sqrt(Math.pow(nB.x - nA.x, 2) + Math.pow(nB.y - nA.y, 2));
                  return (
                    <div className="text-[11px] font-mono text-[#0284C7] dark:text-sky-300 bg-sky-50 dark:bg-sky-500/15 border border-sky-200 dark:border-sky-500/30 px-2 py-1 rounded flex items-center justify-between">
                      <span>{tr('Panjang Batang (L):', 'Member Length (L):')}</span>
                      <strong className="font-bold">{convertLength(len).toFixed(2)} {symbols.length}</strong>
                    </div>
                  );
                }
                return null;
              })()}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-[#475569] dark:text-slate-400 block">{tr('Luas', 'Area')} A ({symbols.area})</label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    value={memberArea}
                    onChange={e => setMemberArea(e.target.value)}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1 text-[#0F172A] dark:text-white font-mono text-xs focus:border-[#0284C7] dark:focus:border-[#38BDF8] outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-[#475569] dark:text-slate-400 block">Modulus E ({symbols.stress})</label>
                  <input
                    type="number"
                    step="any"
                    min="1"
                    value={memberE}
                    onChange={e => setMemberE(e.target.value)}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1 text-[#0F172A] dark:text-white font-mono text-xs focus:border-[#0284C7] dark:focus:border-[#38BDF8] outline-none"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={!memberStart || !memberEnd || memberStart === memberEnd}
                className="w-full py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 dark:disabled:bg-slate-700 disabled:text-slate-400 dark:disabled:text-slate-500 text-white font-semibold text-xs transition shadow-xs flex items-center justify-center gap-1 cursor-pointer"
              >
                <GitCommit className="w-3.5 h-3.5" /> {tr('+ Hubungkan Batang', '+ Connect Member')}
              </button>
            </form>

            {/* Members List */}
            <div className="space-y-1.5">
              <span className="text-[10px] font-mono text-[#64748B] dark:text-slate-400 uppercase tracking-wider block">
                {tr('Daftar Batang', 'Members List')} ({members.length}):
              </span>
              {members.length === 0 ? (
                <p className="text-[11px] text-[#64748B] dark:text-slate-400 italic p-2 text-center">{tr('Belum ada batang.', 'No members yet.')}</p>
              ) : (
                members.map((mem, idx) => {
                  const n1 = nodes.find(n => n.id === mem.nodeStartId);
                  const n2 = nodes.find(n => n.id === mem.nodeEndId);
                  const idx1 = nodes.findIndex(n => n.id === mem.nodeStartId) + 1;
                  const idx2 = nodes.findIndex(n => n.id === mem.nodeEndId) + 1;
                  const len = n1 && n2 ? Math.sqrt(Math.pow(n2.x - n1.x, 2) + Math.pow(n2.y - n1.y, 2)) : 0;
                  const eaPerL = len > 1e-6 ? ((mem.E * mem.A) / 1000) / len : 0; // kN/m

                  return (
                    <div
                      key={mem.id}
                      className="flex items-start justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-[#E2E8F0] dark:border-slate-700/70 hover:border-sky-300 dark:hover:border-sky-500/50 text-xs gap-2"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center flex-wrap gap-x-2">
                          <span className="font-bold text-emerald-700 dark:text-emerald-400 font-mono">M{idx + 1}</span>
                          <span className="text-[#0F172A] dark:text-slate-100 font-mono text-[11px] font-medium">
                            N{idx1} → N{idx2}
                          </span>
                          <span className="text-[#64748B] dark:text-slate-400 font-mono text-[10px]">
                            L = {convertLength(len).toFixed(2)} {symbols.length}
                          </span>
                        </div>
                        <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-[10px] font-mono text-[#475569] dark:text-slate-400">
                          <span>E = {fmtDisp(convertStress(mem.E), unitSystem === 'si' ? 0 : 1)} {symbols.stress}</span>
                          <span className="text-slate-300 dark:text-slate-600">•</span>
                          <span>A = {fmtDisp(convertArea(mem.A), unitSystem === 'si' ? 0 : 2)} {symbols.area}</span>
                          {eaPerL > 0 && (
                            <>
                              <span className="text-slate-300 dark:text-slate-600">•</span>
                              <span className="text-[#0284C7] dark:text-sky-400 font-semibold">
                                EA/L = {fmtDisp(convertDistLoad(eaPerL), 0)} {symbols.distLoad}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                      <button
                        onClick={() => onUpdateMembers(members.filter(item => item.id !== mem.id))}
                        className="text-[#64748B] dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 p-0.5 cursor-pointer shrink-0"
                        title={tr('Hapus batang', 'Delete member')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 3: LOADS */}
        {activeTab === 'loads' && (
          <div className="space-y-3">
            {/* Add Load Form */}
            <form onSubmit={handleAddLoad} className="bg-slate-50 dark:bg-slate-800/80 border border-[#E2E8F0] dark:border-slate-700/70 p-2.5 rounded-xl space-y-2">
              <span className="text-[11px] font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1">
                <ArrowDown className="w-3.5 h-3.5" /> {tr('Beri Beban Titik Buhul', 'Apply Joint Load')}
              </span>
              <div>
                <label className="text-[10px] text-[#475569] dark:text-slate-400 block">{tr('Titik Buhul Target', 'Target Node')}</label>
                <select
                  value={loadNodeId}
                  onChange={e => setLoadNodeId(e.target.value)}
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1 text-[#0F172A] dark:text-white font-mono text-xs focus:border-[#0284C7] dark:focus:border-[#38BDF8] outline-none"
                >
                  <option value="">{tr('Pilih buhul...', 'Select node...')}</option>
                  {nodes.map((n, idx) => (
                    <option key={n.id} value={n.id}>
                      N{idx + 1} ({fmtDisp(convertLength(n.x), 2)}{symbols.length}, {fmtDisp(convertLength(n.y), 2)}{symbols.length})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-[#475569] dark:text-slate-400 block">{tr(`Fy (${symbols.force}, negatif = bawah)`, `Fy (${symbols.force}, negative = down)`)}</label>
                  <input
                    type="number"
                    step="any"
                    value={loadFy}
                    onChange={e => setLoadFy(e.target.value)}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1 text-[#0F172A] dark:text-white font-mono text-xs focus:border-[#0284C7] dark:focus:border-[#38BDF8] outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-[#475569] dark:text-slate-400 block">{tr(`Fx (${symbols.force}, positif = kanan)`, `Fx (${symbols.force}, positive = right)`)}</label>
                  <input
                    type="number"
                    step="any"
                    value={loadFx}
                    onChange={e => setLoadFx(e.target.value)}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1 text-[#0F172A] dark:text-white font-mono text-xs focus:border-[#0284C7] dark:focus:border-[#38BDF8] outline-none"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={!loadNodeId}
                className="w-full py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:bg-slate-200 dark:disabled:bg-slate-700 disabled:text-slate-400 dark:disabled:text-slate-500 text-white font-semibold text-xs transition cursor-pointer"
              >
                {tr('+ Tambah Beban Buhul', '+ Add Joint Load')}
              </button>
            </form>

            {/* Loads List */}
            <div className="space-y-1">
              <span className="text-[10px] font-mono text-[#64748B] dark:text-slate-400 uppercase tracking-wider block">
                {tr('Daftar Beban Buhul', 'Joint Loads List')} ({loads.length}):
              </span>
              {loads.length === 0 ? (
                <p className="text-[11px] text-[#64748B] dark:text-slate-400 italic p-2 text-center">{tr('Belum ada beban.', 'No loads yet.')}</p>
              ) : (
                loads.map((ld, idx) => {
                  const nodeIndex = nodes.findIndex(n => n.id === ld.nodeId) + 1;
                  return (
                    <div
                      key={ld.id}
                      className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-[#E2E8F0] dark:border-slate-700/70 hover:border-sky-300 dark:hover:border-sky-500/50 text-xs"
                    >
                      <div>
                        <span className="font-bold text-amber-700 dark:text-amber-400 font-mono">P{idx + 1}</span>
                        <span className="text-[#0F172A] dark:text-slate-100 font-mono text-[11px] ml-2">{tr(`di N${nodeIndex}`, `at N${nodeIndex}`)}</span>
                        <span className="text-[#475569] dark:text-slate-400 font-mono text-[10px] ml-2">
                          Fy={fmtDisp(convertForce(ld.Fy), 2)}{symbols.force} {ld.Fx ? `Fx=${fmtDisp(convertForce(ld.Fx), 2)}${symbols.force}` : ''}
                        </span>
                      </div>
                      <button
                        onClick={() => onUpdateLoads(loads.filter(item => item.id !== ld.id))}
                        className="text-[#64748B] dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                        title={tr('Hapus beban', 'Delete load')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 4: PRESETS */}
        {activeTab === 'presets' && (
          <div className="space-y-2">
            <span className="text-[11px] font-mono text-violet-700 dark:text-violet-400 uppercase tracking-wider block font-bold">
              {tr('Koleksi Model Benchmark:', 'Benchmark Model Collection:')}
            </span>
            <button
              onClick={() => onLoadPreset('warren')}
              className="w-full text-left p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 hover:bg-sky-50 dark:hover:bg-sky-500/15 border border-[#E2E8F0] dark:border-slate-700/70 hover:border-sky-300 dark:hover:border-sky-500/40 transition cursor-pointer"
            >
              <div className="font-bold text-[#0F172A] dark:text-slate-100 text-xs">Warren Truss (8m)</div>
              <div className="text-[10px] text-[#475569] dark:text-slate-400">{tr('4 panel bentang 8m, beban 20kN di buhul bawah', '4 panels, 8m span, 20kN loads at bottom joints')}</div>
            </button>
            <button
              onClick={() => onLoadPreset('pratt')}
              className="w-full text-left p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 hover:bg-sky-50 dark:hover:bg-sky-500/15 border border-[#E2E8F0] dark:border-slate-700/70 hover:border-sky-300 dark:hover:border-sky-500/40 transition cursor-pointer"
            >
              <div className="font-bold text-[#0F172A] dark:text-slate-100 text-xs">Pratt Truss (12m)</div>
              <div className="text-[10px] text-[#475569] dark:text-slate-400">{tr('6 panel bentang 12m, beban 30kN di titik buhul', '6 panels, 12m span, 30kN nodal loads')}</div>
            </button>
            <button
              onClick={() => onLoadPreset('howe')}
              className="w-full text-left p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 hover:bg-sky-50 dark:hover:bg-sky-500/15 border border-[#E2E8F0] dark:border-slate-700/70 hover:border-sky-300 dark:hover:border-sky-500/40 transition cursor-pointer"
            >
              <div className="font-bold text-[#0F172A] dark:text-slate-100 text-xs">Howe Truss (12m)</div>
              <div className="text-[10px] text-[#475569] dark:text-slate-400">{tr('Diagonal miring ke tengah menahan gaya tekan', 'Diagonals sloping toward center resist compression')}</div>
            </button>
            <button
              onClick={() => onLoadPreset('roof')}
              className="w-full text-left p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 hover:bg-sky-50 dark:hover:bg-sky-500/15 border border-[#E2E8F0] dark:border-slate-700/70 hover:border-sky-300 dark:hover:border-sky-500/40 transition cursor-pointer"
            >
              <div className="font-bold text-[#0F172A] dark:text-slate-100 text-xs">{tr('Kuda-Kuda Atap Simetris', 'Symmetric Roof Truss')}</div>
              <div className="text-[10px] text-[#475569] dark:text-slate-400">{tr('Bentang 8m x tinggi 2m, beban gording 15kN', '8m span x 2m height, 15kN purlin loads')}</div>
            </button>
            <button
              onClick={() => onLoadPreset('cantilever')}
              className="w-full text-left p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 hover:bg-sky-50 dark:hover:bg-sky-500/15 border border-[#E2E8F0] dark:border-slate-700/70 hover:border-sky-300 dark:hover:border-sky-500/40 transition cursor-pointer"
            >
              <div className="font-bold text-[#0F172A] dark:text-slate-100 text-xs">{tr('Truss Kantilever (6m)', 'Cantilever Truss (6m)')}</div>
              <div className="text-[10px] text-[#475569] dark:text-slate-400">{tr('Terjepit di sisi kiri, beban ujung 25kN', 'Supported at left side, 25kN tip load')}</div>
            </button>
          </div>
        )}
      </div>

      {/* Bottom Run Action */}
      <div className="bg-slate-50 dark:bg-slate-800/80 border-t border-[#E2E8F0] dark:border-slate-800 p-2.5">
        <button
          onClick={onRunAnalysis}
          className="w-full py-2 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] dark:bg-sky-600 dark:hover:bg-sky-500 text-white font-semibold text-xs flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
        >
          <Cpu className="w-4 h-4 text-sky-100" /> {tr('Jalankan Analisis Rangka (Titik Buhul)', 'Run Truss Analysis (Method of Joints)')}
        </button>
      </div>
    </div>
  );
};
