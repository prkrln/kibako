import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { createId } from '../../data/defaults';
import type { CalDAVSettings, CalendarConfig, CalendarEvent } from '../../types';
import {
  deleteCalDAVResource,
  fetchCalDAVEvents,
  formatCalDAVError,
  putCalDAVEvent,
} from '../../utils/caldav';
import {
  addDaysYMD,
  expandEventsForRange,
  formatYMD,
  parseYMD,
} from '../../utils/ical';

interface CalendarWidgetProps {
  config: CalendarConfig;
  caldav: CalDAVSettings;
  localEvents: CalendarEvent[];
  onChangeLocalEvents: (next: CalendarEvent[]) => void;
  clockFormat: '12h' | '24h';
  w: number;
}

type ZoomLevel = 'month' | 'day' | 'year';
type SyncState = 'local' | 'caldav' | 'fallback';

const WEEKDAYS_SHORT = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function formatTimeDisplay(timeHHMM: string | undefined, clockFormat: '12h' | '24h'): string {
  if (!timeHHMM) return '';
  if (clockFormat === '24h') return timeHHMM;
  const [hStr, mStr] = timeHHMM.split(':');
  const h = Number(hStr);
  if (!Number.isFinite(h)) return timeHHMM;
  const meridiem = h >= 12 ? 'pm' : 'am';
  const h12 = h % 12 || 12;
  return `${h12}:${mStr || '00'}${meridiem}`;
}

