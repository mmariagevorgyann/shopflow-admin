/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' lets the built app run from any sub-path (GitHub Pages serves it at /shopflow-admin/).
export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    // In real-API mode the dev server forwards /api to a locally running ShopFlow backend.
    proxy: { '/api': 'http://localhost:3400' },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    coverage: { include: ['src/**/*.{ts,tsx}'], exclude: ['src/main.tsx', 'src/test/**', 'src/**/*.d.ts'] },
  },
});
