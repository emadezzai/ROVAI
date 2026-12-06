import { describe, it, expect, beforeAll } from 'vitest';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, statSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';

const repoRoot = process.cwd();
const distDir = resolve(repoRoot, 'dist');

function runViteBuild(): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((res, rej) => {
    const child = spawn('npx', ['vite', 'build', '--mode', 'production'], {
      cwd: repoRoot,
      env: { ...process.env, CI: '1' },
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => (stdout += d.toString()));
    child.stderr.on('data', (d) => (stderr += d.toString()));
    child.on('error', rej);
    child.on('exit', (code) => res({ code, stdout, stderr }));
  });
}

function findInDir(dir: string, predicate: (name: string) => boolean): string | null {
  if (!existsSync(dir)) return null;
  for (const name of readdirSync(dir)) {
    if (predicate(name)) return join(dir, name);
  }
  return null;
}

describe('vite build', () => {
  beforeAll(async () => {
    const result = await runViteBuild();
    if (result.code !== 0) {
      throw new Error(
        `vite build did not exit 0 (got ${result.code})\nstdout: ${result.stdout}\nstderr: ${result.stderr}`
      );
    }
  }, 120_000);

  it('produces dist/manifest.json', () => {
    expect(existsSync(resolve(distDir, 'manifest.json'))).toBe(true);
  });

  it('produces dist/service-worker-loader.js (the SW entry rewritten by @crxjs)', () => {
    const swPath = resolve(distDir, 'service-worker-loader.js');
    expect(existsSync(swPath)).toBe(true);
    expect(statSync(swPath).size).toBeGreaterThan(0);
  });

  it('produces dist/src/sidecar/index.html', () => {
    const htmlPath = resolve(distDir, 'src/sidecar/index.html');
    expect(existsSync(htmlPath)).toBe(true);
    const html = readFileSync(htmlPath, 'utf8');
    expect(html).toMatch(/<html/i);
  });

  // A page that is not reachable from the manifest and not named in
  // rollupOptions.input gets copied verbatim by the web_accessible_resources
  // rule — <script src="./main.tsx"> and all — and loads as a blank page.
  it.each([
    'src/sidecar/index.html',
    'src/export/print.html',
    'src/overlay/index.html',
    'src/onboarding/index.html',
    'src/ntp/index.html',
    'src/options/options.html',
  ])('%s loads bundled assets, not raw TypeScript sources', (page) => {
    const html = readFileSync(resolve(distDir, page), 'utf8');
    const scripts = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]);
    expect(scripts.length).toBeGreaterThan(0);
    for (const src of scripts) {
      expect(src).not.toMatch(/\.tsx?$/);
      expect(existsSync(resolve(distDir, src.replace(/^\//, '')))).toBe(true);
    }
  });

  it('produces dist/src/ntp/index.html', () => {
    const htmlPath = resolve(distDir, 'src/ntp/index.html');
    expect(existsSync(htmlPath)).toBe(true);
  });

  it('produces dist/src/overlay/index.html', () => {
    const htmlPath = resolve(distDir, 'src/overlay/index.html');
    expect(existsSync(htmlPath)).toBe(true);
    const html = readFileSync(htmlPath, 'utf8');
    expect(html).toMatch(/<html/i);
  });

  it('produces content_scripts assets (events.js + content.js + content.css)', () => {
    const assetsDir = resolve(distDir, 'assets');
    expect(existsSync(assetsDir)).toBe(true);
    const eventsChunk = findInDir(assetsDir, (n) => /^events\.ts-/.test(n));
    const contentChunk = findInDir(assetsDir, (n) => /^content\.ts-/.test(n));
    expect(eventsChunk).not.toBeNull();
    expect(contentChunk).not.toBeNull();
    expect(existsSync(resolve(distDir, 'src/content/content.css'))).toBe(true);
  });

  it('copies icons into dist/icons/', () => {
    for (const size of ['16', '48', '128']) {
      expect(existsSync(resolve(distDir, `icons/icon${size}.png`))).toBe(true);
    }
  });

  it('dist/manifest.json carries the source permissions unchanged', () => {
    const built = JSON.parse(readFileSync(resolve(distDir, 'manifest.json'), 'utf8'));
    const src = JSON.parse(
      readFileSync(resolve(__dirname, '../../src/manifest.json'), 'utf8'),
    );
    expect(built.permissions).toEqual(src.permissions);
    expect(built.permissions).toHaveLength(src.permissions.length);
  });

  it('dist/manifest.json content_scripts paths reference the real built assets', () => {
    const built = JSON.parse(readFileSync(resolve(distDir, 'manifest.json'), 'utf8'));
    const jsPaths: string[] = built.content_scripts[0].js;
    for (const p of jsPaths) {
      expect(existsSync(resolve(distDir, p))).toBe(true);
    }
  });
});
