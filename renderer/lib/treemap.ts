// Pure squarified-treemap layout (Bruls/Huizing/van Wijk). No React, no DOM.
// Given a list of items and a rect, returns each item's laid-out {x,y,w,h}.

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TreemapResult<T> {
  item: T;
  rect: Rect;
}

interface Weighted<T> {
  item: T;
  area: number;
}

/**
 * Fraction of the total rect area guaranteed to the smallest item, so tiny files stay visible as
 * pebbles. Kept small: a folder with hundreds of tiny files would otherwise have this floor (not
 * their real size) dominate the layout, painting a flat grid of identical squares instead of
 * terrain whose landmass reflects actual size.
 */
const MIN_AREA_FRACTION_DEFAULT = 0.0015;

function rowWorstAspect(row: Weighted<unknown>[], sideLength: number): number {
  if (sideLength <= 0) {
    return Infinity;
  }
  const sum = row.reduce((s, r) => s + r.area, 0);
  if (sum <= 0) {
    return Infinity;
  }
  const rowThickness = sum / sideLength;
  if (rowThickness <= 0) {
    return Infinity;
  }
  let worst = 0;
  for (const r of row) {
    const itemLength = r.area / rowThickness;
    const ratio = Math.max(itemLength / rowThickness, rowThickness / itemLength);
    worst = Math.max(worst, ratio);
  }
  return worst;
}

function placeRow<T>(row: Weighted<T>[], rect: Rect): { placed: TreemapResult<T>[]; remaining: Rect } {
  const sum = row.reduce((s, r) => s + r.area, 0);
  const placed: TreemapResult<T>[] = [];

  if (rect.w >= rect.h) {
    // Lay the row out as a vertical strip on the left; items stack top-to-bottom within it.
    const stripW = rect.h > 0 ? sum / rect.h : 0;
    let cy = rect.y;
    for (const r of row) {
      const itemH = stripW > 0 ? r.area / stripW : 0;
      placed.push({ item: r.item, rect: { x: rect.x, y: cy, w: stripW, h: itemH } });
      cy += itemH;
    }
    return { placed, remaining: { x: rect.x + stripW, y: rect.y, w: Math.max(rect.w - stripW, 0), h: rect.h } };
  }

  // Lay the row out as a horizontal strip on top; items sit side-by-side within it.
  const stripH = rect.w > 0 ? sum / rect.w : 0;
  let cx = rect.x;
  for (const r of row) {
    const itemW = stripH > 0 ? r.area / stripH : 0;
    placed.push({ item: r.item, rect: { x: cx, y: rect.y, w: itemW, h: stripH } });
    cx += itemW;
  }
  return { placed, remaining: { x: rect.x, y: rect.y + stripH, w: rect.w, h: Math.max(rect.h - stripH, 0) } };
}

function squarifyRects<T>(items: Weighted<T>[], rect: Rect): TreemapResult<T>[] {
  const result: TreemapResult<T>[] = [];
  let remaining = rect;
  let pending = items;

  while (pending.length > 0) {
    if (remaining.w <= 0 || remaining.h <= 0) {
      for (const it of pending) {
        result.push({ item: it.item, rect: { x: remaining.x, y: remaining.y, w: 0, h: 0 } });
      }
      break;
    }

    const side = Math.min(remaining.w, remaining.h);
    let row: Weighted<T>[] = [pending[0]];
    let i = 1;
    while (i < pending.length) {
      const candidate = [...row, pending[i]];
      if (rowWorstAspect(row, side) >= rowWorstAspect(candidate, side)) {
        row = candidate;
        i += 1;
      } else {
        break;
      }
    }

    const { placed, remaining: rest } = placeRow(row, remaining);
    result.push(...placed);
    pending = pending.slice(i);
    remaining = rest;
  }

  return result;
}

/**
 * Lay out `nodes` inside `rect` as a squarified treemap, preserving the caller's ordering.
 * Region *area* always maps to size (via `getSize`) so landmass stays proportional, but the
 * incoming order controls arrangement — this is what lets the Size/Date/Name sort toggle
 * visibly rearrange the map. Items with zero size still get a minimum-area pebble.
 */
export function layoutTreemap<T>(
  nodes: T[],
  rect: Rect,
  getSize: (node: T) => number,
  options?: { minAreaFraction?: number },
): TreemapResult<T>[] {
  if (nodes.length === 0 || rect.w <= 0 || rect.h <= 0) {
    return [];
  }

  const minAreaFraction = options?.minAreaFraction ?? MIN_AREA_FRACTION_DEFAULT;
  const totalRectArea = rect.w * rect.h;

  const ordered = nodes;
  const rawWeights = ordered.map((n) => Math.max(getSize(n), 1));
  const totalWeight = rawWeights.reduce((s, w) => s + w, 0);

  // Compute proportional areas, then floor tiny items up to a minimum and renormalize
  // everything back down so the total area still exactly fills the rect.
  const minArea = totalRectArea * minAreaFraction;
  const rawAreas = rawWeights.map((w) => (w / totalWeight) * totalRectArea);
  const flooredAreas = rawAreas.map((a) => Math.max(a, minArea));
  const flooredSum = flooredAreas.reduce((s, a) => s + a, 0);
  const scale = flooredSum > 0 ? totalRectArea / flooredSum : 0;
  const areas = flooredAreas.map((a) => a * scale);

  const weighted: Weighted<T>[] = ordered.map((item, i) => ({ item, area: areas[i] }));
  return squarifyRects(weighted, rect);
}
