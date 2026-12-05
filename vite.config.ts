import { defineConfig } from 'vite';

// GitHub Pages project page: https://<user>.github.io/grill-master/
export default defineConfig({
  base: '/grill-master/',
  build: {
    target: 'es2020',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1200,
  },
});
