import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudOff,
  Disc3,
  FileText,
  HardDrive,
  Home,
  ListMusic,
  Moon,
  RefreshCw,
  Search,
  Settings,
  Sun,
  Undo2,
  User,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAudioPlayer } from '../context/AudioPlayerContext';
import { groupMusicTracks } from '../lib/musicVersioning';
import { KoraLogo } from './ui/KoraLogo';
import { GlobalSearchModal } from './GlobalSearchModal';
import { MiniAudioPlayer } from './music/MiniAudioPlayer';
import type { MusicSubTab } from './music/MusicView';

export type AppPage = MusicSubTab | 'settings' | 'docs';
export type HomeFilter = 'all' | 'projects' | 'tracks' | 'lyrics';

interface LayoutProps {
  activePage: AppPage;
  onPageChange: (page: AppPage) => void;
  homeFilter: HomeFilter;
  onHomeFilterChange: (next: HomeFilter) => void;
  hideMobileHeader?: boolean;
  onOpenDriveManager?: () => void;
  children: React.ReactNode;
}

const HOME_FILTER_PILLS: { id: HomeFilter; label: string }[] = [
  { id: 'all', label: 'Tout' },
  { id: 'projects', label: 'Projets' },
  { id: 'tracks', label: 'Sons' },
  { id: 'lyrics', label: 'Textes' },
];

const NAV_ITEMS: {
  id: MusicSubTab;
  label: string;
  shortcut: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
}[] = [
  { id: 'dashboard', label: 'Accueil', shortcut: '1', icon: Home },
  { id: 'projects', label: 'Projets', shortcut: '2', icon: Disc3 },
  { id: 'library', label: 'Sons', shortcut: '3', icon: ListMusic },
  { id: 'lyrics', label: 'Textes', shortcut: '4', icon: FileText },
];

