// Terrain palette: maps each FsNode.kind to the map's visual language.

import type { FileKind } from "./fs-api";

export interface TerrainStyle {
  label: string;
  fill: string;
  stroke: string;
  /** Id suffix for the SVG texture pattern/filter used to render this terrain. */
  textureId: string;
  /** Fill opacity — system/fog terrain renders semi-transparent. */
  opacity: number;
}

/** Deep ocean background behind all landmasses. */
export const OCEAN_BACKGROUND = "#0a0f1a";

const TERRAIN: Record<FileKind, TerrainStyle> = {
  folder: { label: "Folder", fill: "#9c7a51", stroke: "#5f4630", textureId: "folder", opacity: 1 },
  code: { label: "Code", fill: "#57768a", stroke: "#33474f", textureId: "code", opacity: 1 },
  media: { label: "Media", fill: "#437a4f", stroke: "#294a34", textureId: "media", opacity: 1 },
  document: { label: "Document", fill: "#c4933f", stroke: "#7d5b28", textureId: "document", opacity: 1 },
  archive: { label: "Archive", fill: "#93482f", stroke: "#5c2e21", textureId: "archive", opacity: 1 },
  audio: { label: "Audio", fill: "#7a5893", stroke: "#4a355c", textureId: "audio", opacity: 1 },
  system: { label: "System", fill: "#8b929b", stroke: "#565c64", textureId: "system", opacity: 0.45 },
  other: { label: "Other", fill: "#454a56", stroke: "#25282f", textureId: "other", opacity: 1 },
};

export function getTerrain(kind: FileKind): TerrainStyle {
  return TERRAIN[kind];
}

export const TERRAIN_LEGEND: { kind: FileKind; style: TerrainStyle }[] = (
  Object.keys(TERRAIN) as FileKind[]
).map((kind) => ({ kind, style: TERRAIN[kind] }));
