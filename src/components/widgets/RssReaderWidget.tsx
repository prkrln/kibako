import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, RefreshCw, SquareArrowOutUpRight } from 'lucide-react';
import type { RssReaderConfig } from '../../types';
import { fetchRssFeeds, formatRelativeAge, type RssArticle } from '../../utils/rss';

interface RssReaderWidgetProps {
  config: RssReaderConfig;
  editMode: boolean;
}

export function RssReaderWidget({ config, editMode }: RssReaderWidgetProps) {
  const [articles, setArticles] = useState<RssArticle[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedArticle, setSelectedArticle] = useState<RssArticle | null>(null);

  const feedsKey = config.feeds.map((f) => `${f.id}:${f.name}:${f.url}`).join('|');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchRssFeeds(
        config.feeds,
        config.maxItems || 8,
        config.corsProxyUrl,
        config.useCorsFallback ?? true,
      );
      setArticles(res.articles);
      setErrors(res.errors);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feedsKey, config.maxItems, config.corsProxyUrl, config.useCorsFallback]);

  useEffect(() => {
    void load();
  }, [load]);

  const target = config.openInNewTab ? '_blank' : undefined;
  const rel = config.openInNewTab ? 'noopener noreferrer' : undefined;

  if (selectedArticle) {
    const age = formatRelativeAge(selectedArticle.publishedAt);
    return (
      <div className="rss-widget">
        <div className="rss-reader-header">
          <button
            type="button"
            className="subtle-icon-btn"
            onClick={() => setSelectedArticle(null)}
            aria-label="Back to feed list"
            title="Back to feeds"
          >
            <ArrowLeft size={14} strokeWidth={1.5} />
          </button>
          <span className="rss-reader-meta">
            {selectedArticle.sourceName}
            {age ? ` · ${age}` : ''}
          </span>
          <a
            href={selectedArticle.link}
            target={target}
            rel={rel}
            className="subtle-icon-btn"
            aria-label="Open original article"
            title="Open original"
            onClick={(e) => {
              if (editMode) e.preventDefault();
            }}
          >
            <SquareArrowOutUpRight size={12} strokeWidth={1.5} />
          </a>
        </div>

        <div className="rss-reader-scroll">
          <h3 className="rss-reader-title">{selectedArticle.title}</h3>
          {selectedArticle.contentHtml ? (
            <div
              className="rss-reader-body"
              dangerouslySetInnerHTML={{ __html: selectedArticle.contentHtml }}
            />
          ) : (
            <div className="rss-reader-empty">
              No inline content in feed.{' '}
              <a href={selectedArticle.link} target={target} rel={rel} className="rss-reader-ext">
                Open article
              </a>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="rss-widget">
      <div className="widget-header-row">
        <span className="widget-subtle-title">{config.title || 'Feeds'}</span>
        <div className="rss-header-right">
          {errors.length > 0 && (
            <span className="rss-error-dot" title={errors.join('\n')} aria-label="Feed warning" />
          )}
          <button
            type="button"
            className="subtle-icon-btn"
            onClick={() => void load()}
            aria-label="Refresh feeds"
            title="Refresh feeds"
          >
            <RefreshCw size={12} strokeWidth={1.5} className={loading ? 'spin' : ''} />
          </button>
        </div>
      </div>

      <div className="rss-list">
        {config.feeds.length === 0 ? (
          <div className="widget-empty-hint">Add RSS sources in Edit Mode</div>
        ) : loading && articles.length === 0 ? (
          <div className="widget-empty-hint">Loading articles…</div>
        ) : articles.length === 0 ? (
          <div className="widget-empty-hint">{errors[0] || 'No articles found'}</div>
        ) : (
          articles.map((art) => {
            const age = formatRelativeAge(art.publishedAt);
            return (
              <button
                key={art.id}
                type="button"
                className="sub-item rss-row"
                onClick={() => {
                  if (!editMode) setSelectedArticle(art);
                }}
              >
                <span className="rss-article-title">{art.title}</span>
                <span className="rss-article-meta">
                  {art.sourceName}
                  {age ? ` · ${age}` : ''}
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
