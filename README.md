# Notícias do dia

Agregador de notícias em um único **Cloudflare Worker**: coleta feeds RSS via **Cron Trigger** a cada 30 min, grava o JSON no **Cloudflare KV** e serve o site React (Vite) via **Workers Static Assets**.

## Rodar local
```bash
npm install
npm run dev:worker
```
Para disparar o cron manualmente em outro terminal:
```bash
curl "http://localhost:8787/__scheduled?cron=*/30+*+*+*+*"
```

## Publicar no Cloudflare Workers (custo zero)
1. Instale as dependências e faça login na Cloudflare:
   ```bash
   npm install
   npx wrangler login
   ```
2. Crie o namespace KV:
   ```bash
   npx wrangler kv namespace create NEWS_KV
   ```
3. Copie o `id` gerado e cole em `wrangler.jsonc` no lugar de `REPLACE_WITH_YOUR_KV_NAMESPACE_ID`.
4. Faça o build e o deploy:
   ```bash
   npm run deploy
   ```
5. *(Opcional)* Aponte seu domínio em *Workers & Pages → noticias-do-dia → Settings → Domains & Routes*.

## Ajustes
- Feeds, similaridade (`SIMILARITY`), janela (`MAX_AGE_HOURS`) e API: `worker/index.js`.
- Intervalo do cron (`crons`): `wrangler.jsonc` (padrão: `*/30 * * * *`).
