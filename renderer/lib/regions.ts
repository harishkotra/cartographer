// Flattens an FsNode subtree into positioned, treemap-laid-out regions for rendering.

import { layoutTreemap, type Rect } from "./treemap";
import type { FsNode } from "./fs-api";

export type SortBy = "size" | "date" | "name";

export interface PositionedRegion {
  node: FsNode;
  rect: Rect;
  /** 1 = direct child of the current drill root. */
  depth: number;
  /** True when this region hides further nested children behind a "Dive Deeper" affordance. */
  isDeepTerritory: boolean;
}

/** How many nested levels render simultaneously before collapsing into a "deep territory" region. */
export const MAX_VISIBLE_DEPTH = 4;

function sortNodes(nodes: FsNode[], sortBy: SortBy): FsNode[] {
  const copy = [...nodes];
  if (sortBy === "name") {
    copy.sort((a, b) => a.name.localeCompare(b.name));
  } else if (sortBy === "date") {
    copy.sort((a, b) => b.mtimeMs - a.mtimeMs);
  } else {
    copy.sort((a, b) => b.size - a.size);
  }
  return copy;
}

function hasMoreToShow(node: FsNode): boolean {
  return node.isDirectory && !node.empty && (node.truncated === true || (!!node.children && node.children.length > 0));
}

/** Ocean channel carved around each cell so siblings read as distinct islands. Shrinks with depth. */
function oceanMargin(depth: number): number {
  if (depth <= 1) return 3;
  if (depth === 2) return 2.2;
  if (depth === 3) return 1.3;
  return 0.8;
}

function insetRect(r: Rect, m: number): Rect {
  const w = r.w - m * 2;
  const h = r.h - m * 2;
  // Too small to carve a channel without vanishing — leave it packed as a pebble.
  if (w <= 2 || h <= 2) {
    return r;
  }
  return { x: r.x + m, y: r.y + m, w, h };
}

/**
 * Recursively lay out `root`'s descendants inside `rect` as nested treemaps, sorted by `sortBy`.
 * Region *area* always reflects size on disk (regardless of sort) so landmass proportions stay meaningful;
 * `sortBy` only changes ordering/placement. Recursion stops at MAX_VISIBLE_DEPTH, beyond which a directory
 * with more content renders as a single "deep territory" region.
 */
export function buildRegions(
  root: FsNode,
  rect: Rect,
  sortBy: SortBy,
  maxVisibleDepth: number = MAX_VISIBLE_DEPTH,
): PositionedRegion[] {
  const regions: PositionedRegion[] = [];

  function recurse(node: FsNode, area: Rect, depth: number): void {
    if (!node.children || node.children.length === 0) {
      return;
    }
    const ordered = sortNodes(node.children, sortBy);
    const laid = layoutTreemap(ordered, area, (n) => n.size);
    for (const { item: child, rect: cellRect } of laid) {
      // Carve an ocean channel around the cell so it reads as a distinct island; the same
      // inset doubles as the nesting "coastline" for the child's own descendants.
      const rect = insetRect(cellRect, oceanMargin(depth));
      if (rect.w <= 0 || rect.h <= 0) {
        continue;
      }
      const atDepthCap = depth >= maxVisibleDepth;
      const isDeepTerritory = atDepthCap && hasMoreToShow(child);
      regions.push({ node: child, rect, depth, isDeepTerritory });
      if (!isDeepTerritory) {
        recurse(child, rect, depth + 1);
      }
    }
  }

  recurse(root, rect, 1);
  return regions;
}
