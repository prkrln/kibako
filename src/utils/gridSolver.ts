import type { GridLayoutMetrics, GridPlacement, WidgetType } from '../types';

export interface GridWidgetInput {
  id: string;
  w: number;
  h: number;
  col?: number;
  row?: number;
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
 * Places widgets honoring explicit 1-based `(col, row)` coordinates when they fit
 * within `cols` without overlapping; remaining or overflowing widgets fall back to
 * the nearest open slots in reading order.
 */
function placeWithPreferredCoords(
  widgets: readonly GridWidgetInput[],
  cols: number,
  trimLeadingEmptyRows: boolean,
): {
  placements: GridPlacement[];
  rowsUsed: number;
  colsUsed: number;
  clampedCount: number;
  displacedCount: number;
} {
  const occupied: boolean[][] = [];
  const placementsById = new Map<string, GridPlacement>();
  let clampedCount = 0;
  let displacedCount = 0;

  const ensureRow = (r: number) => {
    while (occupied.length <= r) {
      occupied.push(new Array<boolean>(cols).fill(false));
    }
  };

  const canPlace = (r: number, c: number, w: number, h: number): boolean => {
    if (r < 0 || c < 0 || c + w > cols) return false;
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

  const unplaced: GridWidgetInput[] = [];

  // Pass 1: Honor valid preferred (col, row) coordinates
  for (const widget of widgets) {
    const reqW = Math.max(1, Math.round(widget.w));
    const reqH = Math.max(1, Math.round(widget.h));
    const effW = Math.min(reqW, cols);
    if (effW < reqW) clampedCount++;

    if (widget.col !== undefined && widget.row !== undefined) {
      const r0 = Math.max(0, Math.round(widget.row) - 1);
      const c0 = Math.max(0, Math.round(widget.col) - 1);
      if (canPlace(r0, c0, effW, reqH)) {
        mark(r0, c0, effW, reqH);
        placementsById.set(widget.id, {
          widgetId: widget.id,
          col: c0 + 1,
          row: r0 + 1,
          w: effW,
          h: reqH,
        });
        continue;
      }
      displacedCount++;
    }
    unplaced.push(widget);
  }

  // Pass 2: Place any unplaced / displaced widgets into nearest open slots
  for (const widget of unplaced) {
    const reqW = Math.max(1, Math.round(widget.w));
    const reqH = Math.max(1, Math.round(widget.h));
    const effW = Math.min(reqW, cols);

    let placed = false;
    for (let r = 0; !placed; r++) {
      ensureRow(r);
      for (let c = 0; c <= cols - effW; c++) {
        if (canPlace(r, c, effW, reqH)) {
          mark(r, c, effW, reqH);
          placementsById.set(widget.id, {
            widgetId: widget.id,
            col: c + 1,
            row: r + 1,
            w: effW,
            h: reqH,
          });
          placed = true;
          break;
        }
      }
    }
  }

  let placements = widgets.map((w) => placementsById.get(w.id)!);

  if (trimLeadingEmptyRows && placements.length > 0) {
    const minRow = Math.min(...placements.map((p) => p.row));
    if (minRow > 1) {
      const shift = minRow - 1;
      placements = placements.map((p) => ({ ...p, row: p.row - shift }));
    }
  }

  const rowsUsed = placements.reduce((m, p) => Math.max(m, p.row + p.h - 1), 1);
  const colsUsed = placements.reduce((m, p) => Math.max(m, p.col + p.w - 1), 1);

  return { placements, rowsUsed, colsUsed, clampedCount, displacedCount };
}

/**
 * Computes live collision-free preview placements in Edit Mode when dragging a widget
 * to an arbitrary `(targetCol, targetRow)` slot (leaving other widgets undisturbed if free,
 * or smoothly relocating overlapping ones to nearest open cells).
 */
export function resolveEditDragPreview(
  basePlacements: readonly GridPlacement[],
  draggedId: string,
  targetCol: number,
  targetRow: number,
  cols: number,
): GridPlacement[] {
  const dragged = basePlacements.find((p) => p.widgetId === draggedId);
  if (!dragged) return [...basePlacements];

  const clampedCol = clamp(targetCol, 1, Math.max(1, cols - dragged.w + 1));
  const clampedRow = Math.max(1, targetRow);

  const occupied: boolean[][] = [];
  const ensureRow = (r: number) => {
    while (occupied.length <= r) {
      occupied.push(new Array<boolean>(cols).fill(false));
    }
  };
  const canPlace = (r0: number, c0: number, w: number, h: number): boolean => {
    if (r0 < 0 || c0 < 0 || c0 + w > cols) return false;
    ensureRow(r0 + h - 1);
    for (let dr = 0; dr < h; dr++) {
      for (let dc = 0; dc < w; dc++) {
        if (occupied[r0 + dr][c0 + dc]) return false;
      }
    }
    return true;
  };
  const mark = (r0: number, c0: number, w: number, h: number) => {
    ensureRow(r0 + h - 1);
    for (let dr = 0; dr < h; dr++) {
      for (let dc = 0; dc < w; dc++) {
        occupied[r0 + dr][c0 + dc] = true;
      }
    }
  };

  // Pin dragged widget first at target slot
  mark(clampedRow - 1, clampedCol - 1, dragged.w, dragged.h);
  const nextById = new Map<string, GridPlacement>();
  nextById.set(draggedId, {
    ...dragged,
    col: clampedCol,
    row: clampedRow,
  });

  const displaced: GridPlacement[] = [];
  for (const p of basePlacements) {
    if (p.widgetId === draggedId) continue;
    if (canPlace(p.row - 1, p.col - 1, p.w, p.h)) {
      mark(p.row - 1, p.col - 1, p.w, p.h);
      nextById.set(p.widgetId, p);
    } else {
      displaced.push(p);
    }
  }

  for (const p of displaced) {
    let placed = false;
    for (let r0 = 0; !placed; r0++) {
      ensureRow(r0);
      for (let c0 = 0; c0 <= cols - p.w; c0++) {
        if (canPlace(r0, c0, p.w, p.h)) {
          mark(r0, c0, p.w, p.h);
          nextById.set(p.widgetId, { ...p, col: c0 + 1, row: r0 + 1 });
          placed = true;
          break;
        }
      }
    }
  }

  return basePlacements.map((p) => nextById.get(p.widgetId)!);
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

  const rects = basePlacements.map((p, idx) => {
    const r0 = p.row - 1;
    const c0 = p.col - 1;
    for (let dr = 0; dr < p.h; dr++) {
      for (let dc = 0; dc < p.w; dc++) {
        if (r0 + dr < rowsUsed && c0 + dc < cols) {
          grid[r0 + dr][c0 + dc] = idx;
        }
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

function sortByReadingOrder(widgets: readonly GridWidgetInput[]): GridWidgetInput[] {
  return [...widgets].sort((a, b) => {
    const ar = a.row ?? Number.MAX_SAFE_INTEGER;
    const br = b.row ?? Number.MAX_SAFE_INTEGER;
    if (ar !== br) return ar - br;
    const ac = a.col ?? Number.MAX_SAFE_INTEGER;
    const bc = b.col ?? Number.MAX_SAFE_INTEGER;
    return ac - bc;
  });
}

/**
 * Computes the optimal grid column count and largest 1:1 square cell size
 * for the given viewport dimensions and widgets.
 * - In Edit Mode: honors explicit `(col, row)` positions (allowing arbitrary empty spots)
 *   and adds a spare drop row at the bottom.
 * - Outside Edit Mode: honors `(col, row)` when the viewport fits, and smoothly expands/reflows
 *   to keep a 100%-filled rectangle on any screen size while returning to original positions
 *   when restored to the original monitor.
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
    const emptyCols = editMode ? Math.max(3, Math.min(6, Math.floor(availW / 110))) : 1;
    const emptyRows = editMode ? 3 : 1;
    const cell = editMode
      ? Math.min(140, Math.floor((availW - (emptyCols - 1) * gap) / emptyCols))
      : Math.min(MAX_CELL_SIZE, Math.floor(Math.min(availW, availH)));
    return {
      cols: emptyCols,
      rows: emptyRows,
      cellSize: Math.max(60, cell),
      gap,
      padX,
      padY,
      overflowY: false,
      placements: [],
    };
  }

  const orderedForNarrow = sortByReadingOrder(widgets);
  const totalArea = widgets.reduce(
    (sum, w) => sum + Math.max(1, w.w) * Math.max(1, w.h),
    0,
  );
  const maxExplicitCol = widgets.reduce(
    (max, w) => (w.col !== undefined ? Math.max(max, w.col + Math.max(1, w.w) - 1) : max),
    0,
  );
  const sumWidths = widgets.reduce((sum, w) => sum + Math.max(1, w.w), 0);
  const maxColsLimit = Math.min(16, Math.max(1, sumWidths, maxExplicitCol));
  const effectiveMinCell = Math.min(MIN_CELL_SIZE, Math.max(44, Math.floor(availW * 0.65)));

  interface Candidate {
    cols: number;
    rowsUsed: number;
    cellFromW: number;
    cellFromH: number;
    fitCell: number;
    clampedCount: number;
    displacedCount: number;
    fillRatio: number;
    distortion: number;
    placements: GridPlacement[];
  }

  const candidates: Candidate[] = [];

  for (let c = 1; c <= maxColsLimit; c++) {
    const cellFromW = Math.floor((availW - (c - 1) * gap) / c);
    if (cellFromW <= 0) continue;

    if (editMode) {
      const placed = placeWithPreferredCoords(widgets, c, false);
      // Skip overly wide empty columns unless user explicitly placed a widget there
      if (placed.colsUsed < c && c > maxExplicitCol) continue;
      // Add 1 spare empty row at bottom in Edit Mode so user always has open space below
      const editRows = placed.rowsUsed + 1;
      const cellFromH = Math.floor((availH - (editRows - 1) * gap) / editRows);
      const filledArea = placed.placements.reduce((s, p) => s + p.w * p.h, 0);
      candidates.push({
        cols: c,
        rowsUsed: editRows,
        cellFromW,
        cellFromH,
        fitCell: Math.min(cellFromW, cellFromH),
        clampedCount: placed.clampedCount,
        displacedCount: placed.displacedCount,
        fillRatio: filledArea / (c * editRows),
        distortion: 0,
        placements: placed.placements,
      });
      continue;
    }

    // Outside Edit Mode: honor explicit 2D placement if all widgets fit in `c`, else dense reading-order
    const canFitExplicit = maxExplicitCol === 0 || maxExplicitCol <= c;
    const base = canFitExplicit
      ? placeWithPreferredCoords(widgets, c, true)
      : { ...simulateDensePlacement(orderedForNarrow, c), displacedCount: 1 };

    if (base.colsUsed < c) continue;

    const expanded = expandToFillGrid(orderedForNarrow, base.placements, c, base.rowsUsed);
    if (expanded.filledAll) {
      const cellFromH = Math.floor((availH - (base.rowsUsed - 1) * gap) / base.rowsUsed);
      candidates.push({
        cols: c,
        rowsUsed: base.rowsUsed,
        cellFromW,
        cellFromH,
        fitCell: Math.min(cellFromW, cellFromH),
        clampedCount: base.clampedCount,
        displacedCount: base.displacedCount,
        fillRatio: 1,
        distortion: computeDistortionScore(widgets, expanded.placements, c),
        placements: expanded.placements,
      });
    } else {
      const banded = packIntoFullBands(orderedForNarrow, c);
      const cellFromH = Math.floor((availH - (banded.rowsUsed - 1) * gap) / banded.rowsUsed);
      candidates.push({
        cols: c,
        rowsUsed: banded.rowsUsed,
        cellFromW,
        cellFromH,
        fitCell: Math.min(cellFromW, cellFromH),
        clampedCount: base.clampedCount,
        displacedCount: base.displacedCount,
        fillRatio: 1,
        distortion: computeDistortionScore(widgets, banded.placements, c),
        placements: banded.placements,
      });
    }
  }

  const fitting = candidates.filter((cand) => cand.fitCell >= effectiveMinCell);
  if (fitting.length > 0) {
    const unclamped = fitting.filter((cand) => cand.clampedCount === 0);
    const pool = unclamped.length > 0 ? unclamped : fitting;

    // If user explicitly positioned widgets on a grid that fits, prefer zero-displacement candidates
    const intact = pool.filter((cand) => cand.displacedCount === 0);
    const finalPool = intact.length > 0 ? intact : pool;

    let best = finalPool[0];
    let bestScore = -1;

    for (const cand of finalPool) {
      const cappedCell = Math.min(MAX_CELL_SIZE, cand.fitCell);
      const score = editMode
        ? cappedCell * (0.86 + 0.14 * cand.fillRatio)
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
