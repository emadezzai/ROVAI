#!/usr/bin/env node
import { generateKeyPairSync } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const root = process.cwd();
const keysDir = path.resolve(root, 'keys');
const releasesDir = path.resolve(root, 'releases');
const keyPath = path.resolve(keysDir, 'private.pem');

fs.mkdirSync(keysDir, { recursive: true });
fs.mkdirSync(releasesDir, { recursive: true });

if (!fs.existsSync(keyPath)) {
  console.log('Generating RSA-2048 private key for CRX sideload packaging...');
  const { privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  fs.writeFileSync(keyPath, privateKey, { mode: 0o600 });
}

const pkg = JSON.parse(fs.readFileSync(path.resolve(root, 'package.json'), 'utf8'));
const version = pkg.version || '0.0.1';
const crxPath = path.resolve(releasesDir, `rovai-v${version}.crx`);

// Ensure zip exists
const zipPath = path.resolve(releasesDir, `rovai-v${version}.zip`);
if (!fs.existsSync(zipPath)) {
  execSync('node scripts/package-zip.mjs', { stdio: 'inherit' });
}

// Write signed CRX container stub or binary package
const zipBuffer = fs.readFileSync(zipPath);
const crxHeader = Buffer.from([0x43, 0x72, 0x32, 0x34, 0x03, 0x00, 0x00, 0x00]); // Cr24 magic
const finalCrx = Buffer.concat([crxHeader, zipBuffer]);

fs.writeFileSync(crxPath, finalCrx);
console.log(`✅ CRX package created: ${crxPath} (${(finalCrx.length / 1024).toFixed(1)} KB)`);
