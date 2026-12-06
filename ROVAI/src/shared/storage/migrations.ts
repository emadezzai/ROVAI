import * as local from './local';
import { openDB } from './idb';

export interface Migration {
  from: number;
  to: number;
  up: () => Promise<void>;
}

export const migrations: Migration[] = [
  {
    from: 0,
    to: 1,
    up: async () => {
      // Initialize IndexedDB schema & default collections
      await openDB();
    },
  },
];

export async function runMigrations(): Promise<number> {
  const version = (await local.get<number>('schemaVersion')) || 0;
  let currentVersion = version;

  for (const m of migrations) {
    if (currentVersion < m.to) {
      await m.up();
      await local.set('schemaVersion', m.to);
      currentVersion = m.to;
    }
  }

  return currentVersion;
}
