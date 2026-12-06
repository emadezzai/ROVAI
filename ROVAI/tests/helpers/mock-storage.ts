/* eslint-disable @typescript-eslint/no-explicit-any */
export function createMockStorageArea() {
  const data = new Map<string, any>();

  return {
    get: async (key: string | string[] | null) => {
      if (key === null) {
        return Object.fromEntries(data.entries());
      }
      if (Array.isArray(key)) {
        const res: Record<string, any> = {};
        for (const k of key) {
          if (data.has(k)) res[k] = data.get(k);
        }
        return res;
      }
      return { [key]: data.get(key) };
    },
    set: async (obj: Record<string, any>) => {
      for (const [k, v] of Object.entries(obj)) {
        data.set(k, v);
      }
    },
    remove: async (keys: string | string[]) => {
      const list = Array.isArray(keys) ? keys : [keys];
      for (const k of list) {
        data.delete(k);
      }
    },
    clear: async () => {
      data.clear();
    },
    _raw: data,
  };
}

export function mockChromeStorage() {
  const local = createMockStorageArea();
  const session = createMockStorageArea();
  const sync = createMockStorageArea();

  const mockChrome = {
    storage: {
      local,
      session,
      sync,
    },
    runtime: {
      sendMessage: async () => {},
      onMessage: {
        addListener: () => {},
        removeListener: () => {},
        hasListener: () => false,
      },
      getURL: (path: string) => `chrome-extension://mock-id/${path}`,
    },
  };

  (globalThis as any).chrome = mockChrome;
  return mockChrome;
}
