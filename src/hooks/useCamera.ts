import { useCallback, useEffect, useRef, useState } from 'react';
import { CameraFeed, type CameraFrame } from '../camera/feed';

export type CameraStatus = 'off' | 'starting' | 'live' | 'error';

interface UseCameraOptions {
  readonly onFrame: (frame: CameraFrame) => void;
}

export function useCamera({ onFrame }: UseCameraOptions) {
  const [enabled, setEnabled] = useState(false);
  const [status, setStatus] = useState<CameraStatus>('off');
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const frameRef = useRef(onFrame);
  frameRef.current = onFrame;

  const toggle = useCallback(() => setEnabled((value) => !value), []);

  useEffect(() => {
    if (!enabled) {
      setStatus('off');
      setError(null);
      return;
    }

    const video = videoRef.current;
    if (!video) return;

    let cancelled = false;
    const feed = new CameraFeed(video, (frame) => frameRef.current(frame));
    setStatus('starting');
    setError(null);

    void feed
      .start()
      .then(() => {
        if (!cancelled) setStatus('live');
      })
      .catch((caught: unknown) => {
        if (cancelled) return;
        feed.stop();
        setStatus('error');
        setError(describeCameraError(caught));
      });

    return () => {
      cancelled = true;
      feed.stop();
    };
  }, [enabled]);

  return { enabled, status, error, videoRef, toggle };
}

function describeCameraError(error: unknown): string {
  const name =
    error && typeof error === 'object' && 'name' in error
      ? String((error as { name?: unknown }).name)
      : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Camera permission was denied. Allow it in your system settings, then toggle the camera again.';
  }
  if (name === 'NotFoundError') {
    return 'No camera found. Plug one in, then toggle the camera again.';
  }
  if (name === 'NotReadableError') {
    return 'The camera is already in use by another app.';
  }
  return 'The camera could not start.';
}
