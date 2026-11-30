import type { CalDAVSettings, CalendarEvent, TodoItem } from '../types';
import { buildEventIcs, buildTodoIcs, parseVEventsFromIcs, parseVTodosFromIcs } from './ical';

export interface CalDAVErrorInfo {
  type: 'cors' | 'auth' | 'http' | 'config';
  message: string;
}

export class CalDAVRequestError extends Error {
  readonly info: CalDAVErrorInfo;

  constructor(info: CalDAVErrorInfo) {
    super(info.message);
    this.name = 'CalDAVRequestError';
    this.info = info;
  }
}

export interface DiscoveredCollections {
  calendarUrl: string;
  todoUrl: string;
}

export interface CalDAVTestResult {
  ok: boolean;
  message: string;
  calendarUrl?: string;
  todoUrl?: string;
  eventCount?: number;
  todoCount?: number;
  errorType?: CalDAVErrorInfo['type'];
}

const DAV_NS = 'DAV:';
const CALDAV_NS = 'urn:ietf:params:xml:ns:caldav';

function encodeBasicAuth(username: string, password: string): string {
  const bytes = new TextEncoder().encode(`${username}:${password}`);
  let bin = '';
  for (const byte of bytes) {
    bin += String.fromCharCode(byte);
  }
  return `Basic ${btoa(bin)}`;
}

function buildCorsHint(serverUrl: string): string {
  let origin = '*';
  if (typeof window !== 'undefined' && window.location?.origin) {
    origin = window.location.origin;
  }
  return (
    `Connection blocked or unreachable for ${serverUrl}. ` +
    `If your Radicale server is running, it is likely missing CORS headers for browser requests. ` +
    `Add a [headers] section in Radicale config:\n` +
    `Access-Control-Allow-Origin = ${origin}\n` +
    `Access-Control-Allow-Methods = GET, POST, PUT, DELETE, PROPFIND, REPORT, OPTIONS\n` +
    `Access-Control-Allow-Headers = Authorization, Content-Type, Depth, If-Match, If-None-Match`
  );
}

function resolveHref(baseUrl: string, href: string): string {
  try {
    return new URL(href, baseUrl).toString();
  } catch {
    return href;
  }
}

function ensureTrailingSlash(url: string): string {
  return url.endsWith('/') ? url : `${url}/`;
}

function getElementsByNSOrLocal(
  parent: Document | Element,
  ns: string,
  localName: string,
): Element[] {
  const byNs = Array.from(parent.getElementsByTagNameNS(ns, localName));
  if (byNs.length > 0) return byNs;
  const all = Array.from(parent.getElementsByTagName('*'));
  return all.filter((el) => el.localName.toLowerCase() === localName.toLowerCase());
}

function getFirstTextByNSOrLocal(
  parent: Document | Element,
  ns: string,
  localName: string,
): string | null {
  const els = getElementsByNSOrLocal(parent, ns, localName);
  const text = els[0]?.textContent?.trim();
  return text || null;
}

async function davFetch(
  url: string,
  settings: CalDAVSettings,
  options: {
    method: string;
    headers?: Record<string, string>;
    body?: string;
  },
): Promise<Response> {
  const headers: Record<string, string> = {
    ...(options.headers ?? {}),
  };

  if (settings.username || settings.password) {
    headers.Authorization = encodeBasicAuth(settings.username, settings.password);
  }

  let res: Response;
  try {
    res = await fetch(url, {
      method: options.method,
      headers,
      body: options.body,
    });
  } catch (err) {
    if (err instanceof TypeError) {
      throw new CalDAVRequestError({
        type: 'cors',
        message: buildCorsHint(url),
      });
    }
    throw new CalDAVRequestError({
      type: 'http',
      message: err instanceof Error ? err.message : 'Network request failed',
    });
  }

  if (res.status === 401 || res.status === 403) {
    throw new CalDAVRequestError({
      type: 'auth',
      message: `Authentication failed (HTTP ${res.status}). Check CalDAV username and password.`,
    });
  }

  if (!res.ok && res.status !== 207) {
    throw new CalDAVRequestError({
      type: 'http',
      message: `CalDAV server returned HTTP ${res.status} ${res.statusText} for ${options.method} ${url}`,
    });
  }

  return res;
}

