import fs from 'fs';
import path from 'path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Cloudflare Workers Static Assets (`not_found_handling = "single-page-application"`)
 * handles SPA routing natively and rejects legacy `/* /index.html 200` `_redirects` files
 * with infinite-loop error [code: 100324]. This safeguard guarantees `dist/_redirects`
 * is never emitted even if reintroduced by a merge.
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

function readFallbackFirebaseConfig(): Record<string, string> {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, 'utf-8')) as Record<string, string>;
    }
  } catch {
    // Ignore malformed or missing local fallback config
  }
  return {};
}

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, process.cwd(), '');
    const fbFallback = readFallbackFirebaseConfig();

    const envOrFallback = (key: string, fallbackValue: string = '') =>
      JSON.stringify((env[key] || process.env[key] || fallbackValue || '').trim());

    return {
      define: {
        'import.meta.env.VITE_FIREBASE_API_KEY': envOrFallback('VITE_FIREBASE_API_KEY', fbFallback.apiKey),
        'import.meta.env.VITE_FIREBASE_AUTH_DOMAIN': envOrFallback('VITE_FIREBASE_AUTH_DOMAIN', fbFallback.authDomain),
        'import.meta.env.VITE_FIREBASE_PROJECT_ID': envOrFallback('VITE_FIREBASE_PROJECT_ID', fbFallback.projectId),
        'import.meta.env.VITE_FIREBASE_STORAGE_BUCKET': envOrFallback('VITE_FIREBASE_STORAGE_BUCKET', fbFallback.storageBucket),
        'import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID': envOrFallback('VITE_FIREBASE_MESSAGING_SENDER_ID', fbFallback.messagingSenderId),
        'import.meta.env.VITE_FIREBASE_APP_ID': envOrFallback('VITE_FIREBASE_APP_ID', fbFallback.appId),
        'import.meta.env.VITE_FIREBASE_DATABASE_ID': envOrFallback('VITE_FIREBASE_DATABASE_ID', fbFallback.firestoreDatabaseId || '(default)'),
        'import.meta.env.VITE_ADMIN_UID': envOrFallback('VITE_ADMIN_UID', ''),
        'import.meta.env.VITE_ADMIN_EMAIL': envOrFallback('VITE_ADMIN_EMAIL', ''),
      },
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
