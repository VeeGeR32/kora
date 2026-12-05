import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudOff,
  Disc3,
  FileText,
  FolderOpen,
  HardDrive,
  Home,
  Layers,
  Moon,
  Music2,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Sun,
  Tv,
  Undo2,
  User,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAudioPlayer } from '../context/AudioPlayerContext';
import { groupMusicTracks } from '../lib/musicVersioning';
import { triggerHapticTick } from '../lib/haptics';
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
  hasFixedBackButton?: boolean;
  openDrawerNonce?: number;
  onOpenDriveManager?: () => void;
  onCreateProject?: () => void;
  onCreateLyricsDoc?: () => void;
  onCreateReference?: () => void;
  onCreateDraft?: () => void;
  onEnterTvMode?: () => void;
  children: React.ReactNode;
}

const PRIMARY_NAV: {
  id: AppPage;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
}[] = [
  { id: 'dashboard', label: 'Accueil', mobileLabel: 'Accueil', icon: Home },
  { id: 'library', label: 'Sons', mobileLabel: 'Sons', icon: Music2 },
  { id: 'projects', label: 'Projets', mobileLabel: 'Projets', icon: FolderOpen },
  { id: 'lyrics', label: 'Textes', mobileLabel: 'Textes', icon: FileText },
  { id: 'inspis', label: 'Inspis', mobileLabel: 'Inspis', icon: Sparkles },
];

const MOBILE_PAGE_TITLES: Partial<Record<AppPage, string>> = {
  dashboard: 'Rodwav',
  library: 'Sons',
  projects: 'Projets',
  lyrics: 'Textes',
  inspis: 'Inspis',
};

