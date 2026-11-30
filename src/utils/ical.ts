import type { CalendarEvent, TodoItem } from '../types';

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatYMD(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function parseYMD(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

export function addDaysYMD(ymd: string, days: number): string {
  const d = parseYMD(ymd);
  d.setDate(d.getDate() + days);
  return formatYMD(d);
}

export function unfoldIcsLines(ics: string): string[] {
  const normalized = ics.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rawLines = normalized.split('\n');
  const unfolded: string[] = [];

  for (const line of rawLines) {
    if ((line.startsWith(' ') || line.startsWith('\t')) && unfolded.length > 0) {
      unfolded[unfolded.length - 1] += line.slice(1);
    } else if (line.length > 0) {
      unfolded.push(line);
    }
  }
  return unfolded;
}

export function foldIcsLine(line: string): string {
  const maxLen = 75;
  if (line.length <= maxLen) return line;
  const parts: string[] = [line.slice(0, maxLen)];
  let i = maxLen;
  while (i < line.length) {
    parts.push(' ' + line.slice(i, i + maxLen - 1));
    i += maxLen - 1;
  }
  return parts.join('\r\n');
}

export function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

export function unescapeIcsText(text: string): string {
  return text
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\');
}

interface ParsedProp {
  name: string;
  params: Record<string, string>;
  value: string;
}

function parseContentLine(line: string): ParsedProp | null {
  const colonIdx = findUnquotedColon(line);
  if (colonIdx === -1) return null;

  const left = line.slice(0, colonIdx);
  const value = line.slice(colonIdx + 1);
  const segments = splitParams(left);
  const name = (segments[0] ?? '').toUpperCase();
  const params: Record<string, string> = {};

  for (let i = 1; i < segments.length; i++) {
    const eq = segments[i].indexOf('=');
    if (eq !== -1) {
      const k = segments[i].slice(0, eq).toUpperCase();
      const v = segments[i].slice(eq + 1).replace(/^"|"$/g, '');
      params[k] = v;
    }
  }

  return { name, params, value };
}

function findUnquotedColon(line: string): number {
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (ch === ':' && !inQuotes) return i;
  }
  return -1;
}

function splitParams(left: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < left.length; i++) {
    const ch = left[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      cur += ch;
    } else if (ch === ';' && !inQuotes) {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur) out.push(cur);
  return out;
}

interface ParsedDateValue {
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  allDay: boolean;
}

function parseIcsDateValue(value: string, params: Record<string, string>): ParsedDateValue | null {
  const clean = value.trim();
  // Date-only: YYYYMMDD
  const dateOnly = /^(\d{4})(\d{2})(\d{2})$/.exec(clean);
  if (dateOnly || params.VALUE?.toUpperCase() === 'DATE') {
    if (!dateOnly) return null;
    return {
      date: `${dateOnly[1]}-${dateOnly[2]}-${dateOnly[3]}`,
      allDay: true,
    };
  }

  // DateTime: YYYYMMDDTHHMMSS[Z]
  const dt = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/i.exec(clean);
  if (!dt) return null;

  const year = Number(dt[1]);
  const month = Number(dt[2]);
  const day = Number(dt[3]);
  const hour = Number(dt[4]);
  const minute = Number(dt[5]);
  const second = Number(dt[6]);
  const isUtc = Boolean(dt[7]);

  if (isUtc) {
    const utcDate = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
    return {
      date: formatYMD(utcDate),
      time: `${pad2(utcDate.getHours())}:${pad2(utcDate.getMinutes())}`,
      allDay: false,
    };
  }

  return {
    date: `${dt[1]}-${dt[2]}-${dt[3]}`,
    time: `${dt[4]}:${dt[5]}`,
    allDay: false,
  };
}

function extractBlocks(ics: string, targetType: 'VEVENT' | 'VTODO'): ParsedProp[][] {
  const lines = unfoldIcsLines(ics);
  const stack: string[] = [];
  const results: ParsedProp[][] = [];
  let currentProps: ParsedProp[] | null = null;

  for (const line of lines) {
    const prop = parseContentLine(line);
    if (!prop) continue;

    if (prop.name === 'BEGIN') {
      const comp = prop.value.trim().toUpperCase();
      stack.push(comp);
      if (comp === targetType && stack.filter((s) => s === targetType).length === 1) {
        currentProps = [];
      }
      continue;
    }

    if (prop.name === 'END') {
      const comp = prop.value.trim().toUpperCase();
      if (comp === targetType && currentProps) {
        results.push(currentProps);
        currentProps = null;
      }
      stack.pop();
      continue;
    }

    // Only collect direct properties of the target component (ignore nested VALARM etc.)
    if (currentProps && stack[stack.length - 1] === targetType) {
      currentProps.push(prop);
    }
  }

  return results;
}

export function parseVEventsFromIcs(
  ics: string,
  meta: { etag?: string; href?: string; source?: 'local' | 'caldav' } = {},
): CalendarEvent[] {
  const blocks = extractBlocks(ics, 'VEVENT');
  const events: CalendarEvent[] = [];

  for (let idx = 0; idx < blocks.length; idx++) {
    const props = blocks[idx];
    const map = new Map<string, ParsedProp>();
    for (const p of props) {
      if (!map.has(p.name)) map.set(p.name, p);
    }

    const uid = map.get('UID')?.value.trim() || `event-${idx}-${Date.now()}`;
    const summaryProp = map.get('SUMMARY');
    const title = summaryProp ? unescapeIcsText(summaryProp.value) : '(Untitled)';
    const dtStartProp = map.get('DTSTART');
    if (!dtStartProp) continue;

    const startParsed = parseIcsDateValue(dtStartProp.value, dtStartProp.params);
    if (!startParsed) continue;

    const dtEndProp = map.get('DTEND');
    const endParsed = dtEndProp ? parseIcsDateValue(dtEndProp.value, dtEndProp.params) : null;

    let endDate = startParsed.date;
    let endTime = endParsed?.time;

    if (endParsed) {
      if (startParsed.allDay && endParsed.allDay) {
        // RFC 5545 all-day DTEND is exclusive; convert to inclusive UI endDate
        const inclusiveEnd = addDaysYMD(endParsed.date, -1);
        endDate = inclusiveEnd >= startParsed.date ? inclusiveEnd : startParsed.date;
      } else {
        endDate = endParsed.date;
      }
    }

    const location = map.get('LOCATION') ? unescapeIcsText(map.get('LOCATION')!.value) : undefined;
    const description = map.get('DESCRIPTION')
      ? unescapeIcsText(map.get('DESCRIPTION')!.value)
      : undefined;
    const rrule = map.get('RRULE')?.value.trim();

    events.push({
      id: `${meta.href ?? uid}#${idx}`,
      uid,
      title,
      startDate: startParsed.date,
      endDate: endDate !== startParsed.date ? endDate : undefined,
      startTime: startParsed.time,
      endTime,
      allDay: startParsed.allDay,
      location,
      description,
      rrule,
      etag: meta.etag,
      href: meta.href,
      rawIcs: ics,
      source: meta.source ?? 'caldav',
    });
  }

  return events;
}

export function parseVTodosFromIcs(
  ics: string,
  meta: { etag?: string; href?: string; source?: 'local' | 'caldav' } = {},
): TodoItem[] {
  const blocks = extractBlocks(ics, 'VTODO');
  const todos: TodoItem[] = [];

  for (let idx = 0; idx < blocks.length; idx++) {
    const props = blocks[idx];
    const map = new Map<string, ParsedProp>();
    for (const p of props) {
      if (!map.has(p.name)) map.set(p.name, p);
    }

    const uid = map.get('UID')?.value.trim() || `todo-${idx}-${Date.now()}`;
    const summaryProp = map.get('SUMMARY');
    const title = summaryProp ? unescapeIcsText(summaryProp.value) : '(Untitled task)';
    const status = map.get('STATUS')?.value.trim().toUpperCase();
    const completed = status === 'COMPLETED' || Boolean(map.get('COMPLETED'));
    const createdRaw = map.get('CREATED')?.value.trim() || new Date().toISOString();
    const dtStartProp = map.get('DTSTART');
    const startParsed = dtStartProp
      ? parseIcsDateValue(dtStartProp.value, dtStartProp.params)
      : null;

    todos.push({
      id: `${meta.href ?? uid}#${idx}`,
      uid,
      title,
      completed,
      createdAt: createdRaw,
      startDate: startParsed?.date,
      startTime: startParsed?.time,
      etag: meta.etag,
      href: meta.href,
      rawIcs: ics,
      source: meta.source ?? 'caldav',
    });
  }

  return todos;
}

function formatUtcStamp(d = new Date()): string {
  return (
    `${d.getUTCFullYear()}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}` +
    `T${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}${pad2(d.getUTCSeconds())}Z`
  );
}

function formatLocalDateTimeProp(dateYMD: string, timeHHMM: string): string {
  const [y, m, d] = dateYMD.split('-');
  const [hh, mm] = timeHHMM.split(':');
  return `${y}${m}${d}T${hh || '09'}${mm || '00'}00`;
}

function formatDateProp(dateYMD: string): string {
  return dateYMD.replace(/-/g, '');
}

/**
 * Updates lines inside a specific top-level component (VEVENT or VTODO) while preserving
 * unknown/foreign properties and nested components (like VALARM).
 */
function updateRawIcsComponent(
  rawIcs: string,
  component: 'VEVENT' | 'VTODO',
  replacements: Record<string, string | null>,
): string {
  const lines = unfoldIcsLines(rawIcs);
  const stack: string[] = [];
  const handled = new Set<string>();
  const out: string[] = [];
  let inTargetRoot = false;

  for (const line of lines) {
    const prop = parseContentLine(line);
    if (!prop) {
      out.push(line);
      continue;
    }

    if (prop.name === 'BEGIN') {
      const comp = prop.value.trim().toUpperCase();
      stack.push(comp);
      if (comp === component && stack.filter((s) => s === component).length === 1) {
        inTargetRoot = true;
      }
      out.push(line);
      continue;
    }

    if (prop.name === 'END') {
      const comp = prop.value.trim().toUpperCase();
      if (comp === component && inTargetRoot) {
        for (const [key, serializedLine] of Object.entries(replacements)) {
          if (!handled.has(key) && serializedLine !== null) {
            out.push(serializedLine);
            handled.add(key);
          }
        }
        inTargetRoot = false;
      }
      stack.pop();
      out.push(line);
      continue;
    }

    if (inTargetRoot && stack[stack.length - 1] === component) {
      if (Object.prototype.hasOwnProperty.call(replacements, prop.name)) {
        const nextLine = replacements[prop.name];
        if (!handled.has(prop.name) && nextLine !== null) {
          out.push(nextLine);
          handled.add(prop.name);
        }
        continue;
      }
    }

    out.push(line);
  }

  return out.map(foldIcsLine).join('\r\n') + '\r\n';
}

export function buildEventIcs(event: CalendarEvent): string {
  const stamp = formatUtcStamp();
  const startClean = formatDateProp(event.startDate);
  const inclusiveEnd = event.endDate && event.endDate >= event.startDate ? event.endDate : event.startDate;

  let dtStartLine: string;
  let dtEndLine: string;

  if (event.allDay) {
    dtStartLine = `DTSTART;VALUE=DATE:${startClean}`;
    dtEndLine = `DTEND;VALUE=DATE:${formatDateProp(addDaysYMD(inclusiveEnd, 1))}`;
  } else {
    const startTime = event.startTime || '09:00';
    let endTime = event.endTime || startTime;
    if (!event.endTime) {
      const [h, m] = startTime.split(':').map(Number);
      const nextHour = Math.min(23, (h || 9) + 1);
      endTime = `${pad2(nextHour)}:${pad2(m || 0)}`;
    }
    dtStartLine = `DTSTART:${formatLocalDateTimeProp(event.startDate, startTime)}`;
    dtEndLine = `DTEND:${formatLocalDateTimeProp(inclusiveEnd, endTime)}`;
  }

  if (event.rawIcs) {
    return updateRawIcsComponent(event.rawIcs, 'VEVENT', {
      SUMMARY: `SUMMARY:${escapeIcsText(event.title)}`,
      DTSTART: dtStartLine,
      DTEND: dtEndLine,
      LOCATION: event.location ? `LOCATION:${escapeIcsText(event.location)}` : null,
      DESCRIPTION: event.description ? `DESCRIPTION:${escapeIcsText(event.description)}` : null,
      'LAST-MODIFIED': `LAST-MODIFIED:${stamp}`,
    });
  }

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Kibako Homepage//EN',
    'BEGIN:VEVENT',
    `UID:${event.uid}`,
    `DTSTAMP:${stamp}`,
    dtStartLine,
    dtEndLine,
    `SUMMARY:${escapeIcsText(event.title)}`,
  ];

  if (event.location) lines.push(`LOCATION:${escapeIcsText(event.location)}`);
  if (event.description) lines.push(`DESCRIPTION:${escapeIcsText(event.description)}`);
  if (event.rrule) lines.push(`RRULE:${event.rrule}`);

  lines.push('END:VEVENT', 'END:VCALENDAR');
  return lines.map(foldIcsLine).join('\r\n') + '\r\n';
}

