import { useCallback, useEffect, useRef, useState, type PointerEvent, type WheelEvent } from "react";
import { AlertDialog, Dialog, Field, Input, Text } from "@glaze/core/components";
import * as fsApi from "../lib/fs-api";
import type { FsNode } from "../lib/fs-api";
import { formatBytes, formatCounts, formatDate } from "../lib/format";
import type { PositionedRegion } from "../lib/regions";
import { OCEAN_BACKGROUND, TERRAIN_LEGEND } from "../lib/terrain";
import { CompassRose } from "./compass-rose";
import { MapLegend } from "./map-legend";
import { MapRegion } from "./map-region";
import { Minimap, type MapTransform } from "./minimap";

interface MapCanvasProps {
  regions: PositionedRegion[];
  containerSize: { w: number; h: number };
  transform: MapTransform;
  onTransformChange: (transform: MapTransform) => void;
  selectedPath: string | null;
  onSelectNode: (node: FsNode | null) => void;
  onDrillInto: (node: FsNode) => void;
  searchQuery: string;
  onMutated: () => void;
  /** Changes whenever the drill root changes, retriggering the fog-of-war emergence. */
  emergenceKey: string;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function animateTransform(
  from: MapTransform,
  to: MapTransform,
  durationMs: number,
  onUpdate: (t: MapTransform) => void,
  onDone: () => void,
) {
  const start = performance.now();
  function step(now: number) {
    const t = clamp((now - start) / durationMs, 0, 1);
    const eased = 1 - Math.pow(1 - t, 3);
    onUpdate({
      scale: from.scale + (to.scale - from.scale) * eased,
      x: from.x + (to.x - from.x) * eased,
      y: from.y + (to.y - from.y) * eased,
    });
    if (t < 1) {
      requestAnimationFrame(step);
    } else {
      onDone();
    }
  }
  requestAnimationFrame(step);
}

interface PendingMove {
  sourcePath: string;
  sourceName: string;
  destinationDir: string;
  destinationName: string;
}

export function MapCanvas({
  regions,
  containerSize,
  transform,
  onTransformChange,
  selectedPath,
  onSelectNode,
  onDrillInto,
  searchQuery,
  onMutated,
  emergenceKey,
}: MapCanvasProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [hoveredPath, setHoveredPath] = useState<string | null>(null);
  const [dragOverPath, setDragOverPath] = useState<string | null>(null);
  const [pointerPos, setPointerPos] = useState<{ x: number; y: number } | null>(null);
  const [emerged, setEmerged] = useState(false);

  // Fog-of-war: whenever we enter a new territory, veil the map in mist and let it dissolve
  // outward from the centre as the new sub-territories settle in.
  useEffect(() => {
    setEmerged(false);
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setEmerged(true));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [emergenceKey]);

  const [renameTarget, setRenameTarget] = useState<FsNode | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [trashTarget, setTrashTarget] = useState<FsNode | null>(null);
  const [pendingMove, setPendingMove] = useState<PendingMove | null>(null);

  const panState = useRef<{
    startX: number;
    startY: number;
    startTransformX: number;
    startTransformY: number;
    panning: boolean;
  } | null>(null);

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const searchActive = trimmedQuery.length > 0;
  const hoveredRegion = hoveredPath ? regions.find((r) => r.node.path === hoveredPath) ?? null : null;

  const handleWheel = useCallback(
    (e: WheelEvent<HTMLDivElement>) => {
      e.preventDefault();
      const bounds = wrapperRef.current?.getBoundingClientRect();
      if (!bounds) {
        return;
      }
      const cx = e.clientX - bounds.left;
      const cy = e.clientY - bounds.top;
      const factor = Math.exp(-e.deltaY * 0.0016);
      const nextScale = clamp(transform.scale * factor, 0.4, 24);
      const worldX = (cx - transform.x) / transform.scale;
      const worldY = (cy - transform.y) / transform.scale;
      onTransformChange({
        scale: nextScale,
        x: cx - worldX * nextScale,
        y: cy - worldY * nextScale,
      });
    },
    [onTransformChange, transform],
  );

  const resolveClick = useCallback(() => {
    if (!hoveredPath) {
      onSelectNode(null);
      return;
    }
    const region = regions.find((r) => r.node.path === hoveredPath);
    console.log("[Cartographer:select]", { path: hoveredPath });
    onSelectNode(region ? region.node : null);
  }, [hoveredPath, onSelectNode, regions]);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) {
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    panState.current = {
      startX: e.clientX,
      startY: e.clientY,
      startTransformX: transform.x,
      startTransformY: transform.y,
      panning: false,
    };
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const bounds = wrapperRef.current?.getBoundingClientRect();
    if (bounds) {
      setPointerPos({ x: e.clientX - bounds.left, y: e.clientY - bounds.top });
    }
    const state = panState.current;
    if (!state) {
      return;
    }
    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;
    if (!state.panning && Math.hypot(dx, dy) > 4) {
      state.panning = true;
    }
    if (state.panning) {
      onTransformChange({ scale: transform.scale, x: state.startTransformX + dx, y: state.startTransformY + dy });
    }
  };

