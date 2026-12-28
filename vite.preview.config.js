// Builds only the Tension prototype, for the private phone preview.
import { defineConfig } from 'vite';
export default defineConfig({ root: 'concepts/tension', base: './', build: { outDir: '../../dist-preview', emptyOutDir: true, target: 'es2022' } });
