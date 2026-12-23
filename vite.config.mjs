import { defineConfig } from 'vite';

// Relative base so the built app works from any static subpath
// (e.g. GitHub Pages project pages served under /chess/).
export default defineConfig({
  base: './',
});
