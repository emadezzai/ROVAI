const CDP_COMMAND_TIMEOUT_MS = 10_000;

export interface CdpResponse {
  root?: { nodeId?: number };
  nodes?: unknown[];
  result?: { value?: unknown; object?: { objectId?: string } };
  object?: { objectId?: string };
  quads?: number[][];
  model?: { content?: number[] };
  nodeIds?: number[];
  outerHTML?: string;
  contentSize?: { width?: number; height?: number };
  [key: string]: unknown;
}

export class CDPSession {
  public tabId: number;
  public attached: boolean;
  public debuggee: chrome.debugger.Debuggee;

  constructor(tabId: number) {
    this.tabId = tabId;
    this.attached = false;
    this.debuggee = { tabId };
  }

  async attach(): Promise<void> {
    if (this.attached) return;
    if (typeof chrome === 'undefined' || !chrome.debugger?.attach) {
      this.attached = true;
      return;
    }

    try {
      await chrome.debugger.attach(this.debuggee, '1.3');
      this.attached = true;
    } catch (e: unknown) {
      if (
        e instanceof Error &&
        (e.message.includes('Already attached') || e.message.includes('Another debugger'))
      ) {
        this.attached = true;
      } else {
        throw e;
      }
    }

    // Enable these domains once per debugger session so every later
    // action can use DOM/accessibility/lifecycle state consistently.
    if (!chrome.debugger.onEvent) return;

    await Promise.allSettled([
      chrome.debugger.sendCommand(this.debuggee, 'DOM.enable'),
      chrome.debugger.sendCommand(this.debuggee, 'Page.enable'),
      chrome.debugger.sendCommand(this.debuggee, 'Accessibility.enable'),
      chrome.debugger.sendCommand(this.debuggee, 'DOMSnapshot.enable'),
      chrome.debugger.sendCommand(this.debuggee, 'Page.setLifecycleEventsEnabled', { enabled: true }),
      chrome.debugger.sendCommand(this.debuggee, 'Emulation.setFocusEmulationEnabled', { enabled: true }),
    ]);
  }

  async waitForDocumentReady(timeoutMs = CDP_COMMAND_TIMEOUT_MS): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      try {
        const response = await this.send('Runtime.evaluate', {
          expression: 'document.readyState',
          returnByValue: true,
        });
        if (response?.result?.value && response.result.value !== 'loading') return;
      } catch {
        // Navigation can detach the target briefly; retry until the deadline.
      }
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    throw new Error(`Document ready timeout after ${timeoutMs}ms`);
  }

  async detach(): Promise<void> {
    if (!this.attached) return;
    if (typeof chrome !== 'undefined' && chrome.debugger?.detach) {
      try {
        await chrome.debugger.detach(this.debuggee);
      } catch {
        // ignore errors on detach
      }
    }
    this.attached = false;
  }

  async send(method: string, params: Record<string, unknown> = {}): Promise<CdpResponse> {
    await this.attach();
    if (typeof chrome === 'undefined' || !chrome.debugger?.sendCommand) {
      return {};
    }

    const command = chrome.debugger.sendCommand(this.debuggee, method, params) as Promise<CdpResponse>;
    const timeout = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error(`CDP command timed out: ${method}`)), CDP_COMMAND_TIMEOUT_MS);
    });

    try {
      return await Promise.race([command, timeout]);
    } catch (e: unknown) {
      // If the tab detached unexpectedly, reattach and retry once.
      if (e instanceof Error && (e.message.includes('Debugger is not attached') || e.message.includes('No target'))) {
        this.attached = false;
        await this.attach();
        return await Promise.race([
          chrome.debugger.sendCommand(this.debuggee, method, params) as Promise<CdpResponse>,
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error(`CDP retry timed out: ${method}`)), CDP_COMMAND_TIMEOUT_MS),
          ),
        ]);
      }
      throw e;
    }
  }
}

export const cdpSessions = new Map<number, CDPSession>();

export function getOrCreateCDPSession(tabId: number): CDPSession {
  let session = cdpSessions.get(tabId);
  if (!session) {
    session = new CDPSession(tabId);
    cdpSessions.set(tabId, session);
  }
  return session;
}

export async function detachTabDebugger(tabId: number): Promise<void> {
  const session = cdpSessions.get(tabId);
  if (session) {
    await session.detach();
    cdpSessions.delete(tabId);
  }
}
