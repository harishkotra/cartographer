import * as fs from "fs";
import * as path from "path";

import { logger } from "@glaze/core/backend";

import { classifyFile } from "./file-kind.js";
import type { FsNode, ScanProgress, ScanResult } from "./fs-types.js";

const DEFAULT_MAX_DEPTH = 6;

interface ScanContext {
  maxDepth: number;
  signal?: AbortSignal;
  onProgress: (progress: ScanProgress) => void;
  discovered: number;
  lastEmit: number;
  totalFiles: number;
  totalFolders: number;
}

function emitProgress(ctx: ScanContext, currentPath: string, force = false): void {
  const now = Date.now();
  // Throttle: at most ~every 90ms, but always the first few for a snappy emergence animation.
  if (!force && ctx.discovered > 40 && now - ctx.lastEmit < 90) {
    return;
  }
  ctx.lastEmit = now;
  ctx.onProgress({ phase: "scanning", discovered: ctx.discovered, currentPath });
}

/**
 * Recursively scan a directory into an FsNode tree.
 *
 * Aggregate sizes are always computed for the entire subtree, but child nodes
 * are only materialized down to `maxDepth`; deeper directories are marked
 * `truncated` so the renderer can offer a "dive deeper" expansion.
 */
async function scanNode(entryPath: string, name: string, depth: number, ctx: ScanContext): Promise<FsNode> {
  if (ctx.signal?.aborted) {
    throw new DOMException("Scan aborted", "AbortError");
  }

  let stat: fs.Stats;
  try {
    stat = await fs.promises.lstat(entryPath);
  } catch (err) {
    ctx.discovered += 1;
    return {
      name,
      path: entryPath,
      kind: "other",
      isDirectory: false,
      size: 0,
      mtimeMs: 0,
      fileCount: 1,
      folderCount: 0,
      childCount: 0,
      error: err instanceof Error ? err.message : String(err),
    };
  }

  // Treat symlinks as leaf terrain; do not follow to avoid cycles and runaway traversal.
  if (stat.isSymbolicLink() || !stat.isDirectory()) {
    ctx.discovered += 1;
    ctx.totalFiles += 1;
    emitProgress(ctx, entryPath);
    return {
      name,
      path: entryPath,
      kind: classifyFile(name),
      isDirectory: false,
      size: stat.size,
      mtimeMs: stat.mtimeMs,
      fileCount: 1,
      folderCount: 0,
      childCount: 0,
    };
  }

  // Directory.
  ctx.discovered += 1;
  ctx.totalFolders += 1;
  emitProgress(ctx, entryPath);

  let dirents: fs.Dirent[];
  try {
    dirents = await fs.promises.readdir(entryPath, { withFileTypes: true });
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    const locked = code === "EACCES" || code === "EPERM";
    return {
      name,
      path: entryPath,
      kind: "folder",
      isDirectory: true,
      size: 0,
      mtimeMs: stat.mtimeMs,
      fileCount: 0,
      folderCount: 0,
      childCount: 0,
      locked: locked || undefined,
      error: locked ? undefined : err instanceof Error ? err.message : String(err),
    };
  }

  if (dirents.length === 0) {
    return {
      name,
      path: entryPath,
      kind: "folder",
      isDirectory: true,
      size: 0,
      mtimeMs: stat.mtimeMs,
      fileCount: 0,
      folderCount: 0,
      childCount: 0,
      empty: true,
    };
  }

  let size = 0;
  let fileCount = 0;
  let folderCount = 0;
  const children: FsNode[] = [];

  for (const dirent of dirents) {
    const childPath = path.join(entryPath, dirent.name);
    const child = await scanNode(childPath, dirent.name, depth + 1, ctx);
    size += child.size;
    fileCount += child.fileCount;
    folderCount += child.folderCount + (child.isDirectory ? 1 : 0);
    if (depth + 1 <= ctx.maxDepth) {
      children.push(child);
    }
  }

  const withinDepth = depth + 1 <= ctx.maxDepth;

  return {
    name,
    path: entryPath,
    kind: "folder",
    isDirectory: true,
    size,
    mtimeMs: stat.mtimeMs,
    fileCount,
    folderCount,
    childCount: dirents.length,
    truncated: withinDepth ? undefined : true,
    children: withinDepth ? children : undefined,
  };
}

export async function scanDirectory(
  rootPath: string,
  options: { maxDepth?: number; signal?: AbortSignal; onProgress: (progress: ScanProgress) => void },
): Promise<ScanResult> {
  const start = Date.now();
  const maxDepth = Math.max(1, options.maxDepth ?? DEFAULT_MAX_DEPTH);
  const ctx: ScanContext = {
    maxDepth,
    signal: options.signal,
    onProgress: options.onProgress,
    discovered: 0,
    lastEmit: 0,
    totalFiles: 0,
    totalFolders: 0,
  };

  logger.info("scanner", "Starting scan", { rootPath, maxDepth });
  const root = await scanNode(rootPath, path.basename(rootPath) || rootPath, 0, ctx);
  const durationMs = Date.now() - start;

  ctx.onProgress({ phase: "done", discovered: ctx.discovered, currentPath: rootPath });
  logger.info("scanner", "Scan complete", {
    rootPath,
    totalFiles: ctx.totalFiles,
    totalFolders: ctx.totalFolders,
    durationMs,
  });

  return {
    root,
    scannedAt: Date.now(),
    totalFiles: ctx.totalFiles,
    totalFolders: ctx.totalFolders,
    totalSize: root.size,
    durationMs,
    maxDepth,
  };
}
