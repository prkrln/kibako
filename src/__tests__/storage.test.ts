import { describe, expect, it } from 'vitest';
import { createDefaultState } from '../data/defaults';
import { exportStateAsJson, normalizeAppState, parseImportedState } from '../utils/storage';

describe('storage & backup JSON serialization', () => {
  it('round-trips full application state cleanly via JSON export/import', () => {
    const original = createDefaultState();
    original.settings.theme = 'light';
    original.settings.weather.locationLabel = 'Chicago, IL';
    original.dopamine.rot_min.push({
      id: 'custom_1',
      title: 'Tea on porch',
      notes: '- [ ] Chamomile',
    });
    original.habits.push({
      id: 'hab_test',
      name: 'Stretch',
      completedDates: ['2026-11-29'],
    });

    const json = exportStateAsJson(original);
    const restored = parseImportedState(json);

    expect(restored.settings.theme).toBe('light');
    expect(restored.settings.weather.locationLabel).toBe('Chicago, IL');
    expect(restored.widgets).toHaveLength(original.widgets.length);
    expect(restored.dopamine.rot_min.some((a) => a.title === 'Tea on porch')).toBe(true);
    expect(restored.habits.some((h) => h.name === 'Stretch')).toBe(true);
  });

  it('rejects invalid non-backup JSON payloads', () => {
    expect(() => parseImportedState('{"hello": "world"}')).toThrow();
    expect(() => parseImportedState('not-json')).toThrow();
  });

  it('normalizes partial backups gracefully with defaults', () => {
    const partial = normalizeAppState({
      settings: { theme: 'light' },
      widgets: [{ id: 'w1', type: 'clock', w: 2, h: 1, config: { showGreeting: true } }],
    });
    expect(partial.settings.theme).toBe('light');
    expect(partial.widgets).toHaveLength(1);
    expect(partial.dopamine.pumped_weekend.length).toBeGreaterThan(0);
  });
});
