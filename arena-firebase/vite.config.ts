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
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'react-vendor', test: /[\\/]node_modules[\\/](?:react|react-dom|scheduler)[\\/]/, priority: 40 },
            { name: 'router-vendor', test: /[\\/]node_modules[\\/](?:react-router|react-router-dom|@remix-run)[\\/]/, priority: 35 },
            { name: 'firebase-vendor', test: /[\\/]node_modules[\\/](?:firebase|@firebase)[\\/]/, priority: 35 },
            { name: 'chart-vendor', test: /[\\/]node_modules[\\/](?:recharts|d3-[^\\/]+)[\\/]/, priority: 30 },
            { name: 'radix-vendor', test: /[\\/]node_modules[\\/]@radix-ui[\\/]/, priority: 20 },
            { name: 'icons-vendor', test: /[\\/]node_modules[\\/]lucide-react[\\/]/, priority: 15 },
          ],
        },
      },
    },
  },
  esbuild: { drop: mode === 'production' ? ['console', 'debugger'] : [] },
}));
