import React from 'react';
import { useUnits } from '../context/UnitContext';
import { useLanguage } from '../context/LanguageContext';

interface UnitToggleProps {
  compact?: boolean;
}

export const UnitToggle: React.FC<UnitToggleProps> = ({ compact = false }) => {
  const { unitSystem, setUnitSystem } = useUnits();
  const { tr } = useLanguage();

  return (
    <div
      className="inline-flex items-center p-0.5 rounded-full bg-white/65 dark:bg-slate-900 backdrop-blur-md border border-white/75 dark:border-slate-800 text-[11px] shrink-0 shadow-[0_4px_16px_rgba(31,38,135,0.04)] dark:shadow-none transition-colors duration-300"
      role="group"
      aria-label={tr('Pilih Sistem Satuan', 'Select Unit System')}
      title={
        unitSystem === 'si'
          ? tr('Sistem Satuan Aktif: SI Metrik (m, kN, kN·m, mm, MPa)', 'Active Unit System: SI Metric (m, kN, kN·m, mm, MPa)')
          : tr('Sistem Satuan Aktif: Imperial (ft, kip, kip·ft, in, ksi)', 'Active Unit System: Imperial (ft, kip, kip·ft, in, ksi)')
      }
    >
      <button
        type="button"
        onClick={() => setUnitSystem('si')}
        aria-pressed={unitSystem === 'si'}
        className={`px-2.5 py-1 rounded-full font-mono font-medium transition-all duration-300 whitespace-nowrap shrink-0 cursor-pointer ${
          unitSystem === 'si'
            ? 'bg-[#0F172A] text-white dark:bg-sky-600 dark:text-white font-semibold shadow-xs'
            : 'text-[#475569] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-slate-200'
        }`}
      >
        {compact ? 'SI' : tr('SI Metrik', 'SI Metric')}
      </button>
      <button
        type="button"
        onClick={() => setUnitSystem('imperial')}
        aria-pressed={unitSystem === 'imperial'}
        className={`px-2.5 py-1 rounded-full font-mono font-medium transition-all duration-300 whitespace-nowrap shrink-0 cursor-pointer ${
          unitSystem === 'imperial'
            ? 'bg-[#0F172A] text-white dark:bg-sky-600 dark:text-white font-semibold shadow-xs'
            : 'text-[#475569] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-slate-200'
        }`}
      >
        {compact ? 'Imp' : 'Imperial'}
      </button>
    </div>
  );
};
