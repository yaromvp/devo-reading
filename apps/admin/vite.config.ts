import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
  },
  build: {
    target: 'es2023',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('@supabase')) {
            return 'vendor-supabase';
          }
          if (id.includes('bibleVerseCounts') || id.includes('planCms')) {
            return 'cms-shared';
          }
          return undefined;
        },
      },
    },
  },
});
