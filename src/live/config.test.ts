import { describe, expect, it } from 'vitest';
import { buildLiveSetup, hopSignalDeclaration, LIVE_MODEL } from './config';
import { reactionEmoji } from '../character/reactions';

describe('live setup', () => {
  it('targets the realtime audio model with both tools', () => {
    const setup = buildLiveSetup();
    expect(setup.setup.model).toBe(LIVE_MODEL);
    expect(setup.setup.generationConfig.responseModalities).toEqual(['AUDIO']);
    expect(setup.setup.tools).toEqual([
      { googleSearch: {} },
      { functionDeclarations: [hopSignalDeclaration] },
    ]);
  });

  it('drops Google Search grounding when the plan does not allow it', () => {
    const setup = buildLiveSetup({ webSearch: false });
    expect(setup.setup.tools).toEqual([
      { functionDeclarations: [hopSignalDeclaration] },
    ]);
  });

  it('ships the personality as the system instruction', () => {
    const setup = buildLiveSetup();
    expect(setup.setup.systemInstruction.parts[0].text).toContain('You are Hop.');
    expect(setup.setup.systemInstruction.parts[0].text).not.toContain(
      'GEMINI_API_KEY',
    );
  });

  it('configures barge-in, a snappy end of speech, and compression', () => {
    const setup = buildLiveSetup();
    const realtime = setup.setup.realtimeInputConfig as {
      automaticActivityDetection: { silenceDurationMs: number };
      activityHandling: string;
    };
    expect(realtime.activityHandling).toBe('START_OF_ACTIVITY_INTERRUPTS');
    expect(realtime.automaticActivityDetection.silenceDurationMs).toBeLessThan(
      1000,
    );
    expect(setup.setup.contextWindowCompression).toEqual({
      slidingWindow: {},
    });
  });

  it('accepts a resumption handle on reconnect', () => {
    const setup = buildLiveSetup({ resumeHandle: 'handle-123' });
    expect(setup.setup.sessionResumption).toEqual({ handle: 'handle-123' });
  });
});

describe('hop signal declaration', () => {
  it('is non-blocking and restricted to the known emoji', () => {
    expect(hopSignalDeclaration.behavior).toBe('NON_BLOCKING');
    const properties = hopSignalDeclaration.parameters
      .properties as Record<string, { enum: readonly string[] }>;
    expect(properties.emoji?.enum).toEqual(
      reactionEmoji.map((reaction) => reaction.key),
    );
  });
});
