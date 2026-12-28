import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// The browser only ever talks to its OWN origin (/api/...). In development
// Vite forwards that to the backend; in production nginx does. Result: no CORS,
// and the browser never needs to know the backend's address.
const proxyTarget = process.env.VITE_PROXY_TARGET ?? 'http://localhost:8000';

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: {
    port: 3000,
    strictPort: true, // fail loudly instead of silently picking another port
    // Docker on Windows doesn't send file-change events, so poll when asked.
    watch: process.env.VITE_USE_POLLING === 'true' ? { usePolling: true, interval: 300 } : undefined,
    proxy: { '/api': { target: proxyTarget, changeOrigin: true } },
  },
  preview: { port: 3000 },
  build: { target: 'es2022', sourcemap: false }, // no source maps shipped to visitors
  test: { environment: 'jsdom', include: ['src/**/*.test.{ts,tsx}'] },
});