import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { MAX_PICKS, cleanPicks, picksFile } from './src/lib/picksFormat.js';

const PICKS = fileURLToPath(new URL('./src/picks.json', import.meta.url));

/**
 * Dev server only: POST /__picks writes "My picks" to src/picks.json, so the order you set in the
 * app can be committed. Same-origin requests only; the body is cleaned to section ids and scopes.
 */
function savePicks() {
  return {
    name: 'save-picks',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__picks', (req, res, next) => {
        if (req.method !== 'POST') return next();
        const fail = (code, msg) => {
          res.statusCode = code;
          res.end(msg);
        };
        const origin = req.headers.origin;
        const sameOrigin = () => {
          try {
            return new URL(origin).host === req.headers.host;
          } catch {
            return false; // includes the opaque "null" origin
          }
        };
        if (origin && !sameOrigin()) return fail(403, 'Cross-origin request refused');
        if (!String(req.headers['content-type']).startsWith('application/json')) return fail(415, 'Expected JSON');
        let body = '';
        req.setEncoding('utf8');
        req.on('data', (chunk) => {
          body += chunk;
          if (body.length > MAX_PICKS * 100) req.destroy();
        });
        req.on('end', async () => {
          try {
            await writeFile(PICKS, picksFile(cleanPicks(JSON.parse(body))));
            fail(204, '');
          } catch (e) {
            fail(400, e.message);
          }
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), savePicks()],
  test: {
    include: ['tests/**/*.test.{js,jsx}'],
    environment: 'node',
  },
});
