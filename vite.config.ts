import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
        hmr: false,
      },
      plugins: [
        react(),
        tailwindcss()
      ],
      resolve: {
        alias: {
          '@': path.resolve(process.cwd(), '.'),
        }
      },
      build: {
        rollupOptions: {
          input: {
            main: path.resolve(process.cwd(), 'index.html'),
          },
          output: {
            manualChunks(id) {
              if (!id.includes('node_modules')) return;
              if (id.includes('firebase')) return 'firebase-vendor';
              if (id.includes('recharts') || id.includes('d3-')) return 'charts-vendor';
              if (id.includes('jspdf') || id.includes('html2canvas') || id.includes('xlsx') || id.includes('jsqr')) {
                return 'admin-tools-vendor';
              }
              if (id.includes('motion') || id.includes('framer-motion')) return 'motion-vendor';
              if (id.includes('lucide-react')) return 'icons-vendor';
              return 'vendor';
            }
          }
        },
        outDir: 'dist',
        emptyOutDir: true,
        target: 'esnext'
      }
    };
});
