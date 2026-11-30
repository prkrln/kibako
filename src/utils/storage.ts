import {
  createDefaultAiSettings,
  createDefaultDopamine,
  createDefaultHabits,
  createDefaultState,
} from '../data/defaults';
import type {
  AiProviderProfile,
  AiSettings,
  AiThinkingLevel,
  AppState,
  DopamineBucketKey,
  HabitItem,
  WidgetItem,
} from '../types';

export const STORAGE_KEY = 'kibako_homepage_state_v1';
const LEGACY_STORAGE_KEY = 'bento_homepage_state_v1';

const VALID_WIDGET_TYPES = new Set([
  'clock',
  'big-button',
  'link-list',
  'weather',
  'calendar',
  'todo',
  'timer',
  'dopamine',
  'scratchpad',
  'habit-tracker',
  'metronome',
  'rss-reader',
  'ai-chat',
]);

const DOPAMINE_KEYS: DopamineBucketKey[] = [
  'rot_min',
  'rot_hours',
  'rot_weekend',
  'avg_min',
  'avg_hours',
  'avg_weekend',
  'pumped_min',
  'pumped_hours',
  'pumped_weekend',
];

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function normalizeAppState(raw: unknown): AppState {
  const defaults = createDefaultState();
  if (!isObject(raw)) return defaults;

  const rawSettings = isObject(raw.settings) ? raw.settings : {};
  const rawWeather = isObject(rawSettings.weather) ? rawSettings.weather : {};
  const rawCaldav = isObject(rawSettings.caldav) ? rawSettings.caldav : {};

  const defaultAi = createDefaultAiSettings();
  const rawAi = isObject(rawSettings.ai) ? rawSettings.ai : {};
  let providers: AiProviderProfile[] = defaultAi.providers;
  if (Array.isArray(rawAi.providers) && rawAi.providers.length > 0) {
    const validProviders = rawAi.providers.filter(
      (p): p is AiProviderProfile =>
        isObject(p) && typeof p.id === 'string' && typeof p.name === 'string',
    ).map((p) => ({
      id: p.id,
      name: p.name,
      baseUrl: typeof p.baseUrl === 'string' ? p.baseUrl : '',
      apiKey: typeof p.apiKey === 'string' ? p.apiKey : '',
      availableModels: Array.isArray(p.availableModels)
        ? p.availableModels.filter((m): m is string => typeof m === 'string')
        : [],
      selectedModels: Array.isArray(p.selectedModels)
        ? p.selectedModels.filter((m): m is string => typeof m === 'string')
        : [],
    }));
    if (validProviders.length > 0) {
      // Ensure any newly introduced default provider profiles are also present
      const byId = new Map(validProviders.map((p) => [p.id, p]));
      for (const def of defaultAi.providers) {
        if (!byId.has(def.id)) validProviders.push(def);
      }
      providers = validProviders;
    }
  }

  const validThinking = new Set<AiThinkingLevel>(['default', 'low', 'medium', 'high']);
  const rawThinking = rawAi.defaultThinkingLevel;
  const defaultThinkingLevel: AiThinkingLevel =
    typeof rawThinking === 'string' && validThinking.has(rawThinking as AiThinkingLevel)
      ? (rawThinking as AiThinkingLevel)
      : 'default';

  const ai: AiSettings = {
    defaultProviderId:
      typeof rawAi.defaultProviderId === 'string'
        ? rawAi.defaultProviderId
        : defaultAi.defaultProviderId,
    defaultModel: typeof rawAi.defaultModel === 'string' ? rawAi.defaultModel : '',
    defaultThinkingLevel,
    providers,
  };

  const settings = {
    theme: rawSettings.theme === 'light' ? ('light' as const) : ('dark' as const),
    clockFormat: rawSettings.clockFormat === '24h' ? ('24h' as const) : ('12h' as const),
    greetingName: typeof rawSettings.greetingName === 'string' ? rawSettings.greetingName : '',
    weather: {
      latitude:
        typeof rawWeather.latitude === 'number' && Number.isFinite(rawWeather.latitude)
          ? rawWeather.latitude
          : defaults.settings.weather.latitude,
      longitude:
        typeof rawWeather.longitude === 'number' && Number.isFinite(rawWeather.longitude)
          ? rawWeather.longitude
          : defaults.settings.weather.longitude,
      locationLabel:
        typeof rawWeather.locationLabel === 'string'
          ? rawWeather.locationLabel
          : defaults.settings.weather.locationLabel,
      unit:
        rawWeather.unit === 'celsius'
          ? ('celsius' as const)
          : rawWeather.unit === 'fahrenheit'
            ? ('fahrenheit' as const)
            : defaults.settings.weather.unit,
    },
    caldav: {
      enabled: Boolean(rawCaldav.enabled),
      serverUrl: typeof rawCaldav.serverUrl === 'string' ? rawCaldav.serverUrl : '',
      username: typeof rawCaldav.username === 'string' ? rawCaldav.username : '',
      password: typeof rawCaldav.password === 'string' ? rawCaldav.password : '',
      calendarUrl: typeof rawCaldav.calendarUrl === 'string' ? rawCaldav.calendarUrl : '',
      todoUrl: typeof rawCaldav.todoUrl === 'string' ? rawCaldav.todoUrl : '',
    },
    ai,
  };

  let widgets = defaults.widgets;
  if (Array.isArray(raw.widgets)) {
    const validWidgets: WidgetItem[] = [];
    for (const item of raw.widgets) {
      if (
        isObject(item) &&
        typeof item.id === 'string' &&
        typeof item.type === 'string' &&
        VALID_WIDGET_TYPES.has(item.type) &&
        typeof item.w === 'number' &&
        typeof item.h === 'number' &&
        isObject(item.config)
      ) {
        validWidgets.push({
          ...item,
          w: Math.max(1, Math.min(6, Math.round(item.w))),
          h: Math.max(1, Math.min(6, Math.round(item.h))),
          col:
            typeof item.col === 'number' && Number.isFinite(item.col) && item.col >= 1
              ? Math.round(item.col)
              : undefined,
          row:
            typeof item.row === 'number' && Number.isFinite(item.row) && item.row >= 1
              ? Math.round(item.row)
              : undefined,
        } as WidgetItem);
      }
    }
    widgets = validWidgets;
  }

  const localEvents = Array.isArray(raw.localEvents)
    ? raw.localEvents.filter(
        (evt): evt is AppState['localEvents'][number] =>
          isObject(evt) &&
          typeof evt.id === 'string' &&
          typeof evt.title === 'string' &&
          typeof evt.startDate === 'string',
      )
    : defaults.localEvents;

  const localTodos = Array.isArray(raw.localTodos)
    ? raw.localTodos.filter(
        (todo): todo is AppState['localTodos'][number] =>
          isObject(todo) &&
          typeof todo.id === 'string' &&
          typeof todo.title === 'string' &&
          typeof todo.completed === 'boolean',
      )
    : defaults.localTodos;

  const defaultDopamine = createDefaultDopamine();
  const dopamine = { ...defaultDopamine };
  if (isObject(raw.dopamine)) {
    for (const key of DOPAMINE_KEYS) {
      const bucket = raw.dopamine[key];
      if (Array.isArray(bucket)) {
        dopamine[key] = bucket.filter(
          (act): act is { id: string; title: string; notes: string } =>
            isObject(act) &&
            typeof act.id === 'string' &&
            typeof act.title === 'string' &&
            typeof act.notes === 'string',
        );
      }
    }
  }

  const habits: HabitItem[] = Array.isArray(raw.habits)
    ? raw.habits
        .filter(
          (h): h is HabitItem =>
            isObject(h) &&
            typeof h.id === 'string' &&
            typeof h.name === 'string' &&
            Array.isArray(h.completedDates),
        )
        .map((h) => ({
          id: h.id,
          name: h.name,
          completedDates: h.completedDates.filter((d): d is string => typeof d === 'string'),
        }))
    : createDefaultHabits();

  return {
    version: 1,
    settings,
    widgets,
    localEvents,
    localTodos,
    dopamine,
    habits,
  };
}

export function loadAppState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return createDefaultState();
    return normalizeAppState(JSON.parse(raw));
  } catch {
    return createDefaultState();
  }
}

export function saveAppState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function exportStateAsJson(state: AppState): string {
  return JSON.stringify(state, null, 2);
}

export function downloadStateBackup(state: AppState): void {
  const json = exportStateAsJson(state);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const dateStamp = new Date().toISOString().slice(0, 10);

  const a = document.createElement('a');
  a.href = url;
  a.download = `kibako-homepage-backup-${dateStamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function parseImportedState(jsonText: string): AppState {
  const parsed: unknown = JSON.parse(jsonText);
  if (!isObject(parsed)) {
    throw new Error('Backup file must contain a JSON object.');
  }
  if (!Array.isArray(parsed.widgets) && !isObject(parsed.settings) && !isObject(parsed.dopamine)) {
    throw new Error('JSON file does not look like a Kibako homepage backup.');
  }
  return normalizeAppState(parsed);
}
