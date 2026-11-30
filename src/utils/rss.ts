import type { RssFeedSource } from '../types';

export interface RssArticle {
  id: string;
  title: string;
  link: string;
  sourceName: string;
  publishedAt: number; // epoch ms (0 if unknown)
  contentHtml: string;
}

export interface RssFetchResult {
  articles: RssArticle[];
  errors: string[];
}

function getFirstElementText(parent: Element, tagNames: string[]): string {
  for (const tag of tagNames) {
    const byTag = parent.getElementsByTagName(tag);
    if (byTag.length > 0 && byTag[0].textContent) {
      return byTag[0].textContent.trim();
    }
    const all = Array.from(parent.getElementsByTagName('*'));
    const match = all.find((el) => el.localName.toLowerCase() === tag.toLowerCase());
    if (match?.textContent) {
      return match.textContent.trim();
    }
  }
  return '';
}

function parseTimestamp(raw: string): number {
  if (!raw) return 0;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : 0;
}

const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'code',
  'pre',
  'blockquote',
  'ul',
  'ol',
  'li',
  'h1',
  'h2',
  'h3',
  'h4',
  'a',
  'hr',
]);

/**
 * Strips scripts, styles, event handlers, and unsafe tags from feed HTML
 * so RSS/Atom article bodies render safely inline inside the widget.
 */
export function sanitizeFeedHtml(rawHtml: string): string {
  if (!rawHtml.trim()) return '';
  if (typeof DOMParser === 'undefined') return rawHtml;

  const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
  const walk = (node: Node): void => {
    const children = Array.from(node.childNodes);
    for (const child of children) {
      if (child.nodeType === Node.ELEMENT_NODE) {
        const el = child as Element;
        const tag = el.tagName.toLowerCase();

        if (tag === 'script' || tag === 'style' || tag === 'iframe' || tag === 'object') {
          el.remove();
          continue;
        }

        // Remove all attributes except safe href on <a>
        const attrs = Array.from(el.attributes);
        for (const attr of attrs) {
          if (tag === 'a' && attr.name.toLowerCase() === 'href') {
            const href = attr.value.trim();
            if (!/^https?:\/\//i.test(href)) {
              el.removeAttribute(attr.name);
            }
          } else {
            el.removeAttribute(attr.name);
          }
        }

        if (tag === 'a' && el.hasAttribute('href')) {
          el.setAttribute('target', '_blank');
          el.setAttribute('rel', 'noopener noreferrer');
        }

        walk(el);

        if (!ALLOWED_TAGS.has(tag)) {
          // Unwrap disallowed layout containers while preserving readable text/children
          const parent = el.parentNode;
          if (parent) {
            while (el.firstChild) {
              parent.insertBefore(el.firstChild, el);
            }
            el.remove();
          }
        }
      }
    }
  };

  walk(doc.body);
  return doc.body.innerHTML.trim();
}

