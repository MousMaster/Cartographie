import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@core':    resolve(__dirname, 'src/core'),
      '@modules': resolve(__dirname, 'src/modules'),
      '@app':     resolve(__dirname, 'src/app'),
    },
  },
  server: {
    port: 5174, // different port to coexist with the existing project
  },
});
