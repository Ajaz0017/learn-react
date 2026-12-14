import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

/** Runs the Vercel /api function inside the Vite dev server, so `npm run dev:web` just works. */
function localApi() {
  return {
    name: 'local-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url.startsWith('/api/')) return next();
        try {
          const mod = await server.ssrLoadModule('/server/router.js');
          await mod.handle(req, res);
        } catch (err) {
          console.error(err);
          res.statusCode = 500;
          res.end(JSON.stringify({ error: String(err?.message || err) }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  Object.assign(process.env, loadEnv(mode, process.cwd(), ''));
  return {
    plugins: [
      react(),
      tailwindcss(),
      localApi(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.png', 'apple-touch-icon.png'],
        manifest: {
          name: 'Us — Private Chat',
          short_name: 'Us',
          description: 'A private chat just for the two of us',
          theme_color: '#0b0614',
          background_color: '#0b0614',
          display: 'standalone',
          orientation: 'portrait',
          start_url: '/',
          icons: [
            { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
          globIgnores: ['**/vision_wasm*'],
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//],
          runtimeCaching: [
            {
              // MediaPipe wasm + face model: big, never change -> cache forever
              urlPattern: ({ url }) =>
                url.pathname.includes('vision_wasm') || url.hostname === 'storage.googleapis.com',
              handler: 'CacheFirst',
              options: { cacheName: 'face-filters', expiration: { maxEntries: 6 } },
            },
            {
              urlPattern: ({ url }) => url.hostname === 'res.cloudinary.com' && url.pathname.includes('/image/upload/'),
              handler: 'CacheFirst',
              options: { cacheName: 'chat-images', expiration: { maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 60 } },
            },
            {
              urlPattern: ({ url }) => url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com',
              handler: 'StaleWhileRevalidate',
              options: { cacheName: 'fonts' },
            },
          ],
        },
      }),
    ],
    build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
  };
});
