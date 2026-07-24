import { useMemo } from "react";
import { Text } from "@glaze/core/components";
import { cn } from "@glaze/core/utils";
import { OCEAN_BACKGROUND } from "../lib/terrain";

interface ScanningViewProps {
  rootPath: string;
  discovered: number;
  currentPath: string;
}

interface Blob {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  hue: number;
  rotate: number;
}

const BLOB_COUNT = 26;

function seededBlobs(): Blob[] {
  // Deterministic pseudo-random layout so the emergence animation doesn't reflow on re-render.
  let seed = 42;
  const rand = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  return Array.from({ length: BLOB_COUNT }, () => ({
    cx: 8 + rand() * 84,
    cy: 10 + rand() * 80,
    rx: 4 + rand() * 7,
    ry: 3 + rand() * 5,
    hue: 30 + rand() * 40,
    rotate: rand() * 360,
  }));
}

/** The "wow moment": landmasses fade/scale in out of the fog as the scan discovers more items. */
export function ScanningView({ rootPath, discovered, currentPath }: ScanningViewProps) {
  const blobs = useMemo(seededBlobs, []);
  const activeCount = Math.min(blobs.length, Math.floor(discovered / 18) + 1);
  const rootName = rootPath.split("/").filter(Boolean).pop() || rootPath;

  return (
    <div className="h-full w-full relative overflow-hidden" style={{ background: OCEAN_BACKGROUND }}>
      <div className="drag-region fixed top-0 left-0 right-0 h-13" />
      <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice">
        <defs>
          <filter id="scanning-wobble">
            <feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="2" seed="7" result="noise" />
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="2.4" />
          </filter>
        </defs>
        {blobs.map((b, i) => {
          const revealed = i < activeCount;
          return (
            <ellipse
              key={i}
              cx={b.cx}
              cy={b.cy}
              rx={b.rx}
              ry={b.ry}
              transform={`rotate(${b.rotate} ${b.cx} ${b.cy})`}
              fill={`hsl(${b.hue}, 38%, ${revealed ? 34 : 20}%)`}
              filter="url(#scanning-wobble)"
              className={cn("transition-all ease-out", revealed ? "opacity-90" : "opacity-0")}
              style={{
                transitionDuration: "900ms",
                transformOrigin: `${b.cx}px ${b.cy}px`,
                transform: revealed ? undefined : "scale(0.4)",
              }}
            />
          );
        })}
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-8">
        <Text variant="heading1" as="h1" color="primary" className="font-serif" align="center">
          Charting {rootName}…
        </Text>
        <Text variant="large-strong" color="secondary" className="tabular-nums">
          {discovered.toLocaleString()} landmarks discovered
        </Text>
        <Text variant="small" color="tertiary" truncate align="center" className="max-w-xl">
          {currentPath}
        </Text>
      </div>
    </div>
  );
}
