import React from 'react';
import {
  MOVING_VEHICLES,
  MovingVehicleId,
  MovingVehicleSpec
} from '../services/movingLoadEngine';
import { useUnits } from '../context/UnitContext';
import { useLanguage } from '../context/LanguageContext';
import { Play, Pause, RotateCcw, Truck, Gauge } from 'lucide-react';

export interface MovingLoadBadgeMetric {
  label: string;
  value: string;
  tone?: 'sky' | 'amber' | 'violet' | 'emerald' | 'rose' | 'slate';
}

interface MovingLoadControlPanelProps {
  mode: 'beam' | 'truss';
  vehicleId: MovingVehicleId;
  onSelectVehicle: (id: MovingVehicleId) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onReset: () => void;
  xFront: number;
  minX: number;
  maxX: number; // span end (L) before adding axle spacing d
  onChangeX: (x: number) => void;
  vehicle: MovingVehicleSpec;
  isResetBaseline?: boolean;
  disabled?: boolean;
  disabledReason?: string;
  includeStaticLoads?: boolean;
  onToggleIncludeStaticLoads?: (include: boolean) => void;
  metrics?: MovingLoadBadgeMetric[];
  nodalDistributionNote?: string;
  onClose?: () => void;
}

const TONE_CLASSES: Record<NonNullable<MovingLoadBadgeMetric['tone']>, string> = {
  sky: 'bg-sky-50 dark:bg-sky-500/15 border-sky-200 dark:border-sky-500/30 text-[#0369A1] dark:text-sky-300',
  amber: 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-300',
  violet: 'bg-violet-50 dark:bg-violet-500/15 border-violet-200 dark:border-violet-500/30 text-violet-800 dark:text-violet-300',
  emerald: 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300',
  rose: 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-300',
  slate: 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-[#334155] dark:text-slate-300'
};

export const MovingLoadControlPanel: React.FC<MovingLoadControlPanelProps> = ({
  mode,
  vehicleId,
  onSelectVehicle,
  isPlaying,
  onTogglePlay,
  onReset,
  xFront,
  minX,
  maxX,
  onChangeX,
  vehicle,
  isResetBaseline = false,
  disabled = false,
  disabledReason,
  includeStaticLoads,
  onToggleIncludeStaticLoads,
  metrics = [],
  nodalDistributionNote,
  onClose
}) => {
  const { symbols, convertLength, convertForce } = useUnits();
  const { tr } = useLanguage();

  const getVehicleLabel = (id: MovingVehicleId, fallback: string) => {
    if (id === 'car') return tr('Mobil Penumpang', 'Passenger Car');
    if (id === 'medium_truck') return tr('Truk Sedang 2-Gandar', '2-Axle Medium Truck');
    if (id === 'tank') return tr('Tank Tempur', 'Battle Tank');
    return fallback;
  };

  const sliderMax = Number((maxX + vehicle.axleSpacing).toFixed(3));
  const xRear = xFront - vehicle.axleSpacing;
  const isFrontOn = !isResetBaseline && xFront >= minX - 1e-6 && xFront <= maxX + 1e-6;
  const isRearOn = !isResetBaseline && xRear >= minX - 1e-6 && xRear <= maxX + 1e-6;

  return (
    <div
      className="bg-amber-50/75 dark:bg-amber-950/35 border-b border-amber-200/90 dark:border-amber-500/25 px-3 sm:px-4 py-2.5 text-xs space-y-2 transition-colors duration-300"
      data-testid={`moving-load-panel-${mode}`}
    >
      {/* Row 1: Vehicle Selection + Playback Buttons + Optional Static Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5 mr-1">
            <Truck className="w-4 h-4 text-[#D97706] dark:text-amber-400" />
            <span>{tr('Simulasi Kendaraan:', 'Vehicle Simulation:')}</span>
          </span>

          {MOVING_VEHICLES.map(v => {
            const active = v.id === vehicleId;
            const label = getVehicleLabel(v.id, v.name);
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => onSelectVehicle(v.id)}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition cursor-pointer ${
                  active
                    ? 'bg-[#D97706] text-white border-[#B45309] dark:bg-amber-600 dark:border-amber-500 font-bold shadow-xs'
                    : 'bg-white dark:bg-slate-800 text-[#334155] dark:text-slate-200 border-amber-200 dark:border-slate-700 hover:bg-amber-100/60 dark:hover:bg-slate-700'
                }`}
                title={`${label} — P1=${convertForce(v.frontAxleKn).toFixed(1)} ${symbols.force}, P2=${convertForce(v.rearAxleKn).toFixed(1)} ${symbols.force}, d=${convertLength(v.axleSpacing).toFixed(2)} ${symbols.length}`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {mode === 'truss' && onToggleIncludeStaticLoads && (
            <label
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-amber-200 dark:border-slate-700 text-[11px] text-[#334155] dark:text-slate-200 cursor-pointer select-none"
              title={tr(
                'Jika tidak dicentang, simulasi menampilkan gaya batang murni akibat beban kendaraan agar pembalikan gaya (stress reversal) terlihat jelas',
                'When unchecked, the simulation shows pure member forces from the moving vehicle so stress reversal is clearly visible'
              )}
            >
              <input
                type="checkbox"
                checked={Boolean(includeStaticLoads)}
                onChange={e => onToggleIncludeStaticLoads(e.target.checked)}
                className="accent-[#D97706] rounded"
              />
              <span>{tr('Gabung beban statis', 'Include static loads')}</span>
            </label>
          )}

          <button
            type="button"
            disabled={disabled}
            onClick={onTogglePlay}
            className={`px-3 py-1 rounded-lg font-bold text-[11px] flex items-center gap-1.5 transition border cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              isPlaying
                ? 'bg-amber-700 hover:bg-amber-800 text-white border-amber-800 shadow-xs'
                : 'bg-[#0284C7] hover:bg-[#0369A1] dark:bg-sky-600 dark:hover:bg-sky-500 text-white border-[#0284C7] dark:border-sky-500 shadow-xs'
            }`}
            aria-label={isPlaying ? tr('Pause Simulasi Kendaraan', 'Pause Vehicle Simulation') : tr('Play Simulasi Kendaraan', 'Play Vehicle Simulation')}
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>

          <button
            type="button"
            disabled={disabled}
            onClick={onReset}
            className="px-2.5 py-1 rounded-lg font-medium text-[11px] bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-[#0F172A] dark:text-slate-200 border border-amber-200 dark:border-slate-700 flex items-center gap-1 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            title={tr('Reset posisi kendaraan ke awal dan pulihkan beban statis awal', 'Reset vehicle position and restore initial static loads')}
            aria-label={tr('Reset Simulasi Kendaraan', 'Reset Vehicle Simulation')}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="px-2 py-1 rounded-lg text-[11px] font-medium bg-white hover:bg-rose-50 dark:bg-slate-800 dark:hover:bg-rose-500/15 text-[#475569] dark:text-slate-300 hover:text-rose-700 dark:hover:text-rose-300 border border-amber-200 dark:border-slate-700 transition cursor-pointer"
              title={tr('Matikan simulasi kendaraan & pulihkan beban statis awal', 'Close vehicle simulation & restore initial static loads')}
            >
              {tr('Tutup', 'Close')}
            </button>
          )}
        </div>
      </div>

      {/* Disabled Reason OR Slider + Live Readout */}
      {disabled ? (
        <div className="bg-white/90 dark:bg-slate-900/90 border border-amber-300 dark:border-amber-500/30 rounded-xl px-3 py-2 text-[11px] text-amber-900 dark:text-amber-300 font-medium">
          {disabledReason || tr('Model struktur belum siap untuk simulasi kendaraan bergerak.', 'Structural model is not ready for moving vehicle simulation.')}
        </div>
      ) : (
        <>
          {/* Row 2: Manual X Position Slider + Axle Coordinates */}
          <div className="flex flex-col md:flex-row md:items-center gap-2.5 bg-white/90 dark:bg-slate-900/80 border border-amber-200 dark:border-amber-500/25 rounded-xl px-3 py-2">
            <div className="flex items-center gap-2 min-w-[200px]">
              <Gauge className="w-3.5 h-3.5 text-[#D97706] dark:text-amber-400 shrink-0" />
              <label
                htmlFor={`moving-load-slider-${mode}`}
                className="font-semibold text-[#0F172A] dark:text-slate-100 text-[11px] whitespace-nowrap"
              >
                {tr('Posisi Gandar Depan (X):', 'Front Axle Position (X):')}
              </label>
              <span className="font-mono font-bold text-[#B45309] dark:text-amber-300 text-[11px] tabular-nums">
                {convertLength(xFront).toFixed(2)} {symbols.length}
              </span>
            </div>

            <div className="flex-1 flex items-center gap-2">
              <span className="text-[10px] font-mono text-[#64748B] dark:text-slate-400 tabular-nums">
                {convertLength(minX).toFixed(1)}
              </span>
              <input
                id={`moving-load-slider-${mode}`}
                type="range"
                min={minX}
                max={sliderMax}
                step={0.05}
                value={Math.min(sliderMax, Math.max(minX, xFront))}
                onChange={e => onChangeX(parseFloat(e.target.value))}
                className="w-full accent-[#D97706] cursor-pointer h-1.5 bg-amber-100 dark:bg-slate-700 rounded-lg"
                aria-label={tr('Slider Posisi X Kendaraan', 'Vehicle X Position Slider')}
              />
              <span className="text-[10px] font-mono text-[#64748B] dark:text-slate-400 tabular-nums whitespace-nowrap">
                {convertLength(sliderMax).toFixed(1)} {symbols.length}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
              <span
                className={`px-2 py-0.5 rounded border ${
                  isFrontOn
                    ? 'bg-amber-50 dark:bg-amber-500/20 border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-200 font-bold'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-[#64748B] dark:text-slate-400'
                }`}
              >
                P₁={convertForce(vehicle.frontAxleKn).toFixed(0)}{symbols.force} @{' '}
                {convertLength(xFront).toFixed(2)}{symbols.length}
                {isResetBaseline ? ' (Reset)' : !isFrontOn ? tr(' (Keluar)', ' (Exit)') : ''}
              </span>
              <span
                className={`px-2 py-0.5 rounded border ${
                  isRearOn
                    ? 'bg-amber-50 dark:bg-amber-500/20 border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-200 font-bold'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-[#64748B] dark:text-slate-400'
                }`}
              >
                P₂={convertForce(vehicle.rearAxleKn).toFixed(0)}{symbols.force} @{' '}
                {convertLength(xRear).toFixed(2)}{symbols.length}
                {isResetBaseline ? ' (Reset)' : !isRearOn ? tr(' (Luar)', ' (Outside)') : ''}
              </span>
              <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#475569] dark:text-slate-300">
                d={convertLength(vehicle.axleSpacing).toFixed(1)}{symbols.length}
              </span>
            </div>
          </div>

          {/* Row 3: Real-Time Structural Response Badges */}
          {(metrics.length > 0 || nodalDistributionNote) && (
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {metrics.map((m, idx) => (
                  <div
                    key={idx}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono flex items-center gap-1.5 ${
                      TONE_CLASSES[m.tone || 'slate']
                    }`}
                  >
                    <span className="opacity-80">{m.label}:</span>
                    <span className="font-bold tabular-nums">{m.value}</span>
                  </div>
                ))}
              </div>
              {nodalDistributionNote && (
                <span className="text-[10px] font-mono text-amber-900 dark:text-amber-200 bg-white/90 dark:bg-slate-900/80 border border-amber-200 dark:border-amber-500/30 px-2.5 py-1 rounded-lg">
                  {nodalDistributionNote}
                </span>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
