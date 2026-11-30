import { Fragment, useState, type FormEvent, type ReactNode } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  Check,
  Edit3,
  Eye,
  Pencil,
  Plus,
  X,
} from 'lucide-react';
import {
  DOPAMINE_ENERGIES,
  DOPAMINE_TIMES,
  createId,
  formatBucketLabel,
  getBucketKey,
} from '../../data/defaults';
import { handleNewTabLinkClick } from '../../utils/links';
import type {
  DopamineActivity,
  DopamineBucketKey,
  DopamineConfig,
  DopamineEnergy,
  DopamineMatrix,
} from '../../types';

interface DopamineWidgetProps {
  config: DopamineConfig;
  dopamine: DopamineMatrix;
  onChangeDopamine: (next: DopamineMatrix) => void;
  editMode: boolean;
}

function renderBatteryIcon(energy: DopamineEnergy) {
  switch (energy) {
    case 'rot':
      return <BatteryLow size={14} strokeWidth={1.5} aria-label="Low energy" />;
    case 'avg':
      return <BatteryMedium size={14} strokeWidth={1.5} aria-label="Average energy" />;
    case 'pumped':
      return <BatteryFull size={14} strokeWidth={1.5} aria-label="High energy" />;
  }
}

function pickInitialRandomIds(
  dopamine: DopamineMatrix,
): Record<DopamineBucketKey, string | null> {
  const result = {} as Record<DopamineBucketKey, string | null>;
  for (const energy of DOPAMINE_ENERGIES) {
    for (const time of DOPAMINE_TIMES) {
      const key = getBucketKey(energy.key, time.key);
      const items = dopamine[key] ?? [];
      if (items.length === 0) {
        result[key] = null;
      } else {
        const randIdx = Math.floor(Math.random() * items.length);
        result[key] = items[randIdx]?.id ?? null;
      }
    }
  }
  return result;
}

function toggleMarkdownCheckbox(markdown: string, targetLineIdx: number): string {
  const lines = markdown.split('\n');
  const line = lines[targetLineIdx];
  if (line === undefined) return markdown;
  if (/^\s*-\s+\[\s\]\s+/.test(line)) {
    lines[targetLineIdx] = line.replace(/^(\s*-\s+\[)\s(\]\s+)/, '$1x$2');
  } else if (/^\s*-\s+\[[xX]\]\s+/.test(line)) {
    lines[targetLineIdx] = line.replace(/^(\s*-\s+\[)[xX](\]\s+)/, '$1 $2');
  }
  return lines.join('\n');
}

function renderInlineMarkdown(text: string): ReactNode[] {
  const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
      return <code key={i}>{tok.slice(1, -1)}</code>;
    }
    if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
      return <strong key={i}>{tok.slice(2, -2)}</strong>;
    }
    if (tok.startsWith('*') && tok.endsWith('*') && tok.length > 2) {
      return <em key={i}>{tok.slice(1, -1)}</em>;
    }
    const linkMatch = /^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/.exec(tok);
    if (linkMatch) {
      return (
        <a
          key={i}
          href={linkMatch[2]}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => handleNewTabLinkClick(e, linkMatch[2], false)}
        >
          {linkMatch[1]}
        </a>
      );
    }
    return <Fragment key={i}>{tok}</Fragment>;
  });
}

function MarkdownPreview({
  markdown,
  onToggleCheckbox,
}: {
  markdown: string;
  onToggleCheckbox: (lineIndex: number) => void;
}) {
  const lines = markdown.split('\n');
  if (!markdown.trim()) {
    return <div className="widget-empty-hint">No notes yet. Switch to Edit to write.</div>;
  }

  return (
    <div className="dopamine-inline-preview">
      {lines.map((line, idx) => {
        const taskMatch = /^(\s*)-\s+\[([ xX])\]\s+(.*)$/.exec(line);
        if (taskMatch) {
          const checked = taskMatch[2].toLowerCase() === 'x';
          return (
            <button
              key={idx}
              type="button"
              className={`md-task-line ${checked ? 'is-checked' : ''}`}
              onClick={() => onToggleCheckbox(idx)}
            >
              <span className={`todo-checkbox ${checked ? 'is-checked' : ''}`}>
                {checked && <Check size={9} strokeWidth={2.2} />}
              </span>
              <span>{renderInlineMarkdown(taskMatch[3])}</span>
            </button>
          );
        }

        if (line.startsWith('### ')) return <h4 key={idx}>{renderInlineMarkdown(line.slice(4))}</h4>;
        if (line.startsWith('## ')) return <h3 key={idx}>{renderInlineMarkdown(line.slice(3))}</h3>;
        if (line.startsWith('# ')) return <h2 key={idx}>{renderInlineMarkdown(line.slice(2))}</h2>;

        const bulletMatch = /^\s*[-*]\s+(.*)$/.exec(line);
        if (bulletMatch) {
          return (
            <div key={idx} className="md-bullet-line">
              <span className="md-bullet-dot">•</span>
              <span>{renderInlineMarkdown(bulletMatch[1])}</span>
            </div>
          );
        }

        if (!line.trim()) return <div key={idx} className="md-spacer" />;
        return <p key={idx}>{renderInlineMarkdown(line)}</p>;
      })}
    </div>
  );
}

