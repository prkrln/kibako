import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent } from 'react';
import { EditToolbar } from './components/EditToolbar';
import { WidgetFrame } from './components/WidgetFrame';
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

  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [viewportSize, setViewportSize] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));

  // Persist every state update to localStorage
  useEffect(() => {
    saveAppState(state);
  }, [state]);

  // Apply theme attribute to document root
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', state.settings.theme);
  }, [state.settings.theme]);

  // Observe viewport dimensions dynamically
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

  // Hidden Edit Mode shortcut: Shift + E (ignored when typing in inputs/textareas/contenteditable)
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

  const updateWidgets = useCallback((updater: (prev: WidgetItem[]) => WidgetItem[]) => {
    setState((prev) => ({ ...prev, widgets: updater(prev.widgets) }));
  }, []);

  const handleMoveWidget = (id: string, delta: -1 | 1) => {
    updateWidgets((widgets) => {
      const idx = widgets.findIndex((w) => w.id === id);
      const target = idx + delta;
      if (idx === -1 || target < 0 || target >= widgets.length) return widgets;
      const next = [...widgets];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const handleResizeWidget = (id: string, w: number, h: number) => {
    updateWidgets((widgets) =>
      widgets.map((item) => (item.id === id ? { ...item, w, h } : item)),
    );
  };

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

  const handleDragStart = (id: string, e: DragEvent<HTMLElement>) => {
    setDraggedId(id);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id);
  };

  const handleDragOver = (id: string, e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverId !== id) setDragOverId(id);
  };

  const handleDrop = (targetId: string, e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    const sourceId = draggedId || e.dataTransfer.getData('text/plain');
    setDraggedId(null);
    setDragOverId(null);
    if (!sourceId || sourceId === targetId) return;

    updateWidgets((widgets) => {
      const fromIdx = widgets.findIndex((w) => w.id === sourceId);
      const toIdx = widgets.findIndex((w) => w.id === targetId);
      if (fromIdx === -1 || toIdx === -1) return widgets;
      const next = [...widgets];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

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

  const gridStyle = {
    '--cols': layout.cols,
    '--cell-size': `${layout.cellSize}px`,
    '--grid-gap': `${layout.gap}px`,
  } as CSSProperties;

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
      <main className="bento-grid" style={gridStyle}>
        {state.widgets.length === 0 ? (
          <div className="empty-dashboard">
            <p>Your dashboard is empty.</p>
            <p className="muted">
              Press <kbd>Shift</kbd> + <kbd>E</kbd> to add widgets.
            </p>
          </div>
        ) : (
          state.widgets.map((widget, idx) => {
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
                editMode={editMode}
                canMoveLeft={idx > 0}
                canMoveRight={idx < state.widgets.length - 1}
                isDragging={draggedId === widget.id}
                isDragOver={dragOverId === widget.id && draggedId !== widget.id}
                onMove={handleMoveWidget}
                onResize={handleResizeWidget}
                onEdit={setEditingWidget}
                onDelete={handleDeleteWidget}
                onDragStart={handleDragStart}
                onDragOver={handleDragOver}
                onDrop={handleDrop}
                onDragEnd={() => {
                  setDraggedId(null);
                  setDragOverId(null);
                }}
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
