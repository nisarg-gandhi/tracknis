import { defineConfig } from 'vite';
export default defineConfig({ root: 'tools/lab', publicDir: '../../public', server: { port: 4350, strictPort: true, fs: { allow: ['../..'] } }, worker: { format: 'es' }, build: { target: 'es2022' }, esbuild: { target: 'es2022' } });
