import type {
  AiSettings,
  AppState,
  CalendarEvent,
  DopamineBucketKey,
  DopamineEnergy,
  DopamineMatrix,
  DopamineTime,
  HabitItem,
  TodoItem,
  WidgetItem,
  WidgetType,
} from '../types';

export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export const DOPAMINE_ENERGIES: { key: DopamineEnergy; label: string }[] = [
  { key: 'rot', label: 'Rot' },
  { key: 'avg', label: 'Average' },
  { key: 'pumped', label: 'Energetic' },
];

export const DOPAMINE_TIMES: { key: DopamineTime; label: string }[] = [
  { key: 'min', label: 'Minutes' },
  { key: 'hours', label: 'Hours' },
  { key: 'weekend', label: 'Weekend' },
];

export function getBucketKey(energy: DopamineEnergy, time: DopamineTime): DopamineBucketKey {
  return `${energy}_${time}`;
}

export function formatBucketLabel(key: DopamineBucketKey): string {
  const [energy, time] = key.split('_') as [DopamineEnergy, DopamineTime];
  const eLabel = DOPAMINE_ENERGIES.find((e) => e.key === energy)?.label ?? energy;
  const tLabel = DOPAMINE_TIMES.find((t) => t.key === time)?.label ?? time;
  return `${eLabel} · ${tLabel}`;
}

export function createDefaultDopamine(): DopamineMatrix {
  return {
    rot_min: [
      { id: 'dop_rm_1', title: 'Swing with dogs', notes: 'Step outside for 10 minutes of fresh air and play.' },
      { id: 'dop_rm_2', title: 'Bird watch', notes: 'Sit by the window or porch with tea and spot local birds.' },
      { id: 'dop_rm_3', title: '1 subscription video', notes: 'Watch a single curated channel upload — no endless autoplay.' },
    ],
    rot_hours: [
      {
        id: 'dop_rh_1',
        title: 'Full album listen',
        notes: '# Listening Queue\n- [ ] Talk Talk — *Spirit of Eden*\n- [ ] Nala Sinephro — *Endlessness*\n- [ ] Khruangbin — *The Universe Smiles Upon You*',
      },
      {
        id: 'dop_rh_2',
        title: 'Watch a movie',
        notes: '# Watchlist\n- [ ] *Perfect Days* (2023)\n- [ ] *Blade Runner 2049*\n- [ ] *The Holdovers*',
      },
      {
        id: 'dop_rh_3',
        title: 'Retro handheld gaming',
        notes: '# Handheld Backlog\n- [ ] Chrono Trigger (SNES)\n- [ ] Minish Cap (GBA)\n- [ ] Mario\'s Picross (GB)',
      },
      {
        id: 'dop_rh_4',
        title: 'Read a chapter',
        notes: 'Currently reading on the sofa without phone notifications.',
      },
    ],
    rot_weekend: [
      { id: 'dop_rw_1', title: 'Cozy movie marathon', notes: 'Pick a trilogy or director retrospective with homemade snacks.' },
      { id: 'dop_rw_2', title: 'Slow scenic drive', notes: 'No destination rush — just coffee, playlist, and backroads.' },
    ],
    avg_min: [
      { id: 'dop_am_1', title: 'Make pour-over coffee', notes: 'Grind fresh beans, slow bloom, enjoy quiet minutes.' },
      { id: 'dop_am_2', title: 'Stretch & reset posture', notes: 'Neck rolls, thoracic opener, and water refill.' },
      { id: 'dop_am_3', title: 'Tidy desk surface', notes: 'Clear cups, coil cables, reset workspace.' },
    ],
    avg_hours: [
      {
        id: 'dop_ah_1',
        title: 'Guitar/sax practice',
        notes: '# Songs & Etudes\n- [ ] Autumn Leaves chord melody\n- [ ] Pentatonic phrasing over slow backing track\n- [ ] Long tones + breath control (10 min)',
      },
      { id: 'dop_ah_2', title: 'Boot.dev', notes: 'Complete 1–2 backend/algorithms lessons cleanly.' },
      { id: 'dop_ah_3', title: 'Cook dinner', notes: 'Put on jazz or a podcast and cook something from scratch.' },
      { id: 'dop_ah_4', title: 'Write a blog post', notes: 'Draft notes on recent builds, learnings, or field notes.' },
    ],
    avg_weekend: [
      { id: 'dop_aw_1', title: 'Day trip trail hike', notes: 'Pack water, camera, and hit a local park trail.' },
      { id: 'dop_aw_2', title: 'Studio declutter & tune-up', notes: 'Backups, cable labeling, and instrument maintenance.' },
    ],
    pumped_min: [
      { id: 'dop_pm_1', title: 'Quick kettlebell set', notes: '3 rounds of swings, carries, and mobility.' },
      { id: 'dop_pm_2', title: 'Sketch a UI or riff idea', notes: 'Capture raw inspiration before it fades.' },
    ],
    pumped_hours: [
      { id: 'dop_ph_1', title: 'Side-project coding sprint', notes: 'Pick one focused feature and ship it cleanly.' },
      { id: 'dop_ph_2', title: 'Photo walk & edit', notes: 'Bring one prime lens and shoot monochrome/film tones.' },
    ],
    pumped_weekend: [
      {
        id: 'dop_pw_1',
        title: 'Electronics build',
        notes: '# Bench Queue\n- [ ] Custom macropad firmware\n- [ ] Audio synth breadboard prototype\n- [ ] Clean solder + enclosure fit',
      },
      { id: 'dop_pw_2', title: 'Solo game jam', notes: '48-hour minimal scope prototype — ship a playable loop.' },
      { id: 'dop_pw_3', title: 'Music production sprint', notes: 'Track drums, bass, keys, and mix down a complete sketch.' },
    ],
  };
}

