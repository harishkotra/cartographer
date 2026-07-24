import { forwardRef } from "react";
import {
  Button,
  SegmentedControl,
  SegmentedControlItem,
  Text,
  Toolbar,
  ToolbarActions,
  ToolbarBackButton,
  ToolbarContent,
  ToolbarSearchButton,
  type ToolbarSearchButtonRef,
} from "@glaze/core/components";
import { Camera, ChevronRight, FolderOpen, RefreshCw } from "lucide-react";
import type { FsNode } from "../lib/fs-api";
import type { SortBy } from "../lib/regions";

interface MapToolbarProps {
  drillPath: FsNode[];
  onCrumbClick: (index: number) => void;
  onBack: () => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  matchCount: number | null;
  sortBy: SortBy;
  onSortChange: (sort: SortBy) => void;
  onRefresh: () => void;
  onChangeRoot: () => void;
  onSnapshot: () => void;
}

export const MapToolbar = forwardRef<ToolbarSearchButtonRef, MapToolbarProps>(function MapToolbar(
  { drillPath, onCrumbClick, onBack, searchQuery, onSearchChange, matchCount, sortBy, onSortChange, onRefresh, onChangeRoot, onSnapshot },
  searchRef,
) {
  return (
    <Toolbar>
      <ToolbarContent>
        {drillPath.length > 1 ? <ToolbarBackButton onClick={onBack} /> : null}
        <div className="flex items-center gap-1 min-w-0 overflow-hidden">
          {drillPath.map((node, i) => {
            const isLast = i === drillPath.length - 1;
            return (
              <div key={node.path} className="flex items-center gap-1 min-w-0 shrink-0">
                {i > 0 ? <ChevronRight className="size-3.5 text-tertiary shrink-0" /> : null}
                <Button
                  variant="transparent"
                  size="small"
                  disabled={isLast}
                  onClick={() => onCrumbClick(i)}
                  className="px-1.5 min-w-0 max-w-40"
                >
                  <Text variant={isLast ? "strong" : "regular"} color={isLast ? "primary" : "secondary"} truncate>
                    {node.name || node.path}
                  </Text>
                </Button>
              </div>
            );
          })}
        </div>
      </ToolbarContent>
      <ToolbarActions>
        {matchCount !== null ? (
          <Text variant="small" color="tertiary" className="tabular-nums px-1 shrink-0">
            {matchCount} {matchCount === 1 ? "match" : "matches"}
          </Text>
        ) : null}
        <ToolbarSearchButton ref={searchRef} value={searchQuery} onChange={onSearchChange} size="large" />
        <SegmentedControl value={sortBy} onValueChange={(v) => onSortChange(v as SortBy)} size="small" aria-label="Sort by">
          <SegmentedControlItem value="size">Size</SegmentedControlItem>
          <SegmentedControlItem value="date">Date</SegmentedControlItem>
          <SegmentedControlItem value="name">Name</SegmentedControlItem>
        </SegmentedControl>
        <Button variant="glass" size="large" iconOnly onClick={onSnapshot} aria-label="Export map snapshot">
          <Camera className="size-4.5" />
        </Button>
        <Button variant="glass" size="large" iconOnly onClick={onRefresh} aria-label="Refresh">
          <RefreshCw className="size-4.5" />
        </Button>
        <Button variant="glass" size="large" iconOnly onClick={onChangeRoot} aria-label="Change root folder">
          <FolderOpen className="size-4.5" />
        </Button>
      </ToolbarActions>
    </Toolbar>
  );
});
