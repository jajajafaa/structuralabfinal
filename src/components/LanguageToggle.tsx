import React from 'react';
import { Globe } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

interface LanguageToggleProps {
  compact?: boolean;
}

export const LanguageToggle: React.FC<LanguageToggleProps> = ({ compact = false }) => {
  const { language, setLanguage, tr } = useLanguage();

  return (
    <div
      className="inline-flex items-center p-0.5 rounded-full bg-white/65 dark:bg-slate-900 backdrop-blur-md border border-white/75 dark:border-slate-800 text-[11px] shrink-0 shadow-[0_4px_16px_rgba(31,38,135,0.04)] dark:shadow-none transition-colors duration-300"
      role="group"
      aria-label={tr('Pilih Bahasa Antarmuka', 'Select Interface Language')}
      title={
        language === 'id'
          ? 'Bahasa Aktif: Bahasa Indonesia (Klik EN untuk English)'
          : 'Active Language: English (Click ID for Indonesian)'
      }
    >
      {!compact && (
        <span className="pl-2 pr-1 text-[#64748B] dark:text-slate-400 hidden xl:inline-flex items-center">
          <Globe className="w-3 h-3" />
        </span>
      )}
      <button
        type="button"
        onClick={() => setLanguage('id')}
        aria-pressed={language === 'id'}
        className={`px-2 py-1 rounded-full font-mono font-medium transition-all duration-300 whitespace-nowrap shrink-0 cursor-pointer ${
          language === 'id'
            ? 'bg-[#0F172A] text-white dark:bg-sky-600 dark:text-white font-semibold shadow-xs'
            : 'text-[#475569] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-slate-200'
        }`}
      >
        ID
      </button>
      <button
        type="button"
        onClick={() => setLanguage('en')}
        aria-pressed={language === 'en'}
        className={`px-2 py-1 rounded-full font-mono font-medium transition-all duration-300 whitespace-nowrap shrink-0 cursor-pointer ${
          language === 'en'
            ? 'bg-[#0F172A] text-white dark:bg-sky-600 dark:text-white font-semibold shadow-xs'
            : 'text-[#475569] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-slate-200'
        }`}
      >
        EN
      </button>
    </div>
  );
};
