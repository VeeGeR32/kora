import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AudioPlayerProvider, useAudioPlayer } from './context/AudioPlayerContext';
import { AuthGate } from './components/AuthGate';
import { AppBootSkeleton } from './components/ui/Skeleton';
import { Layout, type AppPage, type HomeFilter } from './components/Layout';
import { MusicView, type MusicSubTab } from './components/music/MusicView';
import { PublicSharePage } from './components/music/PublicSharePage';
import {
  isTvUrlLocation,
  setTvModePreference,
  shouldStartInTvMode,
  updateUrlForTvMode,
} from './lib/tvMode';

const TvApp = lazy(() => import('./components/tv/TvApp'));

function isOverlayPage(page: AppPage): boolean {
  return page === 'profile' || page === 'settings' || page === 'docs' || page === 'search';
}

function isPrimaryTab(page: AppPage): boolean {
  return (
    page === 'dashboard' ||
    page === 'library' ||
    page === 'projects' ||
    page === 'lyrics' ||
    page === 'inspis'
  );
}

function KoraMusicApp({ onEnterTvMode }: { onEnterTvMode: () => void }) {
  const {
    state,
    cloudConfigured,
    cloudUser,
    authReady,
    offlineSessionReady,
    updateLastSession,
  } = useApp();
  const player = useAudioPlayer();

  // Start cleanly on Accueil (dashboard)
  const [activePage, setActivePageState] = useState<AppPage>('dashboard');
  const [homeFilter, setHomeFilter] = useState<HomeFilter>('all');
  const [driveManagerNonce, setDriveManagerNonce] = useState(0);
  const [createProjectNonce, setCreateProjectNonce] = useState(0);
  const [createLyricsNonce, setCreateLyricsNonce] = useState(0);
  const [createReferenceNonce, setCreateReferenceNonce] = useState(0);
  const [createDraftNonce, setCreateDraftNonce] = useState(0);
  const [openDrawerNonce, setOpenDrawerNonce] = useState(0);
  const [hasActiveSubPage, setHasActiveSubPage] = useState(false);
  const [tabResetRequest, setTabResetRequest] = useState<{
    page: AppPage;
    nonce: number;
  } | null>(null);

  const localRestoredRef = useRef(false);
  const prevMainPageRef = useRef<AppPage>('dashboard');

  const setActivePage = useCallback(
    (next: AppPage) => {
      if (next === 'search') {
        setTabResetRequest({ page: 'search', nonce: Date.now() });
      }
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

  // On launch: restore last paused audio track in mini-player (collapsed)
  useEffect(() => {
    const ls = state.preferences.lastSession;
    if (!ls) return;
    if (localRestoredRef.current) return;
    localRestoredRef.current = true;

    if (ls.audioTrackId && !player.isPlaying) {
      const foundTrack = state.musicTracks.find((t) => t.id === ls.audioTrackId);
      if (foundTrack && player.currentTrack?.id !== foundTrack.id) {
        player.restoreTrack(foundTrack, ls.audioTimeSec || 0, false);
      }
    }
  }, [state.preferences.lastSession?.savedAt, state.musicTracks.length]);

  // If user navigates to a Song, Project, Profile or Lyrics from inside the player while on Settings or Docs, switch back to MusicView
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

  // Persist scroll position when leaving / closing the app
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

  // Global keyboard shortcuts (1: Accueil, 2: Sons, 3: Projets, 4: Textes, 5: Inspis)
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
      else if (e.key === '2') setActivePage('library');
      else if (e.key === '3') setActivePage('projects');
      else if (e.key === '4') setActivePage('lyrics');
      else if (e.key === '5') setActivePage('inspis');
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setActivePage]);

  const handleHomeFilterChange = useCallback((next: HomeFilter) => {
    setHomeFilter(next);
    setTabResetRequest({ page: 'dashboard', nonce: Date.now() });
  }, []);

  const handleCreateProject = useCallback(() => {
    setActivePageState((cur) => (cur === 'settings' || cur === 'docs' ? 'projects' : cur));
    setCreateProjectNonce((n) => n + 1);
  }, []);

  const handleCreateLyricsDoc = useCallback(() => {
    setActivePageState('lyrics');
    setCreateLyricsNonce((n) => n + 1);
  }, []);

  const handleCreateReference = useCallback(() => {
    setActivePageState((cur) => (cur === 'settings' || cur === 'docs' ? 'inspis' : cur));
    setCreateReferenceNonce((n) => n + 1);
  }, []);

  const handleCreateDraft = useCallback(() => {
    setActivePageState('inspis');
    setCreateDraftNonce((n) => n + 1);
  }, []);

  if (cloudConfigured && !authReady && !offlineSessionReady) {
    return <AppBootSkeleton />;
  }

  if (cloudConfigured && !cloudUser && !offlineSessionReady) {
    return <AuthGate />;
  }

  const hasFixedBackButton = hasActiveSubPage || !isPrimaryTab(activePage);
  const hideMobileHeader = hasActiveSubPage || !isPrimaryTab(activePage);

  return (
    <Layout
      activePage={activePage}
      onPageChange={setActivePage}
      homeFilter={homeFilter}
      onHomeFilterChange={handleHomeFilterChange}
      hideMobileHeader={hideMobileHeader}
      hasFixedBackButton={hasFixedBackButton}
      openDrawerNonce={openDrawerNonce}
      onOpenDriveManager={() => setDriveManagerNonce((n) => n + 1)}
      onCreateProject={handleCreateProject}
      onCreateLyricsDoc={handleCreateLyricsDoc}
      onCreateReference={handleCreateReference}
      onCreateDraft={handleCreateDraft}
      onEnterTvMode={onEnterTvMode}
    >
      <MusicView
        subTab={activePage === 'settings' || activePage === 'docs' ? 'dashboard' : activePage}
        homeFilter={homeFilter}
        onHomeFilterChange={handleHomeFilterChange}
        driveManagerNonce={driveManagerNonce}
        createProjectNonce={createProjectNonce}
        createLyricsNonce={createLyricsNonce}
        createReferenceNonce={createReferenceNonce}
        createDraftNonce={createDraftNonce}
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
  const [tvMode, setTvMode] = useState<boolean>(() => shouldStartInTvMode());

  useEffect(() => {
    const onPopState = () => {
      setTvMode(isTvUrlLocation());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const enterTvMode = useCallback(() => {
    setTvModePreference('tv');
    updateUrlForTvMode(true);
    setTvMode(true);
  }, []);

  const exitTvMode = useCallback(() => {
    setTvModePreference('standard');
    updateUrlForTvMode(false);
    setTvMode(false);
  }, []);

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
        {tvMode ? (
          <Suspense fallback={<AppBootSkeleton />}>
            <TvApp onExitTvMode={exitTvMode} />
          </Suspense>
        ) : (
          <KoraMusicApp onEnterTvMode={enterTvMode} />
        )}
      </AudioPlayerProvider>
    </AppProvider>
  );
}
