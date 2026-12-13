import { useEffect, useMemo, useRef, useState } from 'react';

const CATEGORIES = [
  { id: 'todas', label: 'Todas' },
  { id: 'brasil', label: 'Brasil' },
  { id: 'mundo', label: 'Mundo' },
  { id: 'economia', label: 'Economia' },
  { id: 'cultura', label: 'Cultura' },
  { id: 'esportes', label: 'Esportes' },
];

const CATEGORY_LABELS = Object.fromEntries(CATEGORIES.map((c) => [c.id, c.label]));

function pickPtBrVoice() {
  const voices = window.speechSynthesis?.getVoices?.() ?? [];
  const ptBr = voices.filter((v) => v.lang?.toLowerCase().startsWith('pt-br'));
  const pool = ptBr.length > 0 ? ptBr : voices.filter((v) => v.lang?.toLowerCase().startsWith('pt'));
  return (
    pool.find((v) => /natural|neural|google|francisca|antonio|luciana/i.test(v.name)) ||
    pool[0] ||
    null
  );
}

function buildStorySpeech(story, index) {
  const title = story.title.replace(/[.!?]+$/, '');
  const rawSummary = (story.summary || '').trim();
  const hasDistinctSummary =
    rawSummary && !rawSummary.toLowerCase().startsWith(title.toLowerCase().slice(0, 35));

  if (!hasDistinctSummary) return `${index + 1}. ${title}.`;

  // Corta no final da última palavra para não truncar no meio durante a leitura
  let summary = rawSummary.slice(0, 180);
  if (rawSummary.length > 180) {
    summary = summary.replace(/\s+\S*$/, '').replace(/[,;:\-–—]+$/, '');
  }
  return `${index + 1}. ${title}. ${summary}.`;
}

