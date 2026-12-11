import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: '/static/mechub/',
  build: {
    outDir: 'static/mechub',
    emptyOutDir: true,
  },
});