export function DopamineWidget({
  dopamine,
  onChangeDopamine,
  editMode,
}: DopamineWidgetProps) {
  // Pick one random item per bucket on page load
  const [randomIds] = useState<Record<DopamineBucketKey, string | null>>(() =>
    pickInitialRandomIds(dopamine),
  );

  const [activeBucket, setActiveBucket] = useState<DopamineBucketKey | null>(null);
  const [activeActivityId, setActiveActivityId] = useState<string | null>(null);

  const [newActivityTitle, setNewActivityTitle] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [notePreview, setNotePreview] = useState(false);

  const bucketItems = activeBucket ? dopamine[activeBucket] ?? [] : [];
  const activeActivity =
    activeBucket && activeActivityId
      ? bucketItems.find((a) => a.id === activeActivityId) ?? null
      : null;

  const updateBucket = (bucket: DopamineBucketKey, nextItems: DopamineActivity[]) => {
    onChangeDopamine({
      ...dopamine,
      [bucket]: nextItems,
    });
  };

  const handleAddActivity = (e: FormEvent) => {
    e.preventDefault();
    if (!activeBucket) return;
    const title = newActivityTitle.trim();
    if (!title) return;
    const nextItem: DopamineActivity = {
      id: createId('dop'),
      title,
      notes: '',
    };
    updateBucket(activeBucket, [...bucketItems, nextItem]);
    setNewActivityTitle('');
  };

  const handleCommitRename = (id: string) => {
    if (!activeBucket) return;
    const trimmed = renameDraft.trim();
    if (trimmed) {
      updateBucket(
        activeBucket,
        bucketItems.map((item) => (item.id === id ? { ...item, title: trimmed } : item)),
      );
    }
    setRenamingId(null);
  };

  const handleMoveActivity = (idx: number, delta: -1 | 1) => {
    if (!activeBucket) return;
    const target = idx + delta;
    if (target < 0 || target >= bucketItems.length) return;
    const next = [...bucketItems];
    [next[idx], next[target]] = [next[target], next[idx]];
    updateBucket(activeBucket, next);
  };

  const handleDeleteActivity = (id: string) => {
    if (!activeBucket) return;
    updateBucket(
      activeBucket,
      bucketItems.filter((item) => item.id !== id),
    );
    if (activeActivityId === id) {
      setActiveActivityId(null);
    }
  };

  const handleUpdateNotes = (notes: string) => {
    if (!activeBucket || !activeActivityId) return;
    updateBucket(
      activeBucket,
      bucketItems.map((item) => (item.id === activeActivityId ? { ...item, notes } : item)),
    );
  };

  // Level 3: Distraction-free inline Markdown/text note page inside the widget
  if (activeBucket && activeActivity) {
    return (
      <div className="dopamine-widget">
        <div className="dopamine-inline-header">
          <button
            type="button"
            className="subtle-icon-btn dopamine-back-btn"
            onClick={() => {
              setActiveActivityId(null);
              setNotePreview(false);
            }}
            aria-label={`Back to ${formatBucketLabel(activeBucket)}`}
            title={`Back to ${formatBucketLabel(activeBucket)}`}
          >
            <ArrowLeft size={14} strokeWidth={1.5} />
          </button>
          <span className="dopamine-inline-title" title={activeActivity.title}>
            {activeActivity.title}
          </span>
          <button
            type="button"
            className="subtle-icon-btn"
            onClick={() => setNotePreview((p) => !p)}
            title={notePreview ? 'Switch to Edit' : 'Preview Markdown'}
            aria-label={notePreview ? 'Edit note' : 'Preview Markdown'}
          >
            {notePreview ? <Edit3 size={13} strokeWidth={1.5} /> : <Eye size={13} strokeWidth={1.5} />}
          </button>
        </div>

        {!notePreview ? (
          <textarea
            className="dopamine-inline-editor"
            autoFocus
            placeholder="Write notes or Markdown (- [ ] item)..."
            value={activeActivity.notes}
            onChange={(e) => handleUpdateNotes(e.target.value)}
          />
        ) : (
          <MarkdownPreview
            markdown={activeActivity.notes}
            onToggleCheckbox={(lineIndex) =>
              handleUpdateNotes(toggleMarkdownCheckbox(activeActivity.notes, lineIndex))
            }
          />
        )}
      </div>
    );
  }

  // Level 2: Bucket activity list inline inside the widget
  if (activeBucket) {
    return (
      <div className="dopamine-widget">
        <div className="dopamine-inline-header">
          <button
            type="button"
            className="subtle-icon-btn dopamine-back-btn"
            onClick={() => {
              setActiveBucket(null);
              setRenamingId(null);
            }}
            aria-label="Back to Dopamine Menu"
            title="Back to Dopamine Menu"
          >
            <ArrowLeft size={14} strokeWidth={1.5} />
          </button>
          <span className="dopamine-inline-title">{formatBucketLabel(activeBucket)}</span>
        </div>

        <div className="dopamine-inline-list">
          {bucketItems.length === 0 ? (
            <div className="widget-empty-hint">No activities yet.</div>
          ) : (
            bucketItems.map((act, idx) => (
              <div key={act.id} className="sub-item dopamine-inline-row">
                {renamingId === act.id ? (
                  <form
                    className="dopamine-rename-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleCommitRename(act.id);
                    }}
                  >
                    <input
                      type="text"
                      className="dopamine-inline-rename-input"
                      autoFocus
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onBlur={() => handleCommitRename(act.id)}
                    />
                  </form>
                ) : (
                  <button
                    type="button"
                    className="dopamine-inline-open"
                    onClick={() => {
                      setActiveActivityId(act.id);
                      setNotePreview(false);
                    }}
                  >
                    <span className="dopamine-inline-act-title">{act.title}</span>
                  </button>
                )}

                <div className="dopamine-inline-actions">
                  <button
                    type="button"
                    className="subtle-icon-btn"
                    disabled={idx === 0}
                    onClick={() => handleMoveActivity(idx, -1)}
                    aria-label="Move up"
                    title="Move up"
                  >
                    <ArrowUp size={11} strokeWidth={1.5} />
                  </button>
                  <button
                    type="button"
                    className="subtle-icon-btn"
                    disabled={idx === bucketItems.length - 1}
                    onClick={() => handleMoveActivity(idx, 1)}
                    aria-label="Move down"
                    title="Move down"
                  >
                    <ArrowDown size={11} strokeWidth={1.5} />
                  </button>
                  <button
                    type="button"
                    className="subtle-icon-btn"
                    onClick={() => {
                      setRenamingId(act.id);
                      setRenameDraft(act.title);
                    }}
                    aria-label="Rename"
                    title="Rename"
                  >
                    <Pencil size={11} strokeWidth={1.5} />
                  </button>
                  <button
                    type="button"
                    className="subtle-icon-btn is-danger"
                    onClick={() => handleDeleteActivity(act.id)}
                    aria-label="Delete"
                    title="Delete"
                  >
                    <X size={11} strokeWidth={1.5} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleAddActivity} className="todo-add-form">
          <input
            type="text"
            className="todo-input"
            placeholder="Add activity..."
            value={newActivityTitle}
            onChange={(e) => setNewActivityTitle(e.target.value)}
          />
          <button type="submit" className="todo-add-btn" aria-label="Add activity" title="Add activity">
            <Plus size={14} strokeWidth={1.6} />
          </button>
        </form>
      </div>
    );
  }

  // Level 1: Compact headers (Minutes/Hours/Weekend & 3-level battery icons) + 1 random item per box
  return (
    <div className="dopamine-widget">
      <div className="dopamine-matrix">
        <div className="dopamine-corner" aria-hidden="true" />
        {DOPAMINE_TIMES.map((time) => (
          <div key={time.key} className="dopamine-col-label">
            {time.label}
          </div>
        ))}

        {DOPAMINE_ENERGIES.map((energy) => (
          <Fragment key={energy.key}>
            <div className="dopamine-row-label" title={energy.label}>
              {renderBatteryIcon(energy.key)}
            </div>
            {DOPAMINE_TIMES.map((time) => {
              const key = getBucketKey(energy.key, time.key);
              const items = dopamine[key] ?? [];
              const pickedId = randomIds[key];
              const pickedItem =
                (pickedId ? items.find((a) => a.id === pickedId) : undefined) ?? items[0];

              return (
                <button
                  key={key}
                  type="button"
                  className="sub-item dopamine-bucket-btn"
                  onClick={() => {
                    if (editMode) return;
                    setActiveBucket(key);
                    setActiveActivityId(null);
                    setNotePreview(false);
                  }}
                >
                  <span className="bucket-random-item">
                    {pickedItem ? pickedItem.title : 'Empty'}
                  </span>
                </button>
              );
            })}
          </Fragment>
        ))}
      </div>
    </div>
  );
}
