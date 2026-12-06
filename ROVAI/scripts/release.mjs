#!/usr/bin/env node
import { execSync } from 'node:child_process';

console.log('🚀 Starting ROVAI Release Process...\n');

try {
  console.log('1. Verifying tests and types...');
  execSync('npm run verify', { stdio: 'inherit' });

  console.log('\n2. Building clean production assets...');
  execSync('npm run build', { stdio: 'inherit' });

  console.log('\n3. Generating changelog...');
  execSync('node scripts/changelog.mjs', { stdio: 'inherit' });

  console.log('\n4. Creating distribution packages...');
  execSync('node scripts/package-zip.mjs', { stdio: 'inherit' });
  execSync('node scripts/package-crx.mjs', { stdio: 'inherit' });

  console.log('\n✨ Release completed successfully! Packages are ready in releases/');
} catch (err) {
  console.error('\n❌ Release process failed:', err.message);
  process.exit(1);
}
