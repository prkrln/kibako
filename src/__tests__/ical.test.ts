import { describe, expect, it } from 'vitest';
import type { CalendarEvent, TodoItem } from '../types';
import {
  buildEventIcs,
  buildTodoIcs,
  expandEventsForRange,
  parseVEventsFromIcs,
  parseVTodosFromIcs,
  unfoldIcsLines,
} from '../utils/ical';

describe('ical parser & serializer', () => {
  it('unfolds RFC 5545 folded lines', () => {
    const raw = 'BEGIN:VCALENDAR\r\nSUMMARY:Long \r\n folded title\r\nDESCRIPTION:Line1\\n\r\n\tLine2\r\nEND:VCALENDAR';
    const lines = unfoldIcsLines(raw);
    expect(lines).toEqual([
      'BEGIN:VCALENDAR',
      'SUMMARY:Long folded title',
      'DESCRIPTION:Line1\\nLine2',
      'END:VCALENDAR',
    ]);
  });

  it('ignores nested VALARM properties when parsing VEVENT', () => {
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:evt-alarm-1',
      'DTSTART;VALUE=DATE:20261129',
      'DTEND;VALUE=DATE:20261130',
      'SUMMARY:Dentist\\, Downtown',
      'DESCRIPTION:Bring paperwork',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'DESCRIPTION:Reminder',
      'TRIGGER:-PT15M',
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const parsed = parseVEventsFromIcs(ics, { href: '/cal/evt.ics', etag: '"123"' });
    expect(parsed).toHaveLength(1);
    expect(parsed[0].title).toBe('Dentist, Downtown');
    expect(parsed[0].description).toBe('Bring paperwork');
    expect(parsed[0].allDay).toBe(true);
    expect(parsed[0].startDate).toBe('2026-11-29');
    expect(parsed[0].endDate).toBeUndefined(); // exclusive 30th -> single day Nov 29
  });

  it('round-trips VEVENT and preserves foreign properties when rawIcs exists', () => {
    const rawIcs = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:keep-me',
      'DTSTART:20261129T140000',
      'DTEND:20261129T150000',
      'SUMMARY:Original',
      'X-CUSTOM-TAG:important',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const [evt] = parseVEventsFromIcs(rawIcs);
    const updated: CalendarEvent = {
      ...evt,
      title: 'Updated Title',
      startTime: '16:00',
      endTime: '17:30',
    };
    const rebuilt = buildEventIcs(updated);
    expect(rebuilt).toContain('X-CUSTOM-TAG:important');

    const [reparsed] = parseVEventsFromIcs(rebuilt);
    expect(reparsed.title).toBe('Updated Title');
    expect(reparsed.startTime).toBe('16:00');
    expect(reparsed.endTime).toBe('17:30');
  });

  it('round-trips VTODO items cleanly including DTSTART', () => {
    const todo: TodoItem = {
      id: 't1',
      uid: 't1@bento.local',
      title: 'Deploy to Cloudflare Pages; verify',
      completed: true,
      createdAt: '2026-11-29T12:00:00Z',
      startDate: '2026-12-05',
      source: 'caldav',
    };
    const ics = buildTodoIcs(todo);
    const parsed = parseVTodosFromIcs(ics);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].uid).toBe('t1@bento.local');
    expect(parsed[0].title).toBe('Deploy to Cloudflare Pages; verify');
    expect(parsed[0].completed).toBe(true);
    expect(parsed[0].startDate).toBe('2026-12-05');
  });

  it('expands weekly RRULE and multi-day events accurately', () => {
    const events: CalendarEvent[] = [
      {
        id: 'weekly',
        uid: 'weekly@bento',
        title: 'Band rehearsal',
        startDate: '2026-11-02', // Monday
        startTime: '19:00',
        allDay: false,
        rrule: 'FREQ=WEEKLY;COUNT=3',
        source: 'local',
      },
      {
        id: 'trip',
        uid: 'trip@bento',
        title: 'Weekend Cabin',
        startDate: '2026-11-20',
        endDate: '2026-11-22',
        allDay: true,
        source: 'local',
      },
    ];

    const map = expandEventsForRange(events, '2026-11-01', '2026-11-30');
    expect(map.get('2026-11-02')?.[0].title).toBe('Band rehearsal');
    expect(map.get('2026-11-09')?.[0].title).toBe('Band rehearsal');
    expect(map.get('2026-11-16')?.[0].title).toBe('Band rehearsal');
    expect(map.get('2026-11-23')).toBeUndefined();

    expect(map.get('2026-11-20')?.[0].title).toBe('Weekend Cabin');
    expect(map.get('2026-11-21')?.[0].title).toBe('Weekend Cabin');
    expect(map.get('2026-11-22')?.[0].title).toBe('Weekend Cabin');
  });
});
