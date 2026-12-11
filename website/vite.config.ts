import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

// UI files are the original ones; '@arena/firebase-data' is swapped for the Firebase-backed shim.
export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@arena/firebase-data': path.resolve(__dirname, 'src/firebase/shim.ts'), '@': path.resolve(__dirname, 'src') } },
});
