import { useCallback, useEffect, useState } from 'react';

export function useFullscreen() {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [supported] = useState(
    () => Boolean(window.hop?.toggleFullscreen || document.fullscreenEnabled),
  );

  useEffect(() => {
    let disposed = false;

    if (window.hop?.isFullscreen) {
      void window.hop.isFullscreen().then((value) => {
        if (!disposed) setIsFullscreen(value);
      });
    }

    if (window.hop?.onFullscreenChange) {
      window.hop.onFullscreenChange((value) => {
        if (!disposed) setIsFullscreen(value);
      });

      return () => {
        disposed = true;
      };
    }

    const onChange = () => {
      if (!disposed) setIsFullscreen(Boolean(document.fullscreenElement));
    };

    document.addEventListener('fullscreenchange', onChange);

    return () => {
      disposed = true;
      document.removeEventListener('fullscreenchange', onChange);
    };
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (window.hop?.toggleFullscreen) {
        const value = await window.hop.toggleFullscreen();
        setIsFullscreen(value);
        return;
      }

      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch (error) {
      console.warn('[hop] fullscreen request failed', error);
    }
  }, []);

  return { isFullscreen, supported, toggleFullscreen };
}
