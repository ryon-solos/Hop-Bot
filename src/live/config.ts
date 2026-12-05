import { hopPersonality } from '../personality';
import type { LiveFunctionDeclaration, LiveSetup } from './protocol';
import { hopActivities, hopMoods } from './signals';
import { reactionEmoji } from '../character/reactions';

// gemini-3.8-live is available on the free tier; override the build with
// VITE_LIVE_MODEL to try another Live model without touching this file.
export const LIVE_MODEL =
  import.meta.env.VITE_LIVE_MODEL ?? 'models/gemini-3.8-live';
export const LIVE_VOICE = 'Puck';

export const hopSignalDeclaration: LiveFunctionDeclaration = {
  name: 'hop_signal',
  description:
    "Show Hop's reaction in the interface. Call silently alongside a spoken reply when a reaction genuinely fits. Never mention this tool. Use one emoji, a mood, and the current activity.",
  behavior: 'NON_BLOCKING',
  parameters: {
    type: 'OBJECT',
    properties: {
      emoji: {
        type: 'STRING',
        description: 'The single reaction emoji that best matches the moment.',
        enum: reactionEmoji.map((reaction) => reaction.key),
      },
      mood: {
        type: 'STRING',
        description: "Hop's emotional tone right now.",
        enum: [...hopMoods],
      },
      activity: {
        type: 'STRING',
        description: 'What Hop is doing right now.',
        enum: [...hopActivities],
      },
    },
    required: ['emoji', 'mood', 'activity'],
  },
};

export interface BuildSetupOptions {
  readonly resumeHandle?: string;
  readonly personality?: string;
  /** Google Search grounding is rejected on some plans; leave it out. */
  readonly webSearch?: boolean;
}

export function buildLiveSetup(options: BuildSetupOptions = {}): LiveSetup {
  return {
    setup: {
      model: LIVE_MODEL,
      generationConfig: {
        responseModalities: ['AUDIO'],
        temperature: 1,
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: LIVE_VOICE },
          },
        },
      },
      systemInstruction: {
        parts: [{ text: options.personality ?? hopPersonality }],
      },
      tools:
        options.webSearch === false
          ? [{ functionDeclarations: [hopSignalDeclaration] }]
          : [
              { googleSearch: {} },
              { functionDeclarations: [hopSignalDeclaration] },
            ],
      realtimeInputConfig: {
        automaticActivityDetection: {
          disabled: false,
          startOfSpeechSensitivity: 'START_SENSITIVITY_HIGH',
          endOfSpeechSensitivity: 'END_SENSITIVITY_HIGH',
          prefixPaddingMs: 300,
          silenceDurationMs: 650,
        },
        activityHandling: 'START_OF_ACTIVITY_INTERRUPTS',
        turnCoverage: 'TURN_INCLUDES_ONLY_ACTIVITY',
      },
      sessionResumption: options.resumeHandle
        ? { handle: options.resumeHandle }
        : {},
      contextWindowCompression: {
        slidingWindow: {},
      },
      inputAudioTranscription: {},
      outputAudioTranscription: {},
    },
  };
}
