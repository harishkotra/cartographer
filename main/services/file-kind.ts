import type { FileKind } from "./fs-types.js";

// Extension → terrain classification. Lowercase, no leading dot.
const CODE = new Set([
  "js", "jsx", "ts", "tsx", "mjs", "cjs", "swift", "py", "rb", "go", "rs", "java", "kt",
  "c", "h", "cpp", "cc", "hpp", "cs", "php", "sh", "bash", "zsh", "pl", "lua", "r", "scala",
  "dart", "vue", "svelte", "html", "htm", "css", "scss", "sass", "less", "json", "yaml",
  "yml", "toml", "xml", "sql", "graphql", "gql", "ipynb", "m", "mm",
]);

const MEDIA = new Set([
  "jpg", "jpeg", "png", "gif", "bmp", "tiff", "tif", "webp", "heic", "heif", "svg", "ico",
  "raw", "cr2", "nef", "psd", "ai", "mp4", "mov", "avi", "mkv", "webm", "m4v", "mpg",
  "mpeg", "wmv", "flv", "3gp",
]);

const DOCUMENT = new Set([
  "pdf", "doc", "docx", "md", "markdown", "txt", "rtf", "pages", "odt", "tex", "epub",
  "key", "ppt", "pptx", "xls", "xlsx", "csv", "numbers", "log",
]);

const ARCHIVE = new Set([
  "zip", "dmg", "pkg", "tar", "gz", "tgz", "bz2", "xz", "7z", "rar", "iso", "jar", "war",
  "deb", "rpm", "cab",
]);

const AUDIO = new Set([
  "mp3", "wav", "flac", "aac", "m4a", "ogg", "oga", "opus", "aiff", "aif", "wma", "mid",
  "midi",
]);

/**
 * Classify a file by name. System/hidden files (leading dot) are "system".
 * Directories are handled by the caller and always classified as "folder".
 */
export function classifyFile(name: string): FileKind {
  if (name.startsWith(".")) {
    return "system";
  }
  const dot = name.lastIndexOf(".");
  if (dot <= 0 || dot === name.length - 1) {
    return "other";
  }
  const ext = name.slice(dot + 1).toLowerCase();
  if (CODE.has(ext)) return "code";
  if (MEDIA.has(ext)) return "media";
  if (DOCUMENT.has(ext)) return "document";
  if (ARCHIVE.has(ext)) return "archive";
  if (AUDIO.has(ext)) return "audio";
  return "other";
}
