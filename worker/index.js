// Cloudflare Worker: coleta RSS via Cron Trigger, grava no KV e serve /api/news.json + site estático.

const FEEDS = [
  { source: 'G1', url: 'https://g1.globo.com/rss/g1/' },
  { source: 'Agência Brasil', url: 'https://agenciabrasil.ebc.com.br/rss/ultimasnoticias/feed.xml' },
  { source: 'Folha', url: 'https://feeds.folha.uol.com.br/emcimadahora/rss091.xml' },
  { source: 'UOL', url: 'https://rss.uol.com.br/feed/noticias.xml' },
  { source: 'CNN Brasil', url: 'https://www.cnnbrasil.com.br/feed/' },
  { source: 'Poder360', url: 'https://www.poder360.com.br/feed/' },
  { source: 'Valor', url: 'https://pox.globo.com/rss/valor' },
  { source: 'Carta', url: 'https://www.cartacapital.com.br/feed/' },
  { source: 'ICL', url: 'https://iclnoticias.com.br/feed/' },
  { source: 'BBC', url: 'https://feeds.bbci.co.uk/portuguese/rss.xml' },
  { source: 'Google', url: 'https://news.google.com/rss' },
  { source: 'GGN Nassif', url: 'https://jornalggn.com.br/feed/' },
  { source: 'Gazeta do povo', url: 'https://www.gazetadopovo.com.br/feed/rss/ultimas-noticias.xml' },
  { source: 'Revista Oeste', url: 'https://revistaoeste.com/feed/' },
  { source: 'Estadão', url: 'https://www.estadao.com.br/arc/outboundfeeds/feeds/rss/sections/economia/?body=%7B%22layout%22:%22google-news%22%7D' },
];

const PER_FEED = 100;
const MAX_AGE_HOURS = 24;
const SIMILARITY = 0.13;
const KV_KEY = 'news:v2';
const MAX_STORIES = 150;
const MIN_PER_CATEGORY = 25;

export const CATEGORIES = ['brasil', 'mundo', 'economia', 'cultura', 'esportes'];

const URL_RULES = [
  ['esportes', /\/(esportes?|futebol|basquete|tenis|volei|automobilismo|olimpiadas?|mma|ufc|nba|nfl)(\/|$)|ge\.globo\.com|lance\.com\.br|espn\.com/i],
  ['cultura', /\/(cultura|ilustrada|pop-arte|entretenimento|musica|cinema|televisao|tv-e-famosos|famosos|splash|diversao|artes?|livros?|literatura|teatro|series|gastronomia)(\/|$)|gshow\.globo\.com|omelete\.com/i],
  ['mundo', /\/(mundo|internacional|international|exterior|america-latina|europa|eua|asia|oriente-medio)(\/|$)/i],
  ['economia', /\/(economia|mercado|financas|empresas|negocios|agronegocio|investimentos|dinheiro)(\/|$)|valor\.globo\.com|infomoney\.com|exame\.com/i],
  ['brasil', /\/(brasil|nacional|politica|poder|cotidiano|cidades?|justica|governo|congresso|republica|seguranca|saude|educacao|sp|rj|mg|df|ba|rs|pr|pe|ce|sc|go|pa|am|ma|es)(\/|$)/i],
];

const TAG_RULES = [
  ['esportes', /\b(esportes?|futebol|basquete|volei|tenis|formula 1|f1|olimpiadas?|mma|ufc|nba|nfl|libertadores|brasileirao|selecao|automobilismo|surf|skate)\b/],
  ['cultura', /\b(cultura|entretenimento|ilustrada|pop & arte|pop e arte|musica|cinema|televisao|tv|series|famosos|celebridades|artes?|literatura|livros?|teatro|shows?|streaming|gastronomia|moda|comportamento|estilo)\b/],
  ['mundo', /\b(mundo|internacional|exterior|geopolitica|global|eua|estados unidos|europa|asia|africa|oriente medio|america latina)\b/],
  ['economia', /\b(economia|mercados?|financas|empresas|negocios|agronegocio|agro|investimentos|impostos?|trabalho|emprego|carreira|imoveis|energia|infraestrutura|varejo|industria)\b/],
  ['brasil', /\b(brasil|nacional|politica|poder|cotidiano|cidades?|justica|governo|congresso|senado|camara|stf|seguranca|policia|saude|educacao|meio ambiente|eleicoes|republica|direito|sociedade)\b/],
];

