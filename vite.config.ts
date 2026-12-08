import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  // Capacitor loads the build from file:// inside the WebView, which requires
  // relative asset paths. The web build uses root paths for standard hosting.
  const isCapacitor = mode === 'capacitor';

  return {
    plugins: [react()],
    base: isCapacitor ? './' : '/',
    build: {
      target: 'es2019',
      outDir: 'dist',
      assetsInlineLimit: 8192,
      chunkSizeWarningLimit: 900,
    },
    server: {
      host: true,
      port: 5180,
    },
    test: {
      environment: 'jsdom',
      include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
      globals: true,
      testTimeout: 20000,
    },
  };
});
