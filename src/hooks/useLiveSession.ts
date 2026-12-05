import { useCallback, useEffect, useRef, useState } from 'react';
import type { CharacterState } from '../character/states';
import type { HopSignal } from '../live/signals';
import type { WebSource } from '../live/sources';
import type { CameraFrame } from '../camera/feed';
import { cameraOnInstruction } from '../personality';
import type { LiveTokenFailure } from '../../shared/live-token-result';
import { LiveSession } from '../live/client';
import { IdleCompanion } from '../live/idle';
import { requestLiveToken } from '../live/token';

interface LiveSessionHookOptions {
  readonly idleSpeech: boolean;
  readonly onState: (state: CharacterState) => void;
  readonly onReaction: (signal: HopSignal) => void;
  readonly onSources: (sources: readonly WebSource[]) => void;
  readonly onTurn?: (turn: {
    readonly role: 'user' | 'assistant';
    readonly text: string;
  }) => void;
}

export function useLiveSession(options: LiveSessionHookOptions) {
  const [connected, setConnected] = useState(false);
  const [muted, setMuted] = useState(false);
  const [liveState, setLiveState] = useState<CharacterState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [level, setLevel] = useState(0);
  const sessionRef = useRef<LiveSession | null>(null);
  const idleRef = useRef<IdleCompanion | null>(null);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  useEffect(() => {
    return () => {
      void sessionRef.current?.stop();
      sessionRef.current = null;
    };
  }, []);

  const connect = useCallback(async () => {
    const existing = sessionRef.current;
    if (existing) {
      if (existing.isActive) return;
      // A session that failed stays referenced until it is released. Without
      // this the Start button silently does nothing after an error.
      sessionRef.current = null;
      await existing.stop();
    }
    setError(null);
    setNotice(null);

    const params = new URLSearchParams(window.location.search);
    const mock = import.meta.env.DEV && params.has('mock');
    const useMicrophone = !mock || params.get('mic') === '1';

    const session = new LiveSession({
      mock,
      useMicrophone,
      greeting: true,
      getToken: async () => {
        if (mock) return 'mock-token';
        const result = await requestLiveToken();
        if (!result.ok) throw new Error(friendlyTokenError(result));
        return result.token;
      },
      events: {
        onState: (state) => {
          setLiveState(state);
          optionsRef.current.onState(state);
          if (state === 'error' || state === 'idle') {
            setConnected(false);
          }
        },
        onReaction: (signal) => optionsRef.current.onReaction(signal),
        onSources: (sources) => optionsRef.current.onSources(sources),
        onTurn: (turn) => optionsRef.current.onTurn?.(turn),
        onNotice: (message) => setNotice(message),
        onError: (message) => {
          setError(message);
          optionsRef.current.onState('error');
          setConnected(false);
        },
        onLevel: (value) => {
          setLevel((current) =>
            Math.abs(current - value) > 0.015 ? value : current,
          );
        },
      },
    });

    sessionRef.current = session;

    try {
      await session.start();
      setConnected(true);
      setMuted(session.isMuted);
    } catch (caught) {
      sessionRef.current = null;
      const message =
        caught instanceof Error
          ? caught.message
          : 'Could not start the live session.';
      setError(message);
      optionsRef.current.onState('error');
    }
  }, []);

  useEffect(() => {
    if (
      !connected ||
      muted ||
      !optionsRef.current.idleSpeech ||
      liveState !== 'listening'
    ) {
      idleRef.current?.stop();
      idleRef.current = null;
      return;
    }

    const companion = new IdleCompanion({
      onNudge: () => {
        sessionRef.current?.nudgeIdle();
      },
    });
    idleRef.current = companion;
    companion.start();

    return () => {
      companion.stop();
      if (idleRef.current === companion) idleRef.current = null;
    };
  }, [connected, muted, liveState]);

  const disconnect = useCallback(async () => {
    const session = sessionRef.current;
    sessionRef.current = null;
    setConnected(false);
    setMuted(false);
    setLevel(0);
    await session?.stop();
    optionsRef.current.onState('idle');
  }, []);

  const toggleMute = useCallback(() => {
    const session = sessionRef.current;
    if (!session) return;
    const next = !session.isMuted;
    session.setMuted(next);
    setMuted(next);
  }, []);

  const sendCameraFrame = useCallback((frame: CameraFrame) => {
    sessionRef.current?.sendVideoFrame(frame.data, frame.mimeType);
  }, []);

  const promptCamera = useCallback(() => {
    sessionRef.current?.sendText(cameraOnInstruction);
  }, []);

  return {
    connected,
    muted,
    error,
    notice,
    level,
    connect,
    disconnect,
    toggleMute,
    sendCameraFrame,
    promptCamera,
    clearError: () => setError(null),
    clearNotice: () => setNotice(null),
  };
}

function friendlyTokenError(failure: LiveTokenFailure): string {
  if (failure.code === 'NO_KEY') {
    return 'No Gemini API key is configured. Set GEMINI_API_KEY and restart Hop, or add a key in Settings.';
  }
  if (/api key not valid|permission denied|403/i.test(failure.message)) {
    return 'Gemini rejected the API key. Check that it is valid and has Live API access.';
  }
  return failure.message;
}
