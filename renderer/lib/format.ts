// Small display-formatting helpers shared across the map UI.

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return "0 B";
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const units = ["KB", "MB", "GB", "TB", "PB"];
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  const decimals = value < 10 ? 1 : 0;
  return `${value.toFixed(decimals)} ${units[unitIndex]}`;
}

export function formatDate(mtimeMs: number): string {
  if (!Number.isFinite(mtimeMs) || mtimeMs <= 0) {
    return "Unknown";
  }
  return new Date(mtimeMs).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function formatCounts(fileCount: number, folderCount: number): string {
  const files = `${fileCount} ${fileCount === 1 ? "file" : "files"}`;
  const folders = `${folderCount} ${folderCount === 1 ? "folder" : "folders"}`;
  return `${files}, ${folders}`;
}
