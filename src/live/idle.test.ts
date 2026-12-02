import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IdleCompanion } from './idle';

describe('idle companion', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('nudges once after the configured silence', () => {
    const nudges: number[] = [];
    const companion = new IdleCompanion({
      onNudge: () => nudges.push(Date.now()),
      minDelayMs: 20_000,
      maxDelayMs: 20_000,
    });

    companion.start();
    expect(nudges).toHaveLength(0);
    vi.advanceTimersByTime(19_999);
    expect(nudges).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(nudges).toHaveLength(1);
    companion.stop();
  });

  it('does not fire while stopped or hidden', () => {
    let visible = false;
    const onNudge = vi.fn();
    const companion = new IdleCompanion({
      onNudge,
      minDelayMs: 1000,
      maxDelayMs: 1000,
      hiddenRetryMs: 2000,
      isVisible: () => visible,
    });

    companion.start();
    vi.advanceTimersByTime(5000);
    expect(onNudge).not.toHaveBeenCalled();

    visible = true;
    vi.advanceTimersByTime(2000);
    expect(onNudge).toHaveBeenCalledTimes(1);

    companion.stop();
    vi.advanceTimersByTime(10_000);
    expect(onNudge).toHaveBeenCalledTimes(1);
  });
});