function parseXmlDoc(xmlText: string): Document {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new CalDAVRequestError({
      type: 'http',
      message: 'Received invalid XML from CalDAV server.',
    });
  }
  return doc;
}

async function propfind(
  url: string,
  settings: CalDAVSettings,
  depth: '0' | '1',
  body: string,
): Promise<Document> {
  const res = await davFetch(url, settings, {
    method: 'PROPFIND',
    headers: {
      Depth: depth,
      'Content-Type': 'application/xml; charset=utf-8',
    },
    body,
  });
  const text = await res.text();
  return parseXmlDoc(text);
}

const DISCOVERY_PROPFIND_BODY = `<?xml version="1.0" encoding="utf-8"?>
<D:propfind xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">
  <D:prop>
    <D:resourcetype/>
    <D:displayname/>
    <D:current-user-principal/>
    <C:calendar-home-set/>
    <C:supported-calendar-component-set/>
  </D:prop>
</D:propfind>`;

export async function discoverCalDAVCollections(
  settings: CalDAVSettings,
): Promise<DiscoveredCollections> {
  if (settings.calendarUrl && settings.todoUrl) {
    return {
      calendarUrl: ensureTrailingSlash(settings.calendarUrl.trim()),
      todoUrl: ensureTrailingSlash(settings.todoUrl.trim()),
    };
  }

  const base = settings.serverUrl.trim();
  if (!base) {
    throw new CalDAVRequestError({
      type: 'config',
      message: 'CalDAV server URL is empty.',
    });
  }

  const normalizedBase = ensureTrailingSlash(base);
  const rootDoc = await propfind(normalizedBase, settings, '0', DISCOVERY_PROPFIND_BODY);

  // Check if the entered URL is already a calendar collection
  const isCalendarDirectly = getElementsByNSOrLocal(rootDoc, CALDAV_NS, 'calendar').length > 0;
  if (isCalendarDirectly) {
    return {
      calendarUrl: ensureTrailingSlash(settings.calendarUrl.trim() || normalizedBase),
      todoUrl: ensureTrailingSlash(settings.todoUrl.trim() || normalizedBase),
    };
  }

  // Follow calendar-home-set or current-user-principal
  let homeHref = getFirstTextByNSOrLocal(
    getElementsByNSOrLocal(rootDoc, CALDAV_NS, 'calendar-home-set')[0] ?? rootDoc,
    DAV_NS,
    'href',
  );

  if (!homeHref) {
    const principalContainer = getElementsByNSOrLocal(rootDoc, DAV_NS, 'current-user-principal')[0];
    const principalHref = principalContainer
      ? getFirstTextByNSOrLocal(principalContainer, DAV_NS, 'href')
      : null;

    if (principalHref) {
      const principalUrl = resolveHref(normalizedBase, principalHref);
      const principalDoc = await propfind(principalUrl, settings, '0', DISCOVERY_PROPFIND_BODY);
      const homeSetEl = getElementsByNSOrLocal(principalDoc, CALDAV_NS, 'calendar-home-set')[0];
      homeHref = homeSetEl ? getFirstTextByNSOrLocal(homeSetEl, DAV_NS, 'href') : null;
    }
  }

  const homeUrl = ensureTrailingSlash(homeHref ? resolveHref(normalizedBase, homeHref) : normalizedBase);
  const homeDoc = await propfind(homeUrl, settings, '1', DISCOVERY_PROPFIND_BODY);
  const responses = getElementsByNSOrLocal(homeDoc, DAV_NS, 'response');

  let foundEventCol = '';
  let foundTodoCol = '';
  let anyCalendarCol = '';

  for (const resp of responses) {
    const hasCal = getElementsByNSOrLocal(resp, CALDAV_NS, 'calendar').length > 0;
    if (!hasCal) continue;

    const href = getFirstTextByNSOrLocal(resp, DAV_NS, 'href');
    if (!href) continue;
    const fullUrl = ensureTrailingSlash(resolveHref(homeUrl, href));
    if (!anyCalendarCol) anyCalendarCol = fullUrl;

    const comps = getElementsByNSOrLocal(resp, CALDAV_NS, 'comp').map((el) =>
      (el.getAttribute('name') || '').toUpperCase(),
    );

    if (comps.length === 0) {
      if (!foundEventCol) foundEventCol = fullUrl;
      if (!foundTodoCol) foundTodoCol = fullUrl;
    } else {
      if (!foundEventCol && comps.includes('VEVENT')) foundEventCol = fullUrl;
      if (!foundTodoCol && comps.includes('VTODO')) foundTodoCol = fullUrl;
    }
  }

  const calendarUrl = settings.calendarUrl.trim()
    ? ensureTrailingSlash(settings.calendarUrl.trim())
    : foundEventCol || anyCalendarCol || normalizedBase;
  const todoUrl = settings.todoUrl.trim()
    ? ensureTrailingSlash(settings.todoUrl.trim())
    : foundTodoCol || anyCalendarCol || calendarUrl;

  return { calendarUrl, todoUrl };
}

