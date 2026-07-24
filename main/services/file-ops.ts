import { execFile } from "child_process";
import * as fs from "fs";
import * as path from "path";
import { promisify } from "util";

import { app, clipboard, dialog, shell, logger } from "@glaze/core/backend";

const execFileAsync = promisify(execFile);

export interface FileInfo {
  path: string;
  name: string;
  isDirectory: boolean;
  size: number;
  mtimeMs: number;
  birthtimeMs: number;
}

export async function getInfo(targetPath: string): Promise<FileInfo> {
  const stat = await fs.promises.stat(targetPath);
  return {
    path: targetPath,
    name: path.basename(targetPath),
    isDirectory: stat.isDirectory(),
    size: stat.size,
    mtimeMs: stat.mtimeMs,
    birthtimeMs: stat.birthtimeMs,
  };
}

export function revealInFinder(targetPath: string): void {
  shell.showItemInFolder(targetPath);
}

export async function openPath(targetPath: string): Promise<void> {
  const error = await shell.openPath(targetPath);
  if (error) {
    throw new Error(`Could not open "${targetPath}": ${error}`);
  }
}

export function copyPath(targetPath: string): void {
  clipboard.writeText(targetPath);
}

export async function trashItem(targetPath: string): Promise<void> {
  await shell.trashItem(targetPath);
}

/** Open the native macOS "Get Info" panel for a path via Finder. */
export async function showFinderGetInfo(targetPath: string): Promise<void> {
  const script = [
    'on run argv',
    '  set p to item 1 of argv',
    '  tell application "Finder"',
    '    activate',
    '    open information window of (POSIX file p as alias)',
    '  end tell',
    'end run',
  ].join("\n");
  try {
    await execFileAsync("osascript", ["-e", script, targetPath], {
      timeout: 8000,
      maxBuffer: 1024 * 1024,
    });
  } catch (err) {
    logger.warn("file-ops", "Get Info failed, falling back to reveal", {
      targetPath,
      error: err instanceof Error ? err.message : String(err),
    });
    shell.showItemInFolder(targetPath);
  }
}

/** Prompt for a destination and write a base64 PNG snapshot there. Returns null if canceled. */
export async function saveSnapshotPng(
  pngBase64: string,
  suggestedName: string,
): Promise<{ path: string } | null> {
  let downloads: string;
  try {
    downloads = app.getPath("downloads");
  } catch {
    downloads = app.getPath("home");
  }
  const result = await dialog.showSaveDialog({
    title: "Export Map",
    defaultPath: path.join(downloads, suggestedName),
    buttonLabel: "Export",
    filters: [{ name: "PNG Image", extensions: ["png"] }],
  });
  if (result.canceled || !result.filePath) {
    return null;
  }
  await fs.promises.writeFile(result.filePath, Buffer.from(pngBase64, "base64"));
  logger.info("file-ops", "Saved map snapshot", { path: result.filePath });
  return { path: result.filePath };
}

/** Rename an entry in place. Returns the new absolute path. */
export async function rename(targetPath: string, newName: string): Promise<string> {
  const trimmed = newName.trim();
  if (!trimmed || trimmed.includes("/") || trimmed === "." || trimmed === "..") {
    throw new Error(`Invalid name: "${newName}"`);
  }
  const destination = path.join(path.dirname(targetPath), trimmed);
  if (destination === targetPath) {
    return targetPath;
  }
  try {
    await fs.promises.access(destination);
    throw new Error(`"${trimmed}" already exists`);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
      throw err;
    }
  }
  await fs.promises.rename(targetPath, destination);
  return destination;
}

/** Move a file/folder into a destination directory. Returns the new absolute path. */
export async function move(source: string, destinationDir: string): Promise<string> {
  const destStat = await fs.promises.stat(destinationDir);
  if (!destStat.isDirectory()) {
    throw new Error(`Destination is not a folder: "${destinationDir}"`);
  }
  const base = path.basename(source);
  const destination = path.join(destinationDir, base);
  if (path.dirname(source) === destinationDir) {
    return source; // Already there.
  }
  if (destination === source || destination.startsWith(source + path.sep)) {
    throw new Error("Cannot move a folder into itself");
  }
  try {
    await fs.promises.access(destination);
    throw new Error(`"${base}" already exists in the destination`);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
      throw err;
    }
  }
  try {
    await fs.promises.rename(source, destination);
  } catch (err) {
    // Cross-device move: fall back to copy + remove.
    if ((err as NodeJS.ErrnoException).code === "EXDEV") {
      await fs.promises.cp(source, destination, { recursive: true });
      await fs.promises.rm(source, { recursive: true, force: true });
    } else {
      throw err;
    }
  }
  return destination;
}
