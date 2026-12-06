#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { existsSync, statSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const root = resolve(__dirname, '..');
const distDir = resolve(root, 'dist');

console.log('[ROVAI/build] running vite build…');

const child = spawn('npx', ['vite', 'build', '--mode', 'production'], {
  cwd: root,
  stdio: 'inherit',
  env: process.env,
});

child.on('exit', (code) => {
  if (code !== 0) {
    console.error(`[ROVAI/build] vite build failed (exit ${code})`);
    process.exit(code ?? 1);
  }

  if (!existsSync(distDir)) {
    console.error('[ROVAI/build] expected dist/ not found after build');
    process.exit(1);
  }

  let totalBytes = 0;
  const topEntries = readdirSync(distDir, { withFileTypes: true })
    .filter((d) => d.isFile() || d.isDirectory())
    .map((d) => {
      const p = join(distDir, d.name);
      const size = d.isFile() ? statSync(p).size : dirSize(p);
      totalBytes += size;
      return { name: d.name, size };
    })
    .sort((a, b) => b.size - a.size);

  console.log('');
  console.log('[ROVAI/build] dist/ contents (top entries):');
  for (const e of topEntries.slice(0, 15)) {
    console.log(`  ${String(e.size).padStart(10)}  ${e.name}`);
  }
  console.log(`  ${String(totalBytes).padStart(10)}  TOTAL`);
  console.log('');
  console.log('[ROVAI/build] done — load dist/ as unpacked extension');
});

function dirSize(dir) {
  let sum = 0;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    try {
      const s = statSync(p);
      sum += s.isDirectory() ? dirSize(p) : s.size;
    } catch {
      // ignore unreadable entries
    }
  }
  return sum;
}

child.on('error', (err) => {
  console.error('[ROVAI/build] failed to start vite:', err.message);
  process.exit(1);
});
