import type { ReactNode } from "react";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@glaze/core/components";
import * as fsApi from "../lib/fs-api";
import type { FsNode } from "../lib/fs-api";

interface RegionContextMenuProps {
  node: FsNode;
  children: ReactNode;
  onRequestRename: (node: FsNode) => void;
  onRequestTrash: (node: FsNode) => void;
}

/** Right-click menu for a single map region: reveal, copy path, get info, rename, trash. */
export function RegionContextMenu({ node, children, onRequestRename, onRequestTrash }: RegionContextMenuProps) {
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem
          onSelect={() => {
            console.log("[Cartographer:action] revealInFinder", { path: node.path });
            void fsApi.revealInFinder(node.path);
          }}
        >
          Open in Finder
        </ContextMenuItem>
        <ContextMenuItem
          onSelect={() => {
            console.log("[Cartographer:action] copyPath", { path: node.path });
            void fsApi.copyPath(node.path);
          }}
        >
          Copy Path
        </ContextMenuItem>
        <ContextMenuItem
          onSelect={() => {
            console.log("[Cartographer:action] showFinderInfo", { path: node.path });
            void fsApi.showFinderInfo(node.path);
          }}
        >
          Get Info
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem onSelect={() => onRequestRename(node)}>Rename…</ContextMenuItem>
        <ContextMenuItem color="red" onSelect={() => onRequestTrash(node)}>
          Move to Trash…
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
