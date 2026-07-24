/**
 * File-system IPC handlers for Cartographer.
 *
 * Contract (all channels invoked via window.glazeAPI.glaze.ipc):
 *   fs:pickDirectory   invoke  ()                              -> { path } | null
 *   fs:getSuggestedRoots invoke ()                             -> SuggestedRoots
 *   fs:scan            stream  { path, maxDepth? }             -> chunks: ScanProgress, result: ScanResult
 *   fs:getCachedScan   invoke  { path }                        -> ScanResult | null
 *   fs:revealInFinder  invoke  { path }                        -> void
 *   fs:openPath        invoke  { path }                        -> void
 *   fs:getInfo         invoke  { path }                        -> FileInfo
 *   fs:showFinderInfo  invoke  { path }                        -> void
 *   fs:copyPath        invoke  { path }                        -> void
 *   fs:trash           invoke  { path }                        -> void
 *   fs:rename          invoke  { path, newName }               -> { path }
 *   fs:move            invoke  { source, destinationDir }      -> { path }
 *   fs:saveSnapshot    invoke  { pngBase64, suggestedName }    -> { path } | null
 */

import { app, dialog, ipcMain, logger } from "@glaze/core/backend";

import * as fileOps from "../services/file-ops.js";
import { readCachedScan, writeCachedScan } from "../services/scan-cache.js";
import { scanDirectory } from "../services/scanner.js";
import type { ScanResult, SuggestedRoots } from "../services/fs-types.js";

function requirePath(params: unknown): string {
  if (typeof params === "object" && params !== null && "path" in params) {
    const value = (params as { path: unknown }).path;
    if (typeof value === "string" && value.length > 0) {
      return value;
    }
  }
  throw new Error("Expected a { path: string } argument");
}

function safeGetPath(name: "home" | "documents" | "downloads" | "desktop"): string {
  try {
    return app.getPath(name);
  } catch {
    return app.getPath("home");
  }
}

export function registerFsHandlers(): void {
  ipcMain.handle("fs:pickDirectory", async (): Promise<{ path: string } | null> => {
    const result = await dialog.showOpenDialog({
      title: "Choose your territory",
      properties: ["openDirectory", "createDirectory"],
      buttonLabel: "Explore",
    });
    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    return { path: result.filePaths[0] };
  });

  ipcMain.handle("fs:getSuggestedRoots", async (): Promise<SuggestedRoots> => {
    return {
      home: safeGetPath("home"),
      documents: safeGetPath("documents"),
      downloads: safeGetPath("downloads"),
      desktop: safeGetPath("desktop"),
    };
  });

  ipcMain.handleStream(
    "fs:scan",
    async (params: unknown, sendChunk, context): Promise<ScanResult> => {
      const rootPath = requirePath(params);
      const maxDepth =
        typeof params === "object" && params !== null && "maxDepth" in params
          ? Number((params as { maxDepth: unknown }).maxDepth) || undefined
          : undefined;

      const result = await scanDirectory(rootPath, {
        maxDepth,
        signal: context.signal,
        onProgress: (progress) => sendChunk(progress),
      });

      void writeCachedScan(rootPath, result);
      return result;
    },
  );

  ipcMain.handle("fs:getCachedScan", async (_event, params: unknown): Promise<ScanResult | null> => {
    return readCachedScan(requirePath(params));
  });

  ipcMain.handle("fs:revealInFinder", async (_event, params: unknown): Promise<void> => {
    fileOps.revealInFinder(requirePath(params));
  });

  ipcMain.handle("fs:openPath", async (_event, params: unknown): Promise<void> => {
    await fileOps.openPath(requirePath(params));
  });

  ipcMain.handle("fs:getInfo", async (_event, params: unknown) => {
    return fileOps.getInfo(requirePath(params));
  });

  ipcMain.handle("fs:showFinderInfo", async (_event, params: unknown): Promise<void> => {
    await fileOps.showFinderGetInfo(requirePath(params));
  });

  ipcMain.handle("fs:copyPath", async (_event, params: unknown): Promise<void> => {
    fileOps.copyPath(requirePath(params));
  });

  ipcMain.handle("fs:trash", async (_event, params: unknown): Promise<void> => {
    await fileOps.trashItem(requirePath(params));
  });

  ipcMain.handle("fs:rename", async (_event, params: unknown): Promise<{ path: string }> => {
    const target = requirePath(params);
    const newName =
      typeof params === "object" && params !== null && "newName" in params
        ? String((params as { newName: unknown }).newName)
        : "";
    const path = await fileOps.rename(target, newName);
    return { path };
  });

  ipcMain.handle("fs:move", async (_event, params: unknown): Promise<{ path: string }> => {
    if (typeof params !== "object" || params === null) {
      throw new Error("Expected { source, destinationDir }");
    }
    const source = (params as { source?: unknown }).source;
    const destinationDir = (params as { destinationDir?: unknown }).destinationDir;
    if (typeof source !== "string" || typeof destinationDir !== "string") {
      throw new Error("Expected { source: string, destinationDir: string }");
    }
    const path = await fileOps.move(source, destinationDir);
    return { path };
  });

  ipcMain.handle("fs:saveSnapshot", async (_event, params: unknown): Promise<{ path: string } | null> => {
    if (typeof params !== "object" || params === null) {
      throw new Error("Expected { pngBase64, suggestedName }");
    }
    const pngBase64 = (params as { pngBase64?: unknown }).pngBase64;
    const suggestedName = (params as { suggestedName?: unknown }).suggestedName;
    if (typeof pngBase64 !== "string" || pngBase64.length === 0) {
      throw new Error("Expected a non-empty pngBase64 string");
    }
    const name = typeof suggestedName === "string" && suggestedName.length > 0 ? suggestedName : "cartographer-map.png";
    return fileOps.saveSnapshotPng(pngBase64, name);
  });

  logger.info("handlers", "✓ Cartographer file-system handlers registered");
}
