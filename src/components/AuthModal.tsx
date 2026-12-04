import React, { useState } from 'react';
import { UserProfile } from '../types/auth';
import { AuthService } from '../services/db';
import { useLanguage } from '../context/LanguageContext';
import { ShieldCheck, UserCheck, KeyRound, ArrowRight, BookOpen, Layers } from 'lucide-react';

interface AuthModalProps {
  onSuccess: (user: UserProfile) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ onSuccess }) => {
  const { tr } = useLanguage();
  const [email, setEmail] = useState('jafaraziz92@gmail.com');
  const [role, setRole] = useState<'user' | 'admin'>('user');
  const [isRegister, setIsRegister] = useState(false);
  const [password, setPassword] = useState('structura2026');
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !email.includes('@')) {
      setErrorMsg(tr('Masukkan alamat email yang valid.', 'Please enter a valid email address.'));
      return;
    }
    if (password.length < 6) {
      setErrorMsg(tr('Kata sandi minimal 6 karakter.', 'Password must be at least 6 characters.'));
      return;
    }
    setErrorMsg('');
    const user = AuthService.login(email, role);
    onSuccess(user);
  };

  const quickDemoLogin = (demoRole: 'admin' | 'user') => {
    const demoEmail = demoRole === 'admin' ? 'admin@structuralab.id' : 'jafaraziz92@gmail.com';
    setEmail(demoEmail);
    setRole(demoRole);
    const user = AuthService.login(demoEmail, demoRole);
    onSuccess(user);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 dark:bg-black/70 backdrop-blur-md p-4">
      <div className="bg-white dark:bg-slate-900/95 border border-[#E2E8F0] dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl dark:shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="bg-gradient-to-r from-sky-50 via-white to-blue-50 dark:from-slate-900 dark:via-slate-900 dark:to-sky-950/40 p-6 border-b border-[#E2E8F0] dark:border-slate-800 text-center relative">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-sky-100/80 dark:bg-sky-500/15 border border-sky-200 dark:border-sky-500/25 text-[#0284C7] dark:text-[#38BDF8] mb-3 shadow-xs">
            <Layers className="w-6 h-6 text-[#0284C7] dark:text-[#38BDF8]" />
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-[#0F172A] dark:text-slate-100 flex items-center justify-center gap-2">
            Structura<span className="text-[#0284C7] dark:text-[#38BDF8]">Lab</span>
          </h2>
          <p className="text-xs text-[#64748B] dark:text-slate-400 mt-1 uppercase tracking-widest font-mono">
            Analyze. Design. Understand.
          </p>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMsg && (
            <div className="p-3 text-xs bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 rounded-lg">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#0F172A] dark:text-slate-200 mb-1">
              {tr('Email Pengguna / Akun', 'User / Account Email')}
            </label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-[#0F172A] dark:text-white focus:outline-none focus:border-[#0284C7] dark:focus:border-[#38BDF8] focus:ring-1 focus:ring-[#0284C7] dark:focus:ring-[#38BDF8]"
              placeholder={tr('nama@email.com', 'name@email.com')}
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F172A] dark:text-slate-200 mb-1">
              {tr('Kata Sandi (Password)', 'Password')}
            </label>
            <div className="relative">
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-[#0F172A] dark:text-white focus:outline-none focus:border-[#0284C7] dark:focus:border-[#38BDF8] focus:ring-1 focus:ring-[#0284C7] dark:focus:ring-[#38BDF8] pr-10"
                placeholder={tr('Minimal 6 karakter', 'Minimum 6 characters')}
                required
              />
              <KeyRound className="w-4 h-4 text-[#64748B] dark:text-slate-400 absolute right-3 top-3" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F172A] dark:text-slate-200 mb-1.5">
              {tr('Tipe Akses Akun', 'Account Access Role')}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRole('user')}
                className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-medium border transition-colors ${
                  role === 'user'
                    ? 'bg-sky-50 dark:bg-sky-500/15 border-[#0284C7] dark:border-sky-500/40 text-[#0369A1] dark:text-sky-300 font-semibold shadow-xs'
                    : 'bg-white dark:bg-slate-800/80 border-[#E2E8F0] dark:border-slate-700/70 text-[#475569] dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <UserCheck className="w-4 h-4" /> {tr('User (Engineer/Mhs)', 'User (Engineer/Student)')}
              </button>
              <button
                type="button"
                onClick={() => setRole('admin')}
                className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-medium border transition-colors ${
                  role === 'admin'
                    ? 'bg-sky-50 dark:bg-sky-500/15 border-[#0284C7] dark:border-sky-500/40 text-[#0369A1] dark:text-sky-300 font-semibold shadow-xs'
                    : 'bg-white dark:bg-slate-800/80 border-[#E2E8F0] dark:border-slate-700/70 text-[#475569] dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <ShieldCheck className="w-4 h-4" /> Administrator
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="w-full mt-2 bg-[#0284C7] hover:bg-[#0369A1] dark:bg-sky-600 dark:hover:bg-sky-500 text-white font-semibold py-2.5 rounded-lg text-sm shadow-sm flex items-center justify-center gap-2 transition-all active:scale-[0.99]"
          >
            {isRegister
              ? tr('Daftar Akun Baru', 'Create New Account')
              : tr('Masuk ke StructuraLab', 'Sign in to StructuraLab')}
            <ArrowRight className="w-4 h-4" />
          </button>

          {/* Quick Demo Switcher */}
          <div className="pt-3 border-t border-[#E2E8F0] dark:border-slate-800">
            <span className="text-[11px] text-[#64748B] dark:text-slate-400 block mb-2 text-center">
              {tr('Akses Cepat Demo Pengujian (1-Klik):', 'Quick Demo Testing Access (1-Click):')}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => quickDemoLogin('user')}
                className="flex-1 py-1.5 px-2 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-[11px] text-[#475569] dark:text-slate-200 font-medium rounded border border-[#E2E8F0] dark:border-slate-700 text-center"
              >
                {tr('Masuk sebagai User', 'Login as User')}
              </button>
              <button
                type="button"
                onClick={() => quickDemoLogin('admin')}
                className="flex-1 py-1.5 px-2 bg-sky-50 hover:bg-sky-100 dark:bg-sky-500/10 dark:hover:bg-sky-500/20 text-[11px] text-[#0369A1] dark:text-sky-300 font-medium rounded border border-sky-200 dark:border-sky-500/25 text-center"
              >
                {tr('Masuk sebagai Admin', 'Login as Admin')}
              </button>
            </div>
          </div>
        </form>

        {/* Footer info */}
        <div className="p-4 bg-slate-50 dark:bg-slate-800/80 border-t border-[#E2E8F0] dark:border-slate-800 text-center text-[11px] text-[#64748B] dark:text-slate-400 flex items-center justify-center gap-2">
          <BookOpen className="w-3.5 h-3.5 text-[#0284C7] dark:text-[#38BDF8]" />
          {tr('Berdasarkan Standar SNI 2847:2013', 'Based on SNI 2847:2013 Standards')}
        </div>
      </div>
    </div>
  );
};
