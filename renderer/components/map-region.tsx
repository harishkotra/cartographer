import type { DragEvent } from "react";
import { Lock, Waves, ArrowDownToLine, Layers } from "lucide-react";
import type { FsNode } from "../lib/fs-api";
import type { PositionedRegion } from "../lib/regions";
import { getTerrain, elevatedStroke } from "../lib/terrain";
import { RegionContextMenu } from "./region-context-menu";

interface MapRegionProps {
  region: PositionedRegion;
  isSelected: boolean;
  isHovered: boolean;
  isDropTarget: boolean;
  searchActive: boolean;
  searchMatches: boolean;
  scale: number;
  onPointerEnterRegion: (node: FsNode) => void;
  onPointerLeaveRegion: () => void;
  onRequestRename: (node: FsNode) => void;
  onRequestTrash: (node: FsNode) => void;
  onExternalDragEnter: (node: FsNode) => void;
  onExternalDragLeave: (node: FsNode) => void;
  onExternalDrop: (node: FsNode, sourcePath: string) => void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function MapRegion({
  region,
  isSelected,
  isHovered,
  isDropTarget,
  searchActive,
  searchMatches,
  scale,
  onPointerEnterRegion,
  onPointerLeaveRegion,
  onRequestRename,
  onRequestTrash,
  onExternalDragEnter,
  onExternalDragLeave,
  onExternalDrop,
}: MapRegionProps) {
  const { node, rect, isDeepTerritory, depth } = region;
  const terrain = getTerrain(node.kind);
  const strokeColor = elevatedStroke(node.kind, depth);
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  const area = rect.w * rect.h;

  // On-screen dimensions drive label visibility so tiny terrain never spills
  // filenames over its neighbors — small regions reveal their name on hover only.
  const wPx = rect.w * scale;
  const hPx = rect.h * scale;
  const labelFits = wPx > 52 && hPx > 22;
  const showLabel = (labelFits || isHovered) && wPx > 26 && hPx > 12;
  // Status icons (lock/error/dive-deeper) need real room too — otherwise clusters of tiny
  // "more inside" cells paint a soup of overlapping glyphs instead of readable terrain.
  const showIcon = (wPx > 30 && hPx > 30) || isHovered;
  const fontSize = clamp(Math.sqrt(area) * 0.15, 8, 20) / Math.max(scale, 0.001);

  const rawLabel = node.error ? "Lost at sea" : node.empty ? "Empty" : isDeepTerritory ? "Dive Deeper" : node.name;
  const hasIconTreatment = node.locked || node.error || isDeepTerritory || node.isCluster;
  // Truncate to what the region can actually hold at the current zoom.
  const fontScreenPx = fontSize * scale;
  const maxChars = Math.max(3, Math.floor(wPx / (fontScreenPx * 0.58)));
  const displayLabel = rawLabel.length > maxChars ? `${rawLabel.slice(0, Math.max(1, maxChars - 1))}…` : rawLabel;

  const dimmed = searchActive && !searchMatches;
  const hoverScale = isHovered && !isDeepTerritory ? 1.03 : 1;
  const transform = `translate(${cx} ${cy}) scale(${hoverScale}) translate(${-cx} ${-cy})`;

  const isValidDropTarget = node.isDirectory && !node.locked && !node.isCluster;

  const handleDragOver = (e: DragEvent<SVGGElement>) => {
    if (!isValidDropTarget || !e.dataTransfer.types.includes("Files")) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
  };
  const handleDragEnter = (e: DragEvent<SVGGElement>) => {
    if (!isValidDropTarget || !e.dataTransfer.types.includes("Files")) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    onExternalDragEnter(node);
  };
  const handleDragLeave = (e: DragEvent<SVGGElement>) => {
    e.stopPropagation();
    onExternalDragLeave(node);
  };
  const handleDrop = (e: DragEvent<SVGGElement>) => {
    if (!isValidDropTarget) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    const file = e.dataTransfer.files[0];
    const sourcePath = file ? window.glazeAPI.webUtils.getPathForFile(file) : "";
    if (sourcePath) {
      onExternalDrop(node, sourcePath);
    }
  };

  const body = (
    <g
      transform={transform}
      className="transition-transform duration-150 ease-out"
      style={{
        opacity: dimmed ? 0.2 : 1,
        filter: isHovered && !isDeepTerritory ? "drop-shadow(0 5px 12px rgba(0,0,0,0.5)) brightness(1.08)" : undefined,
        transition: "opacity 200ms ease-out, filter 150ms ease-out",
      }}
      onPointerEnter={() => onPointerEnterRegion(node)}
      onPointerLeave={onPointerLeaveRegion}
      onDragOver={handleDragOver}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <rect
        x={rect.x}
        y={rect.y}
        width={rect.w}
        height={rect.h}
        rx={Math.min(rect.w, rect.h) * 0.04}
        fill={`url(#terrain-grad-${node.kind})`}
        fillOpacity={node.isCluster ? terrain.opacity * 0.8 : terrain.opacity}
        stroke={strokeColor}
        strokeWidth={Math.max((depth <= 1 ? 0.9 : 0.6) / scale, 0.15)}
        strokeDasharray={node.isCluster ? `${3 / scale} ${2 / scale}` : undefined}
        filter="url(#cartographer-wobble)"
      />
      {node.locked ? (
        <rect
          x={rect.x}
          y={rect.y}
          width={rect.w}
          height={rect.h}
          fill="#0a0f1a"
          fillOpacity={0.55}
        />
      ) : null}
      {isDropTarget ? (
        <rect
          x={rect.x}
          y={rect.y}
          width={rect.w}
          height={rect.h}
          rx={Math.min(rect.w, rect.h) * 0.04}
          fill="none"
          stroke="#f2c14e"
          strokeWidth={Math.max(2 / scale, 0.4)}
          className="animate-pulse"
        />
      ) : null}
      {isSelected ? (
        <rect
          x={rect.x - 1 / scale}
          y={rect.y - 1 / scale}
          width={rect.w + 2 / scale}
          height={rect.h + 2 / scale}
          rx={Math.min(rect.w, rect.h) * 0.04}
          fill="none"
          stroke="#f2c14e"
          strokeWidth={Math.max(1.5 / scale, 0.3)}
          style={{ filter: "drop-shadow(0 0 4px rgba(242,193,78,0.8))" }}
        />
      ) : null}

      {showIcon && node.locked ? (
        <g transform={`translate(${cx - 8} ${cy - 8})`}>
          <Lock width={16} height={16} color="#d8dde5" />
        </g>
      ) : showIcon && node.error ? (
        <g transform={`translate(${cx - 8} ${cy - 10})`}>
          <Waves width={16} height={16} color="#d8dde5" />
        </g>
      ) : showIcon && isDeepTerritory ? (
        <g transform={`translate(${cx - 8} ${cy - 10})`}>
          <ArrowDownToLine width={16} height={16} color="#f2ead6" />
        </g>
      ) : showIcon && node.isCluster ? (
        <g transform={`translate(${cx - 8} ${cy - 10})`}>
          <Layers width={16} height={16} color="#f2ead6" />
        </g>
      ) : null}

      {showLabel ? (
        <text
          x={cx}
          y={showIcon && hasIconTreatment ? cy + fontSize * 0.9 : cy + fontSize * 0.35}
          textAnchor="middle"
          fontFamily="var(--font-serif, Georgia, serif)"
          fontSize={fontSize}
          fill="#f2ead6"
          style={{ textShadow: "0 1px 3px rgba(0,0,0,0.7)", pointerEvents: "none" }}
        >
          {displayLabel}
        </text>
      ) : null}
    </g>
  );

  if (node.locked || node.error || node.isCluster) {
    return body;
  }

  return (
    <RegionContextMenu node={node} onRequestRename={onRequestRename} onRequestTrash={onRequestTrash}>
      {body}
    </RegionContextMenu>
  );
}
