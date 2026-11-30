export type ThemeMode = 'dark' | 'light';

export type WidgetType =
  | 'clock'
  | 'big-button'
  | 'link-list'
  | 'weather'
  | 'calendar'
  | 'todo'
  | 'timer'
  | 'dopamine'
  | 'scratchpad'
  | 'habit-tracker'
  | 'metronome'
  | 'rss-reader'
  | 'ai-chat';

export interface ClockConfig {
  showGreeting: boolean;
}

export interface BigButtonConfig {
  url: string;
  icon: string;
  label?: string;
  openInNewTab: boolean;
}

export interface LinkItem {
  id: string;
  label: string;
  url: string;
}

export interface LinkListConfig {
  icon: string;
  title?: string;
  openInNewTab: boolean;
  checkStatus?: boolean;
  links: LinkItem[];
}

export interface WeatherConfig {
  title?: string;
}

export interface CalendarConfig {
  title?: string;
}

export interface TodoConfig {
  title?: string;
  hideCompleted?: boolean;
  hideNotStarted?: boolean;
}

export interface TimerConfig {
  defaultMinutes: number;
  presets: number[];
}

export interface DopamineConfig {
  title?: string;
}

export interface ScratchpadConfig {
  content: string;
  placeholder?: string;
}

export interface HabitTrackerConfig {
  title?: string;
}

export interface MetronomeConfig {
  bpm: number;
  beatsPerBar: number;
}

export interface RssFeedSource {
  id: string;
  name: string;
  url: string;
}

export interface RssReaderConfig {
  title?: string;
  maxItems: number;
  openInNewTab: boolean;
  corsProxyUrl?: string;
  useCorsFallback?: boolean;
  feeds: RssFeedSource[];
}

export interface AiChatConfig {
  title?: string;
  systemPrompt?: string;
}

export interface AiProviderProfile {
  id: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  availableModels: string[];
  selectedModels: string[];
}

export type AiThinkingLevel = 'default' | 'low' | 'medium' | 'high';

export interface AiSettings {
  defaultProviderId: string;
  defaultModel: string;
  defaultThinkingLevel?: AiThinkingLevel;
  providers: AiProviderProfile[];
}

export interface HabitItem {
  id: string;
  name: string;
  completedDates: string[]; // YYYY-MM-DD
}

interface WidgetBase<TType extends WidgetType, TConfig> {
  id: string;
  type: TType;
  w: number;
  h: number;
  col?: number;
  row?: number;
  config: TConfig;
}

export type WidgetItem =
  | WidgetBase<'clock', ClockConfig>
  | WidgetBase<'big-button', BigButtonConfig>
  | WidgetBase<'link-list', LinkListConfig>
  | WidgetBase<'weather', WeatherConfig>
  | WidgetBase<'calendar', CalendarConfig>
  | WidgetBase<'todo', TodoConfig>
  | WidgetBase<'timer', TimerConfig>
  | WidgetBase<'dopamine', DopamineConfig>
  | WidgetBase<'scratchpad', ScratchpadConfig>
  | WidgetBase<'habit-tracker', HabitTrackerConfig>
  | WidgetBase<'metronome', MetronomeConfig>
  | WidgetBase<'rss-reader', RssReaderConfig>
  | WidgetBase<'ai-chat', AiChatConfig>;

export interface WeatherSettings {
  latitude: number;
  longitude: number;
  locationLabel: string;
  unit: 'celsius' | 'fahrenheit';
}

export interface CalDAVSettings {
  enabled: boolean;
  serverUrl: string;
  username: string;
  password: string;
  calendarUrl: string;
  todoUrl: string;
}

export interface GlobalSettings {
  theme: ThemeMode;
  clockFormat: '12h' | '24h';
  greetingName: string;
  weather: WeatherSettings;
  caldav: CalDAVSettings;
  ai: AiSettings;
}

export interface CalendarEvent {
  id: string;
  uid: string;
  title: string;
  startDate: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD (inclusive in UI)
  startTime?: string; // HH:mm
  endTime?: string; // HH:mm
  allDay: boolean;
  location?: string;
  description?: string;
  rrule?: string;
  etag?: string;
  href?: string;
  rawIcs?: string;
  source: 'local' | 'caldav';
}

export interface TodoItem {
  id: string;
  uid: string;
  title: string;
  completed: boolean;
  createdAt: string;
  startDate?: string; // YYYY-MM-DD (optional DTSTART)
  startTime?: string; // HH:mm
  etag?: string;
  href?: string;
  rawIcs?: string;
  source: 'local' | 'caldav';
}

export type DopamineEnergy = 'rot' | 'avg' | 'pumped';
export type DopamineTime = 'min' | 'hours' | 'weekend';
export type DopamineBucketKey = `${DopamineEnergy}_${DopamineTime}`;

export interface DopamineActivity {
  id: string;
  title: string;
  notes: string;
}

export type DopamineMatrix = Record<DopamineBucketKey, DopamineActivity[]>;

export interface AppState {
  version: 1;
  settings: GlobalSettings;
  widgets: WidgetItem[];
  localEvents: CalendarEvent[];
  localTodos: TodoItem[];
  dopamine: DopamineMatrix;
  habits: HabitItem[];
}

export interface GridPlacement {
  widgetId: string;
  col: number;
  row: number;
  w: number;
  h: number;
}

export interface GridLayoutMetrics {
  cols: number;
  rows: number;
  cellSize: number;
  gap: number;
  padX: number;
  padY: number;
  overflowY: boolean;
  placements: GridPlacement[];
}