export function formatRelativeAge(timestamp: number): string {
  if (!timestamp) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d`;
  const months = Math.floor(days / 30);
  return `${months}mo`;
}

export function parseFeedXml(
  xmlText: string,
  sourceName: string,
  fallbackUrl = '',
): RssArticle[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new Error(`Invalid XML from ${sourceName || fallbackUrl}`);
  }

  const root = doc.documentElement;
  const rootName = root?.localName.toLowerCase() ?? '';
  const channelTitle =
    sourceName.trim() ||
    getFirstElementText(doc.documentElement, ['title']) ||
    fallbackUrl;

  const articles: RssArticle[] = [];

  if (rootName === 'feed') {
    const entries = Array.from(doc.getElementsByTagNameNS('*', 'entry')).length
      ? Array.from(doc.getElementsByTagNameNS('*', 'entry'))
      : Array.from(doc.getElementsByTagName('entry'));

    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const title = getFirstElementText(entry, ['title']) || '(Untitled)';

      const links = Array.from(entry.getElementsByTagName('link'));
      const altLink =
        links.find((l) => (l.getAttribute('rel') || 'alternate') === 'alternate') ?? links[0];
      const href = altLink?.getAttribute('href')?.trim() || getFirstElementText(entry, ['id']);

      const dateStr = getFirstElementText(entry, ['published', 'updated']);
      const publishedAt = parseTimestamp(dateStr);
      const rawContent = getFirstElementText(entry, ['content', 'summary']);

      if (href || title) {
        articles.push({
          id: `${sourceName}-${href || title}-${i}`,
          title,
          link: href || fallbackUrl || '#',
          sourceName: channelTitle,
          publishedAt,
          contentHtml: sanitizeFeedHtml(rawContent),
        });
      }
    }
    return articles;
  }

  // RSS 2.0 / RSS 1.0 (RDF)
  const items = Array.from(doc.getElementsByTagName('item'));
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const title = getFirstElementText(item, ['title']) || '(Untitled)';
    const link = getFirstElementText(item, ['link', 'guid']) || fallbackUrl || '#';
    const dateStr = getFirstElementText(item, ['pubDate', 'date', 'published', 'updated']);
    const publishedAt = parseTimestamp(dateStr);
    const rawContent = getFirstElementText(item, ['encoded', 'content', 'description', 'summary']);

    articles.push({
      id: `${sourceName}-${link || title}-${i}`,
      title,
      link,
      sourceName: channelTitle,
      publishedAt,
      contentHtml: sanitizeFeedHtml(rawContent),
    });
  }

  return articles;
}

function applyCorsProxy(feedUrl: string, corsProxyUrl?: string): string {
  const proxy = corsProxyUrl?.trim();
  if (!proxy) return feedUrl;
  if (proxy.includes('{url}')) {
    return proxy.replace('{url}', encodeURIComponent(feedUrl));
  }
  return `${proxy}${encodeURIComponent(feedUrl)}`;
}

export async function fetchRssFeeds(
  feeds: readonly RssFeedSource[],
  maxItems: number,
  corsProxyUrl?: string,
  useCorsFallback = true,
): Promise<RssFetchResult> {
  const validFeeds = feeds.filter((f) => f.url.trim());
  if (validFeeds.length === 0) {
    return { articles: [], errors: [] };
  }

  const fetchSingleFeed = async (feed: RssFeedSource): Promise<RssArticle[]> => {
    const rawUrl = feed.url.trim();
    const customProxy = corsProxyUrl?.trim();

    if (customProxy) {
      const proxied = applyCorsProxy(rawUrl, customProxy);
      const res = await fetch(proxied);
      if (!res.ok) throw new Error(`${feed.name || rawUrl}: HTTP ${res.status}`);
      return parseFeedXml(await res.text(), feed.name, rawUrl);
    }

    try {
      const res = await fetch(rawUrl);
      if (!res.ok) throw new Error(`${feed.name || rawUrl}: HTTP ${res.status}`);
      return parseFeedXml(await res.text(), feed.name, rawUrl);
    } catch (directErr) {
      if (!useCorsFallback) throw directErr;

      try {
        const proxyRes = await fetch(
          `https://api.allorigins.win/raw?url=${encodeURIComponent(rawUrl)}`,
        );
        if (proxyRes.ok) {
          const xml = await proxyRes.text();
          return parseFeedXml(xml, feed.name, rawUrl);
        }
      } catch {
        // Continue to rss2json fallback
      }

      const r2jRes = await fetch(
        `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(rawUrl)}`,
      );
      if (!r2jRes.ok) {
        throw directErr;
      }
      const json = (await r2jRes.json()) as {
        status?: string;
        feed?: { title?: string };
        items?: Array<{
          title?: string;
          link?: string;
          pubDate?: string;
          content?: string;
          description?: string;
        }>;
      };
      if (json.status !== 'ok' || !Array.isArray(json.items)) {
        throw directErr;
      }
      const srcName = feed.name.trim() || json.feed?.title || rawUrl;
      return json.items.map((item, idx) => ({
        id: `${srcName}-${item.link || item.title || idx}-${idx}`,
        title: (item.title || '(Untitled)').trim(),
        link: item.link || rawUrl,
        sourceName: srcName,
        publishedAt: parseTimestamp(item.pubDate || ''),
        contentHtml: sanitizeFeedHtml(item.content || item.description || ''),
      }));
    }
  };

  const results = await Promise.allSettled(validFeeds.map(fetchSingleFeed));

  const merged: RssArticle[] = [];
  const errors: string[] = [];

  for (let i = 0; i < results.length; i++) {
    const outcome = results[i];
    const feed = validFeeds[i];
    if (outcome.status === 'fulfilled') {
      merged.push(...outcome.value);
    } else {
      const reason = outcome.reason;
      const msg =
        reason instanceof TypeError
          ? `${feed.name || feed.url}: blocked by CORS or unreachable`
          : reason instanceof Error
            ? reason.message
            : `${feed.name || feed.url}: fetch failed`;
      errors.push(msg);
    }
  }

  merged.sort((a, b) => b.publishedAt - a.publishedAt);

  const seen = new Set<string>();
  const deduped: RssArticle[] = [];
  for (const art of merged) {
    const key = art.link || art.title;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(art);
    if (deduped.length >= Math.max(1, maxItems)) break;
  }

  return { articles: deduped, errors };
}
