import React, { useState, useEffect } from 'react';
import { CalculationRecord, UserProfile } from '../types/auth';
import { DatabaseService } from '../services/db';
import { History, Trash2, FileText } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

interface HistoryViewProps {
  currentUser: UserProfile;
  onOpenRecord: (record: CalculationRecord) => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({ currentUser, onOpenRecord: _onOpenRecord }) => {
  const { language, tr } = useLanguage();
  const [records, setRecords] = useState<CalculationRecord[]>([]);
  const [selectedRecord, setSelectedRecord] = useState<CalculationRecord | null>(null);

  useEffect(() => {
    const list = DatabaseService.getCalculationRecords(currentUser.role === 'admin' ? undefined : currentUser.uid);
    setRecords(list);
  }, [currentUser]);

  const handleDelete = (id: string) => {
    if (confirm(tr('Hapus riwayat perhitungan ini?', 'Delete this calculation record?'))) {
      DatabaseService.deleteCalculationRecord(id);
      setRecords(DatabaseService.getCalculationRecords(currentUser.role === 'admin' ? undefined : currentUser.uid));
      if (selectedRecord?.id === id) setSelectedRecord(null);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900/95 dark:backdrop-blur-xl border border-[#E2E8F0] dark:border-slate-800 rounded-2xl p-6 shadow-sm dark:shadow-xl text-[#0F172A] dark:text-slate-100 space-y-6 transition-colors duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#E2E8F0] dark:border-slate-800 gap-2">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2 text-[#0F172A] dark:text-white">
            <History className="w-5 h-5 text-[#0284C7] dark:text-[#38BDF8]" />{' '}
            {tr('Riwayat & Arsip Perhitungan (Calculation History)', 'Calculation History & Archive')}
          </h2>
          <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">
            {tr(
              'Daftar sesi kalkulasi yang tersimpan secara deterministik di workspace StructuraLab.',
              'Deterministic calculation sessions saved in your StructuraLab workspace.'
            )}
          </p>
        </div>
        <span className="text-xs font-mono font-semibold text-[#0369A1] dark:text-[#38BDF8] bg-sky-50 dark:bg-sky-500/15 px-3 py-1 rounded-lg border border-sky-200 dark:border-sky-400/30 self-start sm:self-auto">
          {records.length} {tr('Dokumen Tersimpan', 'Saved Documents')}
        </span>
      </div>

      {records.length === 0 ? (
        <div className="p-12 text-center bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-[#E2E8F0] dark:border-slate-700/70 space-y-3">
          <FileText className="w-12 h-12 text-slate-400 mx-auto" />
          <h3 className="font-semibold text-[#0F172A] dark:text-white text-sm">
            {tr('Belum ada riwayat perhitungan yang tersimpan', 'No saved calculation history yet')}
          </h3>
          <p className="text-xs text-[#64748B] dark:text-slate-400 max-w-sm mx-auto">
            {tr(
              'Jalankan analisis struktur atau desain beton bertulang, lalu klik tombol "Simpan Riwayat" untuk menyimpan hasil ke database.',
              'Run a structural analysis or reinforced concrete design, then click "Save History" to store results.'
            )}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {records.map(rec => (
            <div
              key={rec.id}
              className="p-4 bg-slate-50/70 hover:bg-slate-50 dark:bg-slate-800/80 dark:hover:bg-slate-800 rounded-xl border border-[#E2E8F0] dark:border-slate-700/70 transition flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-bold text-sm text-[#0F172A] dark:text-white">{rec.title}</h3>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase font-mono border ${
                      rec.status === 'safe'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-400/30'
                        : rec.status === 'unsafe'
                        ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-400/30'
                        : 'bg-sky-50 text-[#0369A1] border-sky-200 dark:bg-sky-500/20 dark:text-sky-300 dark:border-sky-400/30'
                    }`}
                  >
                    {rec.status}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-700 text-[#475569] dark:text-slate-300 font-mono">
                    {rec.standard}
                  </span>
                </div>
                <p className="text-xs text-[#475569] dark:text-slate-300">{rec.summary}</p>
                <div className="flex items-center gap-3 text-[11px] text-[#64748B] dark:text-slate-400 font-mono pt-1">
                  <span>{tr('Oleh:', 'By:')} {rec.userEmail}</span>
                  <span>•</span>
                  <span>{new Date(rec.timestamp).toLocaleString(language === 'en' ? 'en-US' : 'id-ID')}</span>
                </div>
              </div>

              <div className="flex items-center gap-2 self-end md:self-center">
                <button
                  onClick={() => handleDelete(rec.id)}
                  className="p-1.5 text-rose-600 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300 bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 border border-rose-200 dark:border-rose-400/30 rounded-lg transition cursor-pointer"
                  title={tr('Hapus riwayat', 'Delete record')}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
