import type { GridLayoutMetrics, GridPlacement, WidgetType } from '../types';

export interface GridWidgetInput {
  id: string;
  w: number;
  h: number;
  type?: WidgetType;
}

export interface SolveGridOptions {
  editMode?: boolean;
}

const MIN_CELL_SIZE = 92;
const MAX_CELL_SIZE = 380;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function getTypeFlexibilityPenalty(type?: WidgetType): number {
  switch (type) {
    case 'big-button':
    case 'timer':
      return 1.25;
    case 'dopamine':
      return 1.15;
    default:
      return 1.0;
  }
}

/**
 * Simulates CSS Grid `grid-auto-flow: dense` placement for a fixed column count.
 * Each item's width is clamped to `cols` so narrow viewports never clip horizontally.
 */
export function simulateDensePlacement(
  widgets: readonly GridWidgetInput[],
  cols: number,
): { placements: GridPlacement[]; rowsUsed: number; colsUsed: number; clampedCount: number } {
  const occupied: boolean[][] = [];
  const placements: GridPlacement[] = [];
  let rowsUsed = 0;
  let colsUsed = 0;
  let clampedCount = 0;

  const ensureRow = (r: number) => {
    while (occupied.length <= r) {
      occupied.push(new Array<boolean>(cols).fill(false));
    }
  };

  const canPlace = (r: number, c: number, w: number, h: number): boolean => {
    if (c + w > cols) return false;
    ensureRow(r + h - 1);
    for (let dr = 0; dr < h; dr++) {
      for (let dc = 0; dc < w; dc++) {
        if (occupied[r + dr][c + dc]) return false;
      }
    }
    return true;
  };

  const mark = (r: number, c: number, w: number, h: number) => {
    ensureRow(r + h - 1);
    for (let dr = 0; dr < h; dr++) {
      for (let dc = 0; dc < w; dc++) {
        occupied[r + dr][c + dc] = true;
      }
    }
  };

  for (const widget of widgets) {
    const reqW = Math.max(1, Math.round(widget.w));
    const reqH = Math.max(1, Math.round(widget.h));
    const effW = Math.min(reqW, cols);
    if (effW < reqW) clampedCount++;

    let placed = false;
    for (let r = 0; !placed; r++) {
      ensureRow(r);
      for (let c = 0; c <= cols - effW; c++) {
        if (canPlace(r, c, effW, reqH)) {
          mark(r, c, effW, reqH);
          placements.push({
            widgetId: widget.id,
            col: c + 1,
            row: r + 1,
            w: effW,
            h: reqH,
          });
          rowsUsed = Math.max(rowsUsed, r + reqH);
          colsUsed = Math.max(colsUsed, c + effW);
          placed = true;
          break;
        }
      }
    }
  }

  return { placements, rowsUsed: Math.max(1, rowsUsed), colsUsed, clampedCount };
}

/**
 * Attempts to expand placed rectangles into any empty cells of a `cols x rowsUsed` grid
 * while keeping each widget a valid rectangle and minimizing size/aspect distortion.
 */