interface ReportResource {
  href: string;
  etag?: string;
  icsData: string;
}

async function reportCalendarComponent(
  collectionUrl: string,
  settings: CalDAVSettings,
  component: 'VEVENT' | 'VTODO',
): Promise<ReportResource[]> {
  const body = `<?xml version="1.0" encoding="utf-8"?>
<C:calendar-query xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">
  <D:prop>
    <D:getetag/>
    <C:calendar-data/>
  </D:prop>
  <C:filter>
    <C:comp-filter name="VCALENDAR">
      <C:comp-filter name="${component}"/>
    </C:comp-filter>
  </C:filter>
</C:calendar-query>`;

  const res = await davFetch(collectionUrl, settings, {
    method: 'REPORT',
    headers: {
      Depth: '1',
      'Content-Type': 'application/xml; charset=utf-8',
    },
    body,
  });

  const xmlText = await res.text();
  const doc = parseXmlDoc(xmlText);
  const responses = getElementsByNSOrLocal(doc, DAV_NS, 'response');
  const items: ReportResource[] = [];

  for (const resp of responses) {
    const href = getFirstTextByNSOrLocal(resp, DAV_NS, 'href');
    const etag = getFirstTextByNSOrLocal(resp, DAV_NS, 'getetag') ?? undefined;
    const icsData = getFirstTextByNSOrLocal(resp, CALDAV_NS, 'calendar-data');
    if (href && icsData) {
      items.push({
        href: resolveHref(collectionUrl, href),
        etag,
        icsData,
      });
    }
  }

  return items;
}

export async function fetchCalDAVEvents(
  settings: CalDAVSettings,
): Promise<{ events: CalendarEvent[]; collectionUrl: string }> {
  const { calendarUrl } = await discoverCalDAVCollections(settings);
  const resources = await reportCalendarComponent(calendarUrl, settings, 'VEVENT');
  const events: CalendarEvent[] = [];

  for (const res of resources) {
    events.push(
      ...parseVEventsFromIcs(res.icsData, {
        etag: res.etag,
        href: res.href,
        source: 'caldav',
      }),
    );
  }

  return { events, collectionUrl: calendarUrl };
}

export async function fetchCalDAVTodos(
  settings: CalDAVSettings,
): Promise<{ todos: TodoItem[]; collectionUrl: string }> {
  const { todoUrl } = await discoverCalDAVCollections(settings);
  const resources = await reportCalendarComponent(todoUrl, settings, 'VTODO');
  const todos: TodoItem[] = [];

  for (const res of resources) {
    todos.push(
      ...parseVTodosFromIcs(res.icsData, {
        etag: res.etag,
        href: res.href,
        source: 'caldav',
      }),
    );
  }

  return { todos, collectionUrl: todoUrl };
}

