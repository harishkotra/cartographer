import { useState } from "react";
import { CollapsibleChevron, CollapsibleContent, CollapsibleRoot, CollapsibleTrigger } from "@glaze/core/components";
import { Scroll } from "lucide-react";
import { PARCHMENT, TERRAIN_LEGEND } from "../lib/terrain";

/** Bottom-left terrain key styled as a parchment scroll that unfurls when opened. Collapsed by default. */
export function MapLegend() {
  const [open, setOpen] = useState(false);

  return (
    <div
      className="absolute bottom-4 left-4 z-10 overflow-hidden rounded-panel shadow-lg max-w-60"
      style={{
        background: `linear-gradient(158deg, ${PARCHMENT.light}, ${PARCHMENT.mid} 58%, ${PARCHMENT.dark})`,
        border: `1px solid ${PARCHMENT.edge}`,
      }}
    >
      <CollapsibleRoot open={open} onOpenChange={setOpen}>
        <CollapsibleTrigger className="flex items-center gap-2 px-3 py-2 w-full">
          <Scroll className="size-4" style={{ color: PARCHMENT.ink }} />
          <span className="font-serif text-[13px] font-semibold tracking-wide" style={{ color: PARCHMENT.ink }}>
            Terrain Key
          </span>
          <CollapsibleChevron className="ml-auto size-3.5" style={{ color: PARCHMENT.edge }} />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div
            key={open ? "open" : "closed"}
            className="cartographer-unfurl px-3 pb-3 pt-2"
            style={{ borderTop: `1px dashed ${PARCHMENT.edge}` }}
          >
            <div className="flex flex-col gap-1.5">
              {TERRAIN_LEGEND.map(({ kind, style }) => (
                <div key={kind} className="flex items-center gap-2.5">
                  <span
                    className="h-4 w-6 shrink-0 rounded-[3px]"
                    style={{
                      background: `radial-gradient(circle at 50% 40%, ${style.deep}, ${style.coast})`,
                      opacity: style.opacity,
                      border: `1px solid ${style.stroke}`,
                      boxShadow: "0 1px 2px rgba(0,0,0,0.28)",
                    }}
                  />
                  <span className="font-serif text-[12.5px]" style={{ color: PARCHMENT.ink }}>
                    {style.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </CollapsibleContent>
      </CollapsibleRoot>
    </div>
  );
}