  const handlePointerUp = () => {
    const wasPanning = panState.current?.panning ?? false;
    panState.current = null;
    if (!wasPanning) {
      resolveClick();
    }
  };

  const handleDoubleClick = () => {
    if (!hoveredPath) {
      return;
    }
    const region = regions.find((r) => r.node.path === hoveredPath);
    if (!region || !region.node.isDirectory || region.node.locked || region.node.error) {
      return;
    }
    console.log("[Cartographer:drill] double-click", { path: region.node.path, deep: region.isDeepTerritory });
    const rect = region.rect;
    const targetScale = clamp(Math.min(containerSize.w / rect.w, containerSize.h / rect.h) * 0.96, 0.4, 24);
    const targetX = -rect.x * targetScale + (containerSize.w - rect.w * targetScale) / 2;
    const targetY = -rect.y * targetScale + (containerSize.h - rect.h * targetScale) / 2;
    animateTransform(transform, { scale: targetScale, x: targetX, y: targetY }, 260, onTransformChange, () => {
      onDrillInto(region.node);
    });
  };

  const handleExternalDrop = useCallback(
    (target: FsNode, sourcePath: string) => {
      setDragOverPath(null);
      if (sourcePath === target.path) {
        return;
      }
      console.log("[Cartographer:drop] file drop on region", { sourcePath, target: target.path });
      setPendingMove({
        sourcePath,
        sourceName: sourcePath.split("/").filter(Boolean).pop() || sourcePath,
        destinationDir: target.path,
        destinationName: target.name,
      });
    },
    [],
  );

  const handleConfirmRename = async () => {
    if (!renameTarget) {
      return;
    }
    const trimmed = renameValue.trim();
    if (!trimmed || trimmed === renameTarget.name) {
      setRenameTarget(null);
      return;
    }
    await fsApi.renamePath(renameTarget.path, trimmed);
    setRenameTarget(null);
    onMutated();
  };

  const handleConfirmTrash = async () => {
    if (!trashTarget) {
      return;
    }
    await fsApi.trashPath(trashTarget.path);
    setTrashTarget(null);
    onMutated();
  };

  const handleConfirmMove = async () => {
    if (!pendingMove) {
      return;
    }
    await fsApi.movePath(pendingMove.sourcePath, pendingMove.destinationDir);
    setPendingMove(null);
    onMutated();
  };

  return (
    <div className="h-full w-full relative overflow-hidden" style={{ background: OCEAN_BACKGROUND }}>
      <div
        ref={wrapperRef}
        className="absolute inset-0 cursor-grab active:cursor-grabbing"
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => setPointerPos(null)}
        onDoubleClick={handleDoubleClick}
      >
        {containerSize.w > 0 ? (
          <svg width="100%" height="100%" viewBox={`0 0 ${containerSize.w} ${containerSize.h}`}>
            <defs>
              {/* Large, low-frequency warp → undulating coastline rather than fine grid jitter. */}
              <filter id="cartographer-wobble" x="-20%" y="-20%" width="140%" height="140%">
                <feTurbulence type="fractalNoise" baseFrequency="0.018 0.026" numOctaves="2" seed="8" result="noise" />
                <feDisplacementMap in="SourceGraphic" in2="noise" scale="3.2" xChannelSelector="R" yChannelSelector="G" />
              </filter>
              {/* Per-terrain radial shading: richer interior, lighter coast. */}
              {TERRAIN_LEGEND.map(({ kind, style }) => (
                <radialGradient key={kind} id={`terrain-grad-${kind}`} cx="50%" cy="45%" r="75%">
                  <stop offset="0%" stopColor={style.deep} />
                  <stop offset="55%" stopColor={style.fill} />
                  <stop offset="100%" stopColor={style.coast} />
                </radialGradient>
              ))}
            </defs>
            <g transform={`translate(${transform.x} ${transform.y}) scale(${transform.scale})`}>
              <g style={{ opacity: emerged ? 1 : 0, transition: "opacity 600ms ease-out" }}>
                {regions.map((region) => (
                  <MapRegion
                    key={region.node.path}
                    region={region}
                    isSelected={selectedPath === region.node.path}
                    isHovered={hoveredPath === region.node.path}
                    isDropTarget={dragOverPath === region.node.path}
                    searchActive={searchActive}
                    searchMatches={region.node.name.toLowerCase().includes(trimmedQuery)}
                    scale={transform.scale}
                    onPointerEnterRegion={(n) => setHoveredPath(n.path)}
                    onPointerLeaveRegion={() => setHoveredPath((p) => (p === region.node.path ? null : p))}
                    onRequestRename={(n) => {
                      setRenameTarget(n);
                      setRenameValue(n.name);
                    }}
                    onRequestTrash={setTrashTarget}
                    onExternalDragEnter={(n) => setDragOverPath(n.path)}
                    onExternalDragLeave={(n) => setDragOverPath((p) => (p === n.path ? null : p))}
                    onExternalDrop={handleExternalDrop}
                  />
                ))}
              </g>
            </g>
          </svg>
        ) : null}
      </div>

