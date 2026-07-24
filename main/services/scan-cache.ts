import * as crypto from "crypto";
import * as fs from "fs";
import * as path from "path";

import { app, logger } from "@glaze/core/backend";

import type { ScanResult } from "./fs-types.js";

// Cached scans let the app show the last map instantly on relaunch while a fresh
// scan runs in the background.
function cacheDir(): string {
  return path.join(app.getPath("userData"), "scan-cache");
}

function cacheFileFor(rootPath: string): string {
  const hash = crypto.createHash("sha1").update(rootPath).digest("hex").slice(0, 16);
  return path.join(cacheDir(), `${hash}.json`);
}

export async function readCachedScan(rootPath: string): Promise<ScanResult | null> {
  try {
    const raw = await fs.promises.readFile(cacheFileFor(rootPath), "utf-8");
    return JSON.parse(raw) as ScanResult;
  } catch {
    return null;
  }
}

export async function writeCachedScan(rootPath: string, result: ScanResult): Promise<void> {
  try {
    await fs.promises.mkdir(cacheDir(), { recursive: true });
    await fs.promises.writeFile(cacheFileFor(rootPath), JSON.stringify(result), "utf-8");
  } catch (err) {
    logger.warn("scan-cache", "Failed to write scan cache", {
      rootPath,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