function expandToFillGrid(
  widgets: readonly GridWidgetInput[],
  basePlacements: readonly GridPlacement[],
  cols: number,
  rowsUsed: number,
): { placements: GridPlacement[]; filledAll: boolean } {
  const widgetMap = new Map(widgets.map((w, idx) => [w.id, { ...w, idx }]));
  const grid: number[][] = Array.from({ length: rowsUsed }, () =>
    new Array<number>(cols).fill(-1),
  );

  // Convert 1-based GridPlacement to 0-based mutable rects
  const rects = basePlacements.map((p, idx) => {
    const r0 = p.row - 1;
    const c0 = p.col - 1;
    for (let dr = 0; dr < p.h; dr++) {
      for (let dc = 0; dc < p.w; dc++) {
        grid[r0 + dr][c0 + dc] = idx;
      }
    }
    const orig = widgetMap.get(p.widgetId);
    return {
      widgetId: p.widgetId,
      r: r0,
      c: c0,
      w: p.w,
      h: p.h,
      origW: Math.max(1, orig?.w ?? p.w),
      origH: Math.max(1, orig?.h ?? p.h),
      type: orig?.type,
    };
  });

  let emptyCount = 0;
  for (let r = 0; r < rowsUsed; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c] === -1) emptyCount++;
    }
  }

  type Dir = 'right' | 'down' | 'left' | 'up';
  type Move = { idx: number; dir: Dir; cost: number };

  while (emptyCount > 0) {
    let bestMove: Move | null = null;

    for (let idx = 0; idx < rects.length; idx++) {
      const rect = rects[idx];
      const flexWeight = getTypeFlexibilityPenalty(rect.type);
      const origArea = rect.origW * rect.origH;
      const origAspect = rect.origW / rect.origH;

      const scoreMove = (newW: number, newH: number, anchorBias: number): number => {
        const areaRatio = (newW * newH) / origArea;
        const aspectDiff = Math.abs(newW / newH - origAspect);
        return (areaRatio - 1 + 0.45 * aspectDiff) * flexWeight + anchorBias;
      };

      const consider = (dir: Dir, newW: number, newH: number, anchorBias: number) => {
        const cost = scoreMove(newW, newH, anchorBias);
        if (!bestMove || cost < bestMove.cost) {
          bestMove = { idx, dir, cost };
        }
      };

      // Check right
      if (rect.c + rect.w < cols) {
        let free = true;
        for (let dr = 0; dr < rect.h; dr++) {
          if (grid[rect.r + dr][rect.c + rect.w] !== -1) {
            free = false;
            break;
          }
        }
        if (free) consider('right', rect.w + 1, rect.h, 0);
      }

      // Check down
      if (rect.r + rect.h < rowsUsed) {
        let free = true;
        for (let dc = 0; dc < rect.w; dc++) {
          if (grid[rect.r + rect.h][rect.c + dc] !== -1) {
            free = false;
            break;
          }
        }
        if (free) consider('down', rect.w, rect.h + 1, 0);
      }

      // Check left
      if (rect.c > 0) {
        let free = true;
        for (let dr = 0; dr < rect.h; dr++) {
          if (grid[rect.r + dr][rect.c - 1] !== -1) {
            free = false;
            break;
          }
        }
        if (free) consider('left', rect.w + 1, rect.h, 0.08);
      }

      // Check up
      if (rect.r > 0) {
        let free = true;
        for (let dc = 0; dc < rect.w; dc++) {
          if (grid[rect.r - 1][rect.c + dc] !== -1) {
            free = false;
            break;
          }
        }
        if (free) consider('up', rect.w, rect.h + 1, 0.08);
      }
    }

    if (bestMove === null) break;
    const move: Move = bestMove;

    const chosen = rects[move.idx];
    if (move.dir === 'right') {
      for (let dr = 0; dr < chosen.h; dr++) grid[chosen.r + dr][chosen.c + chosen.w] = move.idx;
      chosen.w += 1;
      emptyCount -= chosen.h;
    } else if (move.dir === 'down') {
      for (let dc = 0; dc < chosen.w; dc++) grid[chosen.r + chosen.h][chosen.c + dc] = move.idx;
      chosen.h += 1;
      emptyCount -= chosen.w;
    } else if (move.dir === 'left') {
      chosen.c -= 1;
      for (let dr = 0; dr < chosen.h; dr++) grid[chosen.r + dr][chosen.c] = move.idx;
      chosen.w += 1;
      emptyCount -= chosen.h;
    } else {
      chosen.r -= 1;
      for (let dc = 0; dc < chosen.w; dc++) grid[chosen.r][chosen.c + dc] = move.idx;
      chosen.h += 1;
      emptyCount -= chosen.w;
    }
  }

  return {
    filledAll: emptyCount === 0,
    placements: rects.map((r) => ({
      widgetId: r.widgetId,
      col: r.c + 1,
      row: r.r + 1,
      w: r.w,
      h: r.h,
    })),
  };
}

/**
 * Fail-safe band packing: groups widgets into full-width horizontal bands so any
 * widget combination can always fill 100% of `cols x rows` with zero empty cells.
 */
