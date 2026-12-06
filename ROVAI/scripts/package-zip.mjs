#!/usr/bin/env node
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const distDir = path.resolve(root, 'dist');
const releasesDir = path.resolve(root, 'releases');

if (!fs.existsSync(distDir)) {
  console.log('dist/ not found, building first...');
  execSync('npm run build', { stdio: 'inherit' });
}

fs.mkdirSync(releasesDir, { recursive: true });

const pkg = JSON.parse(fs.readFileSync(path.resolve(root, 'package.json'), 'utf8'));
const version = pkg.version || '0.0.1';

const zipName = `rovai-v${version}.zip`;
const zipPath = path.resolve(releasesDir, zipName);
const latestZipPath = path.resolve(releasesDir, 'rovai.zip');

if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);
if (fs.existsSync(latestZipPath)) fs.unlinkSync(latestZipPath);

console.log(`📦 Packaging dist/ into ${zipName}...`);

// Use native zip command from inside dist directory
execSync(`cd "${distDir}" && zip -r -9 "${zipPath}" ./*`, { stdio: 'inherit' });
fs.copyFileSync(zipPath, latestZipPath);

const size = fs.statSync(zipPath).size;
console.log(`✅ Package created successfully: ${zipPath} (${(size / 1024).toFixed(1)} KB)`);
console.log(`✅ Latest symlink/copy: ${latestZipPath}`);