const KEYWORD_RULES = [
  ['esportes', /\b(futebol|brasileirao|libertadores|champions|copa do mundo|selecao brasileira|neymar|vini jr|vinicius junior|ancelotti|flamengo|palmeiras|corinthians|sao paulo fc|santos fc|botafogo|fluminense|vasco|gremio|atletico-mg|cruzeiro|gols|goleiro|goleada|treinador|campeonato|torneio|rodada|placar|estadio|maracana|nba|nfl|formula 1|f1|verstappen|hamilton|tenis|roland garros|wimbledon|ufc|mma|olimpiada|olimpiadas|medalha|atleta|atletas|volei|basquete|handebol|natacao|ginastica|surf|skate|fifa|cbf|conmebol)\b/g],
  ['cultura', /\b(cinema|filme|filmes|oscar|cannes|serie|series|netflix|hbo|disney\+|prime video|globoplay|novela|bbb|big brother|musica|album|cantor|cantora|banda|shows?|turne|rock in rio|lollapalooza|carnaval|livro|livros|escritor|escritora|literatura|bienal|teatro|museu|exposicao|artista|pintura|fotografia|quadrinhos|anime|manga|videogame|games|grammy|emmy|celebridade|famosos|ator|atriz|elenco|estreia|bilheteria|streaming|podcast)\b/g],
  ['mundo', /\b(eua|estados unidos|trump|biden|casa branca|pentagono|washington|nova york|europa|uniao europeia|ucrania|russia|putin|zelensky|china|xi jinping|pequim|israel|gaza|hamas|libano|ira|teera|oriente medio|onu|otan|franca|macron|alemanha|reino unido|londres|espanha|italia|portugal|argentina|milei|venezuela|maduro|mexico|canada|japao|toquio|coreia do sul|coreia do norte|india|australia|papa|vaticano|ataque aereo|cessar-fogo|embaixada|diplomacia|sancoes)\b/g],
  ['economia', /\b(economia|pib|inflacao|ipca|selic|juros|banco central|copom|dolar|cambio|ibovespa|bolsa de valores|b3|mercado financeiro|petrobras|itau|bradesco|banco do brasil|nubank|btg|lucro|prejuizo|balanco|faturamento|receita federal|imposto de renda|reforma tributaria|arcabouco fiscal|deficit|superavit|divida publica|salario minimo|desemprego|caged|ibge|inss|fgts|exportacao|importacao|agronegocio|safra|petroleo|combustivel|gasolina|criptomoeda|bitcoin|startup|fusao|aquisicao)\b/g],
  ['brasil', /\b(lula|bolsonaro|stf|supremo|alexandre de moraes|congresso|senado|camara dos deputados|planalto|ministerio|ministro|governador|prefeito|prefeitura|deputado|senador|policia federal|pf|pgr|tcu|tse|eleicoes|eleicao|sus|enem|mec|ibama|anvisa|anatel|aneel|sao paulo|rio de janeiro|brasilia|minas gerais|bahia|rio grande do sul|parana|pernambuco|ceara|amazonas|amazonia|nordeste|sudeste|brasileiro|brasileiros)\b/g],
];

const STOP = new Set(
  'para como mais pelo pela pelos pelas sobre entre apos ainda depois contra desde sem sob essa esse esta este isso aquele tambem sera serao foram seus suas dele dela mesmo quando onde porque quem qual quais diz dizem deve devem pode podem veja entenda'.split(' ')
);
const COMMON_INSTITUTIONS = new Set(['brasil', 'eua', 'governo', 'camara', 'senado', 'congresso', 'justica', 'policia', 'pf']);
const ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', hellip: '…',
  aacute: 'á', agrave: 'à', acirc: 'â', atilde: 'ã', auml: 'ä', eacute: 'é', egrave: 'è', ecirc: 'ê',
  iacute: 'í', oacute: 'ó', ocirc: 'ô', otilde: 'õ', uacute: 'ú', ccedil: 'ç',
  Aacute: 'Á', Agrave: 'À', Acirc: 'Â', Atilde: 'Ã', Eacute: 'É', Ecirc: 'Ê',
  Iacute: 'Í', Oacute: 'Ó', Ocirc: 'Ô', Otilde: 'Õ', Uacute: 'Ú', Ccedil: 'Ç',
};

const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const decode = (s) =>
  !s || !s.includes('&')
    ? s
    : s.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (m, code) => {
        if (code[0] !== '#') return ENTITIES[code] ?? m;
        const cp = parseInt(code.slice(code[1] === 'x' || code[1] === 'X' ? 2 : 1), code[1] === 'x' || code[1] === 'X' ? 16 : 10);
        return Number.isFinite(cp) ? String.fromCodePoint(cp) : m;
      });

