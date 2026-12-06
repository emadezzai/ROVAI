#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const root = resolve(__dirname, '..');

const isWatch = process.argv.includes('--watch');
const mode = isWatch ? 'development' : 'production';

console.log(`[ROVAI/dev] starting vite build (mode=${mode})…`);

const args = ['build', '--mode', mode];
if (isWatch) args.push('--watch');

const child = spawn('npx', ['vite', ...args], {
  cwd: root,
  stdio: 'inherit',
  env: process.env,
});

child.on('exit', (code) => {
  if (code === 0) {
    const distManifest = resolve(root, 'dist/manifest.json');
    if (existsSync(distManifest)) {
      const size = statSync(distManifest).size;
      console.log(`[ROVAI/dev] build ok — dist/manifest.json (${size} bytes)`);
    }
    if (isWatch) {
      console.log('[ROVAI/dev] watching for changes…');
      console.log('[ROVAI/dev] reload extension at chrome://extensions/');
    }
  } else {
    console.error(`[ROVAI/dev] build failed with exit code ${code}`);
    process.exit(code ?? 1);
  }
});

child.on('error', (err) => {
  console.error('[ROVAI/dev] failed to start vite:', err.message);
  process.exit(1);
});

process.on('SIGINT', () => {
  child.kill('SIGINT');
  process.exit(0);
});
