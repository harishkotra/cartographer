# 🗺️ Cartographer

**Explore your file system like a hand-illustrated territory map.**

Cartographer is a native macOS app that scans any folder and renders it as a zoomable, cartographic-style map — every folder is a territory, every file is terrain, and size on disk determines landmass area. No lists, no trees, no tables: pure spatial exploration of your storage.

Built on [Glaze](https://glazeapp.com), a framework for building native macOS apps with web technology.

![platform](https://img.shields.io/badge/platform-macOS-black) ![runtime](https://img.shields.io/badge/runtime-Glaze-blueviolet) ![language](https://img.shields.io/badge/language-TypeScript-3178c6)

---

## Features

- **Territory maps, not file trees** — a squarified-treemap layout where a 4GB video folder is a continent and a 12KB text file is a pebble.
- **Terrain by file type** — folders, code, media, documents, archives, audio, system files, and unknowns each get a distinct color palette and radial terrain shading.
- **Cartographic polish** — organic hand-drawn coastline borders (SVG wobble filter), ocean channels between sibling territories, elevation-tinted borders per nesting depth, a decorative compass rose, and a parchment-scroll legend that unfurls on open.
- **Fog-of-war reveal** — drilling into a folder dissolves the view and lets sub-territories "emerge" from the mist.
- **Smart decluttering** — dense folders (24+ similarly-sized children) automatically fold their smallest siblings into a single **"+N more"** cluster cell instead of rendering a wall of identical squares. Clustering is size-based (not sort-based) and automatically disables while searching, so nothing is ever hidden from search.
- **Full navigation** — scroll to zoom, drag to pan, breadcrumb trail, back button, always-visible minimap with click-to-jump, "You Are Here" hover pin.
- **Search & sort** — highlight matches and dim the rest; toggle arrangement by Size / Date Modified / Name (landmass area always stays proportional to size).
- **Native file operations** — right-click to Open in Finder, Copy Path, Get Info, Rename, or Move to Trash. Drag a file from Finder onto a territory to move it.
- **Snapshot export** — export the current view as a high-resolution vintage-map poster PNG (title, subtitle, legend, compass) via the camera button or `⌘S`.
- **Fast relaunch** — scans are cached per root path; the last map renders instantly on relaunch while a fresh scan runs in the background.
- **Dark-first design** — deep-navy "ocean" background built for the cartographic aesthetic; window remembers size/position and its title bar reflects the current root folder.

---

## 🖥️ How it works

1. **Choose your territory** — pick a folder via a native dialog, a Finder drag-and-drop, or a quick-pick (Home / Documents / Downloads / Desktop).
2. **Scan** — the backend recursively walks the directory tree off the main thread, streaming live progress back to the UI.
3. **Map** — the renderer lays the resulting tree out as a squarified treemap, styles each region by file kind, and paints the cartographic details (coastlines, shading, fog, compass) on top.
4. **Explore** — zoom, pan, drill down, search, sort, and act on files natively, all without leaving the map.

---

## Architecture

Cartographer is a **Glaze app**: a Node.js backend with access to native macOS APIs, and a React/Vite frontend that renders inside a WebView. The two communicate over a sandboxed JSON-RPC IPC bridge — the frontend never touches the filesystem directly.

```
┌─────────────────────────────────────────────────────────────────┐
│                          macOS Window (WKWebView)                │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │                     Renderer (React 19)                    │  │
│  │                                                             │  │
│  │  home-view.tsx  ── orchestrates mode: landing│scanning│map  │  │
│  │       │                                                     │  │
│  │       ├─ landing-view.tsx     (folder picker / drop zone)   │  │
│  │       ├─ scanning-view.tsx    (live "emergence" progress)   │  │
│  │       └─ map-canvas.tsx       (treemap + cartography)       │  │
│  │             ├─ map-region.tsx       (per-cell rendering)    │  │
│  │             ├─ minimap.tsx                                  │  │
│  │             ├─ map-legend.tsx       (parchment scroll)      │  │
│  │             ├─ map-toolbar.tsx      (search/sort/refresh)   │  │
│  │             ├─ region-context-menu.tsx                      │  │
│  │             └─ compass-rose.tsx                             │  │
│  │                                                             │  │
│  │  lib/  treemap.ts · regions.ts · terrain.ts ·               │  │
│  │        format.ts · snapshot.ts · fs-api.ts                  │  │
│  └───────────────────────────┬─────────────────────────────────┘  │
│                    window.glazeAPI.glaze.ipc                     │
│                     (preload.ts — contextBridge)                 │
└───────────────────────────┬───────────────────────────────────────┘
                             │  JSON-RPC 2.0 over native bridge
┌───────────────────────────▼───────────────────────────────────────┐
│                    Backend (Node.js main process)                 │
│                                                                     │
│  main/index.ts          — BrowserWindow, dark theme, app menu      │
│  handlers/fs.ts         — fs:* IPC handlers (scan/ops/cache)       │
│  services/scanner.ts    — recursive async directory walk           │
│  services/file-kind.ts  — extension → terrain kind mapping         │
│  services/file-ops.ts   — reveal/open/rename/move/trash/get-info   │
│  services/scan-cache.ts — JSON cache in userData/scan-cache/       │
│  windows/settings-window.ts                                        │
│                                                                     │
│              (calls native Swift/macOS host APIs)                  │
└─────────────────────────────────────────────────────────────────┘
```

### Data flow: scanning a folder

```
User picks folder
      │
      ▼
fs-api.ts: scanDirectory(path, onChunk)
      │  ipc().stream("fs:scan", { path, maxDepth }, onChunk)
      ▼
main/handlers/fs.ts → services/scanner.ts
      │  recursively walks the tree, aggregates sizes,
      │  streams ScanProgress chunks, caps materialized
      │  depth at 6 (deeper nodes marked `truncated`)
      ▼
ScanResult { root: FsNode, totalFiles, totalSize, ... }
      │
      ▼
renderer/lib/regions.ts → buildRegions()
      │  squarified treemap layout + ocean-gap insets +
      │  sibling clustering (partitionForClustering)
      ▼
map-canvas.tsx renders <MapRegion> per cell
```

### IPC contract

All calls go through `window.glazeAPI.glaze.ipc` (no bespoke preload surface needed):

| Channel | Direction | Shape |
|---|---|---|
| `fs:pickDirectory` | invoke | → `{ path } \| null` |
| `fs:getSuggestedRoots` | invoke | → `SuggestedRoots` (home/documents/downloads/desktop) |
| `fs:scan` | **stream** | `{ path, maxDepth? }` → chunks: `ScanProgress`, final: `ScanResult` |
| `fs:getCachedScan` | invoke | `{ path }` → `ScanResult \| null` |
| `fs:revealInFinder` / `fs:openPath` / `fs:showFinderInfo` / `fs:copyPath` / `fs:trash` | invoke | `{ path }` |
| `fs:rename` | invoke | `{ path, newName }` → `{ path }` |
| `fs:move` | invoke | `{ source, destinationDir }` → `{ path }` |
| `fs:saveSnapshot` | invoke | `{ pngBase64, suggestedName }` → `{ path } \| null` |
| `window:setTitle` | invoke | `(title: string)` |

The shared data model (`FsNode`, `ScanResult`, `ScanProgress`, `SuggestedRoots`) lives in `main/services/fs-types.ts` and is imported directly by the renderer — a single source of truth for the IPC contract:

```ts
export interface FsNode {
  name: string;
  path: string;
  kind: FileKind; // "folder" | "code" | "media" | "document" | "archive" | "audio" | "system" | "other"
  isDirectory: boolean;
  size: number;        // aggregate recursive size in bytes for directories
  mtimeMs: number;
  fileCount: number;
  folderCount: number;
  childCount: number;
  locked?: boolean;
  error?: string;
  empty?: boolean;
  truncated?: boolean; // depth cap reached — offers "Dive Deeper"
  children?: FsNode[];
  isCluster?: boolean;      // synthetic "+N more" node, built client-side only
  clusteredCount?: number;
}
```

### Example: streaming a scan from the renderer

```ts
// renderer/lib/fs-api.ts
export async function scanDirectory(
  path: string,
  onChunk: (progress: ScanProgress) => void,
  maxDepth?: number,
): Promise<ScanResult> {
  return window.glazeAPI.glaze.ipc.stream<ScanProgress, ScanResult>(
    "fs:scan",
    { path, maxDepth },
    onChunk,
  );
}
```

### Example: sibling clustering (the "+N more" feature)

Dense folders rank children by real size share, always keep the 6 biggest, and fold anything below a small threshold into one synthetic node — independent of whatever sort the user has active:

```ts
// renderer/lib/regions.ts
function partitionForClustering(children: FsNode[]): { visible: FsNode[]; clustered: FsNode[] } {
  const bySize = [...children].sort((a, b) => b.size - a.size);
  const totalSize = bySize.reduce((sum, n) => sum + n.size, 0);
  // ...folds any sibling below ~1.2% of parent size into `clustered`,
  // but only once the folder has 24+ children and it folds away 8+ items.
}
```

---

## 🧰 Tech stack

| Layer | Technology |
|---|---|
| Runtime | [Glaze](https://glazeapp.com) — native macOS app framework (WKWebView + Node.js backend + Swift host bridge) |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4 |
| UI components | `@glaze/core` design system, [Radix UI](https://www.radix-ui.com/), [lucide-react](https://lucide.dev/) icons, [cmdk](https://cmdk.paco.me/) |
| Routing / data | TanStack Router, TanStack Query |
| Backend | Node.js (ES modules), `@glaze/core/backend` (native dialogs, filesystem, window management, menus) |
| Rendering | Hand-rolled SVG (squarified treemap layout, gradients, wobble filters) — deliberately outside the design system for full control over the map visual |
| Tooling | ESLint, TypeScript strict mode, `oxfmt` |

---

## 📁 Project structure

```
.glaze-sources/
├── main/                        Backend (Node.js)
│   ├── index.ts                 Window creation, dark theme, app menu
│   ├── handlers/                IPC handler registration (fs.ts, app.ts, index.ts)
│   ├── services/                scanner, file ops, file-kind mapping, scan cache, shared types
│   └── windows/                 BrowserWindow factories (settings window, path helpers)
├── renderer/                    Frontend (React)
│   ├── main/                    home-view.tsx (orchestrator), router.tsx, root-view.tsx
│   ├── components/              landing, scanning, map canvas/region/legend/toolbar, minimap, compass
│   ├── lib/                     treemap layout, region/clustering logic, terrain palettes,
│   │                            formatters, snapshot export, typed IPC wrappers
│   ├── settings/                Settings window UI
│   └── preload.ts               contextBridge — the only file that touches ipcRenderer
├── main-window.html / settings-window.html
├── package.json
├── glaze.ts                     Thin wrapper resolving the Glaze CLI
└── tsconfig.json
```

---

## Getting started

Cartographer is built and run through the [Glaze](https://glazeapp.com) toolchain, which handles native bundling, IPC wiring, and the WKWebView shell for you.

```bash
# from .glaze-sources/
npm install --include=dev

npm run dev            # start the app in development mode
npm run type-check     # TypeScript strict-mode check
npm run lint           # ESLint
npm run build          # production build
```

> Building and launching the native macOS shell (bundling, code signing, live inspection) is orchestrated by the Glaze host — see [glazeapp.com](https://glazeapp.com) for the full toolchain.

---

## Forking & contributing

Cartographer is a good example app to fork if you want to build your own native-feeling macOS visualization tool. To get oriented:

1. Read `main/services/fs-types.ts` first — it's the single shared contract between backend and frontend.
2. `renderer/lib/regions.ts` is the heart of the visual logic — treemap layout, ocean-gap insets, and sibling clustering all live there.
3. `renderer/lib/terrain.ts` and `map-region.tsx` control the cartographic look (palettes, gradients, borders, icons) — this is the easiest place to experiment with a new visual style.
4. The scanner (`main/services/scanner.ts`) streams progress via `AbortSignal`-aware async recursion — useful as a reference for any "long-running native operation with live UI feedback" pattern.

### Ideas for new features

- **Multi-root comparison** — scan two folders side-by-side to visually diff disk usage (e.g. before/after a cleanup).
- **Time-lapse mode** — snapshot scans over time and animate how a folder's territory has grown/shrunk.
- **Custom terrain themes** — a settings panel to swap the parchment palette for other cartographic styles (e.g. nautical chart, topographic, retro pixel-map).
- **Duplicate-file detection** — hash files during scan and mark duplicate territories with a distinct pattern.
- **Smart cleanup suggestions** — surface the largest/oldest/least-recently-opened territories as one-click "reclaim space" actions.
- **Export to interactive HTML** — ship the snapshot feature's SVG builder as a standalone shareable map, not just a flattened PNG.
- **Cloud-storage overlays** — badge files that are only present as iCloud/Dropbox placeholders vs. fully downloaded.
- **Keyboard-only navigation** — arrow keys to move between sibling territories, Enter to drill in, for full accessibility.

Pull requests are welcome — please keep changes scoped and match the existing code style (see `main/tsconfig.json` / root `tsconfig.json` for strict-mode settings, and run `npm run lint && npm run type-check` before submitting).

## License

MITNC-1.1: MIT-style terms plus a No Capture clause.

Use, copy, modify, merge, publish, distribute and sell this freely, commercial use included.

It is not OSI open source. A lab that trains on public knowledge and then restricts public
research, or VIP-gates frontier models to a hand-picked few, is excluded from the license
until that conduct has been cured publicly for 30 consecutive days.

See [LICENSE](LICENSE) for the full text.
