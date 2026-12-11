import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
export default defineConfig({ plugins:[react()], resolve:{ alias:{ '@':path.resolve(__dirname,'src'), '@uibakery/data':path.resolve(__dirname,'src/firebase/uibakery-compat.ts') } }, build:{outDir:'dist', emptyOutDir:true} });
