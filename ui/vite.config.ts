import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/** Writes precache.js, which public/sw.js reads: the files to save on install, and a name for this build. */
function precacheList(): Plugin {
  return {
    name: 'precache-list',
    apply: 'build',
    generateBundle(_options, bundle) {
      // index.html is saved as '/', the address the app is opened at
      const files = Object.keys(bundle).filter(name => name !== 'index.html' && !name.endsWith('.map')).sort();
      const urls = ['/', '/manifest.json', '/icons/icon.svg', '/icons/icon-192.png', ...files.map(name => `/${name}`)];
      // the asset names carry hashes of their contents, so their list names the build
      const build = [...urls.join()].reduce((hash, c) => (Math.imul(hash, 31) + c.charCodeAt(0)) >>> 0, 0).toString(36);
      this.emitFile({
        type: 'asset',
        fileName: 'precache.js',
        source: `self.BUILD = '${build}';\nself.PRECACHE = ${JSON.stringify(urls)};\n`,
      });
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), precacheList()],
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
  build: {
    // Three.js is isolated in a lazy vendor chunk; warn if chunks grow beyond that baseline.
    chunkSizeWarningLimit: 525,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/three/')) {
            return 'three';
          }
        }
      }
    }
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    watch: false,
    exclude: ['**/node_modules/**', '**/dist/**', 'e2e/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      exclude: [
        'node_modules/',
        'src/test/setup.ts',
        '**/*.test.{ts,tsx}',
        '**/*.spec.{ts,tsx}',
      ]
    }
  }
});
