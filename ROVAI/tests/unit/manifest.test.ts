import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const repoRoot = process.cwd();
const manifestPath = resolve(repoRoot, 'src/manifest.json');
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as any;

const EXPECTED_PERMISSIONS = [
  'activeTab',
  'alarms',
  'bookmarks',
  'browsingData',
  'clipboardWrite',
  'contextMenus',
  'cookies',
  'debugger',
  'downloads',
  'downloads.ui',
  'geolocation',
  'history',
  'identity',
  'notifications',
  'offscreen',
  'scripting',
  'sessions',
  'sidePanel',
  'storage',
  'tabGroups',
  'tabs',
  'webNavigation',
];

describe('manifest.json', () => {
  beforeAll(() => {
    expect(manifest, 'manifest.json must be readable').toBeDefined();
  });

  it('uses manifest_version 3', () => {
    expect(manifest.manifest_version).toBe(3);
  });

  it('declares exactly the permissions the code uses — nothing more', () => {
    expect(manifest.permissions).toBeDefined();
    expect(manifest.permissions).toHaveLength(EXPECTED_PERMISSIONS.length);
    for (const perm of EXPECTED_PERMISSIONS) {
      expect(manifest.permissions).toContain(perm);
    }
  });

  it('declares content_scripts: main entry on all urls + Docs main-world shim', () => {
    expect(Array.isArray(manifest.content_scripts)).toBe(true);
    const cs = manifest.content_scripts[0];
    expect(cs.matches).toContain('<all_urls>');
    expect(cs.js).toEqual(
      expect.arrayContaining(['src/content/content.ts'])
    );
    expect(cs.run_at).toBe('document_start');

    // The input barrier / overlay script runs in every frame — like ROVAI's
    // events.js, which attaches per-window listeners so user input inside
    // iframes is blocked too. The overlay DOM itself mounts top-frame only.
    const events = manifest.content_scripts.find(
      (s: { js?: string[] }) => s.js?.includes('src/content/events.ts'),
    );
    expect(events, 'events.ts all-frames content script').toBeDefined();
    expect(events.all_frames).toBe(true);

    const gdocs = manifest.content_scripts.find(
      (s: { matches?: string[] }) => s.matches?.some((m: string) => m.includes('docs.google.com')),
    );
    expect(gdocs, 'Google Docs main-world content script').toBeDefined();
    expect(gdocs.world).toBe('MAIN');
    expect(gdocs.js).toContain('src/content/gdocs-main.ts');
  });

  // A default_path registers a global panel entry that outranks the per-tab
  // enabled:false, so the panel shows on every tab. The SW registers the path
  // per tab instead — see src/background/sidepanel.ts.
  it('declares no side_panel default_path, keeping the panel tab-scoped', () => {
    expect(manifest.side_panel).toBeUndefined();
    expect(manifest.permissions).toContain('sidePanel');
  });

  it('overrides newtab with src/ntp/index.html', () => {
    expect(manifest.chrome_url_overrides).toBeDefined();
    expect(manifest.chrome_url_overrides.newtab).toBe('src/ntp/index.html');
  });

  it('declares no externally_connectable and limits web_accessible_resources to overlay/inline', () => {
    expect(manifest.externally_connectable).toBeUndefined();
    expect(Array.isArray(manifest.web_accessible_resources)).toBe(true);
    const resources = manifest.web_accessible_resources[0];
    expect(resources.resources).toEqual(['src/overlay/*', 'src/inline/*']);
    expect(resources.resources).not.toContain('src/sidecar/*');
    expect(resources.matches).toContain('<all_urls>');
  });

  it('declares a background service worker', () => {
    expect(manifest.background).toBeDefined();
    expect(manifest.background.service_worker).toBe('src/background/sw.ts');
    expect(manifest.background.type).toBe('module');
  });

  it('declares three icons (16, 48, 128)', () => {
    expect(manifest.icons).toBeDefined();
    expect(manifest.icons['16']).toBe('icons/icon16.png');
    expect(manifest.icons['48']).toBe('icons/icon48.png');
    expect(manifest.icons['128']).toBe('icons/icon128.png');
  });

  it('declares keyboard commands including open-sidecar and ask-quick', () => {
    expect(manifest.commands).toBeDefined();
    expect(manifest.commands['open-sidecar']).toBeDefined();
    expect(manifest.commands['ask-quick']).toBeDefined();
  });

  it('every user-defined command has a description (Chrome MV3 requirement)', () => {
    const commands = manifest.commands as Record<string, { description?: string }>;
    const userCommands = Object.entries(commands).filter(([k]) => k !== '_execute_action');
    expect(userCommands.length).toBeGreaterThan(0);
    for (const [name, def] of userCommands) {
      expect(def.description, `command ${name} missing description`).toBeTruthy();
      expect(typeof def.description).toBe('string');
      expect(def.description!.length).toBeGreaterThan(0);
    }
  });

  it('exclude_matches uses only valid Chrome match schemes', () => {
    const validSchemes = /^(https?|file|ftp|urn|wss?):/;
    const css = manifest.content_scripts as Array<{ exclude_matches?: string[] }>;
    for (const cs of css) {
      for (const m of cs.exclude_matches ?? []) {
        expect(m).toMatch(validSchemes);
      }
    }
  });

  it('declares content_scripts CSS files directly without broken relative @import', () => {
    const cs = manifest.content_scripts[0] as { css?: string[] };
    expect(cs.css).toEqual(
      expect.arrayContaining([
        'src/content/content.css',
        'src/inline/popover.css',
        'src/overlay/styles/overlay.css',
      ]),
    );
    for (const cssRel of cs.css ?? []) {
      const fullPath = resolve(repoRoot, cssRel);
      expect(existsSync(fullPath), `${cssRel} must exist on disk`).toBe(true);
      const cssText = readFileSync(fullPath, 'utf8');
      expect(cssText, `${cssRel} must not use relative @import in MV3 content scripts`).not.toMatch(
        /@import\s+['"]\./,
      );
    }
  });
});
