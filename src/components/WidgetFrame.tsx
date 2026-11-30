import type { CSSProperties, DragEvent, ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Pencil, Trash2 } from 'lucide-react';
import type { GridPlacement, WidgetItem } from '../types';

interface WidgetFrameProps {
  widget: WidgetItem;
  placement?: GridPlacement;
  effectiveW: number;
  effectiveH: number;
  editMode: boolean;
  canMoveLeft: boolean;
  canMoveRight: boolean;
  isDragging: boolean;
  isDragOver: boolean;
  onMove: (id: string, delta: -1 | 1) => void;
  onResize: (id: string, w: number, h: number) => void;
  onEdit: (widget: WidgetItem) => void;
  onDelete: (id: string) => void;
  onDragStart: (id: string, e: DragEvent<HTMLElement>) => void;
  onDragOver: (id: string, e: DragEvent<HTMLElement>) => void;
  onDrop: (id: string, e: DragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
  children: ReactNode;
}

export function WidgetFrame({
  widget,
  placement,
  effectiveW,
  effectiveH,
  editMode,
  canMoveLeft,
  canMoveRight,
  isDragging,
  isDragOver,
  onMove,
  onResize,
  onEdit,
  onDelete,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  children,
}: WidgetFrameProps) {
  const style: CSSProperties = !editMode && placement
    ? ({
        gridColumn: `${placement.col} / span ${placement.w}`,
        gridRow: `${placement.row} / span ${placement.h}`,
        '--eff-w': placement.w,
        '--eff-h': placement.h,
      } as CSSProperties)
    : ({
        gridColumn: `span ${effectiveW}`,
        gridRow: `span ${effectiveH}`,
        '--eff-w': effectiveW,
        '--eff-h': effectiveH,
      } as CSSProperties);

  return (
    <section
      className={[
        'widget',
        `widget-type-${widget.type}`,
        editMode ? 'is-edit-mode' : '',
        isDragging ? 'is-dragging' : '',
        isDragOver ? 'is-drag-over' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={style}
      draggable={editMode}
      onDragStart={(e) => {
        if (editMode) onDragStart(widget.id, e);
      }}
      onDragOver={(e) => {
        if (editMode) onDragOver(widget.id, e);
      }}
      onDrop={(e) => {
        if (editMode) onDrop(widget.id, e);
      }}
      onDragEnd={onDragEnd}
    >
      <div className={`widget-content ${editMode ? 'is-edit-dimmed' : ''}`}>{children}</div>

      {editMode && (
        <div className="widget-edit-overlay" aria-label="Widget edit controls">
          <div className="widget-edit-top">
            <div className="widget-edit-actions">
              <button
                type="button"
                className="edit-chip-btn"
                disabled={!canMoveLeft}
                onClick={() => onMove(widget.id, -1)}
                title="Move earlier"
                aria-label="Move earlier"
              >
                <ArrowLeft size={11} strokeWidth={1.6} />
              </button>
              <button
                type="button"
                className="edit-chip-btn"
                disabled={!canMoveRight}
                onClick={() => onMove(widget.id, 1)}
                title="Move later"
                aria-label="Move later"
              >
                <ArrowRight size={11} strokeWidth={1.6} />
              </button>
              <button
                type="button"
                className="edit-chip-btn"
                onClick={() => onEdit(widget)}
                title="Edit widget"
                aria-label="Edit widget"
              >
                <Pencil size={11} strokeWidth={1.6} />
              </button>
              <button
                type="button"
                className="edit-chip-btn is-danger"
                onClick={() => onDelete(widget.id)}
                title="Remove widget"
                aria-label="Remove widget"
              >
                <Trash2 size={11} strokeWidth={1.6} />
              </button>
            </div>
          </div>

          <div className="widget-edit-bottom">
            <div className="span-stepper" title="Width × Height (grid cells)">
              <span className="span-axis">W</span>
              <button
                type="button"
                className="span-btn"
                disabled={widget.w <= 1}
                onClick={() => onResize(widget.id, Math.max(1, widget.w - 1), widget.h)}
                aria-label="Decrease width"
              >
                −
              </button>
              <span className="span-val">{widget.w}</span>
              <button
                type="button"
                className="span-btn"
                disabled={widget.w >= 6}
                onClick={() => onResize(widget.id, Math.min(6, widget.w + 1), widget.h)}
                aria-label="Increase width"
              >
                +
              </button>
              <span className="span-sep">×</span>
              <span className="span-axis">H</span>
              <button
                type="button"
                className="span-btn"
                disabled={widget.h <= 1}
                onClick={() => onResize(widget.id, widget.w, Math.max(1, widget.h - 1))}
                aria-label="Decrease height"
              >
                −
              </button>
              <span className="span-val">{widget.h}</span>
              <button
                type="button"
                className="span-btn"
                disabled={widget.h >= 6}
                onClick={() => onResize(widget.id, widget.w, Math.min(6, widget.h + 1))}
                aria-label="Increase height"
              >
                +
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
