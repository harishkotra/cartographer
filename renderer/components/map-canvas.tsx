import { useCallback, useRef, useState, type PointerEvent, type WheelEvent } from "react";
import { AlertDialog, Dialog, Field, Input, Text } from "@glaze/core/components";
import { Compass } from "lucide-react";
import * as fsApi from "../lib/fs-api";
import type { FsNode } from "../lib/fs-api";
import { formatBytes, formatCounts, formatDate } from "../lib/format";
import type { PositionedRegion } from "../lib/regions";
import { OCEAN_BACKGROUND } from "../lib/terrain";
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
}: MapCanvasProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [hoveredPath, setHoveredPath] = useState<string | null>(null);
  const [dragOverPath, setDragOverPath] = useState<string | null>(null);
  const [pointerPos, setPointerPos] = useState<{ x: number; y: number } | null>(null);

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
              <filter id="cartographer-wobble" x="-30%" y="-30%" width="160%" height="160%">
                <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="5" result="noise" />
                <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.6" />
              </filter>
            </defs>
            <g transform={`translate(${transform.x} ${transform.y}) scale(${transform.scale})`}>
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
          </svg>
        ) : null}
      </div>

      {hoveredRegion && pointerPos ? (
        <div
          className="pointer-events-none absolute z-20 bg-popover border border-separator rounded-panel shadow-lg px-3 py-2 max-w-72"
          style={{
            left: clamp(pointerPos.x + 16, 0, Math.max(containerSize.w - 260, 0)),
            top: clamp(pointerPos.y + 16, 0, Math.max(containerSize.h - 100, 0)),
          }}
        >
          <Text variant="small-strong" color="primary" truncate>
            {hoveredRegion.node.path}
          </Text>
          <Text variant="small" color="secondary">
            {formatBytes(hoveredRegion.node.size)}
            {hoveredRegion.node.isDirectory ? ` · ${formatCounts(hoveredRegion.node.fileCount, hoveredRegion.node.folderCount)}` : ""}
          </Text>
          <Text variant="small" color="tertiary">
            Modified {formatDate(hoveredRegion.node.mtimeMs)}
          </Text>
        </div>
      ) : null}

      <Compass className="absolute top-16 right-4 size-9 text-tertiary opacity-30 pointer-events-none" />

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