function localDateISO(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function createDefaultEvents(): CalendarEvent[] {
  return [
    {
      id: 'evt_default_1',
      uid: 'evt_default_1@bento.local',
      title: 'Evening walk & tea',
      startDate: localDateISO(0),
      startTime: '18:30',
      endTime: '19:15',
      allDay: false,
      description: 'Screen-free wind down.',
      source: 'local',
    },
    {
      id: 'evt_default_2',
      uid: 'evt_default_2@bento.local',
      title: 'Weekly review & reset',
      startDate: localDateISO(2),
      allDay: true,
      description: 'Review notes, calendar, and upcoming priorities.',
      source: 'local',
    },
  ];
}

export function createDefaultTodos(): TodoItem[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'todo_default_1',
      uid: 'todo_default_1@bento.local',
      title: 'Shift+E to edit',
      completed: false,
      createdAt: now,
      source: 'local',
    },
    {
      id: 'todo_default_2',
      uid: 'todo_default_2@bento.local',
      title: 'Set Weather lat/lon',
      completed: false,
      createdAt: now,
      source: 'local',
    },
    {
      id: 'todo_default_3',
      uid: 'todo_default_3@bento.local',
      title: 'Dopamine notes',
      completed: true,
      createdAt: now,
      source: 'local',
    },
  ];
}

export function createDefaultAiSettings(): AiSettings {
  return {
    defaultProviderId: 'openai',
    defaultModel: '',
    defaultThinkingLevel: 'default',
    providers: [
      {
        id: 'openai',
        name: 'OpenAI',
        baseUrl: 'https://api.openai.com/v1',
        apiKey: '',
        availableModels: ['gpt-4o', 'gpt-4o-mini', 'gpt-4.1', 'gpt-4.1-mini', 'o3-mini'],
        selectedModels: [],
      },
      {
        id: 'openrouter',
        name: 'OpenRouter',
        baseUrl: 'https://openrouter.ai/api/v1',
        apiKey: '',
        availableModels: [
          'anthropic/claude-sonnet-4',
          'openai/gpt-4o',
          'google/gemini-2.5-flash',
          'deepseek/deepseek-chat',
        ],
        selectedModels: [],
      },
      {
        id: 'gemini',
        name: 'Gemini',
        baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
        apiKey: '',
        availableModels: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash'],
        selectedModels: [],
      },
      {
        id: 'groq',
        name: 'Groq',
        baseUrl: 'https://api.groq.com/openai/v1',
        apiKey: '',
        availableModels: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'qwen/qwen3-32b'],
        selectedModels: [],
      },
      {
        id: 'ollama',
        name: 'Ollama (Local)',
        baseUrl: 'http://localhost:11434/v1',
        apiKey: '',
        availableModels: ['llama3.2', 'qwen2.5:14b', 'mistral', 'gemma3'],
        selectedModels: [],
      },
      {
        id: 'custom',
        name: 'Custom Endpoint',
        baseUrl: '',
        apiKey: '',
        availableModels: [],
        selectedModels: [],
      },
    ],
  };
}
export function createDefaultHabits(): HabitItem[] {
  return [
    {
      id: 'hab_read',
      name: 'Read',
      completedDates: [localDateISO(-3), localDateISO(-2), localDateISO(-1), localDateISO(0)],
    },
    {
      id: 'hab_move',
      name: 'Move',
      completedDates: [localDateISO(-4), localDateISO(-2), localDateISO(0)],
    },
  ];
}