export function Layout({
  activePage,
  onPageChange,
  hideMobileHeader = false,
  hasFixedBackButton = false,
  openDrawerNonce = 0,
  onOpenDriveManager,
  onCreateProject,
  onCreateLyricsDoc,
  onCreateReference,
  onCreateDraft,
  onEnterTvMode,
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
  const { currentTrack, expanded: playerExpanded } = useAudioPlayer();

  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('kora_sidebar_collapsed') === '1';
  });
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [createSheetOpen, setCreateSheetOpen] = useState(false);
  const [drawerSyncing, setDrawerSyncing] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const edgeSwipeRef = useRef<{
    startX: number;
    startY: number;
    startAt: number;
    mode: 'open' | 'close';
    horizontalLocked: boolean;
    aborted: boolean;
    triggered: boolean;
  } | null>(null);

  useEffect(() => {
    if (openDrawerNonce > 0) setMobileDrawerOpen(true);
  }, [openDrawerNonce]);

  // Mobile left-edge swipe right -> open drawer; swipe left -> close
  useEffect(() => {
    const onTouchStart = (e: TouchEvent) => {
      if (window.innerWidth >= 768) return;
      if (e.touches.length !== 1) return;
      if (playerExpanded || createSheetOpen || searchOpen) return;

      const touch = e.touches[0];
      const target = e.target as HTMLElement | null;

      if (!mobileDrawerOpen) {
        if (touch.clientX > 36) return;
        if (target) {
          const tag = target.tagName;
          if (
            tag === 'INPUT' ||
            tag === 'TEXTAREA' ||
            tag === 'SELECT' ||
            target.isContentEditable ||
            target.closest('[style*="touch-action: none"]') ||
            target.closest('[data-no-edge-swipe="true"]')
          ) {
            return;
          }
        }
        edgeSwipeRef.current = {
          startX: touch.clientX,
          startY: touch.clientY,
          startAt: Date.now(),
          mode: 'open',
          horizontalLocked: false,
          aborted: false,
          triggered: false,
        };
      } else {
        edgeSwipeRef.current = {
          startX: touch.clientX,
          startY: touch.clientY,
          startAt: Date.now(),
          mode: 'close',
          horizontalLocked: false,
          aborted: false,
          triggered: false,
        };
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      const st = edgeSwipeRef.current;
      if (!st || st.aborted || st.triggered || e.touches.length !== 1) return;

      const touch = e.touches[0];
      const dx = touch.clientX - st.startX;
      const dy = touch.clientY - st.startY;

      if (!st.horizontalLocked) {
        if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx)) {
          st.aborted = true;
          return;
        }
        if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.25) {
          st.horizontalLocked = true;
        } else {
          return;
        }
      }

      if (st.mode === 'open' && dx >= 48) {
        st.triggered = true;
        setMobileDrawerOpen(true);
        triggerHapticTick(8);
      } else if (st.mode === 'close' && dx <= -48) {
        st.triggered = true;
        setMobileDrawerOpen(false);
        triggerHapticTick(8);
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      const st = edgeSwipeRef.current;
      edgeSwipeRef.current = null;
      if (!st || st.aborted || st.triggered) return;
      const touch = e.changedTouches[0];
      if (!touch) return;

      const dx = touch.clientX - st.startX;
      const dy = touch.clientY - st.startY;
      const dt = Date.now() - st.startAt;

      if (dt < 280 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        if (st.mode === 'open' && dx >= 28) {
          setMobileDrawerOpen(true);
          triggerHapticTick(8);
        } else if (st.mode === 'close' && dx <= -28) {
          setMobileDrawerOpen(false);
          triggerHapticTick(8);
        }
      }
    };

    const onTouchCancel = () => {
      edgeSwipeRef.current = null;
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchCancel, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchCancel);
    };
  }, [mobileDrawerOpen, playerExpanded, createSheetOpen, searchOpen]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('kora_sidebar_collapsed', sidebarCollapsed ? '1' : '0');
    }
    document.documentElement.dataset.sidebarCollapsed = sidebarCollapsed ? 'true' : 'false';
    return () => {
      delete document.documentElement.dataset.sidebarCollapsed;
    };
  }, [sidebarCollapsed]);

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileDrawerOpen]);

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

  const pageTitle = MOBILE_PAGE_TITLES[activePage] || 'Rodwav';

  return (
    <div className="min-h-[100dvh] flex flex-col md:flex-row bg-[var(--bg)] text-[var(--text)] transition-colors duration-200">
      {/* Desktop Minimalist Side Rail */}
      <motion.aside
        initial={false}
        animate={{ width: sidebarCollapsed ? 70 : 232 }}
        transition={{ type: 'spring', stiffness: 360, damping: 36, mass: 0.85 }}
        className="hidden md:flex md:flex-col shrink-0 relative bg-[var(--surface)]/85 dark:bg-[#0f0e0e]/92 backdrop-blur-xl sticky top-0 h-screen justify-between border-r border-[var(--border)] z-30 py-4"
      >
        <button
          type="button"
          onClick={() => setSidebarCollapsed((v) => !v)}
          title={sidebarCollapsed ? 'Agrandir (Ctrl+B)' : 'Réduire (Ctrl+B)'}
          aria-label={sidebarCollapsed ? 'Agrandir la barre latérale' : 'Réduire la barre latérale'}
          className="absolute -right-3 top-6 z-40 h-6 w-6 rounded-full border border-[var(--border-strong)] bg-[var(--surface)] text-slate-400 hover:text-slate-900 dark:hover:text-white shadow-xs flex items-center justify-center transition cursor-pointer"
        >
          {sidebarCollapsed ? <ChevronRight size={12} /> : <ChevronLeft size={12} />}
        </button>

        <div className={`space-y-4 overflow-hidden ${sidebarCollapsed ? 'px-2.5' : 'px-3.5'}`}>
          {/* Brand Row */}
          <div className={`flex items-center ${sidebarCollapsed ? 'justify-center' : 'justify-between px-1.5'}`}>
            <button
              type="button"
              onClick={() => onPageChange('dashboard')}
              className="flex items-center gap-2.5 cursor-pointer min-w-0"
              title="Rodwav Studio"
            >
              <KoraLogo size={28} />
              <AnimatePresence initial={false}>
                {!sidebarCollapsed && (
                  <motion.span
                    key="brand-text"
                    initial={{ opacity: 0, x: -4 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -4 }}
                    transition={{ duration: 0.14 }}
                    className="text-[15px] font-bold tracking-tight text-slate-950 dark:text-zinc-50 truncate"
                  >
                    Rodwav
                  </motion.span>
                )}
              </AnimatePresence>
            </button>

            {!sidebarCollapsed && (
              <button
                type="button"
                onClick={() => onPageChange('settings')}
                title={cloudUser ? `Synchronisé (${cloudUser.email})` : 'Compte'}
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

          {/* Search Bar Trigger */}
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            title="Rechercher (Ctrl+K)"
            className={`w-full flex items-center ${
              sidebarCollapsed ? 'justify-center h-9 px-0' : 'justify-between px-3 py-2'
            } rounded-xl bg-black/[0.035] dark:bg-white/[0.05] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] text-slate-500 dark:text-zinc-400 text-xs font-medium transition cursor-pointer`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Search size={14} className="shrink-0" />
              {!sidebarCollapsed && <span className="truncate">Rechercher…</span>}
            </span>
            {!sidebarCollapsed && (
              <kbd className="font-mono text-[9.5px] px-1.5 py-0.5 rounded bg-white/80 dark:bg-white/[0.06] text-slate-400 dark:text-zinc-500">
                ⌘K
              </kbd>
            )}
          </button>

          {/* Primary 5 Studio Spaces — 1 click to everything */}
          <nav className="space-y-0.5" aria-label="Navigation principale">
            {PRIMARY_NAV.map((item) => {
              const Icon = item.icon;
              const active = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onPageChange(item.id)}
                  title={sidebarCollapsed ? item.label : undefined}
                  className={`w-full flex items-center ${
                    sidebarCollapsed ? 'justify-center px-0' : 'gap-3 px-3'
                  } rounded-xl py-2.5 text-[13.5px] font-medium transition cursor-pointer ${
                    active
                      ? 'bg-[#8C271E] text-white shadow-xs'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-950 dark:hover:text-zinc-100 hover:bg-black/[0.035] dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <Icon size={16} strokeWidth={active ? 2.2 : 1.8} />
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </nav>

          {/* Subtle Create Action */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setCreateSheetOpen(true)}
              title="Créer un projet, texte, référence ou brouillon"
              className={`w-full flex items-center ${
                sidebarCollapsed ? 'justify-center px-0 h-9' : 'gap-2.5 px-3 py-2'
              } rounded-xl border border-dashed border-[var(--border-strong)] text-xs font-semibold text-slate-600 dark:text-zinc-300 hover:border-[#8C271E]/60 hover:text-[#8C271E] dark:hover:text-[#F08B82] transition cursor-pointer`}
            >
              <Plus size={15} strokeWidth={2.2} />
              {!sidebarCollapsed && <span>Nouveau</span>}
            </button>
          </div>
        </div>

        {/* Bottom Profile, Drive & Utilities */}
        <div
          className={`space-y-2 pt-3 border-t border-[var(--border)] overflow-hidden ${
            sidebarCollapsed ? 'px-2.5' : 'px-3.5'
          } ${currentTrack ? 'pb-16' : ''}`}
        >
          {/* Compact Drive Row */}
          <div
            className={`flex ${
              sidebarCollapsed ? 'flex-col items-center gap-1' : 'items-center gap-1.5'
            }`}
          >
            <button
              type="button"
              onClick={() => onOpenDriveManager?.()}
              title="Gérer Google Drive"
              className={`${
                sidebarCollapsed ? 'h-8 w-8 justify-center' : 'flex-1 px-2.5 py-1.5'
              } inline-flex items-center gap-1.5 rounded-lg text-[11px] font-medium transition cursor-pointer ${
                driveSources.length === 0
                  ? 'bg-[#8C271E] text-white hover:bg-[#A32E24]'
                  : 'border border-[var(--border)] text-slate-600 dark:text-zinc-300 hover:border-[var(--border-strong)]'
              }`}
            >
              <HardDrive
                size={12}
                className={driveSources.length > 0 ? 'text-[#8C271E] dark:text-[#E56B5F] shrink-0' : 'shrink-0'}
              />
              {!sidebarCollapsed && (
                <span className="truncate">
                  {driveSources.length === 0 ? 'Connecter Drive' : `Drive (${driveSources.length})`}
                </span>
              )}
            </button>
            <button
              type="button"
              disabled={drawerSyncing || autoSyncingDrive}
              onClick={() => void handleDrawerSync()}
              title="Synchroniser Google Drive"
              aria-label="Synchroniser Google Drive"
              className="h-8 w-8 rounded-lg border border-[var(--border)] text-slate-500 dark:text-zinc-400 hover:text-[#8C271E] dark:hover:text-[#F08B82] inline-flex items-center justify-center shrink-0 disabled:opacity-50 transition cursor-pointer"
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
            title="Mon Profil"
            className={`w-full flex items-center ${
              sidebarCollapsed ? 'justify-center' : 'gap-2.5'
            } rounded-xl p-1.5 transition cursor-pointer text-left ${
              activePage === 'profile'
                ? 'bg-black/[0.05] dark:bg-white/[0.08]'
                : 'hover:bg-black/[0.035] dark:hover:bg-white/[0.05]'
            }`}
          >
            {avatarSrc ? (
              <img
                src={avatarSrc}
                alt="Profil"
                className="h-7 w-7 rounded-full object-cover shrink-0 border border-[var(--border)]"
              />
            ) : (
              <div className="h-7 w-7 rounded-full bg-[#8C271E] text-white flex items-center justify-center text-[11px] font-bold shrink-0">
                {initials}
              </div>
            )}
            {!sidebarCollapsed && (
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold truncate text-slate-900 dark:text-zinc-100">
                  {displayName}
                </p>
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
              title={state.preferences.theme === 'dark' ? 'Mode clair' : 'Mode sombre'}
              className={`${
                sidebarCollapsed ? 'h-8 w-8' : 'h-8 flex-1'
              } flex items-center justify-center gap-1.5 rounded-lg text-[11px] font-medium text-slate-500 dark:text-zinc-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition cursor-pointer`}
            >
              {state.preferences.theme === 'dark' ? <Sun size={13} /> : <Moon size={13} />}
              {!sidebarCollapsed && <span>{state.preferences.theme === 'dark' ? 'Clair' : 'Sombre'}</span>}
            </button>
            {onEnterTvMode && (
              <button
                type="button"
                onClick={onEnterTvMode}
                title="Mode TV"
                aria-label="Mode TV"
                className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition cursor-pointer"
              >
                <Tv size={13} />
              </button>
            )}
            <button
              type="button"
              onClick={() => onPageChange('docs')}
              title="Guide"
              aria-label="Guide"
              className={`h-8 w-8 rounded-lg flex items-center justify-center transition cursor-pointer ${
                activePage === 'docs'
                  ? 'bg-[#8C271E] text-white'
                  : 'text-slate-500 dark:text-zinc-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
              }`}
            >
              <BookOpen size={13} />
            </button>
            <button
              type="button"
              onClick={() => onPageChange('settings')}
              title="Paramètres"
              aria-label="Paramètres"
              className={`h-8 w-8 rounded-lg flex items-center justify-center transition cursor-pointer ${
                activePage === 'settings'
                  ? 'bg-[#8C271E] text-white'
                  : 'text-slate-500 dark:text-zinc-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
              }`}
            >
              <Settings size={14} />
            </button>
          </div>
        </div>
      </motion.aside>

      {/* Mobile Clean Top Bar (visible on the 5 root tabs) */}
      {!hideMobileHeader && (
        <header className="md:hidden fixed top-0 inset-x-0 z-20 pt-[calc(env(safe-area-inset-top)+4px)] bg-[var(--bg)]/88 backdrop-blur-xl border-b border-[var(--border)]">
          <div className="h-12 px-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                aria-label="Ouvrir le menu"
                className="relative rounded-full shrink-0 active:scale-95 transition cursor-pointer"
              >
                {avatarSrc ? (
                  <img
                    src={avatarSrc}
                    alt="Menu"
                    className="h-8 w-8 rounded-full object-cover ring-1 ring-black/10 dark:ring-white/15"
                  />
                ) : (
                  <span className="h-8 w-8 rounded-full bg-[#8C271E] text-white text-[11px] font-bold flex items-center justify-center">
                    {initials}
                  </span>
                )}
                {cloudUser && (
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[var(--bg)] ${
                      cloudSyncing ? 'bg-[#E04F42] animate-pulse' : 'bg-emerald-500'
                    }`}
                  />
                )}
              </button>

              <span className="text-[16px] font-bold tracking-tight text-slate-950 dark:text-zinc-50 truncate">
                {pageTitle}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onPageChange('search')}
                aria-label="Rechercher"
                className="h-8 w-8 rounded-full bg-black/[0.045] dark:bg-white/[0.07] text-slate-700 dark:text-zinc-200 flex items-center justify-center active:scale-95 transition cursor-pointer"
              >
                <Search size={15} />
              </button>
              <button
                type="button"
                onClick={() => setCreateSheetOpen(true)}
                aria-label="Créer"
                className="h-8 w-8 rounded-full bg-[#8C271E] text-white flex items-center justify-center active:scale-95 transition cursor-pointer"
              >
                <Plus size={16} strokeWidth={2.4} />
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Mobile Slide-Out Account & Utilities Drawer */}
      <AnimatePresence>
        {mobileDrawerOpen && (
          <motion.div
            key="mobile-pfp-drawer-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setMobileDrawerOpen(false)}
            className="md:hidden fixed inset-0 z-[60] bg-black/50 backdrop-blur-xs flex"
          >
            <motion.aside
              key="mobile-pfp-drawer"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 420, damping: 38, mass: 0.8 }}
              onClick={(e) => e.stopPropagation()}
              className="w-[276px] max-w-[82vw] h-full bg-[var(--surface)] border-r border-[var(--border)] shadow-2xl flex flex-col justify-between pt-[calc(env(safe-area-inset-top)+16px)] pb-[calc(env(safe-area-inset-bottom)+18px)] px-4"
            >
              <div className="space-y-5 overflow-y-auto">
                <div className="flex items-start justify-between gap-2 pb-4 border-b border-[var(--border)]">
                  <button
                    type="button"
                    onClick={() => navigateFromDrawer('profile')}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    {avatarSrc ? (
                      <img
                        src={avatarSrc}
                        alt={displayName}
                        className="h-11 w-11 rounded-full object-cover border border-[var(--border)] shrink-0"
                      />
                    ) : (
                      <div className="h-11 w-11 rounded-full bg-[#8C271E] text-white text-sm font-bold flex items-center justify-center shrink-0">
                        {initials}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-zinc-50 truncate">
                        {displayName}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                        Voir le profil
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileDrawerOpen(false)}
                    aria-label="Fermer le menu"
                    className="h-8 w-8 rounded-full bg-black/[0.05] dark:bg-white/[0.07] text-slate-500 dark:text-zinc-400 flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <X size={15} />
                  </button>
                </div>

                {/* Compact Studio Overview */}
                <div className="grid grid-cols-3 gap-1.5 text-center">
                  <div className="rounded-xl bg-[var(--surface-muted)] py-2 px-1">
                    <p className="font-mono text-sm font-bold text-slate-900 dark:text-zinc-100">
                      {songGroupsCount}
                    </p>
                    <p className="text-[10px] text-slate-500 dark:text-zinc-400">Sons</p>
                  </div>
                  <div className="rounded-xl bg-[var(--surface-muted)] py-2 px-1">
                    <p className="font-mono text-sm font-bold text-slate-900 dark:text-zinc-100">
                      {projectsCount}
                    </p>
                    <p className="text-[10px] text-slate-500 dark:text-zinc-400">Projets</p>
                  </div>
                  <div className="rounded-xl bg-[var(--surface-muted)] py-2 px-1">
                    <p className="font-mono text-sm font-bold text-slate-900 dark:text-zinc-100">
                      {lyricsCount}
                    </p>
                    <p className="text-[10px] text-slate-500 dark:text-zinc-400">Textes</p>
                  </div>
                </div>

                {/* Google Drive Controls */}
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileDrawerOpen(false);
                      onOpenDriveManager?.();
                    }}
                    className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition cursor-pointer"
                  >
                    <HardDrive size={15} className="text-[#8C271E] dark:text-[#E56B5F]" />
                    <span>
                      {driveSources.length === 0
                        ? 'Connecter Google Drive'
                        : `Drives connectés (${driveSources.length})`}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={drawerSyncing || autoSyncingDrive}
                    onClick={() => void handleDrawerSync()}
                    className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] disabled:opacity-50 transition cursor-pointer"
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

              {/* Bottom Drawer Actions */}
              <div className="pt-3 border-t border-[var(--border)] space-y-1">
                <button
                  type="button"
                  onClick={() => navigateFromDrawer('profile')}
                  className="w-full flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium text-slate-600 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition cursor-pointer"
                >
                  <User size={15} />
                  <span>Mon Profil</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigateFromDrawer('docs')}
                  className="w-full flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium text-slate-600 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition cursor-pointer"
                >
                  <BookOpen size={15} />
                  <span>Guide</span>
                </button>
                {onEnterTvMode && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileDrawerOpen(false);
                      onEnterTvMode();
                    }}
                    className="w-full flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium text-slate-600 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition cursor-pointer"
                  >
                    <Tv size={15} />
                    <span>Mode TV</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="w-full flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium text-slate-600 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition cursor-pointer"
                >
                  {state.preferences.theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
                  <span>{state.preferences.theme === 'dark' ? 'Mode clair' : 'Mode sombre'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigateFromDrawer('settings')}
                  className="w-full flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium text-slate-600 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition cursor-pointer"
                >
                  <Settings size={15} />
                  <span>Paramètres</span>
                </button>
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content Container */}
      <main
        className={`flex-1 min-w-0 px-4 sm:px-7 lg:px-10 ${
          hasFixedBackButton
            ? 'pt-[calc(3.5rem+env(safe-area-inset-top))] md:pt-14'
            : hideMobileHeader
            ? 'pt-[calc(0.9rem+env(safe-area-inset-top))] md:pt-7'
            : 'pt-[calc(3.9rem+env(safe-area-inset-top))] md:pt-7'
        } max-w-6xl w-full mx-auto ${
          currentTrack ? 'pb-36 md:pb-24' : 'pb-22 md:pb-12'
        }`}
      >
        {children}
      </main>

      {/* Persistent Global Docked Audio Player */}
      <MiniAudioPlayer />

      {/* Mobile 5-Tab Direct Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-[56] bg-[var(--surface)]/95 backdrop-blur-xl border-t border-[var(--border)] pb-[env(safe-area-inset-bottom)]">
        <div className="h-14 px-1 flex items-center justify-around">
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onPageChange(item.id)}
                className={`flex-1 flex flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-medium transition cursor-pointer ${
                  active
                    ? 'text-[#8C271E] dark:text-[#F08B82] font-semibold'
                    : 'text-slate-400 dark:text-zinc-500'
                }`}
              >
                <Icon size={19} strokeWidth={active ? 2.2 : 1.75} />
                <span>{item.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Minimalist Create Sheet */}
      <AnimatePresence>
        {createSheetOpen && (
          <motion.div
            key="create-sheet-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            onClick={() => setCreateSheetOpen(false)}
            className="fixed inset-0 z-[62] bg-black/50 backdrop-blur-xs flex items-end md:items-center justify-center p-3 md:p-4"
          >
            <motion.div
              key="create-sheet-panel"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 14 }}
              transition={{ type: 'spring', stiffness: 460, damping: 38 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl bg-[var(--surface)] border border-[var(--border)] shadow-2xl p-2 mb-[calc(3.75rem+env(safe-area-inset-bottom))] md:mb-0 space-y-0.5"
            >
              {[
                {
                  icon: Disc3,
                  title: 'Projet ou Playlist',
                  desc: 'Single, EP, Album, Mixtape ou playlist.',
                  action: () => onCreateProject?.(),
                },
                {
                  icon: FileText,
                  title: 'Nouveau texte',
                  desc: 'Couplet, refrain ou idée libre.',
                  action: () => onCreateLyricsDoc?.(),
                },
                {
                  icon: Sparkles,
                  title: 'Nouvelle référence',
                  desc: 'Lien (Insta, TikTok, Spotify…), son ou idée.',
                  action: () => onCreateReference?.(),
                },
                {
                  icon: Layers,
                  title: 'Nouveau brouillon',
                  desc: 'Assembler des références autour d’une piste.',
                  action: () => onCreateDraft?.(),
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.title}
                    type="button"
                    onClick={() => {
                      setCreateSheetOpen(false);
                      item.action();
                    }}
                    className="w-full flex items-center gap-3.5 rounded-xl px-3.5 py-3 text-left hover:bg-black/[0.04] dark:hover:bg-white/[0.05] transition cursor-pointer"
                  >
                    <span className="h-10 w-10 rounded-xl bg-[#8C271E]/10 dark:bg-[#8C271E]/20 text-[#8C271E] dark:text-[#F08B82] flex items-center justify-center shrink-0">
                      <Icon size={18} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-zinc-400">{item.desc}</p>
                    </div>
                  </button>
                );
              })}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Global Search Modal (Ctrl+K) */}
      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />

      {/* Floating Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            className={`fixed ${
              currentTrack
                ? 'bottom-[calc(7.5rem+env(safe-area-inset-bottom))] md:bottom-20'
                : 'bottom-[calc(4.25rem+env(safe-area-inset-bottom))] md:bottom-6'
            } right-4 md:right-6 z-[58] flex items-center gap-3 rounded-xl bg-slate-950 dark:bg-zinc-900 text-white px-4 py-2.5 text-xs font-medium shadow-xl border border-white/10`}
          >
            <span>{toast.text}</span>
            {toast.undo && (
              <button
                type="button"
                onClick={() => {
                  toast.undo?.();
                  dismissToast();
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2 py-1 text-[11px] font-semibold cursor-pointer"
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
