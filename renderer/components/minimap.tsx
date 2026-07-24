import { useCallback, useRef, type PointerEvent } from "react";
import { getTerrain } from "../lib/terrain";
import type { PositionedRegion } from "../lib/regions";

export interface MapTransform {
  scale: number;
  x: number;
  y: number;
}

interface MinimapProps {
  regions: PositionedRegion[];
  worldWidth: number;
  worldHeight: number;
  transform: MapTransform;
  onNavigate: (transform: MapTransform) => void;
}

const MINI_W = 168;
const MINI_H = 112;

/** Always-visible bottom-right overview: full territory + draggable viewport rect; click to jump. */
export function Minimap({ regions, worldWidth, worldHeight, transform, onNavigate }: MinimapProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);

  const scaleX = worldWidth > 0 ? MINI_W / worldWidth : 0;
  const scaleY = worldHeight > 0 ? MINI_H / worldHeight : 0;

  const jumpTo = useCallback(
    (clientX: number, clientY: number) => {
      const el = svgRef.current;
      if (!el || worldWidth <= 0 || worldHeight <= 0) {
        return;
      }
      const bounds = el.getBoundingClientRect();
      const miniX = clientX - bounds.left;
      const miniY = clientY - bounds.top;
      const worldX = miniX / scaleX;
      const worldY = miniY / scaleY;
      const nextX = worldWidth / 2 - worldX * transform.scale;
      const nextY = worldHeight / 2 - worldY * transform.scale;
      console.log("[Cartographer:minimap] jump", { worldX, worldY });
      onNavigate({ scale: transform.scale, x: nextX, y: nextY });
    },
    [onNavigate, scaleX, scaleY, transform.scale, worldHeight, worldWidth],
  );

  const handlePointerDown = (e: PointerEvent<SVGSVGElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    jumpTo(e.clientX, e.clientY);
  };
  const handlePointerMove = (e: PointerEvent<SVGSVGElement>) => {
    if (e.buttons !== 1) {
      return;
    }
    jumpTo(e.clientX, e.clientY);
  };

  const viewW = transform.scale > 0 ? worldWidth / transform.scale : worldWidth;
  const viewH = transform.scale > 0 ? worldHeight / transform.scale : worldHeight;
  const viewX = -transform.x / Math.max(transform.scale, 0.0001);
  const viewY = -transform.y / Math.max(transform.scale, 0.0001);

  return (
    <div className="absolute bottom-4 right-4 z-10 bg-popover rounded-panel border border-separator shadow-lg p-1.5">
      <svg
        ref={svgRef}
        width={MINI_W}
        height={MINI_H}
        viewBox={`0 0 ${MINI_W} ${MINI_H}`}
        className="cursor-pointer rounded-md"
        style={{ background: "#0a0f1a" }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
      >
        {regions
          .filter((r) => r.depth <= 2)
          .map((r) => {
            const terrain = getTerrain(r.node.kind);
            return (
              <rect
                key={r.node.path}
                x={r.rect.x * scaleX}
                y={r.rect.y * scaleY}
                width={Math.max(r.rect.w * scaleX, 0.5)}
                height={Math.max(r.rect.h * scaleY, 0.5)}
                fill={terrain.fill}
                fillOpacity={terrain.opacity}
              />
            );
          })}
        <rect
          x={viewX * scaleX}
          y={viewY * scaleY}
          width={viewW * scaleX}
          height={viewH * scaleY}
          fill="rgba(242,193,78,0.12)"
          stroke="#f2c14e"
          strokeWidth={1.25}
        />
      </svg>
    </div>
  );
}