      {/* Fog of war — mist veiling the freshly-entered territory, dissolving outward from centre. */}
      <div
        className="pointer-events-none absolute inset-0 z-10"
        style={{
          background:
            "radial-gradient(circle at 50% 50%, rgba(216,224,236,0) 0%, rgba(210,219,233,0) 28%, rgba(202,213,229,0.82) 62%, rgba(196,208,225,0.95) 100%)",
          opacity: emerged ? 0 : 1,
          transform: emerged ? "scale(1.5)" : "scale(0.7)",
          transformOrigin: "center",
          transition: "opacity 780ms ease-out, transform 820ms cubic-bezier(0.16,1,0.3,1)",
        }}
      />

      {/* "You Are Here" pin dropped on the hovered territory. */}
      {hoveredRegion ? (
        <div
          className="pointer-events-none absolute z-20"
          style={{
            left: transform.x + (hoveredRegion.rect.x + hoveredRegion.rect.w / 2) * transform.scale,
            top: transform.y + (hoveredRegion.rect.y + hoveredRegion.rect.h / 2) * transform.scale,
            transform: "translate(-50%, -100%)",
          }}
        >
          <div className="cartographer-bob">
            <svg width="28" height="38" viewBox="0 0 28 38" style={{ filter: "drop-shadow(0 3px 3px rgba(0,0,0,0.45))" }}>
              <path
                d="M14 37 C6 25 1.5 19.5 1.5 12.5 A12.5 12.5 0 1 1 26.5 12.5 C26.5 19.5 22 25 14 37 Z"
                fill="#c0392b"
                stroke="#f2ead6"
                strokeWidth="2"
              />
              <circle cx="14" cy="12.5" r="4.5" fill="#f2ead6" />
            </svg>
          </div>
        </div>
      ) : null}

      {hoveredRegion && pointerPos ? (
        <div
          className="pointer-events-none absolute z-20 bg-popover border border-separator rounded-panel shadow-lg px-3 py-2 max-w-72"
          style={{
            left: clamp(pointerPos.x + 16, 0, Math.max(containerSize.w - 260, 0)),
            top: clamp(pointerPos.y + 16, 0, Math.max(containerSize.h - 100, 0)),
          }}
        >
          <Text variant="small-strong" color="primary" truncate>
            {hoveredRegion.node.isCluster ? hoveredRegion.node.name : hoveredRegion.node.path}
          </Text>
          <Text variant="small" color="secondary">
            {formatBytes(hoveredRegion.node.size)}
            {hoveredRegion.node.isDirectory || hoveredRegion.node.isCluster
              ? ` · ${formatCounts(hoveredRegion.node.fileCount, hoveredRegion.node.folderCount)}`
              : ""}
          </Text>
          <Text variant="small" color="tertiary">
            {hoveredRegion.node.isCluster ? "Smallest items in this territory, combined" : `Modified ${formatDate(hoveredRegion.node.mtimeMs)}`}
          </Text>
        </div>
      ) : null}

      <CompassRose className="absolute top-5 right-5 z-10 w-40 h-40 pointer-events-none text-[#f2ead6] opacity-[0.16]" />

      <Minimap
        regions={regions}
        worldWidth={containerSize.w}
        worldHeight={containerSize.h}
        transform={transform}
        onNavigate={onTransformChange}
      />
      <MapLegend />

      <Dialog
        open={renameTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRenameTarget(null);
        }}
        title="Rename"
        description={renameTarget ? `Choose a new name for "${renameTarget.name}".` : undefined}
        confirmLabel="Rename"
        onConfirm={handleConfirmRename}
      >
        <Field label="New name" orientation="vertical" className="p-0">
          <Input value={renameValue} onChange={(e) => setRenameValue(e.target.value)} autoFocus />
        </Field>
      </Dialog>

      <AlertDialog
        open={trashTarget !== null}
        onOpenChange={(open) => {
          if (!open) setTrashTarget(null);
        }}
        title={trashTarget ? `Move "${trashTarget.name}" to Trash?` : ""}
        description="You can restore this item from the Trash."
        confirmLabel="Move to Trash"
        confirmVariant="destructive"
        onConfirm={handleConfirmTrash}
      />

      <AlertDialog
        open={pendingMove !== null}
        onOpenChange={(open) => {
          if (!open) setPendingMove(null);
        }}
        title={pendingMove ? `Move "${pendingMove.sourceName}" into "${pendingMove.destinationName}"?` : ""}
        description="The item will be moved into this folder."
        confirmLabel="Move"
        onConfirm={handleConfirmMove}
      />
    </div>
  );
}
