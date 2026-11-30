import { useMemo, useState, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight, Plus, X } from 'lucide-react';
import { createId } from '../../data/defaults';
import type { HabitItem, HabitTrackerConfig } from '../../types';
import { formatYMD } from '../../utils/ical';

interface HabitTrackerWidgetProps {
  config: HabitTrackerConfig;
  habits: HabitItem[];
  onChangeHabits: (next: HabitItem[]) => void;
}

const WEEKDAYS_SHORT = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function HabitTrackerWidget({ habits, onChangeHabits }: HabitTrackerWidgetProps) {
  const todayStr = formatYMD(new Date());
  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [selectedHabitId, setSelectedHabitId] = useState<string>(habits[0]?.id ?? '');
  const [addingHabit, setAddingHabit] = useState(false);
  const [newHabitName, setNewHabitName] = useState('');

  const activeHabit =
    habits.find((h) => h.id === selectedHabitId) ?? habits[0] ?? null;

  const completedSet = useMemo(
    () => new Set(activeHabit?.completedDates ?? []),
    [activeHabit],
  );

  const monthCells = useMemo(() => {
    const firstDow = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: ({ dateStr: string; day: number } | null)[] = [];
    for (let i = 0; i < firstDow; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ dateStr, day: d });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-`;
  const monthCompletions = activeHabit
    ? activeHabit.completedDates.filter((d) => d.startsWith(monthPrefix)).length
    : 0;

  const stepMonth = (delta: number) => {
    const d = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };

  const toggleDate = (dateStr: string) => {
    if (!activeHabit) return;
    const exists = activeHabit.completedDates.includes(dateStr);
    const nextDates = exists
      ? activeHabit.completedDates.filter((d) => d !== dateStr)
      : [...activeHabit.completedDates, dateStr].sort();

    onChangeHabits(
      habits.map((h) => (h.id === activeHabit.id ? { ...h, completedDates: nextDates } : h)),
    );
  };

  const handleAddHabit = (e: FormEvent) => {
    e.preventDefault();
    const name = newHabitName.trim();
    if (!name) return;
    const created: HabitItem = {
      id: createId('hab'),
      name,
      completedDates: [],
    };
    onChangeHabits([...habits, created]);
    setSelectedHabitId(created.id);
    setNewHabitName('');
    setAddingHabit(false);
  };

  const handleDeleteHabit = (id: string) => {
    const next = habits.filter((h) => h.id !== id);
    onChangeHabits(next);
    if (selectedHabitId === id) {
      setSelectedHabitId(next[0]?.id ?? '');
    }
  };

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
  });

  return (
    <div className="habit-widget">
      <div className="habit-header">
        <div className="calendar-nav-group">
          <button
            type="button"
            className="subtle-icon-btn"
            onClick={() => stepMonth(-1)}
            aria-label="Previous month"
          >
            <ChevronLeft size={13} strokeWidth={1.5} />
          </button>
          <span className="habit-month-label">{monthLabel}</span>
          <button
            type="button"
            className="subtle-icon-btn"
            onClick={() => stepMonth(1)}
            aria-label="Next month"
          >
            <ChevronRight size={13} strokeWidth={1.5} />
          </button>
        </div>

        <div className="habit-header-right">
          {activeHabit && <span className="habit-count">{monthCompletions}d</span>}
          <button
            type="button"
            className="subtle-icon-btn"
            onClick={() => setAddingHabit((v) => !v)}
            aria-label="Add habit"
            title="Add habit"
          >
            <Plus size={13} strokeWidth={1.6} />
          </button>
        </div>
      </div>

      {addingHabit && (
        <form onSubmit={handleAddHabit} className="habit-add-form">
          <input
            type="text"
            className="habit-add-input"
            placeholder="New habit..."
            autoFocus
            value={newHabitName}
            onChange={(e) => setNewHabitName(e.target.value)}
          />
          <button type="submit" className="subtle-icon-btn" aria-label="Save habit">
            <Plus size={12} strokeWidth={1.6} />
          </button>
        </form>
      )}

      {habits.length > 0 && (
        <div className="habit-tabs">
          {habits.map((h) => {
            const isActive = activeHabit?.id === h.id;
            return (
              <div key={h.id} className={`habit-tab ${isActive ? 'is-active' : ''}`}>
                <button
                  type="button"
                  className="habit-tab-btn"
                  onClick={() => setSelectedHabitId(h.id)}
                >
                  {h.name}
                </button>
                {habits.length > 1 && (
                  <button
                    type="button"
                    className="habit-tab-del"
                    onClick={() => handleDeleteHabit(h.id)}
                    aria-label={`Remove ${h.name}`}
                    title={`Remove ${h.name}`}
                  >
                    <X size={10} strokeWidth={1.6} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {!activeHabit ? (
        <div className="widget-empty-hint">Add a habit with +</div>
      ) : (
        <>
          <div className="habit-weekdays">
            {WEEKDAYS_SHORT.map((d, i) => (
              <span key={i} className="habit-weekday">
                {d}
              </span>
            ))}
          </div>

          <div className="habit-grid">
            {monthCells.map((cell, idx) => {
              if (!cell) {
                return <span key={`pad-${idx}`} className="habit-box is-pad" aria-hidden="true" />;
              }
              const done = completedSet.has(cell.dateStr);
              const isToday = cell.dateStr === todayStr;
              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  className={`habit-box ${done ? 'is-done' : ''} ${isToday ? 'is-today' : ''}`}
                  onClick={() => toggleDate(cell.dateStr)}
                  aria-label={`${activeHabit.name} ${cell.dateStr} ${done ? 'completed' : 'incomplete'}`}
                  title={cell.dateStr}
                >
                  <span>{cell.day}</span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
