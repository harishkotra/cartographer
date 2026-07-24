import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ToolbarSearchButtonRef } from "@glaze/core/components";
import { LandingView } from "../components/landing-view";
import { MapCanvas } from "../components/map-canvas";
import { MapToolbar } from "../components/map-toolbar";
import type { MapTransform } from "../components/minimap";
import { ScanningView } from "../components/scanning-view";
import * as fsApi from "../lib/fs-api";
import type { FsNode, ScanProgress, ScanResult, SuggestedRoots } from "../lib/fs-api";
import { buildRegions, type PositionedRegion, type SortBy } from "../lib/regions";
import { buildSnapshotSvg, rasterizeSvg } from "../lib/snapshot";

type Mode = "landing" | "scanning" | "map";

const LAST_ROOT_STORAGE_KEY = "cartographer:lastRoot";
const IDENTITY_TRANSFORM: MapTransform = { scale: 1, x: 0, y: 0 };

export function HomeView() {
  const [mode, setMode] = useState<Mode>("landing");
  const [rootPath, setRootPath] = useState<string | null>(null);
  const [scanProgress, setScanProgress] = useState<ScanProgress | null>(null);
  const [suggestedRoots, setSuggestedRoots] = useState<SuggestedRoots | null>(null);
  const [drillPath, setDrillPath] = useState<FsNode[]>([]);
  const [transform, setTransform] = useState<MapTransform>(IDENTITY_TRANSFORM);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortBy>("size");

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerSize, setContainerSize] = useState({ w: 0, h: 0 });
  const searchRef = useRef<ToolbarSearchButtonRef>(null);
  const scanTokenRef = useRef(0);

  // Re-runs whenever the map container mounts (i.e. when entering map mode) so the
  // treemap always has real dimensions — a one-shot mount effect would bail during
  // landing (ref null) and never re-attach once the canvas appears.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) {
      return;
    }
    const measure = () => setContainerSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const observer = new ResizeObserver(() => measure());
    observer.observe(el);
    return () => observer.disconnect();
  }, [mode]);

  useEffect(() => {
    void fsApi
      .getSuggestedRoots()
      .then(setSuggestedRoots)
      .catch((err) => console.log("[Cartographer:launch] getSuggestedRoots failed", { error: String(err) }));
  }, []);

  const runScan = useCallback(async (path: string) => {
    const token = ++scanTokenRef.current;
    setRootPath(path);
    setScanProgress({ phase: "scanning", discovered: 0, currentPath: path });
    setMode((prev) => (prev === "map" ? prev : "scanning"));
    try {
      const result = await fsApi.scanDirectory(path, (progress) => {
        if (scanTokenRef.current !== token) {
          return;
        }
        setScanProgress(progress);
      });
      if (scanTokenRef.current !== token) {
        return;
      }
      window.localStorage.setItem(LAST_ROOT_STORAGE_KEY, path);
      setDrillPath([result.root]);
      setTransform(IDENTITY_TRANSFORM);
      setSelectedPath(null);
      setMode("map");
    } catch (err) {
      console.log("[Cartographer:scan] failed", { path, error: String(err) });
      setMode((prev) => (prev === "scanning" ? "landing" : prev));
    }
  }, []);

  // On launch, show the last root's cached scan instantly (if any) while a fresh scan runs underneath.
  useEffect(() => {
    const lastRoot = window.localStorage.getItem(LAST_ROOT_STORAGE_KEY);
    if (!lastRoot) {
      return;
    }
    let cancelled = false;
    void fsApi.getCachedScan(lastRoot).then((cached: ScanResult | null) => {
      if (cancelled) {
        return;
      }
      if (cached) {
        console.log("[Cartographer:launch] showing cached scan instantly", { path: lastRoot });
        setRootPath(lastRoot);
        setDrillPath([cached.root]);
        setMode("map");
      }
      void runScan(lastRoot);
    });
    return () => {
      cancelled = true;
    };
  }, [runScan]);

  const handleExplore = useCallback(async () => {
    const picked = await fsApi.pickDirectory();
    if (picked) {
      void runScan(picked.path);
    }
  }, [runScan]);

  const handlePickPath = useCallback(
    (path: string) => {
      void runScan(path);
    },
    [runScan],
  );

  const handleRefresh = useCallback(() => {
    if (rootPath) {
      console.log("[Cartographer:refresh]", { path: rootPath });
      void runScan(rootPath);
    }
  }, [rootPath, runScan]);

  const handleMutated = useCallback(() => {
    if (rootPath) {
      void runScan(rootPath);
    }
  }, [rootPath, runScan]);

  const rootName = drillPath[0]?.name ?? null;

  // Keep the native window title in sync with the current root folder's name.
  useEffect(() => {
    if (rootName) {
      void fsApi
        .setWindowTitle(rootName)
        .catch((err) => console.log("[Cartographer:title] setWindowTitle failed", { error: String(err) }));
    }
  }, [rootName]);

  const currentNode = drillPath[drillPath.length - 1] ?? null;

  const trimmedQuery = searchQuery.trim().toLowerCase();

  const regions = useMemo<PositionedRegion[]>(() => {
    if (!currentNode || containerSize.w <= 0 || containerSize.h <= 0) {
      return [];
    }
    // Skip clustering while searching so every item stays individually visible/matchable —
    // a folded-away sibling can't be found or highlighted.
    return buildRegions(currentNode, { x: 0, y: 0, w: containerSize.w, h: containerSize.h }, sortBy, {
      clusterSmall: trimmedQuery.length === 0,
    });
  }, [currentNode, containerSize, sortBy, trimmedQuery]);
  const matchCount = useMemo(() => {
    if (trimmedQuery.length === 0) {
      return null;
    }
    return regions.filter((r) => r.node.name.toLowerCase().includes(trimmedQuery)).length;
  }, [regions, trimmedQuery]);

  const handleDrillInto = useCallback(async (node: FsNode) => {
    console.log("[Cartographer:drill] into", { path: node.path, truncated: node.truncated });
    if (node.truncated) {
      try {
        const result = await fsApi.scanDirectory(node.path, () => {});
        setDrillPath((prev) => [...prev, result.root]);
      } catch (err) {
        console.log("[Cartographer:drill] deep-scan failed", { path: node.path, error: String(err) });
        return;
      }
    } else {
      setDrillPath((prev) => [...prev, node]);
    }
    setTransform(IDENTITY_TRANSFORM);
    setSelectedPath(null);
  }, []);

  const handleBack = useCallback(() => {
    setDrillPath((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
    setTransform(IDENTITY_TRANSFORM);
    setSelectedPath(null);
  }, []);

  const handleCrumbClick = useCallback((index: number) => {
    setDrillPath((prev) => prev.slice(0, index + 1));
    setTransform(IDENTITY_TRANSFORM);
    setSelectedPath(null);
  }, []);

  const handleSnapshot = useCallback(async () => {
    if (!currentNode || regions.length === 0 || containerSize.w <= 0 || containerSize.h <= 0) {
      return;
    }
    try {
      const now = new Date();
      const subtitle = `Charted ${now.toLocaleDateString(undefined, { month: "long", year: "numeric" })}`;
      const { svg, width, height } = buildSnapshotSvg(regions, {
        rootName: currentNode.name || currentNode.path,
        subtitle,
        worldW: containerSize.w,
        worldH: containerSize.h,
      });
      const dataUrl = await rasterizeSvg(svg, width, height, 2);
      const base64 = dataUrl.split(",")[1] ?? "";
      const safeName = (currentNode.name || "territory").replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "") || "territory";
      const fileName = `${safeName}-map-${now.toISOString().slice(0, 10)}.png`;
      const saved = await fsApi.saveSnapshot(base64, fileName);
      console.log("[Cartographer:snapshot] done", { saved: saved?.path ?? null });
    } catch (err) {
      console.log("[Cartographer:snapshot] failed", { error: String(err) });
    }
  }, [currentNode, regions, containerSize]);

  const handleChangeRoot = useCallback(() => {
    console.log("[Cartographer:changeRoot]");
    setMode("landing");
    setDrillPath([]);
    setSelectedPath(null);
    setSearchQuery("");
  }, []);

  // Keyboard shortcuts: Cmd+F search, Cmd+R refresh, Cmd+Up one level, Space reset zoom, Esc clear search.
  useEffect(() => {
    if (mode !== "map") {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      const meta = e.metaKey || e.ctrlKey;
      const target = document.activeElement;
      const isTyping = target instanceof HTMLElement && (target.tagName === "INPUT" || target.tagName === "TEXTAREA");

      if (meta && e.key.toLowerCase() === "f") {
        e.preventDefault();
        if (typeof searchRef.current?.focus === "function") {
          searchRef.current.focus();
        }
      } else if (meta && e.key.toLowerCase() === "r") {
        e.preventDefault();
        handleRefresh();
      } else if (meta && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void handleSnapshot();
      } else if (meta && e.key === "ArrowUp") {
        e.preventDefault();
        handleBack();
      } else if (e.key === " " && !isTyping) {
        e.preventDefault();
        setTransform(IDENTITY_TRANSFORM);
      } else if (e.key === "Escape" && !isTyping) {
        setSearchQuery("");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mode, handleRefresh, handleBack, handleSnapshot]);

  return (
    <div className="h-full flex flex-col">
      {mode === "landing" ? (
        <LandingView suggestedRoots={suggestedRoots} onExplore={handleExplore} onPickPath={handlePickPath} />
      ) : mode === "scanning" ? (
        <ScanningView
          rootPath={rootPath ?? ""}
          discovered={scanProgress?.discovered ?? 0}
          currentPath={scanProgress?.currentPath ?? ""}
        />
      ) : currentNode ? (
        <>
          <MapToolbar
            ref={searchRef}
            drillPath={drillPath}
            onCrumbClick={handleCrumbClick}
            onBack={handleBack}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            matchCount={matchCount}
            sortBy={sortBy}
            onSortChange={setSortBy}
            onRefresh={handleRefresh}
            onChangeRoot={handleChangeRoot}
            onSnapshot={handleSnapshot}
          />
          <div ref={containerRef} className="flex-1 relative min-h-0">
            <MapCanvas
              regions={regions}
              containerSize={containerSize}
              transform={transform}
              onTransformChange={setTransform}
              selectedPath={selectedPath}
              onSelectNode={(node) => setSelectedPath(node ? node.path : null)}
              onDrillInto={handleDrillInto}
              searchQuery={searchQuery}
              onMutated={handleMutated}
              emergenceKey={currentNode.path}
            />
          </div>
        </>
      ) : null}
    </div>
  );
}