function packIntoFullBands(
  widgets: readonly GridWidgetInput[],
  cols: number,
): { placements: GridPlacement[]; rowsUsed: number } {
  const placements: GridPlacement[] = [];
  let rowCursor = 1;
  let idx = 0;

  while (idx < widgets.length) {
    const band: { widget: GridWidgetInput; w: number; h: number }[] = [];
    let usedW = 0;

    while (idx < widgets.length) {
      const item = widgets[idx];
      const w = Math.min(Math.max(1, Math.round(item.w)), cols);
      const h = Math.max(1, Math.round(item.h));
      if (band.length > 0 && usedW + w > cols) break;
      band.push({ widget: item, w, h });
      usedW += w;
      idx++;
    }

    // Distribute remaining width cleanly across widgets in this band
    let slack = cols - usedW;
    while (slack > 0) {
      let bestBandIdx = 0;
      let bestCost = Infinity;
      for (let i = 0; i < band.length; i++) {
        const entry = band[i];
        const origW = Math.max(1, entry.widget.w);
        const origH = Math.max(1, entry.widget.h);
        const newW = entry.w + 1;
        const cost =
          ((newW * entry.h) / (origW * origH) - 1 + 0.3 * Math.abs(newW / entry.h - origW / origH)) *
          getTypeFlexibilityPenalty(entry.widget.type);
        if (cost < bestCost) {
          bestCost = cost;
          bestBandIdx = i;
        }
      }
      band[bestBandIdx].w += 1;
      slack--;
    }

    const bandH = Math.max(...band.map((b) => b.h));
    let colCursor = 1;
    for (const entry of band) {
      placements.push({
        widgetId: entry.widget.id,
        col: colCursor,
        row: rowCursor,
        w: entry.w,
        h: bandH,
      });
      colCursor += entry.w;
    }
    rowCursor += bandH;
  }

  return { placements, rowsUsed: Math.max(1, rowCursor - 1) };
}

function computeDistortionScore(
  widgets: readonly GridWidgetInput[],
  placements: readonly GridPlacement[],
  cols: number,
): number {
  if (placements.length === 0) return 0;
  const map = new Map(widgets.map((w) => [w.id, w]));
  let total = 0;

  for (const p of placements) {
    const orig = map.get(p.widgetId);
    if (!orig) continue;
    const origW = Math.max(1, orig.w);
    const origH = Math.max(1, orig.h);
    const origArea = origW * origH;
    const newArea = p.w * p.h;
    const areaRatio = Math.max(newArea / origArea, origArea / newArea);
    const aspectDiff = Math.abs(p.w / p.h - origW / origH);
    const clampPenalty = p.w < Math.min(origW, cols) || p.h < origH ? 1.2 : 0;
    total += (areaRatio - 1) + 0.4 * aspectDiff + clampPenalty;
  }

  return total / placements.length;
}

/**
 * Computes the optimal grid column count and largest 1:1 square cell size
 * for the given viewport dimensions and ordered widgets.
 * Outside Edit Mode, widgets dynamically resize into adjacent gaps so the grid
 * always forms a 100% filled rectangle while keeping placements as close as possible
 * to their original sizes and positions.
 */
