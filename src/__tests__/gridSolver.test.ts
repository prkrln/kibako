import { describe, expect, it } from 'vitest';
import { createDefaultWidgets } from '../data/defaults';
import {
  resolveEditDragPreview,
  simulateDensePlacement,
  solveGridLayout,
} from '../utils/gridSolver';

describe('gridSolver', () => {
  const starterWidgets = createDefaultWidgets().map((w) => ({
    id: w.id,
    w: w.w,
    h: w.h,
    type: w.type,
  }));

  it('always produces a 100%-filled rectangle outside Edit Mode across viewports', () => {
    const viewports = [
      { name: '21:9 ultrawide', w: 2560, h: 1080 },
      { name: '16:9 widescreen', w: 1920, h: 900 },
      { name: '3:2 laptop', w: 1440, h: 960 },
      { name: '3/4 split', w: 1080, h: 900 },
      { name: '1/2 split', w: 720, h: 900 },
      { name: '1/5 narrow split', w: 384, h: 1080 },
    ];

    for (const vp of viewports) {
      const metrics = solveGridLayout(vp.w, vp.h, starterWidgets, { editMode: false });
      expect(metrics.cols).toBeGreaterThanOrEqual(1);
      expect(metrics.cellSize).toBeGreaterThanOrEqual(68);
      expect(metrics.placements).toHaveLength(starterWidgets.length);

      const occupied = new Set<string>();
      for (const p of metrics.placements) {
        expect(p.col + p.w - 1).toBeLessThanOrEqual(metrics.cols);
        expect(p.row + p.h - 1).toBeLessThanOrEqual(metrics.rows);
        for (let r = p.row; r < p.row + p.h; r++) {
          for (let c = p.col; c < p.col + p.w; c++) {
            const key = `${r},${c}`;
            expect(occupied.has(key)).toBe(false);
            occupied.add(key);
          }
        }
      }

      // Every single cell in the cols x rows rectangle must be filled
      expect(occupied.size).toBe(metrics.cols * metrics.rows);
    }
  });

  it('guarantees 100% fill for arbitrary odd widget sets and returns to original sizes on original viewport', () => {
    const oddWidgets = [
      { id: 'clo', w: 2, h: 1, type: 'clock' as const },
      { id: 'wea', w: 2, h: 3, type: 'weather' as const },
      { id: 'tod', w: 1, h: 2, type: 'todo' as const },
      { id: 'tim', w: 1, h: 1, type: 'timer' as const },
      { id: 'dop', w: 3, h: 3, type: 'dopamine' as const },
    ];

    for (const [vw, vh] of [
      [1920, 900],
      [1440, 900],
      [800, 600],
      [384, 900],
    ]) {
      const m = solveGridLayout(vw, vh, oddWidgets, { editMode: false });
      const total = m.placements.reduce((s, p) => s + p.w * p.h, 0);
      expect(total).toBe(m.cols * m.rows);
    }

    // Returning to starter 1440x900 restores exact authored dimensions
    const atUltrawide = solveGridLayout(2560, 1080, starterWidgets, { editMode: false });
    expect(atUltrawide.cols).toBe(12);
    const restored1440 = solveGridLayout(1440, 900, starterWidgets, { editMode: false });
    expect(restored1440.cols).toBe(7);
    for (const w of starterWidgets) {
      const p = restored1440.placements.find((item) => item.widgetId === w.id);
      expect(p?.w).toBe(w.w);
      expect(p?.h).toBe(w.h);
    }
  });

  it('keeps authored widget spans untouched during Edit Mode', () => {
    const metrics = solveGridLayout(1920, 900, starterWidgets, { editMode: true });
    for (const w of starterWidgets) {
      const p = metrics.placements.find((item) => item.widgetId === w.id);
      expect(p?.w).toBe(Math.min(w.w, metrics.cols));
      expect(p?.h).toBe(w.h);
    }
  });

  it('scales cell size up when there are only a few widgets', () => {
    const fewWidgets = [
      { id: 'a', w: 2, h: 1 },
      { id: 'b', w: 1, h: 1 },
      { id: 'c', w: 1, h: 1 },
    ];
    const fewLayout = solveGridLayout(1440, 900, fewWidgets, { editMode: false });
    const fullLayout = solveGridLayout(1440, 900, starterWidgets, { editMode: false });

    expect(fewLayout.cellSize).toBeGreaterThan(fullLayout.cellSize);
    expect(fewLayout.overflowY).toBe(false);
  });

  it('clamps widget width to column count when viewport is ultra-narrow', () => {
    const widgets = [
      { id: 'dop', w: 3, h: 3 },
      { id: 'clk', w: 2, h: 1 },
    ];
    const narrow = solveGridLayout(200, 900, widgets, { editMode: false });
    expect(narrow.cols).toBeLessThanOrEqual(2);
    for (const p of narrow.placements) {
      expect(p.w).toBeLessThanOrEqual(narrow.cols);
    }
  });

  it('supports arbitrary 2D coordinates in Edit Mode and preserves them across screen resizes', () => {
    const custom = [
      { id: 'a', w: 1, h: 1, col: 1, row: 1 },
      { id: 'b', w: 2, h: 1, col: 4, row: 2 },
    ];
    const editLayout = solveGridLayout(1440, 900, custom, { editMode: true });
    const pb = editLayout.placements.find((p) => p.widgetId === 'b')!;
    expect(pb.col).toBe(4);
    expect(pb.row).toBe(2);

    // Dragging 'a' to empty spot (3, 3) leaves 'b' untouched at (4, 2)
    const preview = resolveEditDragPreview(editLayout.placements, 'a', 3, 3, editLayout.cols);
    expect(preview.find((p) => p.widgetId === 'a')).toMatchObject({ col: 3, row: 3 });
    expect(preview.find((p) => p.widgetId === 'b')).toMatchObject({ col: 4, row: 2 });

    // On narrow 384x900 outside Edit Mode, still packs 100% filled without clipping
    const narrow = solveGridLayout(384, 900, custom, { editMode: false });
    const narrowArea = narrow.placements.reduce((s, p) => s + p.w * p.h, 0);
    expect(narrowArea).toBe(narrow.cols * narrow.rows);
  });

  it('simulates dense auto-placement without overlapping cells', () => {
    const sim = simulateDensePlacement(starterWidgets, 6);
    const occupied = new Set<string>();
    for (const p of sim.placements) {
      for (let r = p.row; r < p.row + p.h; r++) {
        for (let c = p.col; c < p.col + p.w; c++) {
          const key = `${r},${c}`;
          expect(occupied.has(key)).toBe(false);
          occupied.add(key);
        }
      }
    }
  });
});
