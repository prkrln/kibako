import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Calendar, Check, Plus, RefreshCw, X } from 'lucide-react';
import { createId } from '../../data/defaults';
import type { CalDAVSettings, TodoConfig, TodoItem } from '../../types';
import {
  deleteCalDAVResource,
  fetchCalDAVTodos,
  formatCalDAVError,
  putCalDAVTodo,
} from '../../utils/caldav';
import { formatYMD, pad2 } from '../../utils/ical';

interface TodoWidgetProps {
  config: TodoConfig;
  caldav: CalDAVSettings;
  localTodos: TodoItem[];
  onChangeLocalTodos: (next: TodoItem[]) => void;
}

type SyncState = 'local' | 'caldav' | 'fallback';

export function isTodoNotStarted(todo: TodoItem, now = new Date()): boolean {
  if (!todo.startDate) return false;
  const todayStr = formatYMD(now);
  if (todo.startDate > todayStr) return true;
  if (todo.startDate === todayStr && todo.startTime) {
    const nowHHMM = `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
    return todo.startTime > nowHHMM;
  }
  return false;
}

export function TodoWidget({
  config,
  caldav,
  localTodos,
  onChangeLocalTodos,
}: TodoWidgetProps) {
  const [newTitle, setNewTitle] = useState('');
  const [showStartDatePicker, setShowStartDatePicker] = useState(false);
  const [newStartDate, setNewStartDate] = useState('');
  const [caldavTodos, setCaldavTodos] = useState<TodoItem[]>([]);
  const [collectionUrl, setCollectionUrl] = useState<string | undefined>(undefined);
  const [syncState, setSyncState] = useState<SyncState>(
    caldav.enabled && caldav.serverUrl.trim() ? 'caldav' : 'local',
  );
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  const caldavActive = Boolean(caldav.enabled && caldav.serverUrl.trim());

  const syncFromCalDAV = useCallback(async () => {
    if (!caldavActive) {
      setSyncState('local');
      setSyncError(null);
      return;
    }
    setSyncing(true);
    setSyncError(null);
    try {
      const res = await fetchCalDAVTodos(caldav);
      setCaldavTodos(res.todos);
      setCollectionUrl(res.collectionUrl);
      setSyncState('caldav');
    } catch (err) {
      setSyncState('fallback');
      setSyncError(formatCalDAVError(err));
    } finally {
      setSyncing(false);
    }
  }, [caldav, caldavActive]);

  useEffect(() => {
    void syncFromCalDAV();
  }, [syncFromCalDAV]);

  const activeTodos = syncState === 'caldav' ? caldavTodos : localTodos;

  const visibleTodos = useMemo(() => {
    const now = new Date();
    return activeTodos.filter((todo) => {
      if (config.hideCompleted && todo.completed) return false;
      if (config.hideNotStarted && isTodoNotStarted(todo, now)) return false;
      return true;
    });
  }, [activeTodos, config.hideCompleted, config.hideNotStarted]);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    const startDate = newStartDate.trim() || undefined;
    setNewTitle('');
    setNewStartDate('');
    setShowStartDatePicker(false);

    const item: TodoItem = {
      id: createId('todo'),
      uid: `${createId('todo')}@kibako.local`,
      title,
      completed: false,
      createdAt: new Date().toISOString(),
      startDate,
      source: syncState === 'caldav' ? 'caldav' : 'local',
    };

    if (syncState === 'caldav') {
      setCaldavTodos((prev) => [...prev, item]);
      try {
        const saved = await putCalDAVTodo(caldav, item, collectionUrl);
        setCaldavTodos((prev) => prev.map((t) => (t.id === item.id ? saved : t)));
      } catch (err) {
        setSyncError(formatCalDAVError(err));
        setCaldavTodos((prev) => prev.filter((t) => t.id !== item.id));
      }
    } else {
      onChangeLocalTodos([...localTodos, item]);
    }
  };

  const handleToggle = async (todo: TodoItem) => {
    const toggled: TodoItem = { ...todo, completed: !todo.completed };

    if (syncState === 'caldav') {
      setCaldavTodos((prev) => prev.map((t) => (t.id === todo.id ? toggled : t)));
      try {
        const saved = await putCalDAVTodo(caldav, toggled, collectionUrl);
        setCaldavTodos((prev) => prev.map((t) => (t.id === todo.id ? saved : t)));
      } catch (err) {
        setSyncError(formatCalDAVError(err));
        setCaldavTodos((prev) => prev.map((t) => (t.id === todo.id ? todo : t)));
      }
    } else {
      onChangeLocalTodos(localTodos.map((t) => (t.id === todo.id ? toggled : t)));
    }
  };

  const handleDelete = async (todo: TodoItem) => {
    if (syncState === 'caldav' && todo.href) {
      setCaldavTodos((prev) => prev.filter((t) => t.id !== todo.id));
      try {
        await deleteCalDAVResource(caldav, todo.href, todo.etag);
      } catch (err) {
        setSyncError(formatCalDAVError(err));
        setCaldavTodos((prev) => [...prev, todo]);
      }
    } else {
      onChangeLocalTodos(localTodos.filter((t) => t.id !== todo.id));
    }
  };

  return (
    <div className="todo-widget">
      <div className="widget-header-row">
        <span className="widget-subtle-title">{config.title || 'Tasks'}</span>
        <span
          className={`sync-pill is-${syncState}`}
          title={
            syncState === 'caldav'
              ? 'Synced via CalDAV VTODO'
              : syncState === 'fallback'
                ? `CalDAV unreachable — using local fallback.\n${syncError ?? ''}`
                : 'Stored locally in browser'
          }
        >
          <span className="sync-dot" />
          {caldavActive && (
            <button
              type="button"
              className="subtle-icon-btn"
              onClick={() => void syncFromCalDAV()}
              aria-label="Sync tasks"
              title="Sync tasks"
            >
              <RefreshCw size={10} strokeWidth={1.6} className={syncing ? 'spin' : ''} />
            </button>
          )}
        </span>
      </div>

      <div className="todo-list">
        {visibleTodos.length === 0 ? (
          <div className="widget-empty-hint">No tasks</div>
        ) : (
          visibleTodos.map((todo) => (
            <div
              key={todo.id}
              className={`sub-item todo-row ${todo.completed ? 'is-completed' : ''}`}
            >
              <button
                type="button"
                className="todo-toggle"
                onClick={() => void handleToggle(todo)}
                aria-label={todo.completed ? `Mark "${todo.title}" incomplete` : `Complete "${todo.title}"`}
                title={todo.startDate ? `Starts ${todo.startDate}` : undefined}
              >
                <span className={`todo-checkbox ${todo.completed ? 'is-checked' : ''}`}>
                  {todo.completed && <Check size={10} strokeWidth={2.2} />}
                </span>
                <span className="todo-text">{todo.title}</span>
              </button>
              <button
                type="button"
                className="todo-delete-btn"
                onClick={() => void handleDelete(todo)}
                title="Remove task"
                aria-label={`Remove "${todo.title}"`}
              >
                <X size={11} strokeWidth={1.6} />
              </button>
            </div>
          ))
        )}
      </div>

      {showStartDatePicker && (
        <div className="todo-start-row">
          <input
            type="date"
            className="todo-start-date-input"
            value={newStartDate}
            onChange={(e) => setNewStartDate(e.target.value)}
            aria-label="Task start date"
          />
        </div>
      )}

      <form onSubmit={handleAdd} className="todo-add-form">
        <input
          type="text"
          className="todo-input"
          placeholder="Add task..."
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
        />
        <button
          type="button"
          className={`todo-add-btn ${showStartDatePicker || newStartDate ? 'is-active' : ''}`}
          onClick={() => setShowStartDatePicker((v) => !v)}
          aria-label="Set start date"
          title="Set start date"
        >
          <Calendar size={12} strokeWidth={1.5} />
        </button>
        <button type="submit" className="todo-add-btn" aria-label="Add task" title="Add task">
          <Plus size={14} strokeWidth={1.6} />
        </button>
      </form>
    </div>
  );
}
