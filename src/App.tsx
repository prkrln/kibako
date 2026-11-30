import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { EditToolbar } from './components/EditToolbar';
import {
  WidgetFrame,
  type DragVisualState,
  type ResizeDirection,
  type ResizeVisualState,
} from './components/WidgetFrame';
import { AddWidgetModal } from './components/modals/AddWidgetModal';
import { GlobalSettingsModal } from './components/modals/GlobalSettingsModal';
import { WidgetEditorModal } from './components/modals/WidgetEditorModal';
import { AiChatWidget } from './components/widgets/AiChatWidget';
import { BigButtonWidget } from './components/widgets/BigButtonWidget';
import { CalendarWidget } from './components/widgets/CalendarWidget';
import { ClockWidget } from './components/widgets/ClockWidget';
import { DopamineWidget } from './components/widgets/DopamineWidget';
import { HabitTrackerWidget } from './components/widgets/HabitTrackerWidget';
import { LinkListWidget } from './components/widgets/LinkListWidget';
import { MetronomeWidget } from './components/widgets/MetronomeWidget';
import { RssReaderWidget } from './components/widgets/RssReaderWidget';
import { ScratchpadWidget } from './components/widgets/ScratchpadWidget';
import { TimerWidget } from './components/widgets/TimerWidget';
import { TodoWidget } from './components/widgets/TodoWidget';
import { WeatherWidget } from './components/widgets/WeatherWidget';
import { createDefaultState, createNewWidget } from './data/defaults';
import type {
  AppState,
  CalendarEvent,
  DopamineMatrix,
  GlobalSettings,
  HabitItem,
  TodoItem,
  WidgetItem,
  WidgetType,
} from './types';
import { solveGridLayout } from './utils/gridSolver';
import {
  downloadStateBackup,
  loadAppState,
  parseImportedState,
  saveAppState,
} from './utils/storage';

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"], [contenteditable=""]'));
}

