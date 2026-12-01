import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  esbuild: {
    jsx: 'automatic',
  },
  test: {
    exclude: ['**/node_modules/**', '**/e2e/**'],
    environmentMatchGlobs: [['test/**/*.spec.tsx', 'jsdom']],
    testTimeout: 15_000,
  },
  resolve: {
    alias: {
      '@': __dirname,
    },
  },
});