const cleanHtml = (html = '') => decode(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

const tag = (block, name) => {
  const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, 'i').exec(block);
  if (!m) return '';
  const val = m[1].trim();
  const unwrapped = val.startsWith('<![CDATA[') ? val.slice(9, val.lastIndexOf(']]>') >>> 0) : val;
  return decode(unwrapped).trim();
};

const extractLink = (block) =>
  tag(block, 'link') ||
  decode(
    (/<link[^>]+rel=["']alternate["'][^>]+href=["']([^"']+)["']/i.exec(block) ||
      /<link[^>]+href=["']([^"']+)["']/i.exec(block))?.[1] || ''
  ).trim();

const extractCategories = (block) => {
  const cats = [];
  const re = /<category(?:\s[^>]*)?(?:\/>|>([\s\S]*?)<\/category>)/gi;
  for (let m; (m = re.exec(block)); ) {
    if (m[1]) {
      const val = m[1].trim();
      const unwrapped = val.startsWith('<![CDATA[') ? val.slice(9, val.lastIndexOf(']]>') >>> 0) : val;
      const clean = cleanHtml(unwrapped);
      if (clean) cats.push(clean);
    } else {
      const term = /term=["']([^"']+)["']/i.exec(m[0])?.[1];
      if (term) cats.push(decode(term).trim());
    }
  }
  return cats;
};

export function parseFeedXml(xml, limit = PER_FEED) {
  const name = !/<item[\s>]/i.test(xml) && /<entry[\s>]/i.test(xml) ? 'entry' : 'item';
  const openRe = new RegExp(`<${name}(?:\\s[^>]*)?>`, 'gi');
  const close = `</${name}>`;
  const out = [];

  for (let m; out.length < limit && (m = openRe.exec(xml)); ) {
    const start = m.index + m[0].length;
    const end = xml.indexOf(close, start);
    if (end === -1) break;
    const block = xml.slice(start, end);
    openRe.lastIndex = end + close.length;

    const title = cleanHtml(tag(block, 'title'));
    const link = extractLink(block);
    if (!title || !link) continue;

    out.push({
      title,
      link,
      rawDate: tag(block, 'pubDate') || tag(block, 'dc:date') || tag(block, 'published') || tag(block, 'updated'),
      summary: cleanHtml(tag(block, 'description') || tag(block, 'summary') || tag(block, 'content:encoded') || tag(block, 'content')).slice(0, 220),
      categories: extractCategories(block),
    });
  }
  return out;
}

export function classifyCluster(items) {
  const scores = Object.fromEntries(CATEGORIES.map((c) => [c, 0]));

  for (const it of items) {
    const link = norm(it.link || '');
    for (const [cat, re] of URL_RULES) {
      if (re.test(link)) {
        scores[cat] += 5;
        break;
      }
    }

    for (const rawTag of it.categories || []) {
      const cleanTag = norm(rawTag);
      for (const [cat, re] of TAG_RULES) {
        if (re.test(cleanTag)) {
          scores[cat] += 4;
          break;
        }
      }
    }

    const titleNorm = norm(it.title || '');
    const summaryNorm = norm(it.summary || '');
    for (const [cat, re] of KEYWORD_RULES) {
      const titleHits = titleNorm.match(re)?.length || 0;
      const summaryHits = summaryNorm.match(re)?.length || 0;
      scores[cat] += Math.min(titleHits, 3) * 2 + Math.min(summaryHits, 2);
    }
  }

  let best = 'brasil';
  let bestScore = 0;
  for (const cat of CATEGORIES) {
    if (scores[cat] > bestScore) {
      bestScore = scores[cat];
      best = cat;
    }
  }
  return best;
}

function extractTokens(title) {
  const map = new Map();
  title.split(/[^a-zA-ZÀ-ÿ0-9]+/).filter(Boolean).forEach((word, i) => {
    const clean = norm(word);
    if (!clean || STOP.has(clean)) return;

    const isAcronym = word.length >= 2 && word === word.toUpperCase() && !/^\d+$/.test(word);
    const isCap = /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ][a-záéíóúâêôãõç]+/.test(word);
    const weight = COMMON_INSTITUTIONS.has(clean)
      ? 1.2
      : isAcronym ? 3.0 : isCap ? (i === 0 ? 1.8 : 2.5) : clean.length > 3 ? 1.0 : 0;

    if (weight > (map.get(clean) || 0)) map.set(clean, weight);
  });
  return map;
}

function weightedJaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  let union = 0;
  for (const [k, wa] of a) {
    const wb = b.get(k);
    if (wb) { inter += Math.min(wa, wb); union += Math.max(wa, wb); }
    else union += wa;
  }
  for (const [k, wb] of b) if (!a.has(k)) union += wb;
  return union ? inter / union : 0;
}

