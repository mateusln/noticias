# Notícias do dia

Agregador de notícias sem servidor próprio e sem GitHub Actions: um **Cloudflare Worker** coleta feeds RSS via **Cron Trigger** a cada 30 min, grava o JSON no **Cloudflare KV** e serve o site React (Vite) via **Workers Static Assets**.

## Rodar local

### Modo Vite (mais rápido para editar o frontend)
```bash
npm install
npm run fetch   # gera public/news.json
npm run dev     # serve public/news.json em /api/news.json
```

### Modo Cloudflare Worker (testa KV + Cron localmente)
```bash
npm run dev:worker
# Em outro terminal, dispare o cron manualmente:
curl "http://localhost:8787/__scheduled?cron=*/30+*+*+*+*"
```

## Publicar no Cloudflare Workers (custo zero)
1. Instale as dependências e faça login na sua conta Cloudflare:
   ```bash
   npm install
   npx wrangler login
   ```
2. Crie o namespace KV:
   ```bash
   npx wrangler kv namespace create NEWS_KV
   ```
3. Copie o `id` exibido no terminal e cole em `wrangler.jsonc` no lugar de `REPLACE_WITH_YOUR_KV_NAMESPACE_ID`.
4. Faça o build e o deploy:
   ```bash
   npm run deploy
   ```
5. *(Opcional)* No painel da Cloudflare (*Workers & Pages → noticias-do-dia → Settings → Domains & Routes*), aponte o seu domínio personalizado. Se antes você usava Cloudflare Pages no mesmo domínio, remova o domínio do Pages antes de adicioná-lo no Worker.
6. *(Opcional)* Você também pode conectar o repositório GitHub em *Workers & Pages → Settings → Build* (Build: `npm run build`, Deploy: `npx wrangler deploy`) para deploys automáticos a cada push no código.

## Ajustes
- Feeds, similaridade (`SIMILARITY`) e janela (`MAX_AGE_HOURS`): `lib/news.js`.
- Intervalo de atualização (`crons`): `wrangler.jsonc` (padrão: `*/30 * * * *`, a cada 30 minutos).
- Endpoint da API e lógica do cron: `worker/index.js`.
