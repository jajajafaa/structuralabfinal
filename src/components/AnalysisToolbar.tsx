import React from 'react';
import {
  FilePlus2,
  Save,
  MousePointer,
  Move,
  PlusCircle,
  Network,
  Anchor,
  Layers,
  Play,
  Maximize2,
  RefreshCw
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

interface AnalysisToolbarProps {
  activeTool: 'select' | 'move' | 'add_node' | 'add_member' | 'add_support' | 'add_load';
  onSelectTool: (tool: 'select' | 'move' | 'add_node' | 'add_member' | 'add_support' | 'add_load') => void;
  onNewModel: () => void;
  onSaveModel: () => void;
  onRunAnalysis: () => void;
  onResetView?: () => void;
  isAnalyzing?: boolean;
  modelSummaryText?: string;
}

export const AnalysisToolbar: React.FC<AnalysisToolbarProps> = ({
  activeTool,
  onSelectTool,
  onNewModel,
  onSaveModel,
  onRunAnalysis,
  onResetView,
  isAnalyzing = false,
  modelSummaryText = ''
}) => {
  const { tr } = useLanguage();

  return (
    <div className="bg-white dark:bg-slate-900/95 border border-[#E2E8F0] dark:border-slate-800 px-4 py-2.5 rounded-xl flex flex-wrap items-center justify-between gap-2 select-none shadow-sm dark:shadow-xl mb-3 transition-colors duration-300">
      {/* File & Edit Action Group */}
      <div className="flex items-center gap-1 bg-slate-100/80 dark:bg-slate-800/80 p-1 rounded-xl border border-[#E2E8F0] dark:border-slate-700/70">
        <button
          onClick={onNewModel}
          className="px-2.5 py-1.5 rounded-lg text-[#475569] dark:text-slate-200 hover:text-[#0F172A] dark:hover:text-white hover:bg-white dark:hover:bg-slate-700 transition flex items-center gap-1.5 text-xs font-medium cursor-pointer"
          title={tr('Model Baru (New Model)', 'New Model')}
        >
          <FilePlus2 className="w-3.5 h-3.5 text-[#0284C7] dark:text-[#38BDF8]" />
          <span className="hidden sm:inline">{tr('Baru', 'New')}</span>
        </button>

        <button
          onClick={onSaveModel}
          className="px-2.5 py-1.5 rounded-lg text-[#475569] dark:text-slate-200 hover:text-[#0F172A] dark:hover:text-white hover:bg-white dark:hover:bg-slate-700 transition flex items-center gap-1.5 text-xs font-medium cursor-pointer"
          title={tr('Simpan Model (Save Model)', 'Save Model')}
        >
          <Save className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          <span className="hidden sm:inline">{tr('Simpan', 'Save')}</span>
        </button>

        <div className="h-4 w-px bg-slate-300 dark:bg-slate-700 mx-1"></div>

        {/* CAD Interaction Tools */}
        <button
          onClick={() => onSelectTool('select')}
          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
            activeTool === 'select'
              ? 'bg-[#0284C7] dark:bg-sky-600 text-white font-semibold shadow-xs'
              : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white hover:bg-white dark:hover:bg-slate-700'
          }`}
          title={tr('Pilih Objek (Select)', 'Select Object')}
        >
          <MousePointer className="w-3.5 h-3.5" />
          <span className="hidden md:inline">{tr('Pilih', 'Select')}</span>
        </button>

        <button
          onClick={() => onSelectTool('move')}
          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
            activeTool === 'move'
              ? 'bg-[#0284C7] dark:bg-sky-600 text-white font-semibold shadow-xs'
              : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white hover:bg-white dark:hover:bg-slate-700'
          }`}
          title={tr('Geser / Pan Kanvas', 'Pan Canvas')}
        >
          <Move className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Pan</span>
        </button>

        <button
          onClick={() => onSelectTool('add_node')}
          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
            activeTool === 'add_node'
              ? 'bg-[#0284C7] dark:bg-sky-600 text-white font-semibold shadow-xs'
              : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white hover:bg-white dark:hover:bg-slate-700'
          }`}
          title={tr('Tambah Titik Buhul (Add Node)', 'Add Node / Joint')}
        >
          <PlusCircle className={`w-3.5 h-3.5 ${activeTool === 'add_node' ? 'text-white' : 'text-sky-600 dark:text-sky-400'}`} />
          <span className="hidden lg:inline">+ Node</span>
        </button>

        <button
          onClick={() => onSelectTool('add_member')}
          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
            activeTool === 'add_member'
              ? 'bg-[#0284C7] dark:bg-sky-600 text-white font-semibold shadow-xs'
              : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white hover:bg-white dark:hover:bg-slate-700'
          }`}
          title={tr('Tambah Elemen Batang (Add Member)', 'Add Member')}
        >
          <Network className={`w-3.5 h-3.5 ${activeTool === 'add_member' ? 'text-white' : 'text-indigo-600 dark:text-indigo-400'}`} />
          <span className="hidden lg:inline">{tr('+ Batang', '+ Member')}</span>
        </button>

        <button
          onClick={() => onSelectTool('add_support')}
          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
            activeTool === 'add_support'
              ? 'bg-[#0284C7] dark:bg-sky-600 text-white font-semibold shadow-xs'
              : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white hover:bg-white dark:hover:bg-slate-700'
          }`}
          title={tr('Tambah Tumpuan (Add Support)', 'Add Support')}
        >
          <Anchor className={`w-3.5 h-3.5 ${activeTool === 'add_support' ? 'text-white' : 'text-amber-600 dark:text-amber-400'}`} />
          <span className="hidden lg:inline">{tr('+ Tumpuan', '+ Support')}</span>
        </button>

        <button
          onClick={() => onSelectTool('add_load')}
          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
            activeTool === 'add_load'
              ? 'bg-[#0284C7] dark:bg-sky-600 text-white font-semibold shadow-xs'
              : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white hover:bg-white dark:hover:bg-slate-700'
          }`}
          title={tr('Tambah Beban Struktural (Add Load)', 'Add Structural Load')}
        >
          <Layers className={`w-3.5 h-3.5 ${activeTool === 'add_load' ? 'text-white' : 'text-rose-600 dark:text-rose-400'}`} />
          <span className="hidden lg:inline">{tr('+ Beban', '+ Load')}</span>
        </button>
      </div>

      {/* Model status & Run Button */}
      <div className="flex items-center gap-3">
        {modelSummaryText && (
          <span className="text-[11px] font-mono text-[#475569] dark:text-slate-400 tabular-nums hidden xl:inline">
            {modelSummaryText}
          </span>
        )}

        {onResetView && (
          <button
            onClick={onResetView}
            className="p-2 rounded-lg text-[#475569] dark:text-slate-200 hover:text-[#0F172A] dark:hover:text-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 transition border border-[#E2E8F0] dark:border-slate-700 cursor-pointer"
            title={tr('Reset Tampilan Kanvas (Fit to Screen)', 'Reset Canvas View (Fit to Screen)')}
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        )}

        <button
          onClick={onRunAnalysis}
          disabled={isAnalyzing}
          className="px-4 py-2 bg-[#0284C7] hover:bg-[#0369A1] dark:bg-sky-600 dark:hover:bg-sky-500 text-white font-semibold text-xs rounded-lg shadow-sm flex items-center gap-2 active:scale-95 transition cursor-pointer"
        >
          {isAnalyzing ? (
            <>
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-white" /> {tr('Menghitung...', 'Computing...')}
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5 fill-current text-white" /> {tr('Jalankan Analisis', 'Run Analysis')}
            </>
          )}
        </button>
      </div>
    </div>
  );
};