const toId = (str) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(str)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '').slice(-50);

export async function fetchAndClusterNews() {
  const cutoff = Date.now() - MAX_AGE_HOURS * 3600 * 1000;
  const items = [];

  await Promise.all(
    FEEDS.map(async (f) => {
      try {
        const res = await fetch(f.url, {
          headers: { 'User-Agent': 'noticias-do-dia/1.0' },
          signal: AbortSignal.timeout(12000),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const buf = await res.arrayBuffer();
        const ctype = (res.headers.get('content-type') || '').toLowerCase();
        const head = new TextDecoder('ascii', { fatal: false }).decode(buf.slice(0, 200));
        const isIso = /iso-8859-1|latin1/.test(ctype) || /encoding=["'](iso-8859-1|latin1|windows-1252)["']/i.test(head);
        const xml = new TextDecoder(isIso ? 'iso-8859-1' : 'utf-8').decode(buf);

        parseFeedXml(xml).forEach((it, rank) => {
          const parsed = it.rawDate ? Date.parse(it.rawDate) : NaN;
          const date = Number.isFinite(parsed) ? parsed : Date.now();
          if (date >= cutoff) items.push({ ...it, date, rank, source: f.source, tokens: extractTokens(it.title) });
        });
      } catch (e) {
        console.error(`Falhou: ${f.source} (${e.message})`);
      }
    })
  );

  if (!items.length) return { updatedAt: null, stories: [] };

  const clusters = [];
  const tokenIndex = new Map();
  const addIndex = (k, idx) => (tokenIndex.get(k) ?? tokenIndex.set(k, []).get(k)).push(idx);

  for (const it of items.sort((a, b) => a.rank - b.rank)) {
    const candidates = new Set();
    for (const k of it.tokens.keys()) tokenIndex.get(k)?.forEach((idx) => candidates.add(idx));

    let hitIdx = -1;
    for (const idx of candidates) {
      if ((hitIdx === -1 || idx < hitIdx) && weightedJaccard(clusters[idx].tokens, it.tokens) >= SIMILARITY) {
        hitIdx = idx;
      }
    }

    if (hitIdx !== -1) {
      const hit = clusters[hitIdx];
      hit.items.push(it);
      for (const [k, w] of it.tokens) {
        if (!hit.tokens.has(k)) addIndex(k, hitIdx);
        if (w > (hit.tokens.get(k) || 0)) hit.tokens.set(k, w);
      }
    } else {
      const idx = clusters.length;
      clusters.push({ tokens: new Map(it.tokens), items: [it] });
      for (const k of it.tokens.keys()) addIndex(k, idx);
    }
  }

  const allStories = clusters
    .map((c) => {
      const bySource = new Map();
      for (const it of c.items) if (!bySource.has(it.source)) bySource.set(it.source, it);
      const sources = [...bySource.values()];
      const lead = sources.slice().sort((a, b) => a.rank - b.rank)[0];
      return {
        id: toId(lead.link),
        title: lead.title,
        summary: lead.summary,
        link: lead.link,
        date: new Date(Math.max(...c.items.map((i) => i.date))).toISOString(),
        score: sources.length,
        category: classifyCluster(c.items),
        sources: sources.map((s) => ({ name: s.source, title: s.title, link: s.link })),
      };
    })
    .sort((a, b) => b.score - a.score || b.date.localeCompare(a.date));

  const selected = new Set();
  for (const cat of CATEGORIES) {
    let count = 0;
    for (const s of allStories) {
      if (s.category === cat) {
        selected.add(s);
        if (++count >= MIN_PER_CATEGORY) break;
      }
    }
  }
  for (const s of allStories) {
    if (selected.size >= MAX_STORIES) break;
    selected.add(s);
  }

  const stories = [...selected].sort((a, b) => b.score - a.score || b.date.localeCompare(a.date));

  return { updatedAt: new Date().toISOString(), stories };
}

async function refreshNews(env) {
  const data = await fetchAndClusterNews();
  if (!data.stories.length) return null;
  const payload = JSON.stringify(data);
  await env.NEWS_KV.put(KV_KEY, payload);
  console.log(`${data.stories.length} notícias salvas no KV.`);
  return payload;
}

const json = (body, status = 200) =>
  new Response(body, {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' },
  });

export default {
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(refreshNews(env));
  },

  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname !== '/api/news.json' && pathname !== '/news.json') {
      return env.ASSETS.fetch(request);
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method Not Allowed', { status: 405 });
    }
    const payload = (await env.NEWS_KV.get(KV_KEY)) || (await refreshNews(env));
    return payload ? json(payload) : json('{"updatedAt":null,"stories":[]}', 503);
  },
};
