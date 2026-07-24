// Typed renderer-side wrappers around the Cartographer file-system IPC contract.
// All calls go through window.glazeAPI.glaze.ipc (see main/handlers/fs.ts for the backend contract).

import type {
  FileKind,
  FsNode,
  ScanProgress,
  ScanResult,
  SuggestedRoots,
} from "../../main/services/fs-types.js";

export type { FileKind, FsNode, ScanProgress, ScanResult, SuggestedRoots };

function ipc() {
  return window.glazeAPI.glaze.ipc;
}

/** Open the native "choose a folder" dialog. Returns null if the user cancels. */
export async function pickDirectory(): Promise<{ path: string } | null> {
  console.log("[Cartographer:ipc] fs:pickDirectory invoke");
  const result = await ipc().invoke<{ path: string } | null>("fs:pickDirectory");
  console.log("[Cartographer:ipc] fs:pickDirectory result", result);
  return result;
}

/** Well-known quick-pick roots (home, documents, downloads, desktop). */
export async function getSuggestedRoots(): Promise<SuggestedRoots> {
  console.log("[Cartographer:ipc] fs:getSuggestedRoots invoke");
  return ipc().invoke<SuggestedRoots>("fs:getSuggestedRoots");
}

/** Stream-scan a directory. `onChunk` receives live progress; resolves with the final tree. */
export async function scanDirectory(
  path: string,
  onChunk: (progress: ScanProgress) => void,
  maxDepth?: number,
): Promise<ScanResult> {
  console.log("[Cartographer:ipc] fs:scan start", { path, maxDepth });
  const result = await ipc().stream<ScanProgress, ScanResult>("fs:scan", { path, maxDepth }, onChunk);
  console.log("[Cartographer:ipc] fs:scan done", {
    path,
    totalFiles: result.totalFiles,
    totalFolders: result.totalFolders,
    totalSize: result.totalSize,
    durationMs: result.durationMs,
  });
  return result;
}

/** Look up a previously-cached scan for a root path, if any. */
export async function getCachedScan(path: string): Promise<ScanResult | null> {
  console.log("[Cartographer:ipc] fs:getCachedScan invoke", { path });
  return ipc().invoke<ScanResult | null>("fs:getCachedScan", { path });
}

export async function revealInFinder(path: string): Promise<void> {
  console.log("[Cartographer:ipc] fs:revealInFinder invoke", { path });
  return ipc().invoke<void>("fs:revealInFinder", { path });
}

export async function openPath(path: string): Promise<void> {
  console.log("[Cartographer:ipc] fs:openPath invoke", { path });
  return ipc().invoke<void>("fs:openPath", { path });
}

export async function showFinderInfo(path: string): Promise<void> {
  console.log("[Cartographer:ipc] fs:showFinderInfo invoke", { path });
  return ipc().invoke<void>("fs:showFinderInfo", { path });
}

export async function copyPath(path: string): Promise<void> {
  console.log("[Cartographer:ipc] fs:copyPath invoke", { path });
  return ipc().invoke<void>("fs:copyPath", { path });
}

export async function trashPath(path: string): Promise<void> {
  console.log("[Cartographer:ipc] fs:trash invoke", { path });
  return ipc().invoke<void>("fs:trash", { path });
}

export async function renamePath(path: string, newName: string): Promise<{ path: string }> {
  console.log("[Cartographer:ipc] fs:rename invoke", { path, newName });
  return ipc().invoke<{ path: string }>("fs:rename", { path, newName });
}

export async function movePath(source: string, destinationDir: string): Promise<{ path: string }> {
  console.log("[Cartographer:ipc] fs:move invoke", { source, destinationDir });
  return ipc().invoke<{ path: string }>("fs:move", { source, destinationDir });
}

/** Save a PNG snapshot (base64, no data-URL prefix) via a native save dialog. Returns null if canceled. */
export async function saveSnapshot(pngBase64: string, suggestedName: string): Promise<{ path: string } | null> {
  console.log("[Cartographer:ipc] fs:saveSnapshot invoke", { suggestedName, bytes: pngBase64.length });
  return ipc().invoke<{ path: string } | null>("fs:saveSnapshot", { pngBase64, suggestedName });
}

/** Set the native window title (e.g. to the current root folder's name). */
export async function setWindowTitle(title: string): Promise<void> {
  console.log("[Cartographer:ipc] window:setTitle invoke", { title });
  return ipc().invoke<void>("window:setTitle", title);
}
