#!/usr/bin/env node
import { execSync } from 'node:child_process';

console.log('🚀 Running CI Test Pipeline...');

try {
  console.log('\n--- 1. Typecheck ---');
  execSync('npm run typecheck', { stdio: 'inherit' });

  console.log('\n--- 2. Linter ---');
  execSync('npm run lint', { stdio: 'inherit' });

  console.log('\n--- 3. Extension Production Build ---');
  execSync('npm run build', { stdio: 'inherit' });

  console.log('\n--- 4. Unit & File Tests ---');
  execSync('npm run test:unit', { stdio: 'inherit' });

  console.log('\n--- 5. Playwright Integration Tests ---');
  execSync('npm run test:integration', { stdio: 'inherit' });

  console.log('\n--- 6. LLM Evaluation Tests ---');
  execSync('npm run test:llm', { stdio: 'inherit' });

  console.log('\n🎉 CI pipeline passed completely!');
} catch (err) {
  console.error('\n❌ CI pipeline failed:', err.message);
  process.exit(1);
}
