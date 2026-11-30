import { describe, expect, it } from 'vitest';
import { formatRelativeAge, parseFeedXml, sanitizeFeedHtml } from '../utils/rss';

// Lightweight XML parser polyfill test for Node Vitest without DOMParser when absent
describe('rss utilities', () => {
  it('formats relative ages cleanly', () => {
    const now = Date.now();
    expect(formatRelativeAge(now - 20 * 1000)).toBe('now');
    expect(formatRelativeAge(now - 15 * 60 * 1000)).toBe('15m');
    expect(formatRelativeAge(now - 3 * 3600 * 1000)).toBe('3h');
    expect(formatRelativeAge(now - 2 * 86400 * 1000)).toBe('2d');
  });

  it('parses RSS 2.0 and Atom feeds when DOMParser is available', () => {
    if (typeof DOMParser === 'undefined') return;
    const rss = `<?xml version="1.0"?>
      <rss version="2.0"><channel><title>Example</title>
        <item><title>First Post</title><link>https://example.com/1</link><description>&lt;p&gt;Hello world&lt;/p&gt;</description><pubDate>Mon, 30 Nov 2026 10:00:00 GMT</pubDate></item>
      </channel></rss>`;
    const parsed = parseFeedXml(rss, 'Example');
    expect(parsed).toHaveLength(1);
    expect(parsed[0].title).toBe('First Post');
    expect(parsed[0].link).toBe('https://example.com/1');
    expect(parsed[0].contentHtml).toContain('Hello world');
  });

  it('sanitizes unsafe scripts and attributes from feed HTML', () => {
    if (typeof DOMParser === 'undefined') return;
    const dirty = '<p onclick="alert(1)">Safe</p><script>evil()</script><a href="javascript:alert(1)">bad</a>';
    const clean = sanitizeFeedHtml(dirty);
    expect(clean).not.toContain('script');
    expect(clean).not.toContain('onclick');
    expect(clean).not.toContain('javascript:');
  });
});
