import { useEffect, useRef } from 'react';

/**
 * Two eye whites with pupils that follow the pointer. The orb art is a still
 * frame, so the eyes are the only part of the character that moves with input.
 */
export function CharacterEyes() {
  const eyesRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = eyesRef.current;
    if (!node) return;

    let frame = 0;

    const lookAt = (clientX: number, clientY: number) => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const rect = node.getBoundingClientRect();
        if (rect.width === 0) return;

        let x = (clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
        let y = (clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
        const distance = Math.hypot(x, y);
        if (distance > 1) {
          x /= distance;
          y /= distance;
        }

        const maxX = Math.min(6, rect.width * 0.012);
        const maxY = Math.min(8, rect.height * 0.018);
        node.style.setProperty('--gaze-x', `${(x * maxX).toFixed(2)}px`);
        node.style.setProperty('--gaze-y', `${(y * maxY).toFixed(2)}px`);
      });
    };

    const lookAhead = () => {
      node.style.setProperty('--gaze-x', '0px');
      node.style.setProperty('--gaze-y', '0px');
    };

    const onPointerMove = (event: PointerEvent) => lookAt(event.clientX, event.clientY);

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('blur', lookAhead);
    document.addEventListener('mouseleave', lookAhead);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('blur', lookAhead);
      document.removeEventListener('mouseleave', lookAhead);
    };
  }, []);

  return (
    <div className="character__eyes" ref={eyesRef} aria-hidden="true">
      <span className="character__eye">
        <span className="character__pupil" />
      </span>
      <span className="character__eye">
        <span className="character__pupil" />
      </span>
    </div>
  );
}
