import { CollapsibleChevron, CollapsibleContent, CollapsibleRoot, CollapsibleTrigger, Text } from "@glaze/core/components";
import { Map } from "lucide-react";
import { TERRAIN_LEGEND } from "../lib/terrain";

/** Bottom-left collapsible terrain key. Collapsed by default. */
export function MapLegend() {
  return (
    <div className="absolute bottom-4 left-4 z-10 bg-popover rounded-panel border border-separator shadow-lg overflow-hidden max-w-56">
      <CollapsibleRoot defaultOpen={false}>
        <CollapsibleTrigger className="flex items-center gap-2 px-3 py-2 w-full">
          <Map className="size-4 text-tertiary" />
          <Text variant="small-strong" color="secondary">
            Terrain Key
          </Text>
          <CollapsibleChevron className="ml-auto size-3.5 text-tertiary" />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="flex flex-col gap-1.5 px-3 pb-3">
            {TERRAIN_LEGEND.map(({ kind, style }) => (
              <div key={kind} className="flex items-center gap-2">
                <span className="size-3 rounded-md shrink-0" style={{ background: style.fill, opacity: style.opacity }} />
                <Text variant="small" color="secondary">
                  {style.label}
                </Text>
              </div>
            ))}
          </div>
        </CollapsibleContent>
      </CollapsibleRoot>
    </div>
  );
}
