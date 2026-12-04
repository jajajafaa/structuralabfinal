import React from 'react';
import { BookOpen, ShieldCheck } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export const DocumentationView: React.FC = () => {
  const { tr } = useLanguage();

  return (
    <div className="bg-white dark:bg-slate-900/95 dark:backdrop-blur-xl border border-[#E2E8F0] dark:border-slate-800 rounded-2xl p-6 shadow-sm dark:shadow-xl text-[#0F172A] dark:text-slate-100 space-y-8 max-w-4xl mx-auto transition-colors duration-300">
      <div className="pb-4 border-b border-[#E2E8F0] dark:border-slate-800">
        <span className="text-xs font-mono font-bold text-[#0284C7] dark:text-[#38BDF8] uppercase tracking-wider">
          {tr('Pedoman & Dokumentasi Teknis', 'Technical Guidelines & Documentation')}
        </span>
        <h2 className="text-2xl font-bold tracking-tight text-[#0F172A] dark:text-white mt-1">
          {tr('Landasan Teori & Standar Perancangan StructuraLab', 'Theoretical Foundations & Design Standards — StructuraLab')}
        </h2>
        <p className="text-sm text-[#475569] dark:text-slate-400 mt-1">
          {tr(
            'Referensi matematis resmi yang digunakan oleh calculation engine untuk analisis struktur dan desain beton bertulang.',
            'Official mathematical references used by the calculation engine for structural analysis and reinforced concrete design.'
          )}
        </p>
      </div>

      {/* Reference Book Card */}
      <div className="bg-gradient-to-r from-sky-50/80 to-indigo-50/70 dark:from-sky-500/10 dark:to-indigo-500/10 p-5 rounded-xl border border-sky-200 dark:border-sky-500/25 flex flex-col sm:flex-row items-start gap-4">
        <div className="p-3 rounded-xl bg-white dark:bg-slate-800 text-[#0284C7] dark:text-[#38BDF8] border border-sky-200 dark:border-slate-700 shadow-xs">
          <BookOpen className="w-8 h-8" />
        </div>
        <div className="space-y-1">
          <h3 className="font-bold text-base text-[#0F172A] dark:text-white">
            {tr(
              'Perancangan Struktur Beton Bertulang (Berdasarkan SNI 2847:2013)',
              'Reinforced Concrete Structural Design (Based on SNI 2847:2013)'
            )}
          </h3>
          <p className="text-xs text-[#0369A1] dark:text-[#38BDF8] font-mono font-semibold">
            {tr('Penulis: Agus Setiawan, S.T., M.T. | Penerbit Erlangga, 2016', 'Author: Agus Setiawan, S.T., M.T. | Penerbit Erlangga, 2016')}
          </p>
          <p className="text-xs text-[#475569] dark:text-slate-300 leading-relaxed pt-1">
            {tr(
              'Buku ajar standar yang mencakup Bab 3 (Analisis Lentur Balok), Bab 4 (Desain Lentur Balok Bertulangan Tunggal dan Rangkap), Bab 5 (Desain Balok terhadap Gaya Geser), serta lampiran tabel nilai Ru dan ρ.',
              'Standard textbook covering Chapter 3 (Flexural Analysis of Beams), Chapter 4 (Singly & Doubly Reinforced Beam Design), Chapter 5 (Shear Design), and Ru & ρ reference tables.'
            )}
          </p>
        </div>
      </div>

      {/* Chapters Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="bg-slate-50 dark:bg-slate-800/80 p-4 rounded-xl border border-[#E2E8F0] dark:border-slate-700/70 space-y-2">
          <span className="font-mono text-[#0369A1] dark:text-[#38BDF8] font-bold block">
            {tr('BAB 3: ANALISIS LENTUR BALOK', 'CHAPTER 3: BEAM FLEXURAL ANALYSIS')}
          </span>
          <ul className="space-y-1 text-[#475569] dark:text-slate-300 list-disc list-inside">
            <li>{tr('Asumsi blok tegangan ekuivalen Whitney (β₁ = 0.85 hingga 0.65).', 'Whitney equivalent rectangular stress block (β₁ = 0.85 down to 0.65).')}</li>
            <li>{tr('Rasio tulangan seimbang: ρb = 0.85*β₁*(f\'c/fy)*(600/(600+fy)).', 'Balanced reinforcement ratio: ρb = 0.85×β₁×(f\'c/fy)×(600/(600+fy)).')}</li>
            <li>{tr('Batas daktilitas terkendali tarik: ε_t ≥ 0.005 (ρ_maks = 0.625*ρb).', 'Tension-controlled ductility limit: εt ≥ 0.005 (ρmax = 0.625×ρb).')}</li>
            <li>{tr('Faktor reduksi kekuatan lentur: φ = 0.65 hingga 0.90 (interpolasi linier pada zona transisi).', 'Flexural strength reduction factor: φ = 0.65 to 0.90 (linear transition zone interpolation).')}</li>
            <li>{tr('Balok bertulangan rangkap dengan faktor keluluhan K dan kompatibilitas regangan.', 'Doubly reinforced beams with compression steel yielding check and strain compatibility.')}</li>
            <li>{tr('Balok penampang T (Kasus 1: a ≤ hf; Kasus 2: a > hf).', 'T-section beams (Case 1: a ≤ hf; Case 2: a > hf).')}</li>
          </ul>
        </div>

        <div className="bg-slate-50 dark:bg-slate-800/80 p-4 rounded-xl border border-[#E2E8F0] dark:border-slate-700/70 space-y-2">
          <span className="font-mono text-[#0369A1] dark:text-[#38BDF8] font-bold block">
            {tr('BAB 4: DESAIN LENTUR BALOK', 'CHAPTER 4: BEAM FLEXURAL DESIGN')}
          </span>
          <ul className="space-y-1 text-[#475569] dark:text-slate-300 list-disc list-inside">
            <li>{tr('Kapasitas indeks tahanan: Ru = φ * ρ * fy * [1 - (ρ * fy) / (1.7 * f\'c)].', 'Moment resistance coefficient: Ru = φ × ρ × fy × [1 - (ρ × fy) / (1.7 × f\'c)].')}</li>
            <li>{tr('Kebutuhan luas tulangan tarik As = ρ * b * d.', 'Required tension steel area As = ρ × b × d.')}</li>
            <li>{tr('Pemeriksaan spasi bersih tulangan (min 25 mm atau db) dan tebal selimut (40 mm).', 'Clear bar spacing check (min 25 mm or db) and concrete cover (40 mm).')}</li>
            <li>{tr('Desain tulangan rangkap bila momen perlu Mu > φMn_maks penampang tunggal.', 'Doubly reinforced design when factored moment Mu > φMn,max of singly reinforced section.')}</li>
            <li>{tr('Rekomendasi konfigurasi tulangan optimal berdasarkan ketersediaan batang D10–D36.', 'Optimal rebar layout recommendations based on available D10–D36 bar diameters.')}</li>
          </ul>
        </div>

        <div className="bg-slate-50 dark:bg-slate-800/80 p-4 rounded-xl border border-[#E2E8F0] dark:border-slate-700/70 space-y-2">
          <span className="font-mono text-[#0369A1] dark:text-[#38BDF8] font-bold block">
            {tr('BAB 5: DESAIN TULANGAN GESER (SENGKANG)', 'CHAPTER 5: SHEAR REINFORCEMENT (STIRRUP) DESIGN')}
          </span>
          <ul className="space-y-1 text-[#475569] dark:text-slate-300 list-disc list-inside">
            <li>{tr('Kuat geser beton nominal: Vc = 0.17 * λ * √(f\'c) * bw * d.', 'Nominal concrete shear strength: Vc = 0.17 × λ × √(f\'c) × bw × d.')}</li>
            <li>{tr('Kuat geser tulangan geser: Vs = (Vu - φ*Vc) / φ dengan φ = 0.75.', 'Stirrup shear capacity: Vs = (Vu - φ×Vc) / φ with φ = 0.75.')}</li>
            <li>{tr('Batas maksimum tahanan geser: Vs ≤ 0.66 * √(f\'c) * bw * d.', 'Maximum shear steel limit: Vs ≤ 0.66 × √(f\'c) × bw × d.')}</li>
            <li>{tr('Jarak sengkang vertikal: s = (Av * fyt * d) / Vs.', 'Vertical stirrup spacing: s = (Av × fyt × d) / Vs.')}</li>
            <li>{tr('Batas spasi maksimum s_maks = min(d/2, 600) atau min(d/4, 300) jika gaya tinggi.', 'Maximum spacing limit smax = min(d/2, 600) or min(d/4, 300) under high shear.')}</li>
            <li>{tr('Zonasi sengkang tumpuan (daerah kritis 0 s/d 2h) dan daerah lapangan.', 'Support critical zone (0 to 2h) and midspan stirrup zoning.')}</li>
          </ul>
        </div>

        <div className="bg-slate-50 dark:bg-slate-800/80 p-4 rounded-xl border border-[#E2E8F0] dark:border-slate-700/70 space-y-2">
          <span className="font-mono text-[#0369A1] dark:text-[#38BDF8] font-bold block">
            {tr('MODUL ANALISIS MEKANIKA STRUKTUR', 'STRUCTURAL MECHANICS ANALYSIS MODULE')}
          </span>
          <ul className="space-y-1 text-[#475569] dark:text-slate-300 list-disc list-inside">
            <li>{tr('Balok statis tertentu: Keseimbangan ΣFx=0, ΣFy=0, ΣM=0.', 'Statically determinate beams: Equilibrium ΣFx=0, ΣFy=0, ΣM=0.')}</li>
            <li>{tr('Beban titik, beban merata (UDL), segitiga, trapesium, dan momen terpusat.', 'Point loads, uniformly distributed loads (UDL), triangular, trapezoidal, and concentrated moments.')}</li>
            <li>{tr('Generasi kontinu diagram gaya lintang (SFD) dan momen lentur (BMD).', 'Continuous Shear Force Diagram (SFD) and Bending Moment Diagram (BMD) generation.')}</li>
            <li>{tr('Metode Cross (Moment Distribution Method) untuk balok menerus statis tak tentu.', 'Cross Moment Distribution Method for statically indeterminate continuous beams.')}</li>
            <li>{tr('Analisis Rangka Batang 2D (Truss) dengan Metode Titik Buhul (Method of Joints).', '2D Truss analysis using the Method of Joints.')}</li>
          </ul>
        </div>
      </div>

      {/* Compliance statement */}
      <div className="p-4 bg-slate-50 dark:bg-white/5 rounded-xl border border-[#E2E8F0] dark:border-white/10 flex items-center justify-between text-xs gap-2 flex-wrap">
        <span className="text-[#475569] dark:text-slate-300 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />{' '}
          {tr(
            'Seluruh formula dihitung secara deterministik oleh TypeScript Math Engine tanpa simulasi generatif palsu.',
            'All formulas are computed deterministically by the TypeScript Math Engine with zero mocked outputs.'
          )}
        </span>
        <span className="font-mono text-[#0369A1] dark:text-[#38BDF8] font-bold">SNI 2847:2013</span>
      </div>
    </div>
  );
};
