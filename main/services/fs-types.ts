// Shared file-system data model for Cartographer.
// This is the IPC contract shape returned by the scanner and consumed by the map renderer.

export type FileKind =
  | "folder"
  | "code"
  | "media"
  | "document"
  | "archive"
  | "audio"
  | "system"
  | "other";

export interface FsNode {
  /** Base name (e.g. "Projects"). */
  name: string;
  /** Absolute path on disk. */
  path: string;
  /** Terrain classification used for texture/color. Directories are always "folder". */
  kind: FileKind;
  isDirectory: boolean;
  /** Bytes. For directories this is the aggregate recursive size of all descendants. */
  size: number;
  /** Last-modified time in ms since epoch. */
  mtimeMs: number;
  /** Total files under this node (recursive). 1 for a file. */
  fileCount: number;
  /** Total folders under this node (recursive). 0 for a file. */
  folderCount: number;
  /** Number of direct children (0 for files). */
  childCount: number;
  /** True when the directory could not be read due to permissions. */
  locked?: boolean;
  /** Present when reading this node failed for another reason. */
  error?: string;
  /** True for a readable directory with zero entries. */
  empty?: boolean;
  /** True when children were omitted because the depth cap was reached. */
  truncated?: boolean;
  /** Direct children. Omitted for files and for truncated directories. */
  children?: FsNode[];
  /** Synthetic "+N more" aggregate built client-side to collapse many small siblings into one cell — never set by the scanner. */
  isCluster?: boolean;
  /** Number of original items folded into this node. Only set when `isCluster` is true. */
  clusteredCount?: number;
}

export interface ScanResult {
  root: FsNode;
  scannedAt: number;
  totalFiles: number;
  totalFolders: number;
  totalSize: number;
  durationMs: number;
  maxDepth: number;
}

export interface ScanProgress {
  phase: "scanning" | "done";
  /** Items discovered so far (files + folders). */
  discovered: number;
  /** Path currently being read. */
  currentPath: string;
}

export interface SuggestedRoots {
  home: string;
  documents: string;
  downloads: string;
  desktop: string;
}
