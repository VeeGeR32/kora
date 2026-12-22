import { useEffect, useMemo, useState } from 'react';
import { Gauge, Lock, Music2, RotateCcw, Waves } from 'lucide-react';
import { MAX_PLAYBACK_RATE, MIN_PLAYBACK_RATE } from '../../context/AudioPlayerContext';
import { triggerHapticTick } from '../../lib/haptics';

interface SpeedPitchControlProps {
  playbackRate: number;
  preservesPitch: boolean;
  bpm?: number;
  musicalKey?: string;
  onChangeRate: (rate: number) => void;
  onChangePreservesPitch: (preserve: boolean) => void;
  onReset: () => void;
  compact?: boolean;
}

const SPEED_PRESETS = [0.75, 0.85, 1.0, 1.15, 1.25, 1.5];

const CHROMATIC_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const NOTE_TO_SEMITONE: Record<string, number> = {
  C: 0,
  'B#': 0,
  'C#': 1,
  DB: 1,
  D: 2,
  'D#': 3,
  EB: 3,
  E: 4,
  FB: 4,
  F: 5,
  'E#': 5,
  'F#': 6,
  GB: 6,
  G: 7,
  'G#': 8,
  AB: 8,
  A: 9,
  'A#': 10,
  BB: 10,
  B: 11,
  CB: 11,
};

