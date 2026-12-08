// Cloudflare Worker:
// - Cron Trigger (scheduled): coleta os feeds RSS e salva o JSON no Cloudflare KV
// - HTTP (fetch): serve /api/news.json a partir do KV e os demais arquivos via Static Assets

import { fetchAndClusterNews } from '../lib/news.js';

const KV_KEY = 'news';

async function refreshNews(env) {
  const data = await fetchAndClusterNews();
  if (data.stories.length === 0) {
    console.warn('Nenhum item coletado dos feeds. Mantendo dados anteriores no KV.');
    return null;
  }
  const payload = JSON.stringify(data);
  await env.NEWS_KV.put(KV_KEY, payload);
  console.log(`${data.stories.length} notícias salvas no KV.`);
  return payload;
}

export default {
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(refreshNews(env));
  },

  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/news.json') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response('Method Not Allowed', { status: 405 });
      }

      let payload = await env.NEWS_KV.get(KV_KEY);

      // Primeiro acesso antes do cron rodar: popula o KV sob demanda
      if (!payload) {
        payload = await refreshNews(env);
      }

      if (!payload) {
        return new Response(JSON.stringify({ updatedAt: null, stories: [] }), {
          status: 503,
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        });
      }

      return new Response(payload, {
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=60',
        },
      });
    }

    return env.ASSETS.fetch(request);
  },
};
