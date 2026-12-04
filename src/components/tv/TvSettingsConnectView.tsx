import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Gamepad2,
  HardDrive,
  LogOut,
  Maximize,
  Minimize,
  Monitor,
  RefreshCw,
  Smartphone,
  Sparkles,
  Sun,
  Tablet,
  Tv,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAudioPlayer } from '../../context/AudioPlayerContext';
import { focusFirstTvElement } from '../../lib/tvNavigation';

interface TvSettingsConnectViewProps {
  overscanSafe: boolean;
  onToggleOverscanSafe: () => void;
  autoCinema: boolean;
  onToggleAutoCinema: () => void;
  wakeLockActive: boolean;
  onExitTvMode: () => void;
}

export function TvSettingsConnectView({
  overscanSafe,
  onToggleOverscanSafe,
  autoCinema,
  onToggleAutoCinema,
  wakeLockActive,
  onExitTvMode,
}: TvSettingsConnectViewProps) {
  const {
    cloudUser,
    driveSources,
    autoSyncingDrive,
    syncAllConnectedDrives,
    disconnectGoogleCloud,
  } = useApp();
  const { localDevice, remoteDevice, isRemotePlayback, transferToThisDevice } = useAudioPlayer();

  const [syncing, setSyncing] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false
  );

  useEffect(() => {
    const id = window.setTimeout(() => focusFirstTvElement(), 70);
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => {
      window.clearTimeout(id);
      document.removeEventListener('fullscreenchange', onFs);
    };
  }, []);

  const handleSyncDrive = async () => {
    if (syncing || autoSyncingDrive) return;
    setSyncing(true);
    try {
      await syncAllConnectedDrives({ forceRefresh: true });
    } finally {
      setSyncing(false);
    }
  };

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Some TV browsers are already fullscreen natively
    }
  };

  return (
    <div className="space-y-8 pb-12 max-w-6xl">
      <div>
        <h1 className="text-4xl font-extrabold tracking-tight text-white">TV &amp; Rowav Connect</h1>
        <p className="text-base text-zinc-400 mt-1">
          Contrôle multi-appareils, affichage salon, synchronisation Google Drive et télécommande.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Card 1: Rowav Connect */}
        <div className="rounded-3xl border border-white/12 bg-white/[0.04] p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="h-12 w-12 rounded-2xl bg-[#8C271E]/30 border border-[#E05A4E]/40 text-[#FFCCC6] flex items-center justify-center">
                <Tv size={24} />
              </span>
              <div>
                <h2 className="text-xl font-bold text-white">Rowav Connect</h2>
                <p className="text-xs text-zinc-400">Pilotage temps réel depuis iPhone, Android ou PC</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 px-3 py-1 text-xs font-bold text-emerald-300">
              <CheckCircle2 size={13} />
              Actif
            </span>
          </div>

          <div className="rounded-2xl bg-black/35 border border-white/10 p-4 space-y-2 text-sm">
            <div className="flex items-center justify-between text-zinc-300">
              <span>Cet appareil</span>
              <span className="font-bold text-white">{localDevice.name}</span>
            </div>
            <div className="flex items-center justify-between text-zinc-300">
              <span>Compte synchronisé</span>
              <span className="font-mono text-xs text-zinc-200 truncate max-w-[230px]">
                {cloudUser?.email || 'Session locale'}
              </span>
            </div>
            <div className="flex items-center justify-between text-zinc-300">
              <span>Écran actif (Wake Lock)</span>
              <span className={`font-semibold ${wakeLockActive ? 'text-emerald-300' : 'text-zinc-400'}`}>
                {wakeLockActive ? 'Verrouillé pendant la lecture' : 'En veille (hors lecture)'}
              </span>
            </div>
          </div>

          {isRemotePlayback && remoteDevice ? (
            <button
              type="button"
              data-tv-focusable="true"
              data-tv-autofocus="true"
              data-tv-scale="pill"
              onClick={() => void transferToThisDevice()}
              className="w-full rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white py-4 px-5 text-base font-bold flex items-center justify-center gap-3 cursor-pointer"
            >
              {remoteDevice.type === 'mobile' ? (
                <Smartphone size={20} />
              ) : remoteDevice.type === 'tablet' ? (
                <Tablet size={20} />
              ) : (
                <Monitor size={20} />
              )}
              <span>Transférer la lecture de {remoteDevice.name} vers cette TV</span>
            </button>
          ) : (
            <p className="text-sm text-zinc-400 leading-relaxed">
              Ouvre Rodwav sur ton téléphone connecté au même compte pour changer de titre, mettre
              en pause ou gérer la file d’attente de cette TV depuis ton canapé.
            </p>
          )}
        </div>

        {/* Card 2: Google Drive Sync */}
        <div className="rounded-3xl border border-white/12 bg-white/[0.04] p-6 space-y-5 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <span className="h-12 w-12 rounded-2xl bg-white/[0.08] border border-white/12 text-white flex items-center justify-center">
                <HardDrive size={22} />
              </span>
              <div>
                <h2 className="text-xl font-bold text-white">Bibliothèque Google Drive</h2>
                <p className="text-xs text-zinc-400">
                  {driveSources.length} dossier{driveSources.length > 1 ? 's' : ''} connecté
                  {driveSources.length > 1 ? 's' : ''}
                </p>
              </div>
            </div>

            {driveSources.length > 0 ? (
              <div className="space-y-2">
                {driveSources.slice(0, 4).map((src) => (
                  <div
                    key={src.id}
                    className="rounded-xl bg-black/35 border border-white/10 px-4 py-2.5 flex items-center justify-between text-sm"
                  >
                    <span className="font-semibold text-zinc-200 truncate">{src.name}</span>
                    <span className="font-mono text-xs text-zinc-400">
                      {src.trackCount ?? 0} fichiers
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-zinc-400">
                Ajoute tes dossiers Drive depuis ton téléphone ou PC, ils apparaîtront instantanément
                ici.
              </p>
            )}
          </div>

          <button
            type="button"
            data-tv-focusable="true"
            data-tv-autofocus={!isRemotePlayback ? 'true' : undefined}
            data-tv-scale="pill"
            disabled={syncing || autoSyncingDrive || driveSources.length === 0}
            onClick={() => void handleSyncDrive()}
            className="w-full rounded-2xl bg-[#8C271E] hover:bg-[#A63126] text-white py-4 px-5 text-base font-bold flex items-center justify-center gap-3 cursor-pointer disabled:opacity-45"
          >
            <RefreshCw size={20} className={syncing || autoSyncingDrive ? 'animate-spin' : ''} />
            <span>
              {syncing || autoSyncingDrive
                ? 'Synchronisation en cours…'
                : 'Synchroniser Google Drive'}
            </span>
          </button>
        </div>

        {/* Card 3: Display & Experience Settings */}
        <div className="rounded-3xl border border-white/12 bg-white/[0.04] p-6 space-y-3">
          <h2 className="text-xl font-bold text-white mb-2">Affichage Salon</h2>

          <button
            type="button"
            data-tv-focusable="true"
            data-tv-scale="pill"
            onClick={() => void handleToggleFullscreen()}
            className="w-full rounded-2xl bg-white/[0.06] border border-white/10 px-4 py-3.5 flex items-center justify-between text-left cursor-pointer"
          >
            <span className="flex items-center gap-3 text-base font-semibold text-white">
              {isFullscreen ? <Minimize size={20} /> : <Maximize size={20} />}
              <span>{isFullscreen ? 'Quitter le plein écran' : 'Passer en plein écran'}</span>
            </span>
            <span className="text-xs font-mono text-zinc-400">{isFullscreen ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            data-tv-focusable="true"
            data-tv-scale="pill"
            onClick={onToggleAutoCinema}
            className="w-full rounded-2xl bg-white/[0.06] border border-white/10 px-4 py-3.5 flex items-center justify-between text-left cursor-pointer"
          >
            <span className="flex items-center gap-3 text-base font-semibold text-white">
              <Sparkles size={20} className="text-[#F5A8A0]" />
              <span>Mode Cinéma auto (45s d’inactivité)</span>
            </span>
            <span
              className={`text-xs font-mono font-bold ${
                autoCinema ? 'text-emerald-300' : 'text-zinc-500'
              }`}
            >
              {autoCinema ? 'ACTIF' : 'DÉSACTIVÉ'}
            </span>
          </button>

          <button
            type="button"
            data-tv-focusable="true"
            data-tv-scale="pill"
            onClick={onToggleOverscanSafe}
            className="w-full rounded-2xl bg-white/[0.06] border border-white/10 px-4 py-3.5 flex items-center justify-between text-left cursor-pointer"
          >
            <span className="flex items-center gap-3 text-base font-semibold text-white">
              <Sun size={20} className="text-amber-300" />
              <span>Marge de sécurité TV (Overscan)</span>
            </span>
            <span
              className={`text-xs font-mono font-bold ${
                overscanSafe ? 'text-emerald-300' : 'text-zinc-400'
              }`}
            >
              {overscanSafe ? '5% CONFORT' : 'STANDARD'}
            </span>
          </button>
        </div>

        {/* Card 4: Remote Control Cheat Sheet & Exit */}
        <div className="rounded-3xl border border-white/12 bg-white/[0.04] p-6 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <Gamepad2 size={22} className="text-[#F5A8A0]" />
              <h2 className="text-xl font-bold text-white">Télécommande &amp; Manette</h2>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-sm">
              <div className="rounded-xl bg-black/35 border border-white/10 px-3.5 py-2.5">
                <p className="font-mono text-xs text-[#F5A8A0]">↑ ↓ ← →</p>
                <p className="text-zinc-300">Naviguer</p>
              </div>
              <div className="rounded-xl bg-black/35 border border-white/10 px-3.5 py-2.5">
                <p className="font-mono text-xs text-[#F5A8A0]">OK / Entrée / A</p>
                <p className="text-zinc-300">Valider / Lire</p>
              </div>
              <div className="rounded-xl bg-black/35 border border-white/10 px-3.5 py-2.5">
                <p className="font-mono text-xs text-[#F5A8A0]">Retour / Échap / B</p>
                <p className="text-zinc-300">Revenir en arrière</p>
              </div>
              <div className="rounded-xl bg-black/35 border border-white/10 px-3.5 py-2.5">
                <p className="font-mono text-xs text-[#F5A8A0]">Play / Espace / Y</p>
                <p className="text-zinc-300">Lecture / Pause</p>
              </div>
              <div className="rounded-xl bg-black/35 border border-white/10 px-3.5 py-2.5">
                <p className="font-mono text-xs text-[#F5A8A0]">N / P ou LB / RB</p>
                <p className="text-zinc-300">Piste suiv. / préc.</p>
              </div>
              <div className="rounded-xl bg-black/35 border border-white/10 px-3.5 py-2.5">
                <p className="font-mono text-xs text-[#F5A8A0]">+ / − / M</p>
                <p className="text-zinc-300">Volume / Muet</p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              data-tv-focusable="true"
              data-tv-scale="pill"
              onClick={onExitTvMode}
              className="flex-1 rounded-2xl bg-white/[0.08] border border-white/15 py-3.5 px-4 text-sm font-bold text-white inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <ArrowLeft size={17} />
              <span>Quitter le mode TV</span>
            </button>

            {cloudUser && (
              <button
                type="button"
                data-tv-focusable="true"
                data-tv-scale="pill"
                onClick={() => void disconnectGoogleCloud()}
                className="rounded-2xl bg-rose-500/18 border border-rose-500/40 py-3.5 px-4 text-sm font-bold text-rose-200 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut size={17} />
                <span>Déconnexion</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
