import { defineConfig } from 'vite';
export default defineConfig({ build: { target: 'es2022' }, server: { proxy: { '/api/deezer': { target: 'https://api.deezer.com', changeOrigin: true, rewrite: (p) => p.replace('/api/deezer', '') } } } });
