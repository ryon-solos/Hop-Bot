interface HopBridge {
  readonly platform: string;
  readonly versions: {
    readonly electron: string;
    readonly chrome: string;
  };
}

declare global {
  interface Window {
    hop?: HopBridge;
  }
}

export {};
