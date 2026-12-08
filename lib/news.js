// Coleta feeds RSS/Atom, agrupa notícias parecidas e retorna { updatedAt, stories }.
// Compatível com Cloudflare Workers (Web APIs puras, zero dependências) e Node.js.

export const FEEDS = [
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

export const PER_FEED = 100;
export const MAX_AGE_HOURS = 24;
export const SIMILARITY = 0.13; // 0 a 1: quanto maior, mais rígido o agrupamento ponderado

const STOP = new Set(
  'para como mais pelo pela pelos pelas sobre entre apos ainda depois contra desde sem sob essa esse esta este isso aquele tambem sera serao foram seus suas dele dela mesmo quando onde porque quem qual quais diz dizem deve devem pode podem veja entenda'.split(' ')
);

const COMMON_INSTITUTIONS = new Set([
  'brasil', 'eua', 'governo', 'camara', 'senado', 'congresso', 'justica', 'policia', 'pf',
]);

const NAMED_ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', hellip: '…',
  aacute: 'á', agrave: 'à', acirc: 'â', atilde: 'ã', auml: 'ä',
  eacute: 'é', egrave: 'è', ecirc: 'ê', iacute: 'í', oacute: 'ó', ocirc: 'ô', otilde: 'õ', uacute: 'ú', ccedil: 'ç',
  Aacute: 'Á', Agrave: 'À', Acirc: 'Â', Atilde: 'Ã', Eacute: 'É', Ecirc: 'Ê',
  Iacute: 'Í', Oacute: 'Ó', Ocirc: 'Ô', Otilde: 'Õ', Uacute: 'Ú', Ccedil: 'Ç',
};

const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function decodeEntities(str) {
  if (!str || !str.includes('&')) return str;
  return str.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (match, code) => {
    if (code[0] === '#') {
      const cp = code[1] === 'x' || code[1] === 'X'
        ? parseInt(code.slice(2), 16)
        : parseInt(code.slice(1), 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : match;
    }
    return NAMED_ENTITIES[code] ?? match;
  });
}

function unwrapCdata(str) {
  const trimmed = str.trim();
  if (trimmed.startsWith('<![CDATA[')) {
    const end = trimmed.lastIndexOf(']]>');
    return end !== -1 ? trimmed.slice(9, end) : trimmed.slice(9);
  }
  return trimmed;
}

function extractTag(block, tagName) {
  const re = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = re.exec(block);
  return m ? decodeEntities(unwrapCdata(m[1])).trim() : '';
}

