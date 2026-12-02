import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getReaction,
  randomReaction,
  type ReactionKey,
} from '../character/reactions';

export interface ReactionInstance {
  readonly id: number;
  readonly key: string;
  readonly file: string;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly rotate: number;
  readonly drift: number;
  readonly duration: number;
  readonly delay: number;
}

const MAX_REACTIONS = 5;

export function useReactions() {
  const [reactions, setReactions] = useState<ReactionInstance[]>([]);
  const timers = useRef<number[]>([]);
  const nextId = useRef(0);

  useEffect(() => {
    return () => {
      for (const timer of timers.current) window.clearTimeout(timer);
      timers.current = [];
    };
  }, []);

  const react = useCallback((key?: ReactionKey) => {
    const meta = key ? getReaction(key) : randomReaction();
    const angle = Math.random() * Math.PI * 2;
    const radiusX = 27 + Math.random() * 10;
    const radiusY = 19 + Math.random() * 8;
    const id = (nextId.current += 1);

    const instance: ReactionInstance = {
      id,
      key: meta.key,
      file: meta.file,
      label: meta.label,
      x: 50 + Math.cos(angle) * radiusX,
      y: 44 + Math.sin(angle) * radiusY,
      size: 26 + Math.random() * 18,
      rotate: -12 + Math.random() * 24,
      drift: -22 + Math.random() * 44,
      duration: 2300 + Math.random() * 900,
      delay: Math.random() * 80,
    };

    setReactions((current) => [...current.slice(-(MAX_REACTIONS - 1)), instance]);

    const timer = window.setTimeout(() => {
      setReactions((current) => current.filter((reaction) => reaction.id !== id));
      timers.current = timers.current.filter((entry) => entry !== timer);
    }, instance.duration + 400);

    timers.current.push(timer);
  }, []);

  return { reactions, react };
}
