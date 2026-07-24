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
    for (const { item: child, rect: childRect } of laid) {
      const atDepthCap = depth >= maxVisibleDepth;
      const isDeepTerritory = atDepthCap && hasMoreToShow(child);
      regions.push({ node: child, rect: childRect, depth, isDeepTerritory });
      if (!isDeepTerritory) {
        // Inset slightly so a child's own children read as nested "coastline" within the parent.
        const pad = Math.min(childRect.w, childRect.h) * 0.03;
        const inset: Rect = {
          x: childRect.x + pad,
          y: childRect.y + pad,
          w: Math.max(childRect.w - pad * 2, 0),
          h: Math.max(childRect.h - pad * 2, 0),
        };
        recurse(child, inset, depth + 1);
      }
    }
  }

  recurse(root, rect, 1);
  return regions;
}