function extractLink(block) {
  const textLink = extractTag(block, 'link');
  if (textLink) return textLink;
  // Atom: <link rel="alternate" href="..." /> ou <link href="..." />
  const alt = /<link[^>]+rel=["']alternate["'][^>]+href=["']([^"']+)["']/i.exec(block)
    || /<link[^>]+href=["']([^"']+)["']/i.exec(block);
  return alt ? decodeEntities(alt[1]).trim() : '';
}

const cleanHtml = (html = '') =>
  decodeEntities(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

// Parser leve de RSS/Atom otimizado para baixo uso de CPU em Cloudflare Workers
export function parseFeedXml(xml, limit = PER_FEED) {
  const isAtom = !/<item[\s>]/i.test(xml) && /<entry[\s>]/i.test(xml);
  const tag = isAtom ? 'entry' : 'item';
  const openRe = new RegExp(`<${tag}(?:\\s[^>]*)?>`, 'gi');
  const closeTag = `</${tag}>`;

  const parsed = [];
  let match;
  while (parsed.length < limit && (match = openRe.exec(xml)) !== null) {
    const start = match.index + match[0].length;
    const end = xml.indexOf(closeTag, start);
    if (end === -1) break;
    const block = xml.slice(start, end);
    openRe.lastIndex = end + closeTag.length;

    const title = extractTag(block, 'title');
    const link = extractLink(block);
    if (!title || !link) continue;

    const rawDate =
      extractTag(block, 'pubDate') ||
      extractTag(block, 'dc:date') ||
      extractTag(block, 'published') ||
      extractTag(block, 'updated');
    const rawDesc =
      extractTag(block, 'description') ||
      extractTag(block, 'summary') ||
      extractTag(block, 'content:encoded') ||
      extractTag(block, 'content');

    parsed.push({
      title: cleanHtml(title),
      link,
      rawDate,
      summary: cleanHtml(rawDesc).slice(0, 220),
    });
  }

  return parsed;
}

// Extrai termos atribuindo pesos maiores para siglas e palavras com maiúsculas
function extractTokens(title) {
  const map = new Map();
  const rawWords = title.split(/[^a-zA-ZÀ-ÿ0-9]+/).filter(Boolean);

  rawWords.forEach((word, index) => {
    const clean = norm(word);
    if (!clean || STOP.has(clean)) return;

    const isAcronym = word.length >= 2 && word === word.toUpperCase() && !/^\d+$/.test(word);
    const isCapitalized = /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ][a-záéíóúâêôãõç]+/.test(word);

    let weight = 1.0;
    if (COMMON_INSTITUTIONS.has(clean)) {
      weight = 1.2;
    } else if (isAcronym) {
      weight = 3.0;
    } else if (isCapitalized) {
      weight = index === 0 ? 1.8 : 2.5;
    } else if (clean.length <= 3) {
      return;
    }

    if (weight > (map.get(clean) || 0)) {
      map.set(clean, weight);
    }
  });

  return map;
}

// Similaridade de Jaccard Ponderada: soma dos mínimos / soma dos máximos
function weightedJaccard(mapA, mapB) {
  if (!mapA.size || !mapB.size) return 0;
  let inter = 0;
  let union = 0;

  for (const [key, weightA] of mapA.entries()) {
    if (mapB.has(key)) {
      const weightB = mapB.get(key);
      inter += Math.min(weightA, weightB);
      union += Math.max(weightA, weightB);
    } else {
      union += weightA;
    }
  }

  for (const [key, weightB] of mapB.entries()) {
    if (!mapA.has(key)) {
      union += weightB;
    }
  }

  return union === 0 ? 0 : inter / union;
}

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function fetchAndClusterNews(feeds = FEEDS) {
  const cutoff = Date.now() - MAX_AGE_HOURS * 3600 * 1000;
  const items = [];

  await Promise.all(
    feeds.map(async (f) => {
      try {
        const res = await fetch(f.url, {
          headers: { 'User-Agent': 'noticias-do-dia/1.0' },
          signal: AbortSignal.timeout(12000),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const buf = await res.arrayBuffer();
        const ctype = res.headers.get('content-type') || '';
        const preview = new TextDecoder('ascii', { fatal: false }).decode(buf.slice(0, 200));
        const isIso =
          ctype.toLowerCase().includes('iso-8859-1') ||
          ctype.toLowerCase().includes('latin1') ||
          /encoding=["'](iso-8859-1|latin1|windows-1252)["']/i.test(preview);
        const text = isIso
          ? new TextDecoder('iso-8859-1').decode(buf)
          : new TextDecoder('utf-8').decode(buf);

        const parsedItems = parseFeedXml(text, PER_FEED);
        parsedItems.forEach((it, rank) => {
          const parsedDate = it.rawDate ? Date.parse(it.rawDate) : NaN;
          const date = Number.isFinite(parsedDate) ? parsedDate : Date.now();
          if (date < cutoff) return;
          items.push({
            title: it.title,
            link: it.link,
            date,
            rank,
            summary: it.summary,
            source: f.source,
            tokens: extractTokens(it.title),
          });
        });
      } catch (e) {
        console.error(`Falhou: ${f.source} (${e.message})`);
      }
    })
  );

  if (items.length === 0) {
    return { updatedAt: null, stories: [] };
  }

  // Agrupamento com índice invertido por token para manter CPU bem abaixo do limite de Workers
  const clusters = [];
  const tokenIndex = new Map();

  for (const it of items.sort((a, b) => a.rank - b.rank)) {
    const candidateIds = new Set();
    for (const token of it.tokens.keys()) {
      const list = tokenIndex.get(token);
      if (list) {
        for (let i = 0; i < list.length; i++) candidateIds.add(list[i]);
      }
    }

    let hitIdx = -1;
    for (const idx of candidateIds) {
      if (hitIdx !== -1 && idx >= hitIdx) continue;
      if (weightedJaccard(clusters[idx].tokens, it.tokens) >= SIMILARITY) {
        hitIdx = idx;
      }
    }

    if (hitIdx !== -1) {
      const hit = clusters[hitIdx];
      hit.items.push(it);
      for (const [key, weight] of it.tokens.entries()) {
        if (!hit.tokens.has(key)) {
          let list = tokenIndex.get(key);
          if (!list) {
            list = [];
            tokenIndex.set(key, list);
          }
          list.push(hitIdx);
        }
        if (weight > (hit.tokens.get(key) || 0)) {
          hit.tokens.set(key, weight);
        }
      }
    } else {
      const newIdx = clusters.length;
      clusters.push({ tokens: new Map(it.tokens), items: [it] });
      for (const key of it.tokens.keys()) {
        let list = tokenIndex.get(key);
        if (!list) {
          list = [];
          tokenIndex.set(key, list);
        }
        list.push(newIdx);
      }
    }
  }

  const stories = clusters
    .map((c) => {
      const bySource = new Map();
      for (const it of c.items) if (!bySource.has(it.source)) bySource.set(it.source, it);
      const sources = [...bySource.values()];
      const lead = sources.slice().sort((a, b) => a.rank - b.rank)[0];
      const newest = Math.max(...c.items.map((i) => i.date));
      const score = sources.length;
      return {
        id: toBase64Url(lead.link).slice(-50),
        title: lead.title,
        summary: lead.summary,
        link: lead.link,
        date: new Date(newest).toISOString(),
        score: Math.round(score * 10) / 10,
        sources: sources.map((s) => ({ name: s.source, title: s.title, link: s.link })),
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 150);

  return { updatedAt: new Date().toISOString(), stories };
}