export function createDefaultWidgets(): WidgetItem[] {
  return [
    {
      id: 'w_clock',
      type: 'clock',
      w: 2,
      h: 1,
      config: { showGreeting: true },
    },
    {
      id: 'w_weather',
      type: 'weather',
      w: 2,
      h: 3,
      config: { title: 'Weather' },
    },
    {
      id: 'w_calendar',
      type: 'calendar',
      w: 3,
      h: 3,
      config: { title: 'Calendar' },
    },
    {
      id: 'w_dopamine',
      type: 'dopamine',
      w: 3,
      h: 3,
      config: { title: 'Dopamine Menu' },
    },
    {
      id: 'w_todo',
      type: 'todo',
      w: 1,
      h: 2,
      config: { title: 'Tasks' },
    },
    {
      id: 'w_links_dev',
      type: 'link-list',
      w: 1,
      h: 2,
      config: {
        icon: 'Compass',
        title: 'Daily',
        openInNewTab: false,
        checkStatus: false,
        links: [
          { id: 'l_1', label: 'GitHub', url: 'https://github.com' },
          { id: 'l_2', label: 'Hacker News', url: 'https://news.ycombinator.com' },
          { id: 'l_3', label: 'Wikipedia', url: 'https://en.wikipedia.org' },
          { id: 'l_4', label: 'Cloudflare', url: 'https://dash.cloudflare.com' },
        ],
      },
    },
    {
      id: 'w_timer',
      type: 'timer',
      w: 1,
      h: 1,
      config: { defaultMinutes: 25, presets: [15, 25, 45] },
    },
    {
      id: 'w_metronome',
      type: 'metronome',
      w: 1,
      h: 1,
      config: { bpm: 120, beatsPerBar: 4 },
    },
    {
      id: 'w_btn_mail',
      type: 'big-button',
      w: 1,
      h: 1,
      config: { url: 'https://mail.proton.me', icon: 'Mail', label: 'Mail', openInNewTab: false },
    },
    {
      id: 'w_btn_github',
      type: 'big-button',
      w: 1,
      h: 1,
      config: { url: 'https://github.com', icon: 'Code2', label: 'GitHub', openInNewTab: false },
    },
    {
      id: 'w_scratchpad',
      type: 'scratchpad',
      w: 2,
      h: 2,
      config: { content: '', placeholder: 'Scratchpad...' },
    },
    {
      id: 'w_habits',
      type: 'habit-tracker',
      w: 2,
      h: 2,
      config: { title: 'Habits' },
    },
  ];
}

export function createDefaultState(): AppState {
  return {
    version: 1,
    settings: {
      theme: 'dark',
      clockFormat: '12h',
      greetingName: '',
      weather: {
        latitude: 30.2672,
        longitude: -97.7431,
        locationLabel: 'Austin, TX',
        unit: 'fahrenheit',
      },
      caldav: {
        enabled: false,
        serverUrl: '',
        username: '',
        password: '',
        calendarUrl: '',
        todoUrl: '',
      },
      ai: createDefaultAiSettings(),
    },
    widgets: createDefaultWidgets(),
    localEvents: createDefaultEvents(),
    localTodos: createDefaultTodos(),
    dopamine: createDefaultDopamine(),
    habits: createDefaultHabits(),
  };
}

