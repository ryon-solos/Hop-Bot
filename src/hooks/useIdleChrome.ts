import { useEffect, useState } from 'react';

/**
 * Hides the chrome and cursor after inactivity, but only in fullscreen. The
 * dialogue rail intentionally stays visible.
 */
export function useIdleChrome(enabled: boolean, delay = 3600) {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setHidden(false);
      return;
    }

    let timer = 0;

    const reveal = () => {
      setHidden(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setHidden(true), delay);
    };

    reveal();

    window.addEventListener('pointermove', reveal, { passive: true });
    window.addEventListener('pointerdown', reveal, { passive: true });
    window.addEventListener('keydown', reveal);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointermove', reveal);
      window.removeEventListener('pointerdown', reveal);
      window.removeEventListener('keydown', reveal);
    };
  }, [enabled, delay]);

  return hidden;
}