function transposeMusicalKey(keyStr: string | undefined, semitoneDelta: number): string | null {
  if (!keyStr) return null;
  const trimmed = keyStr.trim();
  const match = trimmed.match(/^([A-Ga-g])([#b♯♭]?)(.*)$/);
  if (!match) return null;
  const rawNote = (match[1].toUpperCase() + match[2].replace('♯', '#').replace('♭', 'b')).toUpperCase();
  const baseIdx = NOTE_TO_SEMITONE[rawNote];
  if (baseIdx === undefined) return null;
  const rounded = Math.round(semitoneDelta);
  const shiftedIdx = (((baseIdx + rounded) % 12) + 12) % 12;
  return `${CHROMATIC_SHARP[shiftedIdx]}${match[3]}`;
}

export function formatPlaybackRate(rate: number): string {
  return rate.toFixed(2).replace(/0$/, '');
}

export function computeSemitonesFromRate(rate: number): number {
  if (!Number.isFinite(rate) || rate <= 0) return 0;
  return 12 * Math.log2(rate);
}

export function SpeedPitchControl({
  playbackRate,
  preservesPitch,
  bpm,
  musicalKey,
  onChangeRate,
  onChangePreservesPitch,
  onReset,
  compact = false,
}: SpeedPitchControlProps) {
  const [ratioInput, setRatioInput] = useState(() => playbackRate.toFixed(2));
  const [editingInput, setEditingInput] = useState(false);

  useEffect(() => {
    if (!editingInput) {
      setRatioInput(playbackRate.toFixed(2));
    }
  }, [playbackRate, editingInput]);

  const rawSemitones = useMemo(() => computeSemitonesFromRate(playbackRate), [playbackRate]);
  const effectiveSemitones = preservesPitch ? 0 : rawSemitones;
  const effectiveBpm = useMemo(() => {
    if (!bpm || !Number.isFinite(bpm) || bpm <= 0) return null;
    return Math.round(bpm * playbackRate * 10) / 10;
  }, [bpm, playbackRate]);

  const transposedKey = useMemo(
    () => (musicalKey ? transposeMusicalKey(musicalKey, effectiveSemitones) : null),
    [musicalKey, effectiveSemitones]
  );

  const resamplePreviewKey = useMemo(
    () => (musicalKey ? transposeMusicalKey(musicalKey, rawSemitones) : null),
    [musicalKey, rawSemitones]
  );

  const commitManualRatio = (rawValue: string) => {
    const normalized = rawValue.replace(',', '.').replace(/[^0-9.]/g, '');
    const parsed = parseFloat(normalized);
    if (Number.isFinite(parsed) && parsed > 0) {
      const clamped = Math.round(Math.max(MIN_PLAYBACK_RATE, Math.min(MAX_PLAYBACK_RATE, parsed)) * 100) / 100;
      onChangeRate(clamped);
      setRatioInput(clamped.toFixed(2));
    } else {
      setRatioInput(playbackRate.toFixed(2));
    }
  };

  // Visual gauge percentages
  const speedBarPct = Math.max(
    0,
    Math.min(100, ((playbackRate - MIN_PLAYBACK_RATE) / (MAX_PLAYBACK_RATE - MIN_PLAYBACK_RATE)) * 100)
  );
  // Center of 0.5..2.0 where 1.0x sits = (1 - 0.5) / 1.5 = 33.33%
  const speedOriginPct = ((1 - MIN_PLAYBACK_RATE) / (MAX_PLAYBACK_RATE - MIN_PLAYBACK_RATE)) * 100;

  // Pitch bar: -12 st .. +12 st, center at 50%
  const clampedSt = Math.max(-12, Math.min(12, effectiveSemitones));
  const pitchFillLeft = clampedSt >= 0 ? 50 : 50 + (clampedSt / 12) * 50;
  const pitchFillWidth = Math.abs(clampedSt / 12) * 50;

  const isModified = Math.abs(playbackRate - 1) >= 0.005;
  const formattedSt = `${effectiveSemitones >= 0 ? '+' : ''}${effectiveSemitones.toFixed(2)} st`;
  const formattedRawSt = `${rawSemitones >= 0 ? '+' : ''}${rawSemitones.toFixed(2)} st`;
  const speedDeltaPct = Math.round((playbackRate - 1) * 100);

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className={`rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-zinc-900/85 backdrop-blur-md shadow-sm ${
        compact ? 'p-3 space-y-2.5' : 'p-3.5 sm:p-4 space-y-3'
      }`}
    >
      {/* Header + Manual Ratio Input + Reset */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Gauge size={13} className="text-[#8C271E] dark:text-[#E04F42] shrink-0" />
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-zinc-200 truncate">
            Vitesse &amp; Pitch
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <label className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/12 bg-slate-100/80 dark:bg-black/40 px-2 py-0.5 focus-within:border-[#8C271E] dark:focus-within:border-[#E04F42] transition">
            <span className="font-mono text-[11px] font-bold text-slate-400 dark:text-zinc-500">×</span>
            <input
              type="text"
              inputMode="decimal"
              aria-label="Ratio de vitesse manuel"
              value={ratioInput}
              onFocus={(e) => {
                setEditingInput(true);
                e.currentTarget.select();
              }}
              onChange={(e) => setRatioInput(e.target.value)}
              onBlur={() => {
                setEditingInput(false);
                commitManualRatio(ratioInput);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur();
                } else if (e.key === 'Escape') {
                  setEditingInput(false);
                  setRatioInput(playbackRate.toFixed(2));
                  e.currentTarget.blur();
                }
              }}
              className="w-11 bg-transparent font-mono text-[12px] font-bold text-slate-900 dark:text-white text-right outline-none tabular-nums"
            />
          </label>

          <button
            type="button"
            onClick={() => {
              onReset();
              triggerHapticTick(8);
            }}
            disabled={!isModified}
            title="Réinitialiser à ×1.00"
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10.5px] font-semibold transition cursor-pointer ${
              isModified
                ? 'bg-slate-900/8 dark:bg-white/10 text-slate-700 dark:text-zinc-200 hover:bg-slate-900/14 dark:hover:bg-white/18'
                : 'opacity-40 cursor-default bg-slate-900/5 dark:bg-white/5 text-slate-400 dark:text-zinc-500'
            }`}
          >
            <RotateCcw size={10.5} />
            <span>1×</span>
          </button>
        </div>
      </div>

      {/* Mode Switcher: Stretch (FL Studio pitch lock) vs Resample (pitch follows speed) */}
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-slate-100/90 dark:bg-black/45 border border-slate-200/70 dark:border-white/8">
        <button
          type="button"
          onClick={() => {
            onChangePreservesPitch(true);
            triggerHapticTick(8);
          }}
          className={`flex flex-col items-start rounded-md px-2.5 py-1.5 text-left transition cursor-pointer ${
            preservesPitch
              ? 'bg-white dark:bg-zinc-800 text-slate-950 dark:text-white shadow-xs ring-1 ring-slate-200 dark:ring-white/15'
              : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
          }`}
        >
          <span className="inline-flex items-center gap-1 text-[11px] font-bold">
            <Lock size={10.5} className={preservesPitch ? 'text-emerald-500' : 'opacity-60'} />
            Stretch
          </span>
          <span className="text-[9.5px] leading-tight text-slate-500 dark:text-zinc-400">
            Pitch fixe · tempo seul
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            onChangePreservesPitch(false);
            triggerHapticTick(8);
          }}
          className={`flex flex-col items-start rounded-md px-2.5 py-1.5 text-left transition cursor-pointer ${
            !preservesPitch
              ? 'bg-white dark:bg-zinc-800 text-slate-950 dark:text-white shadow-xs ring-1 ring-slate-200 dark:ring-white/15'
              : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
          }`}
        >
          <span className="inline-flex items-center gap-1 text-[11px] font-bold">
            <Waves size={10.5} className={!preservesPitch ? 'text-[#E04F42]' : 'opacity-60'} />
            Resample
          </span>
          <span className="text-[9.5px] leading-tight text-slate-500 dark:text-zinc-400">
            Pitch lié · sped up / slowed
          </span>
        </button>
      </div>

      {/* Dual Live Visualization: Tempo/Speed + Pitch/Key */}
      <div className="grid grid-cols-2 gap-2">
        {/* Card 1: Tempo / Speed */}
        <div className="rounded-lg border border-slate-200/70 dark:border-white/8 bg-slate-50/80 dark:bg-white/[0.03] px-2.5 py-2 space-y-1.5">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[9.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              Vitesse
            </span>
            <span className="font-mono text-[10px] font-semibold text-slate-500 dark:text-zinc-400 tabular-nums">
              {speedDeltaPct === 0 ? 'Original' : `${speedDeltaPct > 0 ? '+' : ''}${speedDeltaPct}%`}
            </span>
          </div>

          <div className="flex items-baseline justify-between gap-1">
            <span className="font-mono text-[14px] font-bold text-slate-950 dark:text-white tabular-nums">
              ×{playbackRate.toFixed(2)}
            </span>
            {effectiveBpm !== null ? (
              <span className="font-mono text-[10px] text-slate-500 dark:text-zinc-400 tabular-nums truncate">
                {Math.round(bpm!)}→<strong className="text-slate-800 dark:text-zinc-100">{effectiveBpm}</strong> BPM
              </span>
            ) : (
              <span className="text-[10px] text-slate-400 dark:text-zinc-500">Tempo</span>
            )}
          </div>

          {/* Speed bar from 0.5x to 2.0x with 1.0x origin tick */}
          <div className="relative h-1.5 w-full rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
            <div
              style={{ left: `${speedOriginPct}%` }}
              className="absolute inset-y-0 w-px bg-slate-400/70 dark:bg-white/30 z-10"
            />
            <div
              style={{
                left: `${Math.min(speedOriginPct, speedBarPct)}%`,
                width: `${Math.max(2, Math.abs(speedBarPct - speedOriginPct))}%`,
              }}
              className="absolute inset-y-0 rounded-full bg-[#8C271E] dark:bg-[#E04F42] transition-all duration-100"
            />
          </div>
        </div>

        {/* Card 2: Pitch / Key */}
        <div className="rounded-lg border border-slate-200/70 dark:border-white/8 bg-slate-50/80 dark:bg-white/[0.03] px-2.5 py-2 space-y-1.5">
          <div className="flex items-center justify-between gap-1">
            <span className="inline-flex items-center gap-1 text-[9.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              <Music2 size={9.5} />
              Pitch
            </span>
            <span
              className={`font-mono text-[9.5px] font-semibold ${
                preservesPitch
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-amber-600 dark:text-amber-300'
              }`}
            >
              {preservesPitch ? 'Verrouillé' : 'Transposé'}
            </span>
          </div>

          <div className="flex items-baseline justify-between gap-1">
            <span
              className={`font-mono text-[14px] font-bold tabular-nums ${
                preservesPitch
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : isModified
                  ? 'text-amber-600 dark:text-amber-300'
                  : 'text-slate-950 dark:text-white'
              }`}
            >
              {preservesPitch ? '0.00 st' : formattedSt}
            </span>
            {musicalKey ? (
              <span className="font-mono text-[10px] text-slate-500 dark:text-zinc-400 truncate">
                {preservesPitch ? (
                  <strong className="text-slate-800 dark:text-zinc-100">{musicalKey}</strong>
                ) : (
                  <>
                    {musicalKey}→
                    <strong className="text-amber-700 dark:text-amber-300">
                      {transposedKey || musicalKey}
                    </strong>
                  </>
                )}
              </span>
            ) : (
              <span className="text-[10px] text-slate-400 dark:text-zinc-500 truncate">
                {preservesPitch ? 'Tonalité fixe' : '±12 st'}
              </span>
            )}
          </div>

          {/* Bipolar pitch meter (-12 st .. 0 .. +12 st) */}
          <div className="relative h-1.5 w-full rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
            <div className="absolute inset-y-0 left-1/2 w-px bg-slate-400/70 dark:bg-white/30 z-10" />
            {!preservesPitch && Math.abs(effectiveSemitones) > 0.05 ? (
              <div
                style={{
                  left: `${pitchFillLeft}%`,
                  width: `${Math.max(2, pitchFillWidth)}%`,
                }}
                className="absolute inset-y-0 rounded-full bg-amber-500 dark:bg-amber-400 transition-all duration-100"
              />
            ) : (
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-1.5 w-2 rounded-full bg-emerald-500" />
            )}
          </div>
        </div>
      </div>

      {/* Live comparison hint between Stretch and Resample when rate != 1 */}
      {isModified && (
        <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-100/70 dark:bg-white/[0.04] px-2.5 py-1.5 text-[10px] text-slate-500 dark:text-zinc-400">
          <span className="truncate">
            {preservesPitch ? (
              <>
                <strong className="text-emerald-600 dark:text-emerald-400">Stretch actif</strong> : même
                tonalité ({musicalKey || '0 st'}). En Resample :{' '}
                <span className="font-mono text-slate-700 dark:text-zinc-200">
                  {formattedRawSt}
                  {resamplePreviewKey ? ` (${resamplePreviewKey})` : ''}
                </span>
              </>
            ) : (
              <>
                <strong className="text-amber-600 dark:text-amber-300">Resample actif</strong> : pitch{' '}
                <span className="font-mono text-slate-700 dark:text-zinc-200">{formattedRawSt}</span>. En
                Stretch : <span className="font-mono text-emerald-600 dark:text-emerald-400">0.00 st</span>
              </>
            )}
          </span>
        </div>
      )}

      {/* Smooth precision slider (0.50x to 2.00x, step 0.01) */}
      <div className="space-y-1">
        <input
          type="range"
          min={MIN_PLAYBACK_RATE}
          max={MAX_PLAYBACK_RATE}
          step={0.01}
          value={playbackRate}
          aria-label="Vitesse de lecture"
          onChange={(e) => onChangeRate(parseFloat(e.target.value))}
          className="w-full h-1.5 rounded-full accent-[#8C271E] dark:accent-[#E04F42] bg-slate-200 dark:bg-white/15 cursor-pointer"
        />
        <div className="flex items-center justify-between font-mono text-[9.5px] text-slate-400 dark:text-zinc-500">
          <span>×0.50</span>
          <span>×1.00</span>
          <span>×1.50</span>
          <span>×2.00</span>
        </div>
      </div>

      {/* Quick Presets */}
      <div className="flex flex-wrap items-center gap-1">
        {SPEED_PRESETS.map((preset) => {
          const active = Math.abs(playbackRate - preset) < 0.005;
          return (
            <button
              key={preset}
              type="button"
              onClick={() => {
                onChangeRate(preset);
                triggerHapticTick(8);
              }}
              className={`flex-1 min-w-[2.7rem] rounded-md py-1 font-mono text-[10.5px] font-semibold transition cursor-pointer ${
                active
                  ? 'bg-[#8C271E] text-white shadow-xs'
                  : 'bg-slate-100 dark:bg-white/8 text-slate-600 dark:text-zinc-300 hover:bg-slate-200 dark:hover:bg-white/14'
              }`}
            >
              ×{formatPlaybackRate(preset)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
