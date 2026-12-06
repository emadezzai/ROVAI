declare global {
  interface Window {
    __rovai?: {
      version: string;
      tabId?: number;
      sidecarOpen?: boolean;
      selection?: { text: string; rect: DOMRect | null };
    };
  }
}

export {};