export default function App() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [openIds, setOpenIds] = useState(new Set());
  const [activeCategory, setActiveCategory] = useState('todas');
  const [visibleCount, setVisibleCount] = useState(30);
  const [playingIndex, setPlayingIndex] = useState(-1);
  const speechSessionRef = useRef(0);

  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const stopReading = () => {
    speechSessionRef.current += 1;
    if (canSpeak) window.speechSynthesis.cancel();
    setPlayingIndex(-1);
  };

  useEffect(() => () => {
    speechSessionRef.current += 1;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  useEffect(() => {
    fetch(`./api/news.json?t=${Date.now()}`)
      .then((r) => {
        if (!r.ok) throw new Error('Falha ao carregar notícias');
        return r.json();
      })
      .then((json) => {
        setData(json);
        setLoading(false);
      })
      .catch(() => {
        setError(true);
        setLoading(false);
      });
  }, []);

  const currentDate = useMemo(() => {
    const dateStr = new Date().toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    return dateStr.charAt(0).toUpperCase() + dateStr.slice(1);
  }, []);

  const lastUpdated = useMemo(() => {
    if (!data?.updatedAt) return '';
    const date = new Date(data.updatedAt);
    if (Number.isNaN(date.getTime())) return '';
    const time = date.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });
    if (date.toDateString() === new Date().toDateString()) {
      return `Última atualização às ${time}`;
    }
    const day = date.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
    });
    return `Última atualização em ${day} às ${time}`;
  }, [data?.updatedAt]);

  const toggleItem = (id) => {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const stories = data?.stories ?? [];
  const filteredStories = useMemo(
    () =>
      activeCategory === 'todas'
        ? stories
        : stories.filter((s) => (s.category || 'brasil') === activeCategory),
    [stories, activeCategory]
  );
  const topFive = filteredStories.slice(0, 5);
  const displayedStories = filteredStories.slice(0, visibleCount);
  const isPlaying = playingIndex !== -1;
  const playingId = isPlaying ? topFive[playingIndex]?.id : null;

  const selectCategory = (categoryId) => {
    if (categoryId === activeCategory) return;
    stopReading();
    setActiveCategory(categoryId);
    setVisibleCount(30);
  };

  const toggleReading = () => {
    if (!canSpeak || topFive.length === 0) return;
    if (isPlaying) {
      stopReading();
      return;
    }

    const session = ++speechSessionRef.current;
    window.speechSynthesis.cancel();
    const voice = pickPtBrVoice();

    const speakAt = (idx) => {
      if (speechSessionRef.current !== session) return;
      if (idx >= topFive.length) {
        setPlayingIndex(-1);
        return;
      }

      setPlayingIndex(idx);
      const utterance = new SpeechSynthesisUtterance(buildStorySpeech(topFive[idx], idx));
      utterance.lang = 'pt-BR';
      utterance.rate = 1.03;
      if (voice) utterance.voice = voice;
      utterance.onend = () => speakAt(idx + 1);
      utterance.onerror = () => {
        if (speechSessionRef.current === session) setPlayingIndex(-1);
      };
      window.speechSynthesis.speak(utterance);
    };

    speakAt(0);
  };

  return (
    <main className="container">
      <header>
        <div className="brand">Notícias</div>
        <h1 className="current-date">{currentDate}</h1>
        {canSpeak && topFive.length > 0 && (
          <button
            type="button"
            className={`listen-btn ${isPlaying ? 'is-playing' : ''}`}
            onClick={toggleReading}
            aria-pressed={isPlaying}
          >
            {isPlaying ? (
              <>
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                  <rect x="2" y="2" width="8" height="8" rx="1.5" fill="currentColor" />
                </svg>
                Parar ({playingIndex + 1}/{topFive.length})
              </>
            ) : (
              <>
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                  <path d="M2.5 1.8L10.2 6L2.5 10.2V1.8Z" fill="currentColor" />
                </svg>
                Ouvir top {topFive.length}
              </>
            )}
          </button>
        )}
      </header>

      {!loading && !error && stories.length > 0 && (
        <nav className="category-nav" role="tablist" aria-label="Categorias">
          {CATEGORIES.map((cat) => {
            const isActive = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`category-tab ${isActive ? 'is-active' : ''}`}
                onClick={() => selectCategory(cat.id)}
              >
                {cat.label}
              </button>
            );
          })}
        </nav>
      )}

      {loading && !data && (
        <div className="state-message">Carregando as principais notícias…</div>
      )}

      {error && (
        <div className="state-message">Não foi possível carregar as notícias.</div>
      )}

      {!loading && !error && filteredStories.length === 0 && (
        <div className="state-message">
          {stories.length === 0
            ? 'Nenhuma notícia encontrada.'
            : 'Nenhuma notícia encontrada nesta categoria.'}
        </div>
      )}

      <ul className="news-list">
        {displayedStories.map((s) => {
          const isOpen = openIds.has(s.id);
          const categoryLabel = CATEGORY_LABELS[s.category];

          const sourcesList =
            s.sources && s.sources.length > 0
              ? s.sources
              : [{ name: 'Fonte original', title: s.title, link: s.link }];

          return (
            <li
              key={s.id}
              className={`news-item ${isOpen ? 'is-open' : ''} ${playingId === s.id ? 'is-playing' : ''}`}
            >
              <button
                type="button"
                className="news-trigger"
                onClick={() => toggleItem(s.id)}
                aria-expanded={isOpen}
              >
                {activeCategory === 'todas' && categoryLabel && (
                  <span className="story-category">{categoryLabel}</span>
                )}
                <h2 className="headline">{s.title}</h2>
              </button>

              <div className="sources-panel">
                {s.summary && <p className="source-summary">{s.summary}</p>}

                <ul className="sources-list">
                  {sourcesList.map((src, idx) => (
                    <li key={idx}>
                      <a
                        href={src.link || s.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="source-link"
                      >
                        <span className="source-name">{src.name}</span>
                        <span className="source-title" title={src.title || s.title}>
                          {src.title || s.title}
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </li>
          );
        })}
      </ul>

      {filteredStories.length > visibleCount && (
        <button
          type="button"
          className="load-more-btn"
          onClick={() => setVisibleCount((prev) => prev + 25)}
        >
          Carregar mais notícias ({filteredStories.length - visibleCount} restantes)
        </button>
      )}

      {lastUpdated && (
        <footer className="footer">
          <time dateTime={data.updatedAt}>{lastUpdated}</time>
        </footer>
      )}
    </main>
  );
}