export function buildTodoIcs(todo: TodoItem): string {
  const stamp = formatUtcStamp();
  const statusLine = todo.completed ? 'STATUS:COMPLETED' : 'STATUS:NEEDS-ACTION';
  const pctLine = todo.completed ? 'PERCENT-COMPLETE:100' : 'PERCENT-COMPLETE:0';
  const completedLine = todo.completed ? `COMPLETED:${stamp}` : null;
  const dtStartLine = todo.startDate
    ? todo.startTime
      ? `DTSTART:${formatLocalDateTimeProp(todo.startDate, todo.startTime)}`
      : `DTSTART;VALUE=DATE:${formatDateProp(todo.startDate)}`
    : null;

  if (todo.rawIcs) {
    const replacements: Record<string, string | null> = {
      SUMMARY: `SUMMARY:${escapeIcsText(todo.title)}`,
      STATUS: statusLine,
      'PERCENT-COMPLETE': pctLine,
      COMPLETED: completedLine,
      'LAST-MODIFIED': `LAST-MODIFIED:${stamp}`,
    };
    if (dtStartLine) replacements.DTSTART = dtStartLine;
    return updateRawIcsComponent(todo.rawIcs, 'VTODO', replacements);
  }

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Kibako Homepage//EN',
    'BEGIN:VTODO',
    `UID:${todo.uid}`,
    `DTSTAMP:${stamp}`,
    `CREATED:${stamp}`,
    `SUMMARY:${escapeIcsText(todo.title)}`,
    statusLine,
    pctLine,
  ];
  if (dtStartLine) lines.push(dtStartLine);
  if (completedLine) lines.push(completedLine);
  lines.push('END:VTODO', 'END:VCALENDAR');
  return lines.map(foldIcsLine).join('\r\n') + '\r\n';
}