export function CalendarWidget({
  caldav,
  localEvents,
  onChangeLocalEvents,
  clockFormat,
  w,
}: CalendarWidgetProps) {
  const todayStr = formatYMD(new Date());
  const todayObj = parseYMD(todayStr);

  const [zoom, setZoom] = useState<ZoomLevel>('month');
  const [viewYear, setViewYear] = useState(todayObj.getFullYear());
  const [viewMonth, setViewMonth] = useState(todayObj.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayStr);

  const [caldavEvents, setCaldavEvents] = useState<CalendarEvent[]>([]);
  const [collectionUrl, setCollectionUrl] = useState<string | undefined>(undefined);
  const [syncState, setSyncState] = useState<SyncState>(
    caldav.enabled && caldav.serverUrl.trim() ? 'caldav' : 'local',
  );
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  // Day-view add/edit event form state
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [formTitle, setFormTitle] = useState('');
  const [formAllDay, setFormAllDay] = useState(false);
  const [formStartTime, setFormStartTime] = useState('09:00');
  const [formEndTime, setFormEndTime] = useState('10:00');
  const [formLocation, setFormLocation] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [savingEvent, setSavingEvent] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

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
      const res = await fetchCalDAVEvents(caldav);
      setCaldavEvents(res.events);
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

  const activeEvents = syncState === 'caldav' ? caldavEvents : localEvents;

  // Expand occurrences for the visible year (covers both Month and Year views smoothly!)
  const yearStart = `${viewYear}-01-01`;
  const yearEnd = `${viewYear}-12-31`;
  // Include a little padding around Dec/Jan grid overflow
  const rangeStart = addDaysYMD(yearStart, -7);
  const rangeEnd = addDaysYMD(yearEnd, 7);

  const occurrencesByDate = useMemo(
    () => expandEventsForRange(activeEvents, rangeStart, rangeEnd),
    [activeEvents, rangeStart, rangeEnd],
  );

  const selectedDayEvents = occurrencesByDate.get(selectedDate) ?? [];

  const monthMatrix = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const startOffset = firstOfMonth.getDay();
    const gridStart = new Date(viewYear, viewMonth, 1 - startOffset);
    const cells: { dateStr: string; day: number; inMonth: boolean }[] = [];

    for (let i = 0; i < 42; i++) {
      const d = new Date(gridStart);
      d.setDate(gridStart.getDate() + i);
      cells.push({
        dateStr: formatYMD(d),
        day: d.getDate(),
        inMonth: d.getMonth() === viewMonth,
      });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const stepMonth = (delta: number) => {
    const d = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };

  const openDayView = (dateStr: string) => {
    const parsed = parseYMD(dateStr);
    setSelectedDate(dateStr);
    setViewYear(parsed.getFullYear());
    setViewMonth(parsed.getMonth());
    setFormOpen(false);
    setEditingEventId(null);
    setActionError(null);
    setZoom('day');
  };

  const startCreateEvent = () => {
    setEditingEventId(null);
    setFormTitle('');
    setFormAllDay(false);
    setFormStartTime('09:00');
    setFormEndTime('10:00');
    setFormLocation('');
    setFormDescription('');
    setActionError(null);
    setFormOpen(true);
  };

  const startEditEvent = (evt: CalendarEvent) => {
    setEditingEventId(evt.id);
    setFormTitle(evt.title);
    setFormAllDay(evt.allDay);
    setFormStartTime(evt.startTime || '09:00');
    setFormEndTime(evt.endTime || '10:00');
    setFormLocation(evt.location || '');
    setFormDescription(evt.description || '');
    setActionError(null);
    setFormOpen(true);
  };

  const handleSaveEvent = async (e: FormEvent) => {
    e.preventDefault();
    const title = formTitle.trim();
    if (!title) return;

    const existing = editingEventId
      ? activeEvents.find((ev) => ev.id === editingEventId)
      : undefined;

    const draftEvent: CalendarEvent = existing
      ? {
          ...existing,
          title,
          allDay: formAllDay,
          startTime: formAllDay ? undefined : formStartTime,
          endTime: formAllDay ? undefined : formEndTime,
          location: formLocation.trim() || undefined,
          description: formDescription.trim() || undefined,
        }
      : {
          id: createId('evt'),
          uid: `${createId('evt')}@bento.local`,
          title,
          startDate: selectedDate,
          allDay: formAllDay,
          startTime: formAllDay ? undefined : formStartTime,
          endTime: formAllDay ? undefined : formEndTime,
          location: formLocation.trim() || undefined,
          description: formDescription.trim() || undefined,
          source: syncState === 'caldav' ? 'caldav' : 'local',
        };

    setActionError(null);
    if (syncState === 'caldav') {
      setSavingEvent(true);
      try {
        const saved = await putCalDAVEvent(caldav, draftEvent, collectionUrl);
        setCaldavEvents((prev) =>
          existing ? prev.map((ev) => (ev.id === existing.id ? saved : ev)) : [...prev, saved],
        );
        setFormOpen(false);
        setEditingEventId(null);
      } catch (err) {
        setActionError(formatCalDAVError(err));
      } finally {
        setSavingEvent(false);
      }
    } else {
      const next = existing
        ? localEvents.map((ev) => (ev.id === existing.id ? draftEvent : ev))
        : [...localEvents, draftEvent];
      onChangeLocalEvents(next);
      setFormOpen(false);
      setEditingEventId(null);
    }
  };

  const handleDeleteEvent = async (evt: CalendarEvent) => {
    setActionError(null);
    if (syncState === 'caldav' && evt.href) {
      try {
        await deleteCalDAVResource(caldav, evt.href, evt.etag);
        setCaldavEvents((prev) => prev.filter((item) => item.id !== evt.id));
      } catch (err) {
        setActionError(formatCalDAVError(err));
      }
    } else {
      onChangeLocalEvents(localEvents.filter((item) => item.id !== evt.id));
    }
  };

  const statusIndicator = (
    <span
      className={`sync-pill is-${syncState}`}
      title={
        syncState === 'caldav'
          ? 'Synced with CalDAV'
          : syncState === 'fallback'
            ? `CalDAV unreachable — using local fallback.\n${syncError ?? ''}`
            : 'Stored locally in browser'
      }
    >
      <span className="sync-dot" />
      <span>{syncState === 'caldav' ? 'CalDAV' : syncState === 'fallback' ? 'Offline' : 'Local'}</span>
      {caldavActive && (
        <button
          type="button"
          className="subtle-icon-btn"
          onClick={() => void syncFromCalDAV()}
          aria-label="Sync CalDAV"
          title="Sync CalDAV"
        >
          <RefreshCw size={10} strokeWidth={1.6} className={syncing ? 'spin' : ''} />
        </button>
      )}
    </span>
  );

  if (zoom === 'year') {
    return (
      <div className="calendar-widget">
        <div className="calendar-header">
          <div className="calendar-nav-group">
            <button
              type="button"
              className="subtle-icon-btn"
              onClick={() => setZoom('month')}
              title="Back to Month view"
              aria-label="Back to Month view"
            >
              <ArrowLeft size={14} strokeWidth={1.5} />
            </button>
            <button
              type="button"
              className="subtle-icon-btn"
              onClick={() => setViewYear((y) => y - 1)}
              aria-label="Previous year"
            >
              <ChevronLeft size={14} strokeWidth={1.5} />
            </button>
            <span className="calendar-title-static">{viewYear}</span>
            <button
              type="button"
              className="subtle-icon-btn"
              onClick={() => setViewYear((y) => y + 1)}
              aria-label="Next year"
            >
              <ChevronRight size={14} strokeWidth={1.5} />
            </button>
          </div>
          {statusIndicator}
        </div>

        <div className={`year-grid ${w >= 3 ? 'is-4col' : ''}`}>
          {MONTHS_SHORT.map((monthName, mIdx) => {
            const firstDow = new Date(viewYear, mIdx, 1).getDay();
            const daysInMonth = new Date(viewYear, mIdx + 1, 0).getDate();
            const isCurrentMonth =
              viewYear === todayObj.getFullYear() && mIdx === todayObj.getMonth();

            return (
              <button
                key={monthName}
                type="button"
                className={`sub-item year-month-card ${isCurrentMonth ? 'is-current-month' : ''}`}
                onClick={() => {
                  setViewMonth(mIdx);
                  setZoom('month');
                }}
              >
                <div className="year-month-name">{monthName}</div>
                <div className="year-mini-days">
                  {Array.from({ length: firstDow }).map((_, idx) => (
                    <span key={`e-${idx}`} className="year-mini-cell is-empty" />
                  ))}
                  {Array.from({ length: daysInMonth }).map((_, idx) => {
                    const dayNum = idx + 1;
                    const ymd = `${viewYear}-${String(mIdx + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                    const hasEvt = (occurrencesByDate.get(ymd)?.length ?? 0) > 0;
                    const isToday = ymd === todayStr;
                    return (
                      <span
                        key={dayNum}
                        className={`year-mini-cell ${hasEvt ? 'has-evt' : ''} ${isToday ? 'is-today' : ''}`}
                      >
                        {dayNum}
                      </span>
                    );
                  })}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (zoom === 'day') {
    const dayDate = parseYMD(selectedDate);
    const dayLabel = dayDate.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });

    return (
      <div className="calendar-widget">
        <div className="calendar-header">
          <div className="calendar-nav-group">
            <button
              type="button"
              className="subtle-icon-btn"
              onClick={() => setZoom('month')}
              title="Back to Month view"
              aria-label="Back to Month view"
            >
              <ArrowLeft size={14} strokeWidth={1.5} />
            </button>
            <button
              type="button"
              className="subtle-icon-btn"
              onClick={() => openDayView(addDaysYMD(selectedDate, -1))}
              aria-label="Previous day"
            >
              <ChevronLeft size={14} strokeWidth={1.5} />
            </button>
            <span className="calendar-title-static">{dayLabel}</span>
            <button
              type="button"
              className="subtle-icon-btn"
              onClick={() => openDayView(addDaysYMD(selectedDate, 1))}
              aria-label="Next day"
            >
              <ChevronRight size={14} strokeWidth={1.5} />
            </button>
          </div>
          <div className="calendar-nav-group">
            {statusIndicator}
            <button
              type="button"
              className="subtle-icon-btn"
              onClick={startCreateEvent}
              title="Add event"
              aria-label="Add event"
            >
              <Plus size={14} strokeWidth={1.6} />
            </button>
          </div>
        </div>

        {actionError && <div className="calendar-inline-error">{actionError}</div>}

        {formOpen ? (
          <form onSubmit={handleSaveEvent} className="day-event-form">
            <input
              type="text"
              className="bento-input"
              placeholder="Event title"
              required
              autoFocus
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
            />
            <label className="form-check">
              <input
                type="checkbox"
                checked={formAllDay}
                onChange={(e) => setFormAllDay(e.target.checked)}
              />
              <span>All day</span>
            </label>
            {!formAllDay && (
              <div className="day-time-inputs">
                <input
                  type="time"
                  className="bento-input"
                  value={formStartTime}
                  onChange={(e) => setFormStartTime(e.target.value)}
                />
                <span className="time-dash">–</span>
                <input
                  type="time"
                  className="bento-input"
                  value={formEndTime}
                  onChange={(e) => setFormEndTime(e.target.value)}
                />
              </div>
            )}
            <input
              type="text"
              className="bento-input"
              placeholder="Location (optional)"
              value={formLocation}
              onChange={(e) => setFormLocation(e.target.value)}
            />
            <textarea
              className="bento-input day-notes-input"
              rows={2}
              placeholder="Notes (optional)"
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
            />
            <div className="day-form-actions">
              <button
                type="button"
                className="bento-btn"
                onClick={() => {
                  setFormOpen(false);
                  setEditingEventId(null);
                }}
              >
                Cancel
              </button>
              <button type="submit" className="bento-btn is-primary" disabled={savingEvent}>
                {savingEvent ? 'Saving…' : editingEventId ? 'Update' : 'Add'}
              </button>
            </div>
          </form>
        ) : (
          <div className="day-events-list">
            {selectedDayEvents.length === 0 ? (
              <div className="widget-empty-hint">
                No events for {dayLabel}.
              </div>
            ) : (
              selectedDayEvents.map((evt) => (
                <div key={evt.id} className="sub-item day-event-card">
                  <div className="day-event-main">
                    <div className="day-event-time">
                      {evt.allDay
                        ? 'All day'
                        : `${formatTimeDisplay(evt.startTime, clockFormat)}${
                            evt.endTime ? ` – ${formatTimeDisplay(evt.endTime, clockFormat)}` : ''
                          }`}
                    </div>
                    <div className="day-event-title">{evt.title}</div>
                    {evt.location && <div className="day-event-meta">{evt.location}</div>}
                    {evt.description && <div className="day-event-meta">{evt.description}</div>}
                  </div>
                  <div className="day-event-actions">
                    <button
                      type="button"
                      className="subtle-icon-btn"
                      onClick={() => startEditEvent(evt)}
                      title="Edit event"
                      aria-label="Edit event"
                    >
                      <Pencil size={12} strokeWidth={1.5} />
                    </button>
                    <button
                      type="button"
                      className="subtle-icon-btn is-danger"
                      onClick={() => void handleDeleteEvent(evt)}
                      title="Delete event"
                      aria-label="Delete event"
                    >
                      <Trash2 size={12} strokeWidth={1.5} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    );
  }

  // Default: Monthly View + compact agenda for selected day
  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
  });
  const selectedObj = parseYMD(selectedDate);
  const agendaLabel = selectedObj.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });

  return (
    <div className="calendar-widget">
      <div className="calendar-header">
        <div className="calendar-nav-group">
          <button
            type="button"
            className="subtle-icon-btn"
            onClick={() => stepMonth(-1)}
            aria-label="Previous month"
          >
            <ChevronLeft size={14} strokeWidth={1.5} />
          </button>
          <button
            type="button"
            className="calendar-title-btn"
            onClick={() => setZoom('year')}
            title="Zoom out to Year overview"
          >
            {monthLabel}
          </button>
          <button
            type="button"
            className="subtle-icon-btn"
            onClick={() => stepMonth(1)}
            aria-label="Next month"
          >
            <ChevronRight size={14} strokeWidth={1.5} />
          </button>
        </div>
        {statusIndicator}
      </div>

      <div className="calendar-weekdays">
        {WEEKDAYS_SHORT.map((d, i) => (
          <span key={i} className="calendar-weekday">
            {d}
          </span>
        ))}
      </div>

      <div className="calendar-month-grid">
        {monthMatrix.map((cell) => {
          const dayEvents = occurrencesByDate.get(cell.dateStr) ?? [];
          const isToday = cell.dateStr === todayStr;
          const isSelected = cell.dateStr === selectedDate;
          const dotCount = Math.min(3, dayEvents.length);

          return (
            <button
              key={cell.dateStr}
              type="button"
              className={[
                'sub-item calendar-day-cell',
                cell.inMonth ? '' : 'is-outside',
                isToday ? 'is-today' : '',
                isSelected ? 'is-selected' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              title={
                isSelected
                  ? 'Click again to open Day view'
                  : 'Click to view agenda · Double-click for Day view'
              }
              onClick={() => {
                if (isSelected) {
                  openDayView(cell.dateStr);
                } else {
                  setSelectedDate(cell.dateStr);
                }
              }}
              onDoubleClick={() => openDayView(cell.dateStr)}
            >
              <span className="calendar-day-num">{cell.day}</span>
              <span className="calendar-day-dots">
                {Array.from({ length: dotCount }).map((_, idx) => (
                  <span key={idx} className="calendar-dot" />
                ))}
              </span>
            </button>
          );
        })}
      </div>

      <div className="calendar-agenda">
        <div className="calendar-agenda-head">
          <button
            type="button"
            className="agenda-day-trigger"
            onClick={() => openDayView(selectedDate)}
            title="Open Day view"
          >
            <span>{selectedDate === todayStr ? `Today · ${agendaLabel}` : agendaLabel}</span>
          </button>
          <button
            type="button"
            className="subtle-icon-btn"
            onClick={() => {
              openDayView(selectedDate);
              startCreateEvent();
            }}
            title="Add event to selected day"
            aria-label="Add event"
          >
            <Plus size={12} strokeWidth={1.6} />
          </button>
        </div>
        <div className="calendar-agenda-list">
          {selectedDayEvents.length === 0 ? (
            <div className="agenda-empty">Clear day</div>
          ) : (
            selectedDayEvents.map((evt) => (
              <button
                key={evt.id}
                type="button"
                className="sub-item agenda-row"
                onClick={() => openDayView(selectedDate)}
              >
                <span className="agenda-time">
                  {evt.allDay ? 'All day' : formatTimeDisplay(evt.startTime, clockFormat)}
                </span>
                <span className="agenda-title">{evt.title}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
