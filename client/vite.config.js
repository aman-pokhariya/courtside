import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Puts the site's public address into index.html, so link previews on
// LinkedIn and WhatsApp can find the preview image. On Vercel the address
// comes from VERCEL_PROJECT_PRODUCTION_URL automatically. Locally it's empty.
function siteUrlPlugin() {
  const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const siteUrl = (process.env.SITE_URL || (vercelHost ? `https://${vercelHost}` : '')).replace(/\/$/, '');
  return {
    name: 'site-url',
    transformIndexHtml: (html) => html.replaceAll('__SITE_URL__', siteUrl),
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), siteUrlPlugin()],
  server: {
    port: 5173,
    // The dev proxy: the browser calls /api/... on port 5173, and Vite forwards
    // it to Express on port 5000. Everything looks like one website, exactly like production.
    // ws: true also forwards WebSocket connections, for the live visitor counter (Part 17).
    proxy: { '/api': { target: 'http://localhost:5000', ws: true } },
  },
  preview: {
    port: 4173,
    proxy: { '/api': { target: 'http://localhost:5000', ws: true } },
  },
  build: {
    // three.js (the 3D view) is about 950 KB. It only downloads when someone
    // opens that view, so its size doesn't slow down the first page load.
    chunkSizeWarningLimit: 1000,
    rolldownOptions: {
      output: {
        // Puts big libraries in their own files. They rarely change, so after
        // you redeploy, returning visitors' browsers can reuse the cached copies.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 30 },
            { name: 'router', test: /node_modules[\\/]react-router[\\/]/, priority: 20 },
            { name: 'data', test: /node_modules[\\/](@tanstack|axios)[\\/]/, priority: 10 },
            { name: 'icons', test: /node_modules[\\/]react-icons[\\/]/, priority: 10 },
            // three.js and its React helpers. Only the 3D view uses them, so this file
            // downloads only when someone opens it (Part 19).
            { name: 'three', test: /node_modules[\\/](three|three-stdlib|@react-three)[\\/]/, priority: 10 },
          ],
        },
      },
    },
  },
});
