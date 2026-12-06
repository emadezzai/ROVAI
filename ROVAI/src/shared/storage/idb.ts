export const DB_NAME = 'rovai';
export const DB_VERSION = 6;

export const STORES = {
  conversations: 'conversations',
  messages: 'messages',
  memories: 'memories',
  attachments: 'attachments',
  traces: 'traces',
  // Non-cloneable-to-storage objects (e.g. FileSystemDirectoryHandle for folder sync).
  handles: 'handles',
  // User-defined / overridden skills (slash commands).
  skills: 'skills',
  // Per-skill bundle reference/text/image files (id = `${skillId}:${path}`).
  skillFiles: 'skillFiles',
  // Skill & schedule execution records (018 + 023).
  skillRuns: 'skillRuns',
  // Immutable per-save skill version snapshots (023).
  skillVersions: 'skillVersions',
} as const;

let dbInstance: IDBDatabase | null = null;

export async function openDB(): Promise<IDBDatabase> {
  if (dbInstance) {
    try {
      // Test if still open
      dbInstance.transaction(STORES.conversations, 'readonly');
      return dbInstance;
    } catch {
      dbInstance = null;
    }
  }

  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available in current environment'));
      return;
    }

    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (e) => {
      const db = (e.target as IDBOpenDBRequest).result;
      for (const name of Object.values(STORES)) {
        if (!db.objectStoreNames.contains(name)) {
          const store = db.createObjectStore(name, { keyPath: 'id' });
          if (name === STORES.conversations) {
            store.createIndex('updatedAt', 'updatedAt', { unique: false });
          } else if (name === STORES.messages) {
            store.createIndex('conversationId', 'conversationId', { unique: false });
          } else if (name === STORES.traces) {
            store.createIndex('taskId', 'taskId', { unique: false });
          } else if (name === STORES.skillFiles) {
            store.createIndex('skillId', 'skillId', { unique: false });
          } else if (name === STORES.skillRuns) {
            store.createIndex('skillId', 'skillId', { unique: false });
            store.createIndex('scheduleId', 'scheduleId', { unique: false });
            store.createIndex('startedAt', 'startedAt', { unique: false });
          } else if (name === STORES.skillVersions) {
            store.createIndex('skillId', 'skillId', { unique: false });
            store.createIndex('version', 'version', { unique: false });
          }
        }
      }
    };

    req.onsuccess = () => {
      dbInstance = req.result;
      dbInstance.onversionchange = () => {
        dbInstance?.close();
        dbInstance = null;
      };
      resolve(dbInstance);
    };

    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

export async function idbPut<T>(storeName: string, value: T): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function idbGet<T>(storeName: string, id: string): Promise<T | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(id);
    req.onsuccess = () => resolve((req.result as T) ?? null);
    req.onerror = () => reject(req.error);
  });
}

export async function idbGetAll<T>(storeName: string, query?: IDBKeyRange): Promise<T[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll(query);
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () => reject(req.error);
  });
}

export async function idbGetAllByIndex<T>(
  storeName: string,
  indexName: string,
  key: IDBValidKey,
): Promise<T[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const index = tx.objectStore(storeName).index(indexName);
    const req = index.getAll(key);
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () => reject(req.error);
  });
}

export async function idbDelete(storeName: string, id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function idbClear(storeName: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export const clearStore = idbClear;

export async function idbDeleteByIndex(
  storeName: string,
  indexName: string,
  key: IDBValidKey,
): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const index = store.index(indexName);
    const req = index.getAllKeys(key);
    req.onsuccess = () => {
      for (const k of req.result || []) {
        store.delete(k);
      }
    };
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

