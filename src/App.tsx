import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { CameraDock } from './components/CameraDock';
import { CharacterStage } from './components/CharacterStage';
import { DebugPanel } from './components/DebugPanel';
import { DialogueRail } from './components/DialogueRail';
import { Onboarding } from './components/Onboarding';
import { SessionControls } from './components/SessionControls';
import { SettingsPanel } from './components/SettingsPanel';
import { SourceTray } from './components/SourceTray';
import { EmojiReactions } from './components/EmojiReactions';
import { TopBar } from './components/TopBar';
import { characterStateMeta, type CharacterState } from './character/states';
import type { WebSource } from './live/sources';
import { useCamera } from './hooks/useCamera';
import { useCredentials } from './hooks/useCredentials';
import { useFullscreen } from './hooks/useFullscreen';
import { useLiveSession } from './hooks/useLiveSession';
import { useIdleChrome } from './hooks/useIdleChrome';
import { useReactions } from './hooks/useReactions';
import { useUpdater } from './hooks/useUpdater';
import {
  appendTurn,
  loadHistory,
  loadSettings,
  saveHistory,
  saveSettings,
  type HistoryTurn,
  type HopSettings,
} from './settings/storage';
import './dev/debug';

import { platformLabel } from './platform';

type StageStyle = CSSProperties & {
  '--state-accent': string;
};

function readOnboarded(): boolean {
  try {
    return window.localStorage.getItem('hop.onboarded') === '1';
  } catch {
    return false;
  }
}

