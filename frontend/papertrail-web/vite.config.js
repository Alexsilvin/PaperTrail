import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the API gateway runs on :8080. Proxying /v1 keeps requests same-origin (no CORS setup).
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    proxy: { '/v1': { target: process.env.VITE_API_PROXY || 'http://localhost:8080', changeOrigin: true } },
  },
});
