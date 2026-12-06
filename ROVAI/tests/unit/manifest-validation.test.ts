import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

describe('23.T5 — Test: manifest validation', () => {
  it('validates manifest.json meets Chrome MV3 production store specifications', () => {
    const manifestPath = resolve(__dirname, '../../src/manifest.json');
    expect(existsSync(manifestPath)).toBe(true);

    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

    expect(manifest.manifest_version).toBe(3);
    expect(manifest.name).toMatch(/(ROVAI|ROVAI)/);
    expect(manifest.version).toBeDefined();
    expect(manifest.background?.service_worker).toBeDefined();

    // Verify icons declared in manifest exist on disk
    if (manifest.icons) {
      for (const iconRel of Object.values(manifest.icons) as string[]) {
        const iconPath = resolve(__dirname, '../../', iconRel);
        expect(existsSync(iconPath)).toBe(true);
      }
    }

    // Verify essential permissions
    expect(manifest.permissions).toContain('storage');
    expect(manifest.permissions).toContain('tabs');
    expect(manifest.permissions).toContain('sidePanel');
  });
});