export default function App() {
  const [state, setState] = useState<CharacterState>('idle');
  const [sources, setSources] = useState<readonly WebSource[]>([]);
  const [settings, setSettings] = useState<HopSettings>(() => loadSettings());
  const [history, setHistory] = useState<HistoryTurn[]>(() => loadHistory());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [onboarded, setOnboarded] = useState(readOnboarded);
  const [debugOpen, setDebugOpen] = useState(
    () =>
      import.meta.env.DEV &&
      new URLSearchParams(window.location.search).has('debug'),
  );

  const credentials = useCredentials();
  const updater = useUpdater({ autoUpdate: settings.autoUpdate });
  const { reactions, react } = useReactions();
  const { isFullscreen, supported, toggleFullscreen } = useFullscreen();
  const live = useLiveSession({
    idleSpeech: settings.idleSpeech,
    onState: setState,
    onReaction: (signal) => react(signal.emoji),
    onSources: (next) => setSources([...next]),
    onTurn: (turn) => {
      if (settings.saveHistory) {
        setHistory((current) => appendTurn(current, turn));
      }
    },
  });

  const camera = useCamera({ onFrame: live.sendCameraFrame });
  const cameraNudged = useRef(false);

  useEffect(() => {
    if (camera.status !== 'live') {
      cameraNudged.current = false;
      return;
    }
    if (cameraNudged.current || !live.connected || state !== 'listening') return;
    cameraNudged.current = true;
    live.promptCamera();
  }, [camera.status, live.connected, live.promptCamera, state]);

  const isMock =
    import.meta.env.DEV &&
    new URLSearchParams(window.location.search).has('mock');
  const showOnboarding =
    !isMock &&
    credentials.supported &&
    credentials.loaded &&
    !credentials.configured &&
    !onboarded;

  const chromeHidden = useIdleChrome(
    isFullscreen && !debugOpen && !settingsOpen,
  );

  const markOnboarded = useCallback(() => {
    setOnboarded(true);
    try {
      window.localStorage.setItem('hop.onboarded', '1');
    } catch {
      // Local storage can be unavailable; the overlay is only a first-run aid.
    }
  }, []);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveHistory(history);
  }, [history]);

  useEffect(() => {
    if (!settings.saveHistory && history.length > 0) {
      setHistory([]);
    }
  }, [history.length, settings.saveHistory]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) {
        return;
      }

      if (event.key === 'Escape') {
        if (settingsOpen) {
          setSettingsOpen(false);
          return;
        }
        if (debugOpen) {
          setDebugOpen(false);
          return;
        }
        if (isFullscreen) {
          event.preventDefault();
          void toggleFullscreen();
        }
        return;
      }

      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (settingsOpen || showOnboarding) return;

      if (event.key.toLowerCase() === 'm' && live.connected) {
        event.preventDefault();
        live.toggleMute();
        return;
      }

      if (event.key.toLowerCase() === 'f') {
        event.preventDefault();
        void toggleFullscreen();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    debugOpen,
    isFullscreen,
    live,
    settingsOpen,
    showOnboarding,
    toggleFullscreen,
  ]);

  useEffect(() => {
    if (!import.meta.env.DEV) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === 'd') {
        event.preventDefault();
        setDebugOpen((open) => !open);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!import.meta.env.DEV) return;

    window.__hopDebug = { setState, react, toggleFullscreen };

    return () => {
      delete window.__hopDebug;
    };
  }, [react, toggleFullscreen]);

  const meta = characterStateMeta[state];
  const style: StageStyle = { '--state-accent': meta.accent };

  return (
    <div
      className="stage"
      data-state={state}
      data-chrome={chromeHidden ? 'hidden' : 'visible'}
      data-testid="stage"
      style={style}
    >
      <div className="stage__ambient" aria-hidden="true" />
      <div className="stage__vignette" aria-hidden="true" />

      <TopBar
        state={state}
        isFullscreen={isFullscreen}
        fullscreenSupported={supported}
        onToggleFullscreen={() => void toggleFullscreen()}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <main className="stage__main">
        <CharacterStage state={state} />
        <DialogueRail state={state} />
        <SourceTray sources={sources} />
        <SessionControls
          state={state}
          connected={live.connected}
          muted={live.muted}
          level={live.level}
          error={live.error}
          notice={live.notice}
          onStart={() => void live.connect()}
          onStop={() => {
            setSources([]);
            void live.disconnect();
          }}
          onToggleMute={live.toggleMute}
          onDismissError={live.clearError}
          onDismissNotice={live.clearNotice}
        />
      </main>

      <CameraDock
        enabled={camera.enabled}
        status={camera.status}
        error={camera.error}
        videoRef={camera.videoRef}
        onToggle={camera.toggle}
      />

      <EmojiReactions reactions={reactions} />

      <footer className="footbar">
        <span>v{__APP_VERSION__}</span>
        <span className="footbar__platform">{platformLabel}</span>
        {supported ? <span className="footbar__hint">F · fullscreen</span> : null}
      </footer>

      <SettingsPanel
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        version={__APP_VERSION__}
        credentials={{
          supported: credentials.supported,
          configured: credentials.configured,
          secure: credentials.secure,
          busy: credentials.busy,
          error: credentials.error,
        }}
        onSaveKey={credentials.save}
        onClearKey={() => void credentials.clear()}
        settings={settings}
        onSettingsChange={setSettings}
        history={history}
        onClearHistory={() => setHistory([])}
        updates={{
          supported: updater.supported,
          status: updater.status,
          checking: updater.checking,
          installing: updater.installing,
          progress: updater.progress,
          message: updater.message,
        }}
        onCheckUpdates={() => void updater.check()}
        onInstallUpdate={() => void updater.install()}
        onOpenReleases={updater.openReleases}
      />

      {showOnboarding ? (
        <Onboarding
          supported={credentials.supported}
          configured={credentials.configured}
          secure={credentials.secure}
          busy={credentials.busy}
          error={credentials.error}
          onSave={async (key) => {
            await credentials.save(key);
            markOnboarded();
          }}
          onClear={() => void credentials.clear()}
          onSkip={markOnboarded}
        />
      ) : null}

      {import.meta.env.DEV && debugOpen ? (
        <DebugPanel
          state={state}
          onState={setState}
          onReact={react}
          onClose={() => setDebugOpen(false)}
        />
      ) : null}
    </div>
  );
}
