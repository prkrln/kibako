import type { CSSProperties, PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import type { GridPlacement, WidgetItem } from '../types';

export type ResizeDirection = 'e' | 's' | 'se';

export interface DragVisualState {
  widgetId: string;
  fixedLeft: number;
  fixedTop: number;
  width: number;
  height: number;
}

export interface ResizeVisualState {
  widgetId: string;
  liveWidth: number;
  liveHeight: number;
}

interface WidgetFrameProps {
  widget: WidgetItem;
  placement?: GridPlacement;
  effectiveW: number;
  effectiveH: number;
  cellSize: number;
  gap: number;
  editMode: boolean;
  dragVisual: DragVisualState | null;
  resizeVisual: ResizeVisualState | null;
  onStartDrag: (widget: WidgetItem, e: ReactPointerEvent<HTMLElement>) => void;
  onStartResize: (
    widget: WidgetItem,
    dir: ResizeDirection,
    e: ReactPointerEvent<HTMLElement>,
  ) => void;
  onEdit: (widget: WidgetItem) => void;
  onDelete: (id: string) => void;
  children: ReactNode;
}

export function WidgetFrame({
  widget,
  placement,
  effectiveW,
  effectiveH,
  cellSize,
  gap,
  editMode,
  dragVisual,
  resizeVisual,
  onStartDrag,
  onStartResize,
  onEdit,
  onDelete,
  children,
}: WidgetFrameProps) {
  const isThisDragging = dragVisual?.widgetId === widget.id;
  const isThisResizing = resizeVisual?.widgetId === widget.id;

  const col = placement?.col ?? 1;
  const row = placement?.row ?? 1;
  const slotLeft = (col - 1) * (cellSize + gap);
  const slotTop = (row - 1) * (cellSize + gap);
  const slotWidth = effectiveW * cellSize + (effectiveW - 1) * gap;
  const slotHeight = effectiveH * cellSize + (effectiveH - 1) * gap;

  let style: CSSProperties;

  if (!editMode) {
    style = placement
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
  } else if (isThisDragging && dragVisual) {
    style = {
      position: 'fixed',
      left: `${dragVisual.fixedLeft}px`,
      top: `${dragVisual.fixedTop}px`,
      width: `${dragVisual.width}px`,
      height: `${dragVisual.height}px`,
      zIndex: 60,
      '--eff-w': effectiveW,
      '--eff-h': effectiveH,
    } as CSSProperties;
  } else {
    style = {
      position: 'absolute',
      left: `${slotLeft}px`,
      top: `${slotTop}px`,
      width: `${isThisResizing && resizeVisual ? resizeVisual.liveWidth : slotWidth}px`,
      height: `${isThisResizing && resizeVisual ? resizeVisual.liveHeight : slotHeight}px`,
      zIndex: isThisResizing ? 40 : undefined,
      '--eff-w': effectiveW,
      '--eff-h': effectiveH,
    } as CSSProperties;
  }

  return (
    <>
      {editMode && isThisDragging && (
        <div
          className="widget-drop-placeholder"
          style={{
            left: `${slotLeft}px`,
            top: `${slotTop}px`,
            width: `${slotWidth}px`,
            height: `${slotHeight}px`,
          }}
          aria-hidden="true"
        />
      )}

      <section
        className={[
          'widget',
          `widget-type-${widget.type}`,
          editMode ? 'is-edit-mode' : '',
          isThisDragging ? 'is-floating-drag' : '',
          isThisResizing ? 'is-resizing' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        style={style}
        onPointerDown={(e) => {
          if (editMode) onStartDrag(widget, e);
        }}
      >
        <div className={`widget-content ${editMode ? 'is-edit-dimmed' : ''}`}>{children}</div>

        {editMode && (
          <div className="widget-edit-overlay" aria-label="Widget edit controls">
            <div className="widget-edit-top">
              <div className="widget-edit-actions">
                <button
                  type="button"
                  className="edit-chip-btn"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => onEdit(widget)}
                  title="Edit widget"
                  aria-label="Edit widget"
                >
                  <Pencil size={11} strokeWidth={1.6} />
                </button>
                <button
                  type="button"
                  className="edit-chip-btn is-danger"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => onDelete(widget.id)}
                  title="Remove widget"
                  aria-label="Remove widget"
                >
                  <Trash2 size={11} strokeWidth={1.6} />
                </button>
              </div>
            </div>

            <div className="widget-edit-bottom">
              <span className="span-badge">
                {widget.w}×{widget.h}
              </span>
            </div>

            <div
              className="resize-handle-right"
              onPointerDown={(e) => onStartResize(widget, 'e', e)}
              title="Drag edge to resize width"
            />
            <div
              className="resize-handle-bottom"
              onPointerDown={(e) => onStartResize(widget, 's', e)}
              title="Drag edge to resize height"
            />
            <div
              className="resize-handle-corner"
              onPointerDown={(e) => onStartResize(widget, 'se', e)}
              title="Drag corner to resize"
            />
          </div>
        )}
      </section>
    </>
  );
}
