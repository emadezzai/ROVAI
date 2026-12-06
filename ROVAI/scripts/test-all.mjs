#!/usr/bin/env node
import { execSync } from 'node:child_process';

console.log('🧪 Running unified test harness...\n');

try {
  console.log('📁 1. Unit tests (vitest)...');
  execSync('npm run test:unit', { stdio: 'inherit' });

  console.log('\n🔧 2. Integration tests (playwright)...');
  execSync('npm run test:integration', { stdio: 'inherit' });

  console.log('\n🤖 3. LLM tests...');
  execSync('npm run test:llm', { stdio: 'inherit' });

  console.log('\n✅ All test suites completed successfully!');
} catch (err) {
  console.error('\n❌ Test suite failed:', err.message);
  process.exit(1);
}
