#!/usr/bin/env node
// Test script for LLM / agent real action runner

import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

console.log('Running LLM / Agent DOM actions test harness...');

const vitestBin = resolve(process.cwd(), 'node_modules/.bin/vitest');
const res = spawnSync(vitestBin, ['run', 'tests/llm/'], {
  stdio: 'inherit',
});

if (res.status !== 0) {
  process.exit(res.status ?? 1);
}

console.log('LLM DOM actions tests completed successfully.');
