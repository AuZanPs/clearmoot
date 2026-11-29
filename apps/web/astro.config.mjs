import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

/**
 * One static app shell; React Router owns every path in the browser. In
 * production the API Worker serves dist/ with a single-page fallback. In dev
 * the same fallback is copied here, and React Fast Refresh's preamble is added
 * because the app mounts from a module script rather than an island.
 */
const spaShell = {
  name: 'clearmoot:spa-shell',
  hooks: {
    'astro:config:setup': ({ command, injectScript }) => {
      if (command !== 'dev') return;
      injectScript(
        'page',
        `import { injectIntoGlobalHook } from "/@react-refresh";
injectIntoGlobalHook(window);
window.$RefreshReg$ = () => {};
window.$RefreshSig$ = () => (type) => type;`,
      );
    },
    'astro:server:setup': ({ server }) => {
      server.middlewares.use((req, _res, next) => {
        const path = (req.url ?? '/').split('?')[0];
        const isPage = req.headers.accept?.includes('text/html') && !path.includes('.');
        if (isPage && path !== '/') req.url = '/';
        next();
      });
    },
  },
};

export default defineConfig({
  output: 'static',
  integrations: [react(), spaShell],
  devToolbar: { enabled: false },
  server: { port: Number(process.env.PORT ?? 5173) },
  vite: {
    plugins: [tailwindcss()],
    envPrefix: ['PUBLIC_'],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: {
      strictPort: true,
      proxy: { '/api': 'http://localhost:8787' },
    },
    build: { assetsInlineLimit: 0 },
  },
});
