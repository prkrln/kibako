import { useEffect, useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { createId } from '../../data/defaults';
import type { LinkItem, RssFeedSource, WidgetItem } from '../../types';
import { IconPicker } from '../IconPicker';
import { Modal } from '../Modal';

interface WidgetEditorModalProps {
  widget: WidgetItem | null;
  onClose: () => void;
  onSave: (updated: WidgetItem) => void;
}

export function WidgetEditorModal({ widget, onClose, onSave }: WidgetEditorModalProps) {
  const [draft, setDraft] = useState<WidgetItem | null>(widget);
  const [presetsText, setPresetsText] = useState('15, 25, 45');

  useEffect(() => {
    setDraft(widget ? (JSON.parse(JSON.stringify(widget)) as WidgetItem) : null);
    if (widget?.type === 'timer') {
      setPresetsText(widget.config.presets.join(', '));
    }
  }, [widget]);

  if (!draft) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (draft.type === 'timer') {
      const parsed = presetsText
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isFinite(n) && n > 0 && n <= 360)
        .map((n) => Math.round(n));
      onSave({
        ...draft,
        config: {
          ...draft.config,
          presets: parsed.length > 0 ? parsed.slice(0, 4) : [15, 25, 45],
        },
      });
    } else {
      onSave(draft);
    }
    onClose();
  };

  const updateLink = (id: string, patch: Partial<LinkItem>) => {
    if (draft.type !== 'link-list') return;
    setDraft({
      ...draft,
      config: {
        ...draft.config,
        links: draft.config.links.map((l) => (l.id === id ? { ...l, ...patch } : l)),
      },
    });
  };

  const moveLink = (idx: number, delta: -1 | 1) => {
    if (draft.type !== 'link-list') return;
    const next = [...draft.config.links];
    const target = idx + delta;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setDraft({ ...draft, config: { ...draft.config, links: next } });
  };

  const removeLink = (id: string) => {
    if (draft.type !== 'link-list') return;
    setDraft({
      ...draft,
      config: {
        ...draft.config,
        links: draft.config.links.filter((l) => l.id !== id),
      },
    });
  };

  const addLink = () => {
    if (draft.type !== 'link-list') return;
    setDraft({
      ...draft,
      config: {
        ...draft.config,
        links: [...draft.config.links, { id: createId('l'), label: 'New Link', url: 'https://' }],
      },
    });
  };

  const updateFeed = (id: string, patch: Partial<RssFeedSource>) => {
    if (draft.type !== 'rss-reader') return;
    setDraft({
      ...draft,
      config: {
        ...draft.config,
        feeds: draft.config.feeds.map((f) => (f.id === id ? { ...f, ...patch } : f)),
      },
    });
  };

  const removeFeed = (id: string) => {
    if (draft.type !== 'rss-reader') return;
    setDraft({
      ...draft,
      config: {
        ...draft.config,
        feeds: draft.config.feeds.filter((f) => f.id !== id),
      },
    });
  };

  const addFeed = () => {
    if (draft.type !== 'rss-reader') return;
    setDraft({
      ...draft,
      config: {
        ...draft.config,
        feeds: [...draft.config.feeds, { id: createId('rss'), name: 'Feed', url: 'https://' }],
      },
    });
  };

  return (
    <Modal open={Boolean(widget)} onClose={onClose} title="Edit Widget" width="md">
      <form onSubmit={handleSubmit} className="editor-form">
        <div className="form-row-inline">
          <label className="form-field">
            <span className="form-label">Width (cells)</span>
            <input
              type="number"
              min={1}
              max={6}
              className="bento-input"
              value={draft.w}
              onChange={(e) =>
                setDraft({ ...draft, w: Math.max(1, Math.min(6, Number(e.target.value) || 1)) })
              }
            />
          </label>
          <label className="form-field">
            <span className="form-label">Height (cells)</span>
            <input
              type="number"
              min={1}
              max={6}
              className="bento-input"
              value={draft.h}
              onChange={(e) =>
                setDraft({ ...draft, h: Math.max(1, Math.min(6, Number(e.target.value) || 1)) })
              }
            />
          </label>
        </div>

        {draft.type === 'clock' && (
          <label className="form-check">
            <input
              type="checkbox"
              checked={draft.config.showGreeting}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  config: { ...draft.config, showGreeting: e.target.checked },
                })
              }
            />
            <span>Show time-of-day greeting</span>
          </label>
        )}

        {draft.type === 'big-button' && (
          <>
            <label className="form-field">
              <span className="form-label">Target URL</span>
              <input
                type="url"
                required
                className="bento-input"
                placeholder="https://..."
                value={draft.config.url}
                onChange={(e) =>
                  setDraft({ ...draft, config: { ...draft.config, url: e.target.value } })
                }
              />
            </label>
            <label className="form-field">
              <span className="form-label">Hover Label (optional)</span>
              <input
                type="text"
                className="bento-input"
                placeholder="e.g. GitHub"
                value={draft.config.label ?? ''}
                onChange={(e) =>
                  setDraft({ ...draft, config: { ...draft.config, label: e.target.value } })
                }
              />
            </label>
            <label className="form-check">
              <input
                type="checkbox"
                checked={draft.config.openInNewTab}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    config: { ...draft.config, openInNewTab: e.target.checked },
                  })
                }
              />
              <span>Open link in new tab</span>
            </label>
            <div className="form-field">
              <span className="form-label">Icon</span>
              <IconPicker
                value={draft.config.icon}
                onChange={(icon) => setDraft({ ...draft, config: { ...draft.config, icon } })}
              />
            </div>
          </>
        )}

        {draft.type === 'link-list' && (
          <>
            <label className="form-field">
              <span className="form-label">Header Title (optional)</span>
              <input
                type="text"
                className="bento-input"
                placeholder="e.g. Daily"
                value={draft.config.title ?? ''}
                onChange={(e) =>
                  setDraft({ ...draft, config: { ...draft.config, title: e.target.value } })
                }
              />
            </label>
            <label className="form-check">
              <input
                type="checkbox"
                checked={draft.config.openInNewTab}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    config: { ...draft.config, openInNewTab: e.target.checked },
                  })
                }
              />
              <span>Open links in new tab</span>
            </label>
            <label className="form-check">
              <input
                type="checkbox"
                checked={Boolean(draft.config.checkStatus)}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    config: { ...draft.config, checkStatus: e.target.checked },
                  })
                }
              />
              <span>Check site status on load (show up/down dot)</span>
            </label>
            <div className="form-field">
              <span className="form-label">Header Icon</span>
              <IconPicker
                value={draft.config.icon}
                onChange={(icon) => setDraft({ ...draft, config: { ...draft.config, icon } })}
              />
            </div>
            <div className="form-field">
              <div className="form-label-row">
                <span className="form-label">Links</span>
                <button type="button" className="text-action-btn" onClick={addLink}>
                  <Plus size={13} strokeWidth={1.6} />
                  <span>Add link</span>
                </button>
              </div>
              <div className="link-editor-list">
                {draft.config.links.map((link, idx) => (
                  <div key={link.id} className="link-editor-row">
                    <input
                      type="text"
                      className="bento-input"
                      placeholder="Label"
                      value={link.label}
                      onChange={(e) => updateLink(link.id, { label: e.target.value })}
                    />
                    <input
                      type="url"
                      className="bento-input"
                      placeholder="https://..."
                      value={link.url}
                      onChange={(e) => updateLink(link.id, { url: e.target.value })}
                    />
                    <button
                      type="button"
                      className="icon-btn"
                      disabled={idx === 0}
                      onClick={() => moveLink(idx, -1)}
                      aria-label="Move up"
                    >
                      <ArrowUp size={13} strokeWidth={1.5} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      disabled={idx === draft.config.links.length - 1}
                      onClick={() => moveLink(idx, 1)}
                      aria-label="Move down"
                    >
                      <ArrowDown size={13} strokeWidth={1.5} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn is-danger"
                      onClick={() => removeLink(link.id)}
                      aria-label="Delete link"
                    >
                      <Trash2 size={13} strokeWidth={1.5} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {draft.type === 'timer' && (
          <>
            <label className="form-field">
              <span className="form-label">Default Minutes</span>
              <input
                type="number"
                min={1}
                max={360}
                className="bento-input"
                value={draft.config.defaultMinutes}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    config: {
                      ...draft.config,
                      defaultMinutes: Math.max(1, Math.min(360, Number(e.target.value) || 25)),
                    },
                  })
                }
              />
            </label>
            <label className="form-field">
              <span className="form-label">Quick Presets (minutes, comma-separated)</span>
              <input
                type="text"
                className="bento-input"
                value={presetsText}
                onChange={(e) => setPresetsText(e.target.value)}
                placeholder="15, 25, 45"
              />
            </label>
          </>
        )}

        {draft.type === 'todo' && (
          <>
            <label className="form-field">
              <span className="form-label">Widget Header Label (optional)</span>
              <input
                type="text"
                className="bento-input"
                value={draft.config.title ?? ''}
                onChange={(e) =>
                  setDraft({ ...draft, config: { ...draft.config, title: e.target.value } })
                }
              />
            </label>
            <label className="form-check">
              <input
                type="checkbox"
                checked={Boolean(draft.config.hideCompleted)}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    config: { ...draft.config, hideCompleted: e.target.checked },
                  })
                }
              />
              <span>Hide completed tasks</span>
            </label>
            <label className="form-check">
              <input
                type="checkbox"
                checked={Boolean(draft.config.hideNotStarted)}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    config: { ...draft.config, hideNotStarted: e.target.checked },
                  })
                }
              />
              <span>Hide tasks that haven&apos;t started</span>
            </label>
          </>
        )}

        {(draft.type === 'weather' ||
          draft.type === 'calendar' ||
          draft.type === 'dopamine' ||
          draft.type === 'habit-tracker') && (
          <label className="form-field">
            <span className="form-label">Widget Header Label (optional)</span>
            <input
              type="text"
              className="bento-input"
              value={draft.config.title ?? ''}
              onChange={(e) =>
                setDraft({ ...draft, config: { ...draft.config, title: e.target.value } })
              }
            />
          </label>
        )}

        {draft.type === 'scratchpad' && (
          <label className="form-field">
            <span className="form-label">Placeholder Text</span>
            <input
              type="text"
              className="bento-input"
              value={draft.config.placeholder ?? ''}
              placeholder="Scratchpad..."
              onChange={(e) =>
                setDraft({
                  ...draft,
                  config: { ...draft.config, placeholder: e.target.value },
                })
              }
            />
          </label>
        )}

        {draft.type === 'metronome' && (
          <div className="form-row-inline">
            <label className="form-field">
              <span className="form-label">BPM (30–260)</span>
              <input
                type="number"
                min={30}
                max={260}
                className="bento-input"
                value={draft.config.bpm}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    config: {
                      ...draft.config,
                      bpm: Math.max(30, Math.min(260, Number(e.target.value) || 120)),
                    },
                  })
                }
              />
            </label>
            <label className="form-field">
              <span className="form-label">Beats per Bar</span>
              <input
                type="number"
                min={1}
                max={8}
                className="bento-input"
                value={draft.config.beatsPerBar}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    config: {
                      ...draft.config,
                      beatsPerBar: Math.max(1, Math.min(8, Number(e.target.value) || 4)),
                    },
                  })
                }
              />
            </label>
          </div>
        )}

        {draft.type === 'rss-reader' && (
          <>
            <div className="form-row-inline">
              <label className="form-field">
                <span className="form-label">Header Title (optional)</span>
                <input
                  type="text"
                  className="bento-input"
                  value={draft.config.title ?? ''}
                  placeholder="Feeds"
                  onChange={(e) =>
                    setDraft({ ...draft, config: { ...draft.config, title: e.target.value } })
                  }
                />
              </label>
              <label className="form-field">
                <span className="form-label">Latest Articles Count</span>
                <input
                  type="number"
                  min={1}
                  max={50}
                  className="bento-input"
                  value={draft.config.maxItems}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      config: {
                        ...draft.config,
                        maxItems: Math.max(1, Math.min(50, Number(e.target.value) || 8)),
                      },
                    })
                  }
                />
              </label>
            </div>
            <label className="form-check">
              <input
                type="checkbox"
                checked={draft.config.openInNewTab}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    config: { ...draft.config, openInNewTab: e.target.checked },
                  })
                }
              />
              <span>Open articles in new tab</span>
            </label>
            <label className="form-check">
              <input
                type="checkbox"
                checked={draft.config.useCorsFallback ?? true}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    config: { ...draft.config, useCorsFallback: e.target.checked },
                  })
                }
              />
              <span>Use public CORS fallback when direct feed fetch is blocked</span>
            </label>
            <label className="form-field">
              <span className="form-label">CORS Proxy Prefix (optional, for feeds without CORS)</span>
              <input
                type="url"
                className="bento-input"
                placeholder="e.g. https://your-worker.workers.dev/?url="
                value={draft.config.corsProxyUrl ?? ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    config: { ...draft.config, corsProxyUrl: e.target.value },
                  })
                }
              />
            </label>
            <div className="form-field">
              <div className="form-label-row">
                <span className="form-label">Feed Sources (RSS / Atom)</span>
                <button type="button" className="text-action-btn" onClick={addFeed}>
                  <Plus size={13} strokeWidth={1.6} />
                  <span>Add feed</span>
                </button>
              </div>
              <div className="link-editor-list">
                {draft.config.feeds.map((feed) => (
                  <div key={feed.id} className="rss-editor-row">
                    <input
                      type="text"
                      className="bento-input"
                      placeholder="Source name"
                      value={feed.name}
                      onChange={(e) => updateFeed(feed.id, { name: e.target.value })}
                    />
                    <input
                      type="url"
                      className="bento-input"
                      placeholder="https://example.com/feed.xml"
                      value={feed.url}
                      onChange={(e) => updateFeed(feed.id, { url: e.target.value })}
                    />
                    <button
                      type="button"
                      className="icon-btn is-danger"
                      onClick={() => removeFeed(feed.id)}
                      aria-label="Delete feed"
                    >
                      <Trash2 size={13} strokeWidth={1.5} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {draft.type === 'ai-chat' && (
          <>
            <label className="form-field">
              <span className="form-label">Empty-State Label (optional)</span>
              <input
                type="text"
                className="bento-input"
                placeholder="Ready"
                value={draft.config.title ?? ''}
                onChange={(e) =>
                  setDraft({ ...draft, config: { ...draft.config, title: e.target.value } })
                }
              />
            </label>
            <label className="form-field">
              <span className="form-label">System Prompt (optional)</span>
              <textarea
                rows={3}
                className="bento-input"
                placeholder="You are a concise, helpful assistant."
                value={draft.config.systemPrompt ?? ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    config: { ...draft.config, systemPrompt: e.target.value },
                  })
                }
              />
            </label>
            <p className="settings-note">
              Configure AI provider API keys, selected models, and default model under Global
              Settings.
            </p>
          </>
        )}

        <div className="modal-actions">
          <button type="button" className="bento-btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="bento-btn is-primary">
            Save Changes
          </button>
        </div>
      </form>
    </Modal>
  );
}
