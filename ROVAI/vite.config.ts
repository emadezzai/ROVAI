import { defineConfig } from 'vite';
import { crx } from '@crxjs/vite-plugin';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import manifest from './src/manifest.json' with { type: 'json' };

const __dirname = fileURLToPath(new URL('.', import.meta.url));

// Source maps are ~30 MB with every AI SDK provider bundled; keep them for `npm run dev` (development mode)
// and out of production builds, which are also what the 15 MB bundle-size test measures.
export default defineConfig(({ mode }) => ({
  plugins: [crx({ manifest })],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
      '@shared': resolve(__dirname, 'src/shared'),
    },
  },
  build: {
    modulePreload: false,
    sourcemap: mode === 'development',
    emptyOutDir: true,
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      input: {
        // The side panel page is NOT reachable from the manifest (no
        // side_panel.default_path — that would make the panel global instead of
        // tab-scoped), so it has to be named here or Vite copies it untransformed
        // and the panel loads a blank page.
        sidecar: resolve(__dirname, 'src/sidecar/index.html'),
        overlay: resolve(__dirname, 'src/overlay/index.html'),
        offscreen: resolve(__dirname, 'src/voice/offscreen/offscreen.html'),
        'pdf-offscreen': resolve(__dirname, 'src/pdf/pdf-offscreen.html'),
        onboarding: resolve(__dirname, 'src/onboarding/index.html'),
        export: resolve(__dirname, 'src/export/print.html'),
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
}));