export function solveGridLayout(
  viewportWidth: number,
  viewportHeight: number,
  widgets: readonly GridWidgetInput[],
  options: SolveGridOptions = {},
): GridLayoutMetrics {
  const editMode = Boolean(options.editMode);
  const safeVW = Math.max(160, viewportWidth);
  const safeVH = Math.max(160, viewportHeight);

  const padX = Math.round(clamp(safeVW * 0.065, 10, 180));
  const padY = Math.round(clamp(safeVH * 0.065, 10, 110));

  const availW = Math.max(120, safeVW - padX * 2);
  const availH = Math.max(120, safeVH - padY * 2);
  const gap = Math.round(clamp(Math.min(availW, availH) * 0.016, 8, 16));

  if (widgets.length === 0) {
    return {
      cols: 1,
      rows: 1,
      cellSize: Math.min(MAX_CELL_SIZE, Math.floor(Math.min(availW, availH))),
      gap,
      padX,
      padY,
      overflowY: false,
      placements: [],
    };
  }

  const totalArea = widgets.reduce(
    (sum, w) => sum + Math.max(1, w.w) * Math.max(1, w.h),
    0,
  );
  const sumWidths = widgets.reduce((sum, w) => sum + Math.max(1, w.w), 0);
  const maxColsLimit = Math.min(16, Math.max(1, sumWidths));
  const effectiveMinCell = Math.min(MIN_CELL_SIZE, Math.max(44, Math.floor(availW * 0.65)));

  interface Candidate {
    cols: number;
    rowsUsed: number;
    cellFromW: number;
    cellFromH: number;
    fitCell: number;
    clampedCount: number;
    fillRatio: number;
    distortion: number;
    placements: GridPlacement[];
  }

  const candidates: Candidate[] = [];

  for (let c = 1; c <= maxColsLimit; c++) {
    const sim = simulateDensePlacement(widgets, c);
    if (sim.colsUsed < c) continue;

    const cellFromW = Math.floor((availW - (c - 1) * gap) / c);
    if (cellFromW <= 0) continue;

    if (editMode) {
      const cellFromH = Math.floor((availH - (sim.rowsUsed - 1) * gap) / sim.rowsUsed);
      const fitCell = Math.min(cellFromW, cellFromH);
      const filledArea = sim.placements.reduce((s, p) => s + p.w * p.h, 0);
      candidates.push({
        cols: c,
        rowsUsed: sim.rowsUsed,
        cellFromW,
        cellFromH,
        fitCell,
        clampedCount: sim.clampedCount,
        fillRatio: filledArea / (c * sim.rowsUsed),
        distortion: 0,
        placements: sim.placements,
      });
      continue;
    }

    // Outside Edit Mode: guarantee a 100%-filled rectangle for candidate `c`
    const expanded = expandToFillGrid(widgets, sim.placements, c, sim.rowsUsed);
    if (expanded.filledAll) {
      const cellFromH = Math.floor((availH - (sim.rowsUsed - 1) * gap) / sim.rowsUsed);
      candidates.push({
        cols: c,
        rowsUsed: sim.rowsUsed,
        cellFromW,
        cellFromH,
        fitCell: Math.min(cellFromW, cellFromH),
        clampedCount: sim.clampedCount,
        fillRatio: 1,
        distortion: computeDistortionScore(widgets, expanded.placements, c),
        placements: expanded.placements,
      });
    } else {
      const banded = packIntoFullBands(widgets, c);
      const cellFromH = Math.floor((availH - (banded.rowsUsed - 1) * gap) / banded.rowsUsed);
      candidates.push({
        cols: c,
        rowsUsed: banded.rowsUsed,
        cellFromW,
        cellFromH,
        fitCell: Math.min(cellFromW, cellFromH),
        clampedCount: sim.clampedCount,
        fillRatio: 1,
        distortion: computeDistortionScore(widgets, banded.placements, c),
        placements: banded.placements,
      });
    }
  }

  // Regime 1: Fits inside viewport without scrolling at readable cell size.
  const fitting = candidates.filter((cand) => cand.fitCell >= effectiveMinCell);
  if (fitting.length > 0) {
    const unclamped = fitting.filter((cand) => cand.clampedCount === 0);
    const pool = unclamped.length > 0 ? unclamped : fitting;

    let best = pool[0];
    let bestScore = -1;

    for (const cand of pool) {
      const cappedCell = Math.min(MAX_CELL_SIZE, cand.fitCell);
      const score = editMode
        ? cappedCell * (0.84 + 0.16 * cand.fillRatio)
        : cappedCell / (1 + 0.45 * cand.distortion);
      if (score > bestScore) {
        bestScore = score;
        best = cand;
      }
    }

    return {
      cols: best.cols,
      rows: best.rowsUsed,
      cellSize: Math.min(MAX_CELL_SIZE, best.fitCell),
      gap,
      padX,
      padY,
      overflowY: false,
      placements: best.placements,
    };
  }

  // Regime 2: Vertical scroll fallback on narrow panes or heavy widget counts.
  const wideEnough = candidates.filter((cand) => cand.cellFromW >= effectiveMinCell);
  const fallbackPool = wideEnough.length > 0 ? wideEnough : candidates;
  const unclampedFallback = fallbackPool.filter((cand) => cand.clampedCount === 0);
  const pool = unclampedFallback.length > 0 ? unclampedFallback : fallbackPool;

  let bestFallback = pool[0];
  let bestFallbackScore = -1;
  const targetScrollCell = clamp(
    Math.round(Math.sqrt((availW * availH) / Math.max(1, totalArea)) * 1.3),
    effectiveMinCell,
    145,
  );

  for (const cand of pool) {
    const usableCell = Math.min(cand.cellFromW, targetScrollCell);
    const score = editMode
      ? usableCell * (0.8 + 0.2 * cand.fillRatio) - cand.rowsUsed * 0.5
      : usableCell / (1 + 0.45 * cand.distortion) - cand.rowsUsed * 0.4;
    if (score > bestFallbackScore) {
      bestFallbackScore = score;
      bestFallback = cand;
    }
  }

  return {
    cols: bestFallback?.cols ?? 1,
    rows: bestFallback?.rowsUsed ?? widgets.length,
    cellSize: clamp(bestFallback?.cellFromW ?? availW, 44, MAX_CELL_SIZE),
    gap,
    padX,
    padY,
    overflowY: true,
    placements: bestFallback?.placements ?? [],
  };
}
