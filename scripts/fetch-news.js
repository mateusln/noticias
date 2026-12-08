// Script CLI para rodar a coleta localmente e gravar public/news.json
import fs from 'node:fs';
import { fetchAndClusterNews } from '../lib/news.js';

const OUT = 'public/news.json';
const data = await fetchAndClusterNews();

if (data.stories.length === 0) {
  console.log('Nenhum item coletado dos feeds. Mantendo arquivo anterior.');
  process.exit(0);
}

let previous = [];
try {
  previous = JSON.parse(fs.readFileSync(OUT, 'utf8')).stories;
} catch {
  // arquivo ainda não existe
}

const strip = (l) => JSON.stringify(l.map(({ score, ...rest }) => rest));
if (strip(previous) === strip(data.stories)) {
  console.log('Sem mudanças.');
} else {
  fs.writeFileSync(OUT, JSON.stringify(data));
  console.log(`${data.stories.length} notícias gravadas.`);
}
