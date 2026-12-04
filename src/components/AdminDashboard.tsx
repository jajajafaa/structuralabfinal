import React, { useState, useEffect } from 'react';
import { UserProfile, AppStandardConfig, CalculationRecord } from '../types/auth';
import { AuthService, DatabaseService } from '../services/db';
import { useLanguage } from '../context/LanguageContext';
import { Users, BarChart3, Settings, ShieldAlert, Trash2, CheckCircle2, Clock, Calculator } from 'lucide-react';

interface AdminDashboardProps {
  currentUser: UserProfile;
  onClose: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ currentUser, onClose }) => {
  const { language, tr } = useLanguage();
  const dateLocale = language === 'en' ? 'en-US' : 'id-ID';
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [records, setRecords] = useState<CalculationRecord[]>([]);
  const [config, setConfig] = useState<AppStandardConfig>(DatabaseService.getAppConfig());
  const [activeTab, setActiveTab] = useState<'users' | 'analytics' | 'settings'>('analytics');
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    setUsers(AuthService.getAllUsers());
    setRecords(DatabaseService.getCalculationRecords());
  }, []);

  const handleDeleteUser = (uid: string) => {
    if (confirm(tr('Apakah Anda yakin ingin menghapus user ini?', 'Are you sure you want to remove this user?'))) {
      AuthService.deleteUser(uid);
      setUsers(AuthService.getAllUsers());
    }
  };

  const handleRoleToggle = (user: UserProfile) => {
    const newRole = user.role === 'admin' ? 'user' : 'admin';
    AuthService.updateUserRole(user.uid, newRole);
    setUsers(AuthService.getAllUsers());
  };

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    DatabaseService.saveAppConfig(config);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2500);
  };

  // Metrics
  const totalCalculations = records.length;
  const concreteCount = records.filter(r => r.category === 'concrete_design' || r.category === 'shear_design').length;
  const analysisCount = records.filter(r => r.category === 'structural_analysis').length;

  return (
    <div className="bg-white dark:bg-slate-900/95 border border-[#E2E8F0] dark:border-slate-800 rounded-2xl p-6 shadow-sm dark:shadow-xl text-[#0F172A] dark:text-slate-100 transition-colors duration-300">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-6 border-b border-[#E2E8F0] dark:border-slate-800 gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded text-xs font-mono font-bold bg-sky-50 dark:bg-sky-500/10 text-[#0369A1] dark:text-sky-300 border border-sky-200 dark:border-sky-500/25">
              {tr('PANEL ADMINISTRATOR', 'ADMINISTRATOR PANEL')}
            </span>
            <span className="text-xs text-[#64748B] dark:text-slate-400">
              {tr('Verifikasi Server-side Autentikasi', 'Server-side Auth Verification')}
            </span>
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-[#0F172A] dark:text-slate-100 mt-1">
            {tr('Sistem Manajemen & Kontrol StructuraLab', 'StructuraLab Management & Control System')}
          </h2>
          <p className="text-sm text-[#475569] dark:text-slate-400">
            {tr(
              'Kelola akun pengguna, pantau aktivitas kalkulasi teknik, dan atur parameter standar SNI.',
              'Manage user accounts, monitor engineering calculation activity, and configure SNI code defaults.'
            )}
          </p>
        </div>

        <button
          onClick={onClose}
          className="self-start md:self-auto px-4 py-2 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-[#0F172A] dark:text-slate-200 text-sm font-medium rounded-lg border border-[#E2E8F0] dark:border-slate-700 transition"
        >
          {tr('Kembali ke Aplikasi', 'Back to Application')}
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 my-6 border-b border-[#E2E8F0] dark:border-slate-800 pb-2">
        <button
          onClick={() => setActiveTab('analytics')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition ${
            activeTab === 'analytics'
              ? 'bg-sky-50 dark:bg-sky-600 text-[#0369A1] dark:text-white border border-sky-200 dark:border-sky-500 font-semibold'
              : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/80'
          }`}
        >
          <BarChart3 className="w-4 h-4" /> {tr('Statistik & Analisis Penggunaan', 'Usage Statistics & Analytics')}
        </button>
        <button
          onClick={() => setActiveTab('users')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition ${
            activeTab === 'users'
              ? 'bg-sky-50 dark:bg-sky-600 text-[#0369A1] dark:text-white border border-sky-200 dark:border-sky-500 font-semibold'
              : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/80'
          }`}
        >
          <Users className="w-4 h-4" /> {tr('Daftar Pengguna Terdaftar', 'Registered Users')} ({users.length})
        </button>
        <button
          onClick={() => setActiveTab('settings')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition ${
            activeTab === 'settings'
              ? 'bg-sky-50 dark:bg-sky-600 text-[#0369A1] dark:text-white border border-sky-200 dark:border-sky-500 font-semibold'
              : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/80'
          }`}
        >
          <Settings className="w-4 h-4" /> {tr('Konfigurasi Standar Rekayasa', 'Engineering Standards Configuration')}
        </button>
      </div>

      {/* Tab: Analytics */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-slate-50 dark:bg-slate-800/80 p-4 rounded-xl border border-[#E2E8F0] dark:border-slate-700/70">
              <span className="text-xs text-[#64748B] dark:text-slate-400 uppercase font-mono">
                {tr('Total Akun Terdaftar', 'Total Registered Accounts')}
              </span>
              <p className="text-3xl font-extrabold text-[#0F172A] dark:text-white mt-1">{users.length}</p>
              <span className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-1 flex items-center gap-1 font-medium">
                <CheckCircle2 className="w-3 h-3" /> {tr('Semua akun aktif', 'All accounts active')}
              </span>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/80 p-4 rounded-xl border border-[#E2E8F0] dark:border-slate-700/70">
              <span className="text-xs text-[#64748B] dark:text-slate-400 uppercase font-mono">
                {tr('Total Perhitungan Tersimpan', 'Total Saved Calculations')}
              </span>
              <p className="text-3xl font-extrabold text-[#0284C7] dark:text-[#38BDF8] mt-1">{totalCalculations}</p>
              <span className="text-[11px] text-[#64748B] dark:text-slate-400 mt-1 flex items-center gap-1">
                <Clock className="w-3 h-3" /> {tr('Tercatat otomatis di penyimpanan', 'Automatically logged to storage')}
              </span>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/80 p-4 rounded-xl border border-[#E2E8F0] dark:border-slate-700/70">
              <span className="text-xs text-[#64748B] dark:text-slate-400 uppercase font-mono">
                {tr('Modul Beton Bertulang', 'Reinforced Concrete Module')}
              </span>
              <p className="text-3xl font-extrabold text-indigo-700 dark:text-indigo-400 mt-1">{concreteCount}</p>
              <span className="text-[11px] text-indigo-700 dark:text-indigo-300 mt-1 font-medium">
                {totalCalculations > 0 ? ((concreteCount / totalCalculations) * 100).toFixed(0) : 0}% {tr('dari seluruh sesi', 'of all sessions')}
              </span>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/80 p-4 rounded-xl border border-[#E2E8F0] dark:border-slate-700/70">
              <span className="text-xs text-[#64748B] dark:text-slate-400 uppercase font-mono">
                {tr('Modul Analisis Struktur', 'Structural Analysis Module')}
              </span>
              <p className="text-3xl font-extrabold text-[#EA580C] dark:text-orange-400 mt-1">{analysisCount}</p>
              <span className="text-[11px] text-[#C2410C] dark:text-orange-300 mt-1 font-medium">
                {totalCalculations > 0 ? ((analysisCount / totalCalculations) * 100).toFixed(0) : 0}% {tr('dari seluruh sesi', 'of all sessions')}
              </span>
            </div>
          </div>

          {/* Activity list */}
          <div className="bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-[#E2E8F0] dark:border-slate-700/70 p-5">
            <h3 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100 mb-4 flex items-center gap-2">
              <Calculator className="w-4 h-4 text-[#0284C7] dark:text-[#38BDF8]" /> {tr('Aktivitas Perhitungan Terbaru', 'Recent Calculation Activity')}
            </h3>
            <div className="space-y-3">
              {records.slice(0, 5).map(rec => (
                <div key={rec.id} className="p-3 bg-white dark:bg-slate-900/95 rounded-lg border border-[#E2E8F0] dark:border-slate-700/70 flex flex-col md:flex-row md:items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-semibold text-[#0F172A] dark:text-slate-100">{rec.title}</span>
                    <p className="text-[#475569] dark:text-slate-400 text-[11px] mt-0.5">{rec.summary}</p>
                  </div>
                  <div className="flex items-center gap-3 text-[#64748B] dark:text-slate-400 text-[11px]">
                    <span className="px-2 py-0.5 rounded bg-slate-50 dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-[#475569] dark:text-slate-300 font-mono">
                      {rec.standard}
                    </span>
                    <span>{new Date(rec.timestamp).toLocaleDateString(dateLocale)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab: Users & Visitors Monitoring */}
      {activeTab === 'users' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between text-xs text-[#475569] dark:text-slate-400 gap-2">
            <span>
              {tr(
                'Menampilkan seluruh pengunjung dan akun yang tercatat aktif menggunakan StructuraLab.',
                'Displaying all tracked visitors and active user accounts in StructuraLab.'
              )}
            </span>
            <span className="font-mono text-[#0369A1] dark:text-sky-300 font-bold bg-sky-50 dark:bg-sky-500/10 px-2.5 py-1 rounded border border-sky-200 dark:border-sky-500/25">
              {tr('Total Pengunjung Terlacak:', 'Total Tracked Visitors:')} {users.length}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border border-[#E2E8F0] dark:border-slate-800 rounded-xl overflow-hidden">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-[#475569] dark:text-slate-300 border-b border-[#E2E8F0] dark:border-slate-700 font-mono uppercase">
                <tr>
                  <th className="p-3">{tr('Identitas Pengunjung', 'Visitor Identity')}</th>
                  <th className="p-3">{tr('Perangkat & Browser', 'Device & Browser')}</th>
                  <th className="p-3 text-center">{tr('Kunjungan', 'Visits')}</th>
                  <th className="p-3 text-center">{tr('Kalkulasi', 'Calculations')}</th>
                  <th className="p-3">{tr('Status / Role', 'Status / Role')}</th>
                  <th className="p-3">{tr('Terakhir Aktif', 'Last Active')}</th>
                  <th className="p-3 text-right">{tr('Aksi', 'Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-800 bg-white dark:bg-slate-900/95">
                {users.map(u => (
                  <tr key={u.uid} className="hover:bg-slate-50 dark:hover:bg-slate-800/60">
                    <td className="p-3">
                      <div className="font-semibold text-[#0F172A] dark:text-slate-100 flex items-center gap-2">
                        {u.displayName}
                        {u.isGuest && (
                          <span className="text-[9px] bg-slate-100 dark:bg-slate-800 text-[#64748B] dark:text-slate-400 border border-[#E2E8F0] dark:border-slate-700 px-1.5 py-0.2 rounded font-mono">
                            {tr('TAMU', 'GUEST')}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-[#64748B] dark:text-slate-400 font-mono">{u.email}</div>
                    </td>
                    <td className="p-3">
                      <span className="text-[#475569] dark:text-slate-300 font-mono text-[11px] bg-slate-50 dark:bg-slate-800 px-2 py-0.5 rounded border border-[#E2E8F0] dark:border-slate-700">
                        {u.deviceInfo || 'Web Client'}
                      </span>
                    </td>
                    <td className="p-3 text-center">
                      <span className="font-mono font-bold text-[#0369A1] dark:text-sky-300 bg-sky-50 dark:bg-sky-500/10 px-2 py-0.5 rounded border border-sky-200 dark:border-sky-500/25">
                        {u.visitCount || 1}x
                      </span>
                    </td>
                    <td className="p-3 text-center">
                      <span className="font-mono font-bold text-[#B45309] dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 px-2 py-0.5 rounded border border-amber-200 dark:border-amber-500/25">
                        {u.calculationsCount || 0}
                      </span>
                    </td>
                    <td className="p-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase font-mono border ${
                          u.role === 'admin'
                            ? 'bg-sky-50 dark:bg-sky-500/10 text-[#0369A1] dark:text-sky-300 border-sky-200 dark:border-sky-500/25'
                            : 'bg-slate-50 dark:bg-slate-800 text-[#475569] dark:text-slate-300 border-[#E2E8F0] dark:border-slate-700'
                        }`}
                      >
                        {u.role}
                      </span>
                    </td>
                    <td className="p-3 text-[#475569] dark:text-slate-300">
                      <div>{new Date(u.lastLogin).toLocaleDateString(dateLocale)}</div>
                      <div className="text-[10px] font-mono text-[#64748B] dark:text-slate-400">{new Date(u.lastLogin).toLocaleTimeString(dateLocale)}</div>
                    </td>
                    <td className="p-3 text-right space-x-2">
                      <button
                        onClick={() => {
                          const newName = prompt(tr('Ubah nama/catatan untuk pengunjung ini:', 'Edit name/note for this visitor:'), u.displayName);
                          if (newName && newName.trim()) {
                            u.displayName = newName.trim();
                            const all = AuthService.getAllUsers();
                            const idx = all.findIndex(x => x.uid === u.uid);
                            if (idx !== -1) {
                              all[idx].displayName = newName.trim();
                              localStorage.setItem('structuralab_users', JSON.stringify(all));
                              setUsers([...all]);
                            }
                          }
                        }}
                        className="px-2 py-1 bg-sky-50 hover:bg-sky-100 dark:bg-sky-500/10 dark:hover:bg-sky-500/20 text-[#0369A1] dark:text-sky-300 border border-sky-200 dark:border-sky-500/25 rounded text-[11px] font-medium transition"
                        title={tr('Beri nama atau catatan', 'Assign name or note')}
                      >
                        {tr('Beri Nama', 'Rename')}
                      </button>
                      <button
                        onClick={() => handleRoleToggle(u)}
                        className="px-2 py-1 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-[#475569] dark:text-slate-200 border border-[#E2E8F0] dark:border-slate-700 rounded text-[11px] font-medium transition"
                      >
                        {u.role === 'admin' ? tr('Jadikan User', 'Set as User') : tr('Jadikan Admin', 'Set as Admin')}
                      </button>
                      {u.uid !== currentUser.uid && (
                        <button
                          onClick={() => handleDeleteUser(u.uid)}
                          className="p-1 text-rose-600 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300"
                          title={tr('Hapus sesi pengunjung', 'Remove visitor session')}
                        >
                          <Trash2 className="w-4 h-4 inline" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab: Standard Settings */}
      {activeTab === 'settings' && (
        <form onSubmit={handleSaveConfig} className="bg-slate-50 dark:bg-slate-800/80 p-6 rounded-xl border border-[#E2E8F0] dark:border-slate-700/70 max-w-2xl space-y-4 text-xs">
          {saveSuccess && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 rounded-lg flex items-center gap-2 font-medium">
              <CheckCircle2 className="w-4 h-4" /> {tr('Pengaturan standar berhasil diperbarui dan diterapkan ke seluruh kalkulasi.', 'Code default settings have been updated and applied across all calculations.')}
            </div>
          )}

          <div>
            <label className="block text-[#0F172A] dark:text-slate-200 font-semibold mb-1">
              {tr('Standar Desain Acuan Default', 'Default Reference Design Code')}
            </label>
            <input
              type="text"
              value={config.defaultStandard}
              onChange={e => setConfig({ ...config, defaultStandard: e.target.value })}
              className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-[#0F172A] dark:text-white focus:outline-none focus:border-[#0284C7] dark:focus:border-[#38BDF8]"
            />
            <span className="text-[11px] text-[#64748B] dark:text-slate-400 mt-0.5 block">
              {tr('Berdasarkan standar SNI 2847:2013 untuk perencanaan beton struktural.', 'Based on SNI 2847:2013 structural concrete design provisions.')}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[#0F172A] dark:text-slate-200 font-semibold mb-1">
                {tr('Selimut Beton Bersih Default (mm)', 'Default Clear Concrete Cover (mm)')}
              </label>
              <input
                type="number"
                value={config.concreteCoverDefault}
                onChange={e => setConfig({ ...config, concreteCoverDefault: Number(e.target.value) })}
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-[#0F172A] dark:text-white focus:outline-none focus:border-[#0284C7] dark:focus:border-[#38BDF8]"
              />
            </div>
            <div>
              <label className="block text-[#0F172A] dark:text-slate-200 font-semibold mb-1">
                {tr('Modulus Elastisitas Baja Es (MPa)', 'Steel Modulus of Elasticity Es (MPa)')}
              </label>
              <input
                type="number"
                value={config.steelEsDefault}
                onChange={e => setConfig({ ...config, steelEsDefault: Number(e.target.value) })}
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-[#0F172A] dark:text-white focus:outline-none focus:border-[#0284C7] dark:focus:border-[#38BDF8]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[#0F172A] dark:text-slate-200 font-semibold mb-1">
                {tr('Berat Jenis Beton Bertulang (kN/m³)', 'Reinforced Concrete Unit Weight (kN/m³)')}
              </label>
              <input
                type="number"
                value={config.reinforcedConcreteDensity}
                onChange={e => setConfig({ ...config, reinforcedConcreteDensity: Number(e.target.value) })}
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-[#0F172A] dark:text-white focus:outline-none focus:border-[#0284C7] dark:focus:border-[#38BDF8]"
              />
            </div>
            <div>
              <label className="block text-[#0F172A] dark:text-slate-200 font-semibold mb-1">
                {tr('Batas Maksimum Jarak Sengkang (mm)', 'Maximum Stirrup Spacing Limit (mm)')}
              </label>
              <input
                type="number"
                value={config.maxStirrupSpacingLimit}
                onChange={e => setConfig({ ...config, maxStirrupSpacingLimit: Number(e.target.value) })}
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-[#0F172A] dark:text-white focus:outline-none focus:border-[#0284C7] dark:focus:border-[#38BDF8]"
              />
            </div>
          </div>

          <button
            type="submit"
            className="px-5 py-2.5 bg-[#0284C7] hover:bg-[#0369A1] dark:bg-sky-600 dark:hover:bg-sky-500 text-white font-semibold rounded-lg text-xs shadow-sm transition"
          >
            {tr('Simpan Konfigurasi Standar', 'Save Standard Configuration')}
          </button>
        </form>
      )}
    </div>
  );
};
