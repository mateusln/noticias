import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Em `npm run dev`, serve public/news.json em /api/news.json para desenvolvimento local sem Wrangler
function localNewsApiPlugin() {
  return {
    name: 'local-news-api',
    configureServer(server) {
      server.middlewares.use('/api/news.json', (_req, res, next) => {
        const file = path.resolve('public/news.json');
        if (!fs.existsSync(file)) return next();
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        fs.createReadStream(file).pipe(res);
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), localNewsApiPlugin()],
});
