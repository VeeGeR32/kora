import { useCallback, useEffect, useRef, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AudioPlayerProvider, useAudioPlayer } from './context/AudioPlayerContext';
import { AuthGate } from './components/AuthGate';
import { AppBootSkeleton } from './components/ui/Skeleton';
import { Layout, type AppPage, type HomeFilter } from './components/Layout';
import { MusicView, type MusicSubTab } from './components/music/MusicView';
import { PublicSharePage } from './components/music/PublicSharePage';

function sanitizeSavedPage(raw?: string | null): AppPage {
  if (
    raw === 'dashboard' ||
    raw === 'search' ||
    raw === 'library' ||
    raw === 'projects' ||
    raw === 'lyrics' ||
    raw === 'profile'
  ) {
    return raw;
  }
  return 'dashboard';
}

function isOverlayPage(page: AppPage): boolean {
  return page === 'profile' || page === 'settings' || page === 'docs';
}

function KoraMusicApp() {
  const {
    state,
    cloudConfigured,
    cloudUser,
    authReady,
    offlineSessionReady,
    updateLastSession,
  } = useApp();
  const player = useAudioPlayer();

  const [activePage, setActivePageState] = useState<AppPage>(() =>
    sanitizeSavedPage(state.preferences.lastSession?.musicSubTab)
  );
  const [homeFilter, setHomeFilter] = useState<HomeFilter>('all');
  const [driveManagerNonce, setDriveManagerNonce] = useState(0);
  const [createProjectNonce, setCreateProjectNonce] = useState(0);
  const [createLyricsNonce, setCreateLyricsNonce] = useState(0);
  const [openDrawerNonce, setOpenDrawerNonce] = useState(0);
  const [hasActiveSubPage, setHasActiveSubPage] = useState(false);
  const [tabResetRequest, setTabResetRequest] = useState<{
    page: AppPage;
    nonce: number;
  } | null>(null);

  const localRestoredRef = useRef(false);
  const prevMainPageRef = useRef<AppPage>(
    isOverlayPage(sanitizeSavedPage(state.preferences.lastSession?.musicSubTab))
      ? 'dashboard'
      : sanitizeSavedPage(state.preferences.lastSession?.musicSubTab)
  );

  const setActivePage = useCallback(
    (next: AppPage) => {
      setActivePageState((current) => {
        if (next === current) {
          if (isOverlayPage(current)) {
            const backPage = prevMainPageRef.current || 'dashboard';
            if (backPage !== 'settings' && backPage !== 'docs') {
              updateLastSession({ activeTab: 'music', musicSubTab: backPage });
            }
            return backPage;
          }
          setTabResetRequest({ page: next, nonce: Date.now() });
          return current;
        }
        if (!isOverlayPage(current)) {
          prevMainPageRef.current = current;
        }
        if (next !== 'settings' && next !== 'docs') {
          updateLastSession({ activeTab: 'music', musicSubTab: next });
        }
        return next;
      });
    },
    [updateLastSession]
  );

  const handleMusicSubTabChange = useCallback(
    (next: MusicSubTab) => {
      setActivePageState((current) => {
        if (next === current) return current;
        if (!isOverlayPage(current)) {
          prevMainPageRef.current = current;
        }
        updateLastSession({ activeTab: 'music', musicSubTab: next });
        return next;
      });
    },
    [updateLastSession]
  );

  // Restore THIS device's own local last session (tab, scroll, paused track) ONCE on launch — never jump to another device's screen!
  useEffect(() => {
    const ls = state.preferences.lastSession;
    if (!ls) return;
    if (localRestoredRef.current) return;
    localRestoredRef.current = true;

    if (ls.musicSubTab) {
      const safePage = sanitizeSavedPage(ls.musicSubTab);
      setActivePageState(safePage);
      if (!isOverlayPage(safePage)) prevMainPageRef.current = safePage;
    }

    if (ls.audioTrackId && !player.isPlaying && !player.isRemotePlayback) {
      const foundTrack = state.musicTracks.find((t) => t.id === ls.audioTrackId);
      if (foundTrack && player.currentTrack?.id !== foundTrack.id) {
        player.restoreTrack(foundTrack, ls.audioTimeSec || 0, Boolean(ls.audioExpanded));
      }
    }

    if (typeof ls.scrollY === 'number' && ls.scrollY > 20) {
      const targetY = ls.scrollY;
      window.setTimeout(() => {
        window.scrollTo({ top: targetY, behavior: 'auto' });
      }, 120);
    }
  }, [state.preferences.lastSession?.savedAt, state.musicTracks.length]);

  // If user navigates to a Song, Project, Profile or Lyrics from inside the player while on Settings or Docs, switch back to MusicView!
  useEffect(() => {
    if (
      (player.pendingOpenTrackId ||
        player.pendingOpenLyricsDocId ||
        player.pendingOpenProjectId ||
        player.pendingOpenProfileUid) &&
      (activePage === 'settings' || activePage === 'docs')
    ) {
      if (player.pendingOpenLyricsDocId) setActivePageState('lyrics');
      else if (player.pendingOpenProjectId) setActivePageState('projects');
      else if (player.pendingOpenProfileUid) setActivePageState('profile');
      else setActivePageState('library');
    }
  }, [
    player.pendingOpenTrackId,
    player.pendingOpenLyricsDocId,
    player.pendingOpenProjectId,
    player.pendingOpenProfileUid,
    activePage,
  ]);

  // Persist exact scroll position when leaving / closing the app on any device
  useEffect(() => {
    const saveScroll = () => {
      updateLastSession({ scrollY: Math.round(window.scrollY || 0) });
    };
    const onVis = () => {
      if (document.visibilityState === 'hidden') saveScroll();
    };
    window.addEventListener('pagehide', saveScroll);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('pagehide', saveScroll);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [updateLastSession]);

  // Global keyboard shortcuts (1: Accueil, 2: Sons, 3: Projets, 4: Textes)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (isInput || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }

      if (e.key === '1') setActivePage('dashboard');
      else if (e.key === '2') setActivePage('projects');
      else if (e.key === '3') setActivePage('library');
      else if (e.key === '4') setActivePage('lyrics');
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setActivePage]);

  const handleHomeFilterChange = useCallback((next: HomeFilter) => {
    setHomeFilter(next);
    setTabResetRequest({ page: 'dashboard', nonce: Date.now() });
  }, []);

  const handleCreateProject = useCallback(() => {
    setActivePageState((cur) => (cur === 'settings' || cur === 'docs' ? 'dashboard' : cur));
    setCreateProjectNonce((n) => n + 1);
  }, []);

  const handleCreateLyricsDoc = useCallback(() => {
    setActivePageState('lyrics');
    setCreateLyricsNonce((n) => n + 1);
  }, []);

  if (cloudConfigured && !authReady && !offlineSessionReady) {
    return <AppBootSkeleton />;
  }

  if (cloudConfigured && !cloudUser && !offlineSessionReady) {
    return <AuthGate />;
  }

  const hasFixedBackButton =
    hasActiveSubPage || (activePage !== 'dashboard' && activePage !== 'search');

  return (
    <Layout
      activePage={activePage}
      onPageChange={setActivePage}
      homeFilter={homeFilter}
      onHomeFilterChange={handleHomeFilterChange}
      hideMobileHeader={activePage !== 'dashboard' || hasActiveSubPage}
      hasFixedBackButton={hasFixedBackButton}
      openDrawerNonce={openDrawerNonce}
      onOpenDriveManager={() => setDriveManagerNonce((n) => n + 1)}
      onCreateProject={handleCreateProject}
      onCreateLyricsDoc={handleCreateLyricsDoc}
    >
      <MusicView
        subTab={activePage === 'settings' || activePage === 'docs' ? 'dashboard' : activePage}
        homeFilter={homeFilter}
        onHomeFilterChange={handleHomeFilterChange}
        driveManagerNonce={driveManagerNonce}
        createProjectNonce={createProjectNonce}
        createLyricsNonce={createLyricsNonce}
        onOpenMobileDrawer={() => setOpenDrawerNonce((n) => n + 1)}
        onHasActiveSubPageChange={setHasActiveSubPage}
        isSettingsOpen={activePage === 'settings'}
        onOpenSettings={() => setActivePage('settings')}
        isDocsOpen={activePage === 'docs'}
        onOpenDocs={() => setActivePage('docs')}
        onSubTabChange={handleMusicSubTabChange}
        tabResetRequest={tabResetRequest}
      />
    </Layout>
  );
}

export default function App() {
  const shareToken =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('share')?.trim() || ''
      : '';

  if (shareToken) {
    return <PublicSharePage token={shareToken} />;
  }

  return (
    <AppProvider>
      <AudioPlayerProvider>
        <KoraMusicApp />
      </AudioPlayerProvider>
    </AppProvider>
  );
}
