// npm run build:share -> dist-share/index.html: one self-contained file that opens by double-click.
// (Browsers block a normal build's separate module files on file://.) It contains your stats: share it privately.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** Move the built script and stylesheet into index.html. */
const inlineAll = () => ({
  name: 'inline-all',
  enforce: 'post',
  generateBundle(_, bundle) {
    const page = bundle['index.html'];
    let html = String(page.source);
    for (const [name, file] of Object.entries(bundle)) {
      if (name.endsWith('.js')) {
        // Vite fills in __VITE_PRELOAD__ after this hook; with one file there is nothing to preload.
        const code = file.code
          .replaceAll('__VITE_PRELOAD__', 'void 0')
          .replace(/<\/script/gi, '<\\/script')
          .replace(/<!--/g, '<\\!--');
        html = html.replace(/<script type="module"[^>]*src="[^"]*"[^>]*><\/script>/, () => `<script type="module">${code}</script>`);
        delete bundle[name];
      } else if (name.endsWith('.css')) {
        html = html.replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${file.source}</style>`);
        delete bundle[name];
      }
    }
    page.source = html;
  },
});

export default defineConfig({
  plugins: [react(), tailwindcss(), inlineAll()],
  build: {
    outDir: 'dist-share',
    assetsInlineLimit: 100_000_000, // fonts too
    cssCodeSplit: false,
    modulePreload: false,
    chunkSizeWarningLimit: 50_000,
    rolldownOptions: { output: { codeSplitting: false } },
  },
});