export interface EventOccurrence {
  event: CalendarEvent;
  date: string; // YYYY-MM-DD
}

const WEEKDAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const;

function parseRRule(rrule: string): Record<string, string> {
  const parts: Record<string, string> = {};
  for (const seg of rrule.split(';')) {
    const [k, v] = seg.split('=');
    if (k && v) parts[k.toUpperCase()] = v.toUpperCase();
  }
  return parts;
}

function parseUntilYMD(untilRaw: string): string | null {
  const m = /^(\d{4})(\d{2})(\d{2})/.exec(untilRaw);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

/**
 * Expands events (including multi-day spans and simple RRULEs) across [rangeStart, rangeEnd] inclusive.
 */
export function expandEventsForRange(
  events: readonly CalendarEvent[],
  rangeStart: string,
  rangeEnd: string,
): Map<string, CalendarEvent[]> {
  const byDate = new Map<string, CalendarEvent[]>();

  const pushOccurrence = (dateStr: string, evt: CalendarEvent) => {
    if (dateStr < rangeStart || dateStr > rangeEnd) return;
    const list = byDate.get(dateStr) ?? [];
    list.push(evt);
    byDate.set(dateStr, list);
  };

  for (const evt of events) {
    if (!evt.rrule) {
      const start = evt.startDate;
      const end = evt.endDate && evt.endDate >= start ? evt.endDate : start;
      let cur = start < rangeStart ? rangeStart : start;
      const limit = end > rangeEnd ? rangeEnd : end;
      while (cur <= limit) {
        pushOccurrence(cur, evt);
        cur = addDaysYMD(cur, 1);
      }
      continue;
    }

    const rule = parseRRule(evt.rrule);
    const freq = rule.FREQ;
    const interval = Math.max(1, Number(rule.INTERVAL) || 1);
    const maxCount = rule.COUNT ? Math.max(1, Number(rule.COUNT) || 1) : 400;
    const until = rule.UNTIL ? parseUntilYMD(rule.UNTIL) : null;
    const byDays = rule.BYDAY ? rule.BYDAY.split(',').map((d) => d.slice(-2)) : null;

    const effectiveEnd = until && until < rangeEnd ? until : rangeEnd;
    if (evt.startDate > effectiveEnd) continue;

    let count = 0;
    const startObj = parseYMD(evt.startDate);

    if (freq === 'DAILY') {
      let cur = evt.startDate;
      while (cur <= effectiveEnd && count < maxCount) {
        pushOccurrence(cur, evt);
        count++;
        cur = addDaysYMD(cur, interval);
      }
    } else if (freq === 'WEEKLY') {
      const targetDays =
        byDays && byDays.length > 0
          ? byDays
          : [WEEKDAY_CODES[startObj.getDay()]];
      let weekCursor = new Date(startObj);
      weekCursor.setDate(weekCursor.getDate() - weekCursor.getDay());

      while (formatYMD(weekCursor) <= effectiveEnd && count < maxCount) {
        for (let dow = 0; dow < 7; dow++) {
          const dayObj = new Date(weekCursor);
          dayObj.setDate(weekCursor.getDate() + dow);
          const dayStr = formatYMD(dayObj);
          if (dayStr < evt.startDate) continue;
          if (dayStr > effectiveEnd || count >= maxCount) break;
          if (targetDays.includes(WEEKDAY_CODES[dayObj.getDay()])) {
            pushOccurrence(dayStr, evt);
            count++;
          }
        }
        weekCursor.setDate(weekCursor.getDate() + 7 * interval);
      }
    } else if (freq === 'MONTHLY') {
      const targetDay = startObj.getDate();
      let monthOffset = 0;
      while (count < maxCount) {
        const d = new Date(startObj.getFullYear(), startObj.getMonth() + monthOffset, 1);
        const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
        if (targetDay <= lastDay) {
          d.setDate(targetDay);
          const dayStr = formatYMD(d);
          if (dayStr > effectiveEnd) break;
          if (dayStr >= evt.startDate) {
            pushOccurrence(dayStr, evt);
            count++;
          }
        }
        monthOffset += interval;
        if (monthOffset > 1200) break;
      }
    } else if (freq === 'YEARLY') {
      let yearOffset = 0;
      while (count < maxCount) {
        const d = new Date(
          startObj.getFullYear() + yearOffset,
          startObj.getMonth(),
          startObj.getDate(),
        );
        const dayStr = formatYMD(d);
        if (dayStr > effectiveEnd) break;
        if (d.getMonth() === startObj.getMonth() && dayStr >= evt.startDate) {
          pushOccurrence(dayStr, evt);
          count++;
        }
        yearOffset += interval;
        if (yearOffset > 100) break;
      }
    } else {
      pushOccurrence(evt.startDate, evt);
    }
  }

  for (const [, list] of byDate) {
    list.sort((a, b) => {
      if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
      return (a.startTime ?? '').localeCompare(b.startTime ?? '');
    });
  }

  return byDate;
}