export function Layout({
  activePage,
  onPageChange,
  homeFilter,
  onHomeFilterChange,
  hideMobileHeader = false,
  onOpenDriveManager,
  children,
}: LayoutProps) {
  const {
    state,
    playlists,
    driveSources,
    autoSyncingDrive,
    syncAllConnectedDrives,
    toggleTheme,
    toast,
    dismissToast,
    cloudUser,
    cloudSyncing,
  } = useApp();
  const { currentTrack } = useAudioPlayer();

  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('kora_sidebar_collapsed') === '1';
  });
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [drawerSyncing, setDrawerSyncing] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('kora_sidebar_collapsed', sidebarCollapsed ? '1' : '0');
    }
    document.documentElement.dataset.sidebarCollapsed = sidebarCollapsed ? 'true' : 'false';
    return () => {
      delete document.documentElement.dataset.sidebarCollapsed;
    };
  }, [sidebarCollapsed]);

  // Close mobile drawer on page change or Escape key
  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileDrawerOpen]);

  // Ctrl+B / Cmd+B toggles sidebar · Ctrl+K / Cmd+K opens Global Search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        const target = e.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
        ) {
          return;
        }
        e.preventDefault();
        setSidebarCollapsed((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const songGroupsCount = useMemo(
    () => groupMusicTracks(state.musicTracks).length,
    [state.musicTracks]
  );
  const projectsCount = state.musicProjects.length + playlists.length;
  const lyricsCount = useMemo(
    () => state.lyricsDocs.filter((d) => !d.deletedAt).length,
    [state.lyricsDocs]
  );

  const getBadgeCount = (id: MusicSubTab): number | null => {
    if (id === 'library') return songGroupsCount > 0 ? songGroupsCount : null;
    if (id === 'projects') return projectsCount > 0 ? projectsCount : null;
    if (id === 'lyrics') return lyricsCount > 0 ? lyricsCount : null;
    return null;
  };

  const displayName =
    state.preferences.name || cloudUser?.displayName || cloudUser?.email?.split('@')[0] || 'Mon Profil';
  const avatarSrc = state.preferences.avatarUrl || cloudUser?.photoURL || '';
  const initials = (state.preferences.name || cloudUser?.displayName || cloudUser?.email || 'R')
    .slice(0, 2)
    .toUpperCase();

  const navigateFromDrawer = (page: AppPage) => {
    setMobileDrawerOpen(false);
    onPageChange(page);
  };

  const handleDrawerSync = async () => {
    if (drawerSyncing || autoSyncingDrive) return;
    if (driveSources.length === 0) {
      setMobileDrawerOpen(false);
      onOpenDriveManager?.();
      return;
    }
    setDrawerSyncing(true);
    try {
      await syncAllConnectedDrives({ forceRefresh: true });
    } finally {
      setDrawerSyncing(false);
    }
  };

  return (
    <div className="min-h-[100dvh] flex flex-col md:flex-row bg-[var(--bg)] text-[var(--text)] transition-colors duration-200">
      {/* Rodwav Signature Top Crimson Accent Bar */}
      <div
        aria-hidden="true"
        className="fixed top-0 inset-x-0 h-[3px] z-[65] pointer-events-none bg-gradient-to-r from-[#6E1D16] via-[#8C271E] to-[#C23B2E]"
      />

      {/* Desktop Fluid Collapsible Side Rail */}
      <motion.aside
        initial={false}
        animate={{ width: sidebarCollapsed ? 72 : 240 }}
        transition={{ type: 'spring', stiffness: 340, damping: 34, mass: 0.85 }}
        className="hidden md:flex md:flex-col shrink-0 relative bg-white/88 dark:bg-[#120c0c]/95 backdrop-blur-xl sticky top-0 h-screen justify-between border-r border-[#8C271E]/18 dark:border-[#8C271E]/30 z-30 py-5"
      >
        <button
          type="button"
          onClick={() => setSidebarCollapsed((v) => !v)}
          title={sidebarCollapsed ? 'Agrandir la barre latérale (Ctrl+B)' : 'Réduire la barre latérale (Ctrl+B)'}
          aria-label={sidebarCollapsed ? 'Agrandir la barre latérale' : 'Réduire la barre latérale'}
          className="absolute -right-3.5 top-7 z-40 h-7 w-7 rounded-full border border-slate-200/90 dark:border-zinc-700/90 bg-white dark:bg-[#1b1414] text-slate-500 dark:text-zinc-300 hover:text-[#8C271E] dark:hover:text-white hover:border-[#8C271E]/50 shadow-sm flex items-center justify-center transition-all hover:scale-105 active:scale-95 cursor-pointer"
        >
          {sidebarCollapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
        </button>

        <div className={`space-y-6 overflow-hidden ${sidebarCollapsed ? 'px-2.5' : 'px-4'}`}>
          {/* Brand Header */}
          <div className={`flex items-center ${sidebarCollapsed ? 'justify-center' : 'justify-between px-1.5'}`}>
            <button
              type="button"
              onClick={() => onPageChange('dashboard')}
              className="flex items-center gap-2.5 cursor-pointer min-w-0"
              title="Rodwav Music Studio"
            >
              <KoraLogo size={32} />
              <AnimatePresence initial={false}>
                {!sidebarCollapsed && (
                  <motion.div
                    key="brand-text"
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -6 }}
                    transition={{ duration: 0.16 }}
                    className="leading-tight text-left truncate"
                  >
                    <p className="text-sm font-bold tracking-tight text-slate-900 dark:text-zinc-50">
                      Rodwav
                    </p>
                    <p className="text-[10px] font-medium text-[#8C271E] dark:text-[#E56B5F]">
                      Music Studio
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </button>

            {!sidebarCollapsed && (
              <button
                type="button"
                onClick={() => onPageChange('settings')}
                title={cloudUser ? `Synchronisé (${cloudUser.email})` : 'Compte & Profil'}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-zinc-200 cursor-pointer shrink-0"
              >
                {cloudUser ? (
                  <Cloud
                    size={14}
                    className={cloudSyncing ? 'text-[#8C271E] animate-pulse' : 'text-emerald-500'}
                  />
                ) : (
                  <CloudOff size={14} />
                )}
              </button>
            )}
          </div>

          {/* Global Instant Search Trigger (Ctrl+K) */}
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            title="Recherche globale : sons, projets, packs & paroles (Ctrl+K)"
            className={`w-full flex items-center ${
              sidebarCollapsed ? 'justify-center px-0' : 'justify-between px-3'
            } rounded-xl py-2 text-xs font-medium text-slate-500 dark:text-zinc-400 bg-slate-100/80 dark:bg-zinc-900/70 hover:bg-slate-200/70 dark:hover:bg-zinc-800/80 border border-slate-200/60 dark:border-zinc-800/70 transition cursor-pointer`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <Search size={14} className="shrink-0" />
              {!sidebarCollapsed && <span className="truncate">Rechercher…</span>}
            </span>
            {!sidebarCollapsed && (
              <kbd className="font-mono text-[9.5px] px-1.5 py-0.5 rounded bg-white dark:bg-zinc-800 border border-slate-200/80 dark:border-zinc-700 text-slate-400">
                ⌘K
              </kbd>
            )}
          </button>

          {/* Desktop Quick Navigation */}
          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activePage === item.id;
              const badge = getBadgeCount(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onPageChange(item.id)}
                  title={sidebarCollapsed ? item.label : undefined}
                  className={`relative w-full flex items-center ${
                    sidebarCollapsed ? 'justify-center px-0' : 'justify-between px-3'
                  } rounded-xl py-2.5 text-sm font-medium transition-colors duration-100 cursor-pointer ${
                    active
                      ? 'text-white'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200 hover:bg-[#8C271E]/6 dark:hover:bg-[#8C271E]/12'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="desktopNavPill"
                      transition={{ type: 'spring', stiffness: 820, damping: 48, mass: 0.35 }}
                      className="absolute inset-0 rounded-xl bg-[#8C271E] shadow-sm shadow-[#8C271E]/30"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-3 min-w-0">
                    <Icon size={17} strokeWidth={active ? 2.2 : 1.8} />
                    {!sidebarCollapsed && (
                      <motion.span
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ duration: 0.14 }}
                        className="truncate"
                      >
                        {item.label}
                      </motion.span>
                    )}
                  </span>
                  {!sidebarCollapsed &&
                    (badge !== null ? (
                      <span
                        className={`relative z-10 font-mono text-[10px] font-semibold rounded-full px-2 py-0.5 tabular-nums ${
                          active
                            ? 'bg-white/20 text-white'
                            : 'bg-[#8C271E]/10 dark:bg-[#8C271E]/20 text-[#8C271E] dark:text-[#E56B5F]'
                        }`}
                      >
                        {badge}
                      </span>
                    ) : (
                      <span
                        className={`relative z-10 font-mono text-[10px] ${
                          active ? 'text-white/70' : 'text-slate-300 dark:text-zinc-600'
                        }`}
                      >
                        {item.shortcut}
                      </span>
                    ))}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Profile, Drive & Settings Controls */}
        <div
          className={`space-y-2.5 pt-4 border-t border-slate-100 dark:border-zinc-800/80 overflow-hidden ${
            sidebarCollapsed ? 'px-2.5' : 'px-4'
          } ${currentTrack ? 'pb-16' : ''}`}
        >
          {/* Compact Desktop Drive & Sync Row */}
          <div
            className={`flex ${
              sidebarCollapsed ? 'flex-col items-center gap-1' : 'items-center gap-1.5'
            }`}
          >
            <button
              type="button"
              onClick={() => onOpenDriveManager?.()}
              title="Gérer les dossiers Google Drive connectés"
              className={`${
                sidebarCollapsed ? 'h-8 w-8 justify-center' : 'flex-1 px-2.5 py-1.5'
              } inline-flex items-center gap-1.5 rounded-lg text-[11px] font-medium transition cursor-pointer ${
                driveSources.length === 0
                  ? 'bg-[#8C271E] text-white hover:bg-[#A32E24]'
                  : 'border border-slate-200/80 dark:border-zinc-800 text-slate-600 dark:text-zinc-300 hover:border-[#8C271E]/50'
              }`}
            >
              <HardDrive
                size={12}
                className={driveSources.length > 0 ? 'text-[#8C271E] dark:text-[#E56B5F] shrink-0' : 'shrink-0'}
              />
              {!sidebarCollapsed && (
                <span className="truncate">
                  {driveSources.length === 0 ? 'Drive' : `Drives (${driveSources.length})`}
                </span>
              )}
            </button>
            <button
              type="button"
              disabled={drawerSyncing || autoSyncingDrive}
              onClick={() => void handleDrawerSync()}
              title="Synchroniser Google Drive"
              aria-label="Synchroniser Google Drive"
              className="h-8 w-8 rounded-lg border border-slate-200/80 dark:border-zinc-800 text-[#8C271E] dark:text-[#E56B5F] hover:border-[#8C271E]/50 inline-flex items-center justify-center shrink-0 disabled:opacity-50 transition cursor-pointer"
            >
              <RefreshCw
                size={12}
                className={drawerSyncing || autoSyncingDrive ? 'animate-spin' : ''}
              />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onPageChange('profile')}
            title="Mon Profil Artiste"
            className={`w-full flex items-center ${
              sidebarCollapsed ? 'justify-center' : 'gap-2.5'
            } rounded-xl p-1.5 transition cursor-pointer text-left ${
              activePage === 'profile'
                ? 'bg-[#8C271E]/12 dark:bg-[#8C271E]/22'
                : 'hover:bg-slate-100/80 dark:hover:bg-zinc-800/60'
            }`}
          >
            {avatarSrc ? (
              <img
                src={avatarSrc}
                alt="Profil"
                className="h-8 w-8 rounded-full object-cover shrink-0 border border-slate-200 dark:border-zinc-700"
              />
            ) : (
              <div
                className={`h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                  state.preferences.avatarColor === 'indigo'
                    ? 'bg-zinc-700 text-white'
                    : state.preferences.avatarColor === 'emerald'
                    ? 'bg-emerald-600 text-white'
                    : state.preferences.avatarColor === 'amber'
                    ? 'bg-amber-500 text-white'
                    : 'bg-[#8C271E] text-white'
                }`}
              >
                {initials}
              </div>
            )}
            {!sidebarCollapsed && (
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold truncate text-slate-900 dark:text-zinc-100">
                  {displayName}
                </p>
                <p className="text-[10px] text-slate-400 truncate">Voir mon profil</p>
              </div>
            )}
          </button>

          <div
            className={`flex ${
              sidebarCollapsed ? 'flex-col items-center gap-1' : 'items-center justify-between gap-1'
            }`}
          >
            <button
              type="button"
              onClick={toggleTheme}
              title={state.preferences.theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}
              className={`${
                sidebarCollapsed ? 'h-9 w-9' : 'flex-1 py-2'
              } flex items-center justify-center gap-1.5 rounded-xl text-xs font-medium text-slate-500 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800/70 transition cursor-pointer`}
            >
              {state.preferences.theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
              {!sidebarCollapsed && (state.preferences.theme === 'dark' ? 'Clair' : 'Sombre')}
            </button>
            <button
              type="button"
              onClick={() => onPageChange('docs')}
              title="Guide & Documentation"
              aria-label="Guide & Documentation"
              className={`inline-flex items-center justify-center gap-1 rounded-xl ${
                sidebarCollapsed ? 'h-9 w-9' : 'px-2.5 py-2'
              } text-xs font-medium transition cursor-pointer ${
                activePage === 'docs'
                  ? 'bg-[#8C271E] text-white'
                  : 'text-slate-500 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800/70'
              }`}
            >
              <BookOpen size={14} />
              {!sidebarCollapsed && <span>Guide</span>}
            </button>
            <button
              type="button"
              onClick={() => onPageChange('settings')}
              title="Paramètres"
              aria-label="Paramètres"
              className={`rounded-xl ${
                sidebarCollapsed ? 'h-9 w-9 flex items-center justify-center' : 'p-2'
              } transition cursor-pointer ${
                activePage === 'settings'
                  ? 'bg-[#8C271E] text-white'
                  : 'text-slate-500 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800/70'
              }`}
            >
              <Settings size={15} />
            </button>
          </div>
        </div>
      </motion.aside>

      {/* Mobile Spotify-Style Top Bar: ONLY visible on Accueil root (other pages show only the fixed top-left Back button!) */}
      {!hideMobileHeader && (
      <header className="md:hidden fixed top-0 inset-x-0 z-20 pt-[calc(env(safe-area-inset-top)+8px)] bg-white/95 dark:bg-[#0e0b0b]/95 backdrop-blur-xl border-b border-slate-200/70 dark:border-white/[0.06]">
        <div className="h-12 px-3.5 flex items-center gap-2.5">
          {/* PFP opens Left Slide-Out Sidebar Drawer */}
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            aria-label="Ouvrir le menu"
            title="Menu, Profil & Paramètres"
            className="rounded-full shrink-0 active:scale-95 transition cursor-pointer"
          >
            {avatarSrc ? (
              <img
                src={avatarSrc}
                alt="Menu"
                className="h-8 w-8 rounded-full object-cover border border-slate-200 dark:border-zinc-700"
              />
            ) : (
              <span className="h-8 w-8 rounded-full bg-[#8C271E] text-white text-[11px] font-bold flex items-center justify-center">
                {initials}
              </span>
            )}
          </button>

          {/* Filter Pills */}
          <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {HOME_FILTER_PILLS.map((pill) => {
              const active = homeFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => onHomeFilterChange(pill.id)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold shrink-0 transition cursor-pointer ${
                    active
                      ? 'bg-[#8C271E] text-white shadow-xs shadow-[#8C271E]/25'
                      : 'bg-slate-100 dark:bg-white/[0.07] text-slate-700 dark:text-zinc-200'
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          {/* Global Instant Search */}
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Rechercher"
            title="Rechercher un son, projet ou texte"
            className="h-8 w-8 rounded-full bg-slate-100 dark:bg-white/[0.07] text-slate-600 dark:text-zinc-300 flex items-center justify-center shrink-0 active:scale-95 transition cursor-pointer"
          >
            <Search size={15} />
          </button>
        </div>
      </header>
      )}

      {/* Mobile Spotify-Style Slide-Out Left Sidebar Drawer (triggered by tapping PFP) */}
      <AnimatePresence>
        {mobileDrawerOpen && (
          <motion.div
            key="mobile-pfp-drawer-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setMobileDrawerOpen(false)}
            className="md:hidden fixed inset-0 z-[60] bg-black/55 backdrop-blur-xs flex"
          >
            <motion.aside
              key="mobile-pfp-drawer"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 420, damping: 38, mass: 0.8 }}
              onClick={(e) => e.stopPropagation()}
              className="w-[280px] max-w-[82vw] h-full bg-white dark:bg-[#130e0e] border-r border-slate-200/80 dark:border-white/10 shadow-2xl flex flex-col justify-between pt-[calc(env(safe-area-inset-top)+16px)] pb-[calc(env(safe-area-inset-bottom)+18px)] px-4"
            >
              <div className="space-y-5 overflow-y-auto">
                {/* Profile Header */}
                <div className="flex items-start justify-between gap-2 pb-4 border-b border-slate-100 dark:border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => navigateFromDrawer('profile')}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group"
                  >
                    {avatarSrc ? (
                      <img
                        src={avatarSrc}
                        alt={displayName}
                        className="h-12 w-12 rounded-full object-cover border border-slate-200 dark:border-zinc-700 shrink-0"
                      />
                    ) : (
                      <div className="h-12 w-12 rounded-full bg-[#8C271E] text-white text-sm font-bold flex items-center justify-center shrink-0">
                        {initials}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-zinc-50 truncate">
                        {displayName}
                      </p>
                      <p className="text-[11px] text-[#8C271E] dark:text-[#E56B5F] font-medium">
                        Voir le profil
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileDrawerOpen(false)}
                    aria-label="Fermer le menu"
                    className="h-8 w-8 rounded-full bg-slate-100 dark:bg-white/[0.07] text-slate-500 dark:text-zinc-400 flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <X size={15} />
                  </button>
                </div>

                {/* Compact Studio Stats */}
                <div className="grid grid-cols-3 gap-1.5 text-center">
                  <button
                    type="button"
                    onClick={() => navigateFromDrawer('projects')}
                    className="rounded-xl bg-slate-50 dark:bg-white/[0.04] py-2 px-1 cursor-pointer"
                  >
                    <p className="font-mono text-sm font-bold text-slate-900 dark:text-zinc-100">
                      {projectsCount}
                    </p>
                    <p className="text-[10px] text-slate-400">Projets</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateFromDrawer('library')}
                    className="rounded-xl bg-slate-50 dark:bg-white/[0.04] py-2 px-1 cursor-pointer"
                  >
                    <p className="font-mono text-sm font-bold text-slate-900 dark:text-zinc-100">
                      {songGroupsCount}
                    </p>
                    <p className="text-[10px] text-slate-400">Sons</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateFromDrawer('lyrics')}
                    className="rounded-xl bg-slate-50 dark:bg-white/[0.04] py-2 px-1 cursor-pointer"
                  >
                    <p className="font-mono text-sm font-bold text-slate-900 dark:text-zinc-100">
                      {lyricsCount}
                    </p>
                    <p className="text-[10px] text-slate-400">Textes</p>
                  </button>
                </div>

                {/* Navigation Links */}
                <nav className="space-y-1">
                  {NAV_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const active = activePage === item.id;
                    const badge = getBadgeCount(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigateFromDrawer(item.id)}
                        className={`w-full flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition cursor-pointer ${
                          active
                            ? 'bg-[#8C271E] text-white shadow-xs shadow-[#8C271E]/25'
                            : 'text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <Icon size={17} />
                          <span>{item.label}</span>
                        </span>
                        {badge !== null && (
                          <span
                            className={`font-mono text-[10px] font-semibold rounded-full px-2 py-0.5 ${
                              active ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-white/[0.08] text-slate-500 dark:text-zinc-400'
                            }`}
                          >
                            {badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </nav>

                {/* Google Drive & Sync Controls */}
                <div className="pt-3 border-t border-slate-100 dark:border-white/[0.08] space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileDrawerOpen(false);
                      onOpenDriveManager?.();
                    }}
                    className="w-full flex items-center justify-between rounded-xl px-3 py-2.5 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition cursor-pointer"
                  >
                    <span className="flex items-center gap-3">
                      <HardDrive size={15} className="text-[#8C271E] dark:text-[#E56B5F]" />
                      <span>
                        {driveSources.length === 0
                          ? 'Connecter un Google Drive'
                          : `Drives connectés (${driveSources.length})`}
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={drawerSyncing || autoSyncingDrive}
                    onClick={() => void handleDrawerSync()}
                    className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] disabled:opacity-50 transition cursor-pointer"
                  >
                    <RefreshCw
                      size={15}
                      className={
                        drawerSyncing || autoSyncingDrive
                          ? 'animate-spin text-[#8C271E] dark:text-[#E56B5F]'
                          : 'text-[#8C271E] dark:text-[#E56B5F]'
                      }
                    />
                    <span>
                      {drawerSyncing || autoSyncingDrive
                        ? 'Synchronisation…'
                        : 'Synchroniser Google Drive'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Bottom Drawer Actions: Profile, Guide, Theme, Settings */}
              <div className="pt-3 border-t border-slate-100 dark:border-white/[0.08] space-y-1">
                <button
                  type="button"
                  onClick={() => navigateFromDrawer('profile')}
                  className={`w-full flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium transition cursor-pointer ${
                    activePage === 'profile'
                      ? 'bg-[#8C271E]/15 text-[#8C271E] dark:text-[#F08B82]'
                      : 'text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <User size={15} />
                  <span>Mon Profil</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigateFromDrawer('docs')}
                  className={`w-full flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium transition cursor-pointer ${
                    activePage === 'docs'
                      ? 'bg-[#8C271E]/15 text-[#8C271E] dark:text-[#F08B82]'
                      : 'text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <BookOpen size={15} />
                  <span>Guide & Documentation</span>
                </button>
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="w-full flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition cursor-pointer"
                >
                  {state.preferences.theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
                  <span>
                    {state.preferences.theme === 'dark' ? 'Mode clair' : 'Mode sombre'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => navigateFromDrawer('settings')}
                  className={`w-full flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium transition cursor-pointer ${
                    activePage === 'settings'
                      ? 'bg-[#8C271E]/15 text-[#8C271E] dark:text-[#F08B82]'
                      : 'text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <Settings size={15} />
                  <span>Paramètres</span>
                </button>
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Full-Width Standalone Music Main Workspace */}
      <main
        className={`flex-1 min-w-0 px-3.5 sm:px-7 lg:px-10 ${
          hideMobileHeader
            ? 'pt-[calc(3.5rem+env(safe-area-inset-top))] md:pt-14'
            : 'pt-[calc(4.15rem+env(safe-area-inset-top))] md:pt-6'
        } max-w-7xl w-full mx-auto ${
          currentTrack ? 'pb-24 md:pb-24' : 'pb-10 md:pb-10'
        }`}
      >
        {children}
      </main>

      {/* Persistent Global Mini Audio Player (sits cleanly at the bottom on mobile without bottom nav!) */}
      <MiniAudioPlayer />

      {/* Global Search Modal (Ctrl+K) */}
      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />

      {/* Floating Undo Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            className="fixed bottom-20 md:bottom-6 right-4 md:right-6 z-50 flex items-center gap-3 rounded-2xl bg-[#8C271E] text-white px-4 py-2.5 text-xs font-medium shadow-xl shadow-[#8C271E]/30 border border-white/15"
          >
            <span>{toast.text}</span>
            {toast.undo && (
              <button
                type="button"
                onClick={() => {
                  toast.undo?.();
                  dismissToast();
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-white/15 dark:bg-black/10 px-2 py-1 text-[11px] font-semibold cursor-pointer"
              >
                <Undo2 size={11} /> Annuler
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
