import { useState, type DragEvent } from "react";
import { Button, Text } from "@glaze/core/components";
import { Compass } from "lucide-react";
import { cn } from "@glaze/core/utils";
import type { SuggestedRoots } from "../lib/fs-api";

interface LandingViewProps {
  suggestedRoots: SuggestedRoots | null;
  onExplore: () => void;
  onPickPath: (path: string) => void;
}

export function LandingView({ suggestedRoots, onExplore, onPickPath }: LandingViewProps) {
  const [isDragOver, setIsDragOver] = useState(false);

  const handleDragOver = (e: DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };
  const handleDragLeave = () => setIsDragOver(false);
  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files[0];
    if (!file) {
      return;
    }
    const path = window.glazeAPI.webUtils.getPathForFile(file);
    if (path) {
      console.log("[Cartographer:drop] landing folder drop", { path });
      onPickPath(path);
    }
  };

  const chips = suggestedRoots
    ? [
        { label: "Home", path: suggestedRoots.home },
        { label: "Documents", path: suggestedRoots.documents },
        { label: "Downloads", path: suggestedRoots.downloads },
        { label: "Desktop", path: suggestedRoots.desktop },
      ]
    : [];

  return (
    <div
      className="h-full w-full flex flex-col items-center justify-center gap-6 relative"
      style={{ background: "radial-gradient(circle at 50% 42%, #1a2436 0%, #0a0f1a 72%)" }}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <div className="drag-region fixed top-0 left-0 right-0 h-13" />

      <Text variant="heading1" as="h1" color="primary" className="font-serif" align="center">
        Choose your territory
      </Text>

      <Button
        variant="glass"
        size="large"
        onClick={onExplore}
        className={cn(
          "size-40 rounded-full flex-col gap-2 border-2 border-dashed transition-transform",
          isDragOver ? "border-accent scale-105 bg-accent/10" : "border-separator",
        )}
      >
        <Compass className="size-10 text-accent" />
        <Text variant="strong" color="secondary">
          Explore
        </Text>
      </Button>

      <Text variant="small" color="tertiary" align="center">
        Recommended: your Home folder, Documents, or a project directory
      </Text>

      {chips.length > 0 ? (
        <div className="flex gap-2">
          {chips.map((chip) => (
            <Button key={chip.path} variant="transparent" size="small" onClick={() => onPickPath(chip.path)}>
              {chip.label}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
