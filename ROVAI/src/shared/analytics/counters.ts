export class CounterManager {
  private getStorage(): chrome.storage.StorageArea | null {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      return chrome.storage.local;
    }
    return null;
  }

  async increment(name: string, value: number = 1): Promise<void> {
    const storage = this.getStorage();
    if (!storage) return;

    const today = new Date().toISOString().split('T')[0];
    const key = `counter:${today}:${name}`;
    const res = await storage.get(key);
    const current = res && typeof res[key] === 'number' ? res[key] : 0;
    await storage.set({ [key]: current + value });
  }

  async get(name: string, date?: string): Promise<number> {
    const storage = this.getStorage();
    if (!storage) return 0;

    const day = date || new Date().toISOString().split('T')[0];
    const key = `counter:${day}:${name}`;
    const res = await storage.get(key);
    return res && typeof res[key] === 'number' ? res[key] : 0;
  }

  async getTimeSeries(
    name: string,
    days: number = 7,
  ): Promise<Array<{ date: string; value: number }>> {
    const result: Array<{ date: string; value: number }> = [];
    for (let i = days - 1; i >= 0; i--) {
      const date = new Date(Date.now() - i * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
      const value = await this.get(name, date);
      result.push({ date, value });
    }
    return result;
  }

  async clear(name?: string): Promise<void> {
    const storage = this.getStorage();
    if (!storage) return;

    const all = await storage.get(null);
    const toRemove: string[] = [];
    for (const k of Object.keys(all || {})) {
      if (k.startsWith('counter:')) {
        if (!name || k.endsWith(`:${name}`)) {
          toRemove.push(k);
        }
      }
    }
    if (toRemove.length > 0) {
      await storage.remove(toRemove);
    }
  }
}

export const counterManager = new CounterManager();
