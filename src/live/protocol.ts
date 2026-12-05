export interface LiveInlineData {
  readonly mimeType?: string;
  readonly data?: string;
}

export interface LivePart {
  readonly text?: string;
  readonly inlineData?: LiveInlineData;
}

export interface LiveGroundingChunk {
  readonly web?: {
    readonly uri?: string;
    readonly title?: string;
  };
}

export interface LiveGroundingMetadata {
  readonly webSearchQueries?: readonly string[];
  readonly groundingChunks?: readonly LiveGroundingChunk[];
  readonly groundingSupports?: readonly unknown[];
}

export interface LiveServerContent {
  readonly modelTurn?: { readonly parts?: readonly LivePart[] };
  readonly turnComplete?: boolean;
  readonly interrupted?: boolean;
  readonly generationComplete?: boolean;
  readonly inputTranscription?: { readonly text?: string };
  readonly outputTranscription?: { readonly text?: string };
  readonly groundingMetadata?: LiveGroundingMetadata;
}

export interface LiveFunctionCall {
  readonly id?: string;
  readonly name?: string;
  readonly args?: Record<string, unknown>;
}

export interface LiveServerMessage {
  readonly setupComplete?: Record<string, never>;
  readonly serverContent?: LiveServerContent;
  readonly toolCall?: { readonly functionCalls?: readonly LiveFunctionCall[] };
  readonly toolCallCancellation?: { readonly ids?: readonly string[] };
  readonly sessionResumptionUpdate?: {
    readonly newHandle?: string;
    readonly resumable?: boolean;
  };
  readonly goAway?: { readonly timeLeft?: string };
  readonly error?: {
    readonly code?: number;
    readonly message?: string;
    readonly status?: string;
  };
}

export interface LiveFunctionDeclaration {
  readonly name: string;
  readonly description: string;
  readonly behavior?: 'NON_BLOCKING';
  readonly parameters: {
    readonly type: 'OBJECT';
    readonly properties: Record<string, unknown>;
    readonly required?: readonly string[];
  };
}

export interface LiveSetup {
  readonly setup: {
    readonly model: string;
    readonly generationConfig: {
      readonly responseModalities: readonly ['AUDIO'];
      readonly temperature?: number;
      readonly speechConfig?: {
        readonly voiceConfig: {
          readonly prebuiltVoiceConfig: { readonly voiceName: string };
        };
      };
    };
    readonly systemInstruction: {
      readonly parts: readonly [{ readonly text: string }];
    };
    readonly tools: readonly unknown[];
    readonly realtimeInputConfig?: unknown;
    readonly sessionResumption?: { readonly handle?: string };
    readonly inputAudioTranscription?: Record<string, never>;
    readonly outputAudioTranscription?: Record<string, never>;
    readonly contextWindowCompression?: {
      readonly slidingWindow: Record<string, never>;
    };
  };
}

export interface LiveClientContent {
  readonly clientContent: {
    readonly turns: readonly [
      {
        readonly role: 'user';
        readonly parts: readonly [{ readonly text: string }];
      },
    ];
    readonly turnComplete: boolean;
  };
}

export interface LiveAudioInput {
  readonly realtimeInput: {
    readonly audio: {
      readonly mimeType: 'audio/pcm';
      readonly data: string;
    };
  };
}

export interface LiveVideoInput {
  readonly realtimeInput: {
    readonly mediaChunks: readonly {
      readonly mimeType: string;
      readonly data: string;
    }[];
  };
}

export interface LiveToolResponse {
  readonly toolResponse: {
    readonly functionResponses: readonly {
      readonly id?: string;
      readonly name: string;
      readonly response: Record<string, unknown>;
    }[];
  };
}

export type LiveClientMessage =
  | LiveSetup
  | LiveClientContent
  | LiveAudioInput
  | LiveVideoInput
  | LiveToolResponse;
