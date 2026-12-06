import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const includeLlm = process.argv.some((a) => a.includes('tests/llm'));

export default defineConfig({
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
      '@shared': resolve(__dirname, 'src/shared'),
    },
  },
  test: {
    globals: true,
    // Live LLM tests call stream() directly, so they need the model resolver the service worker registers.
    setupFiles: includeLlm ? ['tests/llm/setup.ts'] : [],
    environment: 'jsdom',
    include: includeLlm
      ? ['tests/llm/**/*.{test,spec}.{ts,tsx}']
      : ['tests/unit/**/*.{test,spec}.{ts,tsx}'],
    exclude: ['node_modules', 'dist', 'tests/integration/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/manifest.json', 'src/**/*.d.ts'],
    },
  },
});
