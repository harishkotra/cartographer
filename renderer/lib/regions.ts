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

/** Only worth collapsing siblings once a directory is crowded enough to look like a spreadsheet. */
const CLUSTER_MIN_CHILDREN = 24;
/** Below this fraction of the parent's total size, a sibling is a candidate for clustering. */
const CLUSTER_MIN_SHARE = 0.012;
/** Always keep at least this many of the biggest siblings visible, even if all shares are tiny. */
const CLUSTER_ALWAYS_KEEP = 6;
/** Clustering only pays off once it actually folds away a meaningful number of cells. */
const CLUSTER_MIN_FOLDED = 8;

/**
 * Splits `ordered` siblings into the ones that stay individually visible and the small remainder
 * that should collapse into a single "+N more" cell — so a folder with hundreds of near-equal-size
 * files doesn't paint a flat grid of identical squares. Ranks by actual size (independent of the
 * caller's sort order) so arrangement (Size/Date/Name) is unaffected by which items get folded.
 */
function partitionForClustering(ordered: FsNode[], totalSize: number): { kept: FsNode[]; folded: FsNode[] } {
  if (ordered.length <= CLUSTER_MIN_CHILDREN || totalSize <= 0) {
    return { kept: ordered, folded: [] };
  }
  const bySizeDesc = [...ordered].sort((a, b) => b.size - a.size);
  const keep = new Set<FsNode>();
  for (const child of bySizeDesc) {
    if (child.size / totalSize >= CLUSTER_MIN_SHARE || keep.size < CLUSTER_ALWAYS_KEEP) {
      keep.add(child);
    }
  }
  const folded = ordered.filter((n) => !keep.has(n));
  if (folded.length < CLUSTER_MIN_FOLDED) {
    return { kept: ordered, folded: [] };
  }
  return { kept: ordered.filter((n) => keep.has(n)), folded };
}

/** Builds the synthetic "+N more" node representing every folded-away sibling combined. */
function buildClusterNode(parent: FsNode, folded: FsNode[]): FsNode {
  let size = 0;
  let fileCount = 0;
  let folderCount = 0;
  let mtimeMs = 0;
  for (const n of folded) {
    size += n.size;
    fileCount += n.fileCount;
    folderCount += n.folderCount + (n.isDirectory ? 1 : 0);
    mtimeMs = Math.max(mtimeMs, n.mtimeMs);
  }
  return {
    name: `+${folded.length} more`,
    path: `${parent.path} cluster`,
    kind: "other",
    isDirectory: false,
    size,
    mtimeMs,
    fileCount,
    folderCount,
    childCount: 0,
    isCluster: true,
    clusteredCount: folded.length,
  };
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
 * with more content renders as a single "deep territory" region. When `clusterSmall` is on (the default),
 * a crowded directory's smallest siblings collapse into one "+N more" cell instead of painting a flat grid.
 */
export function buildRegions(
  root: FsNode,
  rect: Rect,
  sortBy: SortBy,
  options?: { maxVisibleDepth?: number; clusterSmall?: boolean },
): PositionedRegion[] {
  const maxVisibleDepth = options?.maxVisibleDepth ?? MAX_VISIBLE_DEPTH;
  const clusterSmall = options?.clusterSmall ?? true;
  const regions: PositionedRegion[] = [];

  function recurse(node: FsNode, area: Rect, depth: number): void {
    if (!node.children || node.children.length === 0) {
      return;
    }
    const ordered = sortNodes(node.children, sortBy);
    const { kept, folded } = clusterSmall ? partitionForClustering(ordered, node.size) : { kept: ordered, folded: [] };
    const laidOutItems = folded.length > 0 ? [...kept, buildClusterNode(node, folded)] : kept;
    const laid = layoutTreemap(laidOutItems, area, (n) => n.size);
    for (const { item: child, rect: cellRect } of laid) {
      // Carve an ocean channel around the cell so it reads as a distinct island; the same
      // inset doubles as the nesting "coastline" for the child's own descendants.
      const rect = insetRect(cellRect, oceanMargin(depth));
      if (rect.w <= 0 || rect.h <= 0) {
        continue;
      }
      const atDepthCap = depth >= maxVisibleDepth;
      const isDeepTerritory = !child.isCluster && atDepthCap && hasMoreToShow(child);
      regions.push({ node: child, rect, depth, isDeepTerritory });
      if (!isDeepTerritory && !child.isCluster) {
        recurse(child, rect, depth + 1);
      }
    }
  }

  recurse(root, rect, 1);
  return regions;
}
