// Lightweight scoped logger used by handlers and IPC routing.
// Writes to chrome.storage.session under logs:<scope> as a ring buffer (max 100).
// In dev (when import.meta.env?.DEV is true), also mirrors to console.

const RING_SIZE = 100;
const STORAGE_PREFIX = 'logs:';

export interface LogEntry {
  ts: number;
  level: 'debug' | 'info' | 'warn' | 'error';
  message: string;
  data?: unknown;
}

export interface ScopedLogger {
  debug(msg: string, data?: unknown): void;
  info(msg: string, data?: unknown): void;
  warn(msg: string, data?: unknown): void;
  error(msg: string, data?: unknown): void;
  getEntries(): Promise<LogEntry[]>;
  clear(): Promise<void>;
}

const isDev = (): boolean => {
  try {
    const meta = import.meta as { env?: { DEV?: boolean } };
    return Boolean(meta?.env?.DEV);
  } catch {
    return false;
  }
};

async function readRing(scope: string): Promise<LogEntry[]> {
  try {
    const key = STORAGE_PREFIX + scope;
    const result = await chrome.storage.session.get(key);
    return (result?.[key] as LogEntry[]) ?? [];
  } catch {
    return [];
  }
}

async function writeRing(scope: string, entries: LogEntry[]): Promise<void> {
  try {
    const key = STORAGE_PREFIX + scope;
    await chrome.storage.session.set({ [key]: entries.slice(-RING_SIZE) });
  } catch {
    // storage may be unavailable (e.g., when running under vitest in node)
  }
}

export function createScopedLogger(scope: string): ScopedLogger {
  const dev = isDev();

  function emit(level: LogEntry['level'], msg: string, data?: unknown) {
    const entry: LogEntry = { ts: Date.now(), level, message: msg, data };
    if (dev) {
      const tag = `[${scope}]`;
      const consoleFn =
        level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
      consoleFn(tag, msg, data ?? '');
    }
    void readRing(scope).then((entries) => {
      entries.push(entry);
      return writeRing(scope, entries);
    });
  }

  return {
    debug: (msg, data) => emit('debug', msg, data),
    info: (msg, data) => emit('info', msg, data),
    warn: (msg, data) => emit('warn', msg, data),
    error: (msg, data) => emit('error', msg, data),
    getEntries: () => readRing(scope),
    clear: async () => writeRing(scope, []),
  };
}
