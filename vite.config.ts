import fs from 'fs';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Cloudflare Workers Static Assets (`not_found_handling = "single-page-application"`
 * + `html_handling = "auto-trailing-slash"`) handles SPA routing natively and rejects
 * legacy `/* /index.html 200` `_redirects` files with infinite-loop error [code: 100324].
 * This safeguard guarantees `dist/_redirects` is never emitted even if reintroduced by a merge.
 */
function stripConflictingCloudflareRedirects(): Plugin {
  return {
    name: 'strip-conflicting-cloudflare-redirects',
    apply: 'build',
    closeBundle() {
      const distRedirects = path.resolve(process.cwd(), 'dist', '_redirects');
      if (fs.existsSync(distRedirects)) {
        fs.rmSync(distRedirects, { force: true });
      }
    },
  };
}

export default defineConfig(() => {
    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
        hmr: false,
      },
      plugins: [
        react(),
        tailwindcss(),
        stripConflictingCloudflareRedirects()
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
