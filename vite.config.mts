import path from 'node:path';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

const web = path.resolve(import.meta.dirname, 'web');

// Two pages: the landing page for visitors and the app for signed-in users.
// Express serves the result from dist/ (see src/routes/dashboard.js).
export default defineConfig({
  root: web,
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.join(web, 'src') } },
  build: {
    outDir: path.resolve(import.meta.dirname, 'dist'),
    emptyOutDir: true,
    rollupOptions: { input: { index: path.join(web, 'index.html'), landing: path.join(web, 'landing.html') } },
  },
});
