import React from 'react';
import { Support, StructuralLoad } from '../types/structural';
import { useUnits } from '../context/UnitContext';
import { useLanguage } from '../context/LanguageContext';
import { Sliders, X, Trash2 } from 'lucide-react';

interface PropertiesPanelProps {
  selectedType: 'support' | 'load' | 'beam' | null;
  selectedId: string | null;
  supports: Support[];
  onUpdateSupport: (support: Support) => void;
  onDeleteSupport: (id: string) => void;
  loads: StructuralLoad[];
  onUpdateLoad: (load: StructuralLoad) => void;
  onDeleteLoad: (id: string) => void;
  beamLength: number;
  onClose: () => void;
}

export const PropertiesPanel: React.FC<PropertiesPanelProps> = ({
  selectedType,
  selectedId,
  supports,
  onUpdateSupport,
  onDeleteSupport,
  loads,
  onUpdateLoad,
  onDeleteLoad,
  beamLength,
  onClose
}) => {
  const {
    symbols,
    convertLength,
    convertForce,
    convertDistLoad,
    convertMoment,
    toSILength,
    toSIForce,
    toSIDistLoad,
    toSIMoment
  } = useUnits();
  const { tr } = useLanguage();

  if (!selectedType || !selectedId) return null;

  const currentSupport = selectedType === 'support' ? supports.find(s => s.id === selectedId) : null;
  const currentLoad = selectedType === 'load' ? loads.find(l => l.id === selectedId) : null;

  const fmtNum = (val: number, decimals = 2) => Number(val.toFixed(decimals));

  return (
    <div className="bg-white dark:bg-slate-900/95 border border-[#E2E8F0] dark:border-slate-800 rounded-2xl p-4 shadow-md dark:shadow-xl text-xs space-y-3 animate-in fade-in zoom-in-95 duration-150 transition-colors duration-300">
      <div className="flex items-center justify-between pb-2 border-b border-[#E2E8F0] dark:border-slate-800">
        <span className="font-mono uppercase font-bold text-[#0284C7] dark:text-[#38BDF8] flex items-center gap-1.5">
          <Sliders className="w-3.5 h-3.5" />
          {tr('Properti Elemen Terpilih', 'Selected Element Properties')}
        </span>
        <button onClick={onClose} className="text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white cursor-pointer">
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* SUPPORT PROPERTIES */}
      {selectedType === 'support' && currentSupport && (
        <div className="space-y-3">
          <div className="font-semibold text-[#0F172A] dark:text-slate-100">
            {tr('Tumpuan ID:', 'Support ID:')} <span className="font-mono text-[#0284C7] dark:text-[#38BDF8]">{currentSupport.id}</span>
          </div>

          <div>
            <label className="text-[#475569] dark:text-slate-300 block mb-1">{tr('Tipe Tumpuan (Restraint Type)', 'Support Type (Restraint)')}</label>
            <select
              value={currentSupport.type}
              onChange={e => onUpdateSupport({ ...currentSupport, type: e.target.value as any })}
              className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-[#0F172A] dark:text-white focus:border-[#0284C7] dark:focus:border-[#38BDF8] outline-none"
            >
              <option value="pin">{tr('Sendi (Pin) - Menahan Ux, Uy', 'Pin Support - Restrains Ux, Uy')}</option>
              <option value="roller">{tr('Rol (Roller) - Menahan Uy', 'Roller Support - Restrains Uy')}</option>
              <option value="fixed">{tr('Jepit (Fixed) - Menahan Ux, Uy, Rz', 'Fixed Support - Restrains Ux, Uy, Rz')}</option>
            </select>
          </div>

          <div>
            <label className="text-[#475569] dark:text-slate-300 block mb-1">{tr('Posisi Tumpuan x', 'Support Position x')} ({symbols.length})</label>
            <input
              type="number"
              step="any"
              value={fmtNum(convertLength(currentSupport.position), 3)}
              onChange={e =>
                onUpdateSupport({
                  ...currentSupport,
                  position: Math.min(beamLength, Math.max(0, toSILength(parseFloat(e.target.value.replace(',', '.')) || 0)))
                })
              }
              className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-[#0F172A] dark:text-white font-mono focus:border-[#0284C7] dark:focus:border-[#38BDF8] outline-none"
              placeholder={tr('misal: 3.0', 'e.g. 3.0')}
            />
          </div>

          <div className="pt-2 flex justify-end">
            <button
              onClick={() => onDeleteSupport(currentSupport.id)}
              className="px-3 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 hover:bg-rose-100 dark:hover:bg-rose-500/25 text-xs flex items-center gap-1.5 transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> {tr('Hapus Tumpuan', 'Delete Support')}
            </button>
          </div>
        </div>
      )}

      {/* LOAD PROPERTIES */}
      {selectedType === 'load' && currentLoad && (
        <div className="space-y-3">
          <div className="font-semibold text-[#0F172A] dark:text-slate-100">
            {tr('Beban ID:', 'Load ID:')} <span className="font-mono text-rose-600 dark:text-rose-400">{currentLoad.id}</span>
          </div>

          <div>
            <label className="text-[#475569] dark:text-slate-300 block mb-1">{tr('Tipe Beban (Load Pattern)', 'Load Type (Pattern)')}</label>
            <select
              value={currentLoad.type}
              onChange={e => onUpdateLoad({ ...currentLoad, type: e.target.value as any })}
              className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-[#0F172A] dark:text-white focus:border-[#0284C7] dark:focus:border-[#38BDF8] outline-none"
            >
              <option value="point">{tr('Beban Terpusat', 'Point Load')} (P, {symbols.force})</option>
              <option value="distributed">{tr('Beban Merata', 'Uniform Distributed Load')} (q, {symbols.distLoad})</option>
              <option value="triangular">{tr('Beban Segitiga (Triangular)', 'Triangular Load')}</option>
              <option value="trapezoidal">{tr('Beban Trapesium (Trapezoidal)', 'Trapezoidal Load')}</option>
              <option value="moment">{tr('Momen Terpusat', 'Applied Moment')} (M, {symbols.moment})</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[#475569] dark:text-slate-300 block mb-1">
                {currentLoad.type === 'moment'
                  ? `${tr('Momen', 'Moment')} (${symbols.moment})`
                  : currentLoad.type === 'point'
                    ? `${tr('Besar P', 'Magnitude P')} (${symbols.force})`
                    : `${tr('Besar q1', 'Magnitude q1')} (${symbols.distLoad})`}
              </label>
              <input
                type="number"
                step="any"
                value={fmtNum(
                  currentLoad.type === 'moment'
                    ? convertMoment(currentLoad.magnitude)
                    : currentLoad.type === 'point'
                      ? convertForce(currentLoad.magnitude)
                      : convertDistLoad(currentLoad.magnitude),
                  3
                )}
                onChange={e => {
                  const raw = parseFloat(e.target.value.replace(',', '.')) || 0;
                  const siVal =
                    currentLoad.type === 'moment'
                      ? toSIMoment(raw)
                      : currentLoad.type === 'point'
                        ? toSIForce(raw)
                        : toSIDistLoad(raw);
                  onUpdateLoad({ ...currentLoad, magnitude: siVal });
                }}
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-[#0F172A] dark:text-white font-mono focus:border-[#0284C7] dark:focus:border-[#38BDF8] outline-none"
                placeholder={tr('misal: 16.9', 'e.g. 16.9')}
              />
            </div>

            {currentLoad.type !== 'point' && currentLoad.type !== 'moment' && (
              <div>
                <label className="text-[#475569] dark:text-slate-300 block mb-1">{tr('Besar q2', 'Magnitude q2')} ({symbols.distLoad})</label>
                <input
                  type="number"
                  step="any"
                  value={fmtNum(convertDistLoad(currentLoad.magnitudeEnd ?? currentLoad.magnitude), 3)}
                  onChange={e =>
                    onUpdateLoad({
                      ...currentLoad,
                      magnitudeEnd: toSIDistLoad(parseFloat(e.target.value.replace(',', '.')) || 0)
                    })
                  }
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-[#0F172A] dark:text-white font-mono focus:border-[#0284C7] dark:focus:border-[#38BDF8] outline-none"
                  placeholder={tr('misal: 16.9', 'e.g. 16.9')}
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[#475569] dark:text-slate-300 block mb-1">{tr('Posisi Awal x1', 'Start Position x1')} ({symbols.length})</label>
              <input
                type="number"
                step="any"
                value={fmtNum(convertLength(currentLoad.startPos), 3)}
                onChange={e =>
                  onUpdateLoad({
                    ...currentLoad,
                    startPos: Math.min(beamLength, Math.max(0, toSILength(parseFloat(e.target.value.replace(',', '.')) || 0)))
                  })
                }
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-[#0F172A] dark:text-white font-mono focus:border-[#0284C7] dark:focus:border-[#38BDF8] outline-none"
                placeholder={tr('misal: 0', 'e.g. 0')}
              />
            </div>

            {currentLoad.type !== 'point' && currentLoad.type !== 'moment' && (
              <div>
                <label className="text-[#475569] dark:text-slate-300 block mb-1">{tr('Posisi Akhir x2', 'End Position x2')} ({symbols.length})</label>
                <input
                  type="number"
                  step="any"
                  value={fmtNum(convertLength(currentLoad.endPos ?? beamLength), 3)}
                  onChange={e =>
                    onUpdateLoad({
                      ...currentLoad,
                      endPos: Math.min(beamLength, Math.max(currentLoad.startPos, toSILength(parseFloat(e.target.value.replace(',', '.')) || 0)))
                    })
                  }
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-[#0F172A] dark:text-white font-mono focus:border-[#0284C7] dark:focus:border-[#38BDF8] outline-none"
                  placeholder={tr('misal: 6.0', 'e.g. 6.0')}
                />
              </div>
            )}
          </div>

          <div className="pt-2 flex justify-end">
            <button
              onClick={() => onDeleteLoad(currentLoad.id)}
              className="px-3 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 hover:bg-rose-100 dark:hover:bg-rose-500/25 text-xs flex items-center gap-1.5 transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> {tr('Hapus Beban', 'Delete Load')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

