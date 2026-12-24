import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Courtside Legends is a static site: no server, no database.
// `npm run build` writes plain files to dist/ that any static host can serve
// (Vercel, Netlify, GitHub Pages...).
export default defineConfig({
  // Addresses relative to the page, so the same build works at the root of a
  // site and in a folder of one (aman-pokhariya.github.io/courtside/).
  base: './',
  plugins: [react(), tailwindcss()],
  server: { port: 5190 },
  preview: { port: 4190 },
  build: {
    // three.js is big; it is cached separately so a redeploy of game code
    // doesn't make returning players download the 3D engine again.
    chunkSizeWarningLimit: 1600,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 30 },
            { name: 'three', test: /node_modules[\\/](three|three-stdlib|@react-three|postprocessing|n8ao)[\\/]/, priority: 10 },
          ],
        },
      },
    },
  },
});