export const WIDGET_CATALOG: {
  type: WidgetType;
  name: string;
  description: string;
  defaultW: number;
  defaultH: number;
  icon: string;
}[] = [
  {
    type: 'clock',
    name: 'Clock & Date',
    description: 'Clean time, date, and time-of-day greeting',
    defaultW: 2,
    defaultH: 1,
    icon: 'Clock',
  },
  {
    type: 'big-button',
    name: 'Big Button',
    description: 'Centered monochrome icon linking to a URL',
    defaultW: 1,
    defaultH: 1,
    icon: 'SquareArrowOutUpRight',
  },
  {
    type: 'link-list',
    name: 'Link List',
    description: 'Header icon with vertical dual-hover link rows',
    defaultW: 1,
    defaultH: 2,
    icon: 'List',
  },
  {
    type: 'weather',
    name: 'Weather',
    description: 'Live forecast via Open-Meteo API',
    defaultW: 2,
    defaultH: 3,
    icon: 'CloudSun',
  },
  {
    type: 'calendar',
    name: 'Calendar',
    description: 'Month/Day/Year views with CalDAV & local fallback',
    defaultW: 3,
    defaultH: 3,
    icon: 'CalendarDays',
  },
  {
    type: 'todo',
    name: 'To-Do List',
    description: 'Minimal tasks with CalDAV VTODO & local fallback',
    defaultW: 1,
    defaultH: 2,
    icon: 'CheckSquare',
  },
  {
    type: 'timer',
    name: 'Timer',
    description: 'Countdown timer with presets and gentle chime',
    defaultW: 1,
    defaultH: 1,
    icon: 'Timer',
  },
  {
    type: 'dopamine',
    name: 'Dopamine Menu',
    description: '3×3 energy/time activity grid with Markdown notes',
    defaultW: 3,
    defaultH: 3,
    icon: 'Grid3x3',
  },
  {
    type: 'scratchpad',
    name: 'Scratchpad',
    description: 'Plain distraction-free text box for quick notes',
    defaultW: 2,
    defaultH: 2,
    icon: 'StickyNote',
  },
  {
    type: 'habit-tracker',
    name: 'Habit Tracker',
    description: 'Calendar-style monthly habit tracking boxes',
    defaultW: 2,
    defaultH: 2,
    icon: 'CalendarCheck',
  },
  {
    type: 'metronome',
    name: 'Metronome',
    description: 'BPM tempo clicker with tap tempo and beat accent',
    defaultW: 1,
    defaultH: 1,
    icon: 'Music2',
  },
  {
    type: 'rss-reader',
    name: 'RSS Reader',
    description: 'Latest articles merged from RSS/Atom feed sources',
    defaultW: 2,
    defaultH: 3,
    icon: 'Rss',
  },
  {
    type: 'ai-chat',
    name: 'AI Chat',
    description: 'Minimal prompt bar for OpenAI-compatible endpoints',
    defaultW: 2,
    defaultH: 2,
    icon: 'Bot',
  },
];

export function createNewWidget(type: WidgetType): WidgetItem {
  const id = createId('w');
  switch (type) {
    case 'clock':
      return { id, type, w: 2, h: 1, config: { showGreeting: true } };
    case 'big-button':
      return {
        id,
        type,
        w: 1,
        h: 1,
        config: { url: 'https://example.com', icon: 'Globe', label: 'Link', openInNewTab: false },
      };
    case 'link-list':
      return {
        id,
        type,
        w: 1,
        h: 2,
        config: {
          icon: 'Bookmark',
          title: 'Links',
          openInNewTab: false,
          checkStatus: false,
          links: [{ id: createId('l'), label: 'Example', url: 'https://example.com' }],
        },
      };
    case 'weather':
      return { id, type, w: 2, h: 3, config: { title: 'Weather' } };
    case 'calendar':
      return { id, type, w: 3, h: 3, config: { title: 'Calendar' } };
    case 'todo':
      return { id, type, w: 1, h: 2, config: { title: 'Tasks' } };
    case 'timer':
      return { id, type, w: 1, h: 1, config: { defaultMinutes: 25, presets: [15, 25, 45] } };
    case 'dopamine':
      return { id, type, w: 3, h: 3, config: { title: 'Dopamine Menu' } };
    case 'scratchpad':
      return { id, type, w: 2, h: 2, config: { content: '', placeholder: 'Scratchpad...' } };
    case 'habit-tracker':
      return { id, type, w: 2, h: 2, config: { title: 'Habits' } };
    case 'metronome':
      return { id, type, w: 1, h: 1, config: { bpm: 120, beatsPerBar: 4 } };
    case 'rss-reader':
      return {
        id,
        type,
        w: 2,
        h: 3,
        config: {
          title: 'Feeds',
          maxItems: 8,
          openInNewTab: true,
          corsProxyUrl: '',
          useCorsFallback: true,
          feeds: [
            { id: createId('rss'), name: 'HN', url: 'https://hnrss.org/frontpage' },
          ],
        },
      };
    case 'ai-chat':
      return {
        id,
        type,
        w: 2,
        h: 2,
        config: { title: 'AI Chat', systemPrompt: '' },
      };
  }
}
