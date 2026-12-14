import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

// The original UI imports data hooks from '@arena/firebase-data'. We keep every UI
// file untouched and swap that module for a Firebase-backed implementation.
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  resolve: {
    alias: {
      '@arena/firebase-data': path.resolve(__dirname, 'src/firebase/shim.ts'),
      '@': path.resolve(__dirname, 'src'),
    },
  },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 900,
    minify: 'esbuild',
  },
  esbuild: { drop: mode === 'production' ? ['console', 'debugger'] : [] },
}));