export function App() {
  const [state, setState] = useState<AppState>(() => loadAppState());
  const [editMode, setEditMode] = useState(false);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [editingWidget, setEditingWidget] = useState<WidgetItem | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [dragVisual, setDragVisual] = useState<DragVisualState | null>(null);
  const [resizeVisual, setResizeVisual] = useState<ResizeVisualState | null>(null);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const gridRef = useRef<HTMLElement | null>(null);
  const [viewportSize, setViewportSize] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));

  useEffect(() => {
    saveAppState(state);
  }, [state]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', state.settings.theme);
  }, [state.settings.theme]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewportSize({ width: rect.width, height: rect.height });
      }
    };

    updateSize();
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) {
        setViewportSize({ width, height });
      }
    });
    observer.observe(el);

    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isEditableElement(e.target)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 'E' || (e.shiftKey && e.key.toLowerCase() === 'e')) {
        e.preventDefault();
        setEditMode((prev) => !prev);
        return;
      }

      if (
        e.key === 'Escape' &&
        editMode &&
        !addModalOpen &&
        !settingsModalOpen &&
        !editingWidget
      ) {
        setEditMode(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editMode, addModalOpen, settingsModalOpen, editingWidget]);

  useEffect(() => {
    if (!statusMessage) return;
    const id = window.setTimeout(() => setStatusMessage(null), 3200);
    return () => window.clearTimeout(id);
  }, [statusMessage]);

  const layout = useMemo(
    () =>
      solveGridLayout(
        viewportSize.width,
        viewportSize.height,
        state.widgets.map((w) => ({ id: w.id, w: w.w, h: w.h, type: w.type })),
        { editMode },
      ),
    [viewportSize.width, viewportSize.height, state.widgets, editMode],
  );

  const placementById = useMemo(
    () => new Map(layout.placements.map((p) => [p.widgetId, p])),
    [layout.placements],
  );

  // Keep latest layout in a ref for pointermove hit-testing
  const layoutRef = useRef(layout);
  layoutRef.current = layout;

  const updateWidgets = useCallback((updater: (prev: WidgetItem[]) => WidgetItem[]) => {
    setState((prev) => ({ ...prev, widgets: updater(prev.widgets) }));
  }, []);

  const handleResizeWidget = useCallback(
    (id: string, w: number, h: number) => {
      updateWidgets((widgets) =>
        widgets.map((item) => (item.id === id ? { ...item, w, h } : item)),
      );
    },
    [updateWidgets],
  );

  const handleSaveWidget = (updated: WidgetItem) => {
    updateWidgets((widgets) =>
      widgets.map((item) => (item.id === updated.id ? updated : item)),
    );
  };

  const handleDeleteWidget = (id: string) => {
    updateWidgets((widgets) => widgets.filter((item) => item.id !== id));
  };

  const handleAddWidget = (type: WidgetType) => {
    const newWidget = createNewWidget(type);
    updateWidgets((widgets) => [...widgets, newWidget]);
    if (type === 'big-button' || type === 'link-list') {
      setEditingWidget(newWidget);
    }
  };

  // Smooth iPhone-style pointer drag with live grid reflow
  const handleStartDrag = useCallback(
    (widget: WidgetItem, e: ReactPointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      const targetEl = e.currentTarget;
      const rect = targetEl.getBoundingClientRect();
      const startX = e.clientX;
      const startY = e.clientY;
      const grabOffsetX = startX - rect.left;
      const grabOffsetY = startY - rect.top;

      let active = false;
      let lastSwapAt = 0;

      const onMove = (ev: PointerEvent) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        if (!active) {
          if (Math.hypot(dx, dy) < 5) return;
          active = true;
        }

        const fixedLeft = ev.clientX - grabOffsetX;
        const fixedTop = ev.clientY - grabOffsetY;

        setDragVisual({
          widgetId: widget.id,
          fixedLeft,
          fixedTop,
          width: rect.width,
          height: rect.height,
        });

        const gridEl = gridRef.current;
        if (!gridEl) return;
        const gridRect = gridEl.getBoundingClientRect();
        const curLayout = layoutRef.current;
        const step = curLayout.cellSize + curLayout.gap;
        if (step <= 0) return;

        const centerX = fixedLeft + rect.width / 2 - gridRect.left;
        const centerY = fixedTop + rect.height / 2 - gridRect.top;
        const targetCol = Math.max(1, Math.min(curLayout.cols, Math.floor(centerX / step) + 1));
        const targetRow = Math.max(1, Math.min(curLayout.rows, Math.floor(centerY / step) + 1));

        const hit = curLayout.placements.find(
          (p) =>
            p.widgetId !== widget.id &&
            targetCol >= p.col &&
            targetCol < p.col + p.w &&
            targetRow >= p.row &&
            targetRow < p.row + p.h,
        );

        const now = Date.now();
        if (hit && now - lastSwapAt > 110) {
          lastSwapAt = now;
          updateWidgets((widgets) => {
            const fromIdx = widgets.findIndex((w) => w.id === widget.id);
            const toIdx = widgets.findIndex((w) => w.id === hit.widgetId);
            if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return widgets;
            const next = [...widgets];
            const [moved] = next.splice(fromIdx, 1);
            next.splice(toIdx, 0, moved);
            return next;
          });
        }
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        setDragVisual(null);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [updateWidgets],
  );

  // Edge-drag resizing
  const handleStartResize = useCallback(
    (widget: WidgetItem, dir: ResizeDirection, e: ReactPointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      e.preventDefault();

      const startX = e.clientX;
      const startY = e.clientY;
      const origW = widget.w;
      const origH = widget.h;
      const curLayout = layoutRef.current;
      const effOrigW = Math.min(origW, curLayout.cols);
      const origPxW = effOrigW * curLayout.cellSize + (effOrigW - 1) * curLayout.gap;
      const origPxH = origH * curLayout.cellSize + (origH - 1) * curLayout.gap;

      let lastW = origW;
      let lastH = origH;

      const onMove = (ev: PointerEvent) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        const l = layoutRef.current;
        const step = l.cellSize + l.gap;

        const liveWidth = dir.includes('e')
          ? Math.max(l.cellSize * 0.65, origPxW + dx)
          : origPxW;
        const liveHeight = dir.includes('s')
          ? Math.max(l.cellSize * 0.65, origPxH + dy)
          : origPxH;

        setResizeVisual({
          widgetId: widget.id,
          liveWidth,
          liveHeight,
        });

        const nextW = dir.includes('e')
          ? Math.max(1, Math.min(6, origW + Math.round(dx / step)))
          : origW;
        const nextH = dir.includes('s')
          ? Math.max(1, Math.min(6, origH + Math.round(dy / step)))
          : origH;

        if (nextW !== lastW || nextH !== lastH) {
          lastW = nextW;
          lastH = nextH;
          handleResizeWidget(widget.id, nextW, nextH);
        }
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        setResizeVisual(null);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [handleResizeWidget],
  );

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const imported = parseImportedState(text);
      setState(imported);
      setStatusMessage('Backup imported');
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Invalid JSON backup');
    }
  };

  const handleExportJson = () => {
    downloadStateBackup(state);
    setStatusMessage('Backup exported');
  };

  const handleSaveSettings = (nextSettings: GlobalSettings) => {
    setState((prev) => ({ ...prev, settings: nextSettings }));
  };

  const handleChangeLocalEvents = (nextEvents: CalendarEvent[]) => {
    setState((prev) => ({ ...prev, localEvents: nextEvents }));
  };

  const handleChangeLocalTodos = (nextTodos: TodoItem[]) => {
    setState((prev) => ({ ...prev, localTodos: nextTodos }));
  };

  const handleChangeDopamine = (nextDopamine: DopamineMatrix) => {
    setState((prev) => ({ ...prev, dopamine: nextDopamine }));
  };

  const handleChangeHabits = (nextHabits: HabitItem[]) => {
    setState((prev) => ({ ...prev, habits: nextHabits }));
  };

  const handleResetAll = () => {
    setState(createDefaultState());
    setStatusMessage('Reset to defaults');
  };

  const viewportStyle = {
    '--outer-pad-x': `${layout.padX}px`,
    '--outer-pad-y': `${layout.padY}px`,
  } as CSSProperties;

  const editGridWidth =
    layout.cols * layout.cellSize + Math.max(0, layout.cols - 1) * layout.gap;
  const editGridHeight =
    layout.rows * layout.cellSize + Math.max(0, layout.rows - 1) * layout.gap;

  const gridStyle: CSSProperties = editMode
    ? ({
        '--cols': layout.cols,
        '--cell-size': `${layout.cellSize}px`,
        '--grid-gap': `${layout.gap}px`,
        width: `${editGridWidth}px`,
        height: `${editGridHeight}px`,
      } as CSSProperties)
    : ({
        '--cols': layout.cols,
        '--cell-size': `${layout.cellSize}px`,
        '--grid-gap': `${layout.gap}px`,
      } as CSSProperties);

  const renderWidgetContent = (widget: WidgetItem, effW: number, effH: number) => {
    switch (widget.type) {
      case 'clock':
        return (
          <ClockWidget
            config={widget.config}
            settings={state.settings}
            w={effW}
            h={effH}
          />
        );
      case 'big-button':
        return <BigButtonWidget config={widget.config} editMode={editMode} />;
      case 'link-list':
        return <LinkListWidget config={widget.config} editMode={editMode} />;
      case 'weather':
        return (
          <WeatherWidget
            config={widget.config}
            weatherSettings={state.settings.weather}
            w={effW}
            h={effH}
          />
        );
      case 'calendar':
        return (
          <CalendarWidget
            config={widget.config}
            caldav={state.settings.caldav}
            localEvents={state.localEvents}
            onChangeLocalEvents={handleChangeLocalEvents}
            clockFormat={state.settings.clockFormat}
            w={effW}
          />
        );
      case 'todo':
        return (
          <TodoWidget
            config={widget.config}
            caldav={state.settings.caldav}
            localTodos={state.localTodos}
            onChangeLocalTodos={handleChangeLocalTodos}
          />
        );
      case 'timer':
        return <TimerWidget config={widget.config} />;
      case 'dopamine':
        return (
          <DopamineWidget
            config={widget.config}
            dopamine={state.dopamine}
            onChangeDopamine={handleChangeDopamine}
            editMode={editMode}
          />
        );
      case 'scratchpad':
        return (
          <ScratchpadWidget
            config={widget.config}
            onChangeConfig={(nextConfig) =>
              handleSaveWidget({ ...widget, config: nextConfig })
            }
          />
        );
      case 'habit-tracker':
        return (
          <HabitTrackerWidget
            config={widget.config}
            habits={state.habits}
            onChangeHabits={handleChangeHabits}
          />
        );
      case 'metronome':
        return (
          <MetronomeWidget
            config={widget.config}
            onChangeConfig={(nextConfig) =>
              handleSaveWidget({ ...widget, config: nextConfig })
            }
          />
        );
      case 'rss-reader':
        return <RssReaderWidget config={widget.config} editMode={editMode} />;
      case 'ai-chat':
        return <AiChatWidget config={widget.config} aiSettings={state.settings.ai} />;
    }
  };

  return (
    <div
      ref={viewportRef}
      className={`bento-viewport ${layout.overflowY ? 'is-scrollable' : ''} ${
        editMode ? 'is-edit-active' : ''
      }`}
      style={viewportStyle}
    >
      <main
        ref={gridRef}
        className={`bento-grid ${editMode ? 'is-edit-mode' : ''}`}
        style={gridStyle}
      >
        {state.widgets.length === 0 ? (
          <div className="empty-dashboard">
            <p>Your dashboard is empty.</p>
            <p className="muted">
              Press <kbd>Shift</kbd> + <kbd>E</kbd> to add widgets.
            </p>
          </div>
        ) : (
          state.widgets.map((widget) => {
            const placement = placementById.get(widget.id);
            const effW = placement?.w ?? Math.min(widget.w, layout.cols);
            const effH = placement?.h ?? widget.h;
            return (
              <WidgetFrame
                key={widget.id}
                widget={widget}
                placement={placement}
                effectiveW={effW}
                effectiveH={effH}
                cellSize={layout.cellSize}
                gap={layout.gap}
                editMode={editMode}
                dragVisual={dragVisual}
                resizeVisual={resizeVisual}
                onStartDrag={handleStartDrag}
                onStartResize={handleStartResize}
                onEdit={setEditingWidget}
                onDelete={handleDeleteWidget}
              >
                {renderWidgetContent(widget, effW, effH)}
              </WidgetFrame>
            );
          })
        )}
      </main>

      {editMode && (
        <EditToolbar
          onAddWidget={() => setAddModalOpen(true)}
          onOpenSettings={() => setSettingsModalOpen(true)}
          onExportJson={handleExportJson}
          onImportJson={(f) => void handleImportJson(f)}
          onDone={() => setEditMode(false)}
          statusMessage={statusMessage}
        />
      )}

      <AddWidgetModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        onAdd={handleAddWidget}
      />

      <WidgetEditorModal
        widget={editingWidget}
        onClose={() => setEditingWidget(null)}
        onSave={handleSaveWidget}
      />

      <GlobalSettingsModal
        open={settingsModalOpen}
        settings={state.settings}
        onClose={() => setSettingsModalOpen(false)}
        onSave={handleSaveSettings}
        onResetAll={handleResetAll}
      />
    </div>
  );
}

export default App;
