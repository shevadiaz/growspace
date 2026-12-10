import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  publicDir: false,
  build: {
    outDir: 'public',
  },
  server: {
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
});