export async function putCalDAVEvent(
  settings: CalDAVSettings,
  event: CalendarEvent,
  collectionUrl?: string,
): Promise<CalendarEvent> {
  const targetCollection =
    collectionUrl || (await discoverCalDAVCollections(settings)).calendarUrl;
  const href = event.href || resolveHref(ensureTrailingSlash(targetCollection), `${event.uid}.ics`);
  const ics = buildEventIcs(event);

  const headers: Record<string, string> = {
    'Content-Type': 'text/calendar; charset=utf-8',
  };
  if (event.href && event.etag) {
    headers['If-Match'] = event.etag;
  } else if (!event.href) {
    headers['If-None-Match'] = '*';
  }

  const res = await davFetch(href, settings, {
    method: 'PUT',
    headers,
    body: ics,
  });

  const nextEtag = res.headers.get('ETag') ?? event.etag;
  return {
    ...event,
    href,
    etag: nextEtag ?? undefined,
    rawIcs: ics,
    source: 'caldav',
  };
}

export async function deleteCalDAVResource(
  settings: CalDAVSettings,
  href: string,
  etag?: string,
): Promise<void> {
  const headers: Record<string, string> = {};
  if (etag) {
    headers['If-Match'] = etag;
  }
  await davFetch(href, settings, {
    method: 'DELETE',
    headers,
  });
}

export async function putCalDAVTodo(
  settings: CalDAVSettings,
  todo: TodoItem,
  collectionUrl?: string,
): Promise<TodoItem> {
  const targetCollection =
    collectionUrl || (await discoverCalDAVCollections(settings)).todoUrl;
  const href = todo.href || resolveHref(ensureTrailingSlash(targetCollection), `${todo.uid}.ics`);
  const ics = buildTodoIcs(todo);

  const headers: Record<string, string> = {
    'Content-Type': 'text/calendar; charset=utf-8',
  };
  if (todo.href && todo.etag) {
    headers['If-Match'] = todo.etag;
  } else if (!todo.href) {
    headers['If-None-Match'] = '*';
  }

  const res = await davFetch(href, settings, {
    method: 'PUT',
    headers,
    body: ics,
  });

  const nextEtag = res.headers.get('ETag') ?? todo.etag;
  return {
    ...todo,
    href,
    etag: nextEtag ?? undefined,
    rawIcs: ics,
    source: 'caldav',
  };
}

export async function testCalDAVConnection(settings: CalDAVSettings): Promise<CalDAVTestResult> {
  try {
    const collections = await discoverCalDAVCollections(settings);
    const [eventsOutcome, todosOutcome] = await Promise.allSettled([
      reportCalendarComponent(collections.calendarUrl, settings, 'VEVENT'),
      reportCalendarComponent(collections.todoUrl, settings, 'VTODO'),
    ]);

    if (eventsOutcome.status === 'rejected') {
      throw eventsOutcome.reason;
    }

    const eventCount = eventsOutcome.value.length;
    if (todosOutcome.status === 'rejected') {
      const reason = todosOutcome.reason;
      if (reason instanceof CalDAVRequestError && (reason.info.type === 'cors' || reason.info.type === 'auth')) {
        throw reason;
      }
      return {
        ok: true,
        calendarUrl: collections.calendarUrl,
        todoUrl: collections.todoUrl,
        eventCount,
        todoCount: 0,
        message: `Connected to calendar (${eventCount} event resource(s)). Tasks collection did not respond to VTODO query; you can set a dedicated Tasks Collection URL if needed.`,
      };
    }

    const todoCount = todosOutcome.value.length;
    return {
      ok: true,
      calendarUrl: collections.calendarUrl,
      todoUrl: collections.todoUrl,
      eventCount,
      todoCount,
      message: `Connected cleanly. Found ${eventCount} calendar resource(s) and ${todoCount} task resource(s).`,
    };
  } catch (err) {
    if (err instanceof CalDAVRequestError) {
      return {
        ok: false,
        errorType: err.info.type,
        message: err.info.message,
      };
    }
    return {
      ok: false,
      errorType: 'http',
      message: err instanceof Error ? err.message : 'CalDAV connection failed.',
    };
  }
}

export function formatCalDAVError(err: unknown): string {
  if (err instanceof CalDAVRequestError) return err.info.message;
  if (err instanceof Error) return err.message;
  return 'CalDAV connection failed.';
}
