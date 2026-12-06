#!/usr/bin/env node
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const changelogPath = path.resolve(root, 'CHANGELOG.md');

let log = '';
try {
  log = execSync('git log -n 25 --pretty=format:"* %s (%h)"', { encoding: 'utf8' });
} catch {
  log = '* Initial release';
}

const pkg = JSON.parse(fs.readFileSync(path.resolve(root, 'package.json'), 'utf8'));
const version = pkg.version || '0.0.1';

const entry = `## [v${version}] - ${new Date().toISOString().split('T')[0]}\n\n${log}\n\n`;

let existing = '';
if (fs.existsSync(changelogPath)) {
  existing = fs.readFileSync(changelogPath, 'utf8');
}

fs.writeFileSync(changelogPath, entry + existing, 'utf8');
console.log(`✅ Changelog updated at: ${changelogPath}`);
