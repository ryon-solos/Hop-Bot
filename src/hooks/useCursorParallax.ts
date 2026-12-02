import { useEffect, type RefObject } from 'react';

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

interface ParallaxOptions {
  readonly maxX?: number;
  readonly maxY?: number;
  readonly maxRotate?: number;
  readonly stiffness?: number;
  readonly damping?: number;
}

/**
 * Moves the whole character with a critically damped spring so it follows the
 * cursor without distorting the artwork. Disabled for touch input and reduced
 * motion.
 */
export function useCursorParallax(
  ref: RefObject<HTMLElement | null>,
  options: ParallaxOptions = {},
) {
  const { maxX = 15, maxY = 11, maxRotate = 1.1, stiffness = 85, damping = 13 } =
    options;

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;

    if (coarsePointer || reducedMotion) return;

    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let velocityX = 0;
    let velocityY = 0;
    let frame = 0;
    let previous = performance.now();

    const tick = (now: number) => {
      const delta = Math.min((now - previous) / 1000, 1 / 30);
      previous = now;

      velocityX += (targetX - currentX) * stiffness * delta;
      velocityY += (targetY - currentY) * stiffness * delta;
      velocityX *= Math.exp(-damping * delta);
      velocityY *= Math.exp(-damping * delta);
      currentX += velocityX * delta;
      currentY += velocityY * delta;

      const rotate = (currentX / maxX) * maxRotate;
      element.style.transform = `translate3d(${currentX.toFixed(2)}px, ${currentY.toFixed(2)}px, 0) rotate(${rotate.toFixed(3)}deg)`;

      frame = window.requestAnimationFrame(tick);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const normalizedX = (event.clientX / window.innerWidth - 0.5) * 2;
      const normalizedY = (event.clientY / window.innerHeight - 0.5) * 2;
      targetX = clamp(normalizedX, -1, 1) * maxX;
      targetY = clamp(normalizedY, -1, 1) * maxY;
    };

    const onPointerLeave = () => {
      targetX = 0;
      targetY = 0;
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.documentElement.addEventListener('mouseleave', onPointerLeave);

    frame = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onPointerMove);
      document.documentElement.removeEventListener('mouseleave', onPointerLeave);
      element.style.transform = '';
    };
  }, [ref, maxX, maxY, maxRotate, stiffness, damping]);
}
