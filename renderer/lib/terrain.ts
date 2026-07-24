// Terrain palette + color helpers: maps each FsNode.kind to the map's visual language.

import type { FileKind } from "./fs-api";

export interface TerrainStyle {
  label: string;
  fill: string;
  stroke: string;
  /** Id suffix for the SVG texture pattern/filter used to render this terrain. */
  textureId: string;
  /** Fill opacity — system/fog terrain renders semi-transparent. */
  opacity: number;
  /** Lighter "coastline" tone — outer stop of the terrain's radial gradient. */
  coast: string;
  /** Richer "interior" tone — inner stop of the terrain's radial gradient. */
  deep: string;
}

/** Deep ocean background behind all landmasses. */
export const OCEAN_BACKGROUND = "#0a0f1a";

/** Warm parchment tones for map chrome (legend + snapshot frame). */
export const PARCHMENT = {
  light: "#efe2c4",
  mid: "#e3d2a8",
  dark: "#cdb885",
  ink: "#4a3a24",
  edge: "#8a6d42",
};

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function rgbToHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((v) => clampByte(v).toString(16).padStart(2, "0")).join("")}`;
}

/** Blend a hex color toward white by `amt` (0..1). */
export function lighten(hex: string, amt: number): string {
  const [r, g, b] = hexToRgb(hex);
  return rgbToHex(r + (255 - r) * amt, g + (255 - g) * amt, b + (255 - b) * amt);
}

/** Blend a hex color toward black by `amt` (0..1). */
export function darken(hex: string, amt: number): string {
  const [r, g, b] = hexToRgb(hex);
  return rgbToHex(r * (1 - amt), g * (1 - amt), b * (1 - amt));
}

interface BaseTerrain {
  label: string;
  fill: string;
  stroke: string;
  textureId: string;
  opacity: number;
}

const BASE: Record<FileKind, BaseTerrain> = {
  folder: { label: "Folder", fill: "#9c7a51", stroke: "#5f4630", textureId: "folder", opacity: 1 },
  code: { label: "Code", fill: "#57768a", stroke: "#33474f", textureId: "code", opacity: 1 },
  media: { label: "Media", fill: "#437a4f", stroke: "#294a34", textureId: "media", opacity: 1 },
  document: { label: "Document", fill: "#c4933f", stroke: "#7d5b28", textureId: "document", opacity: 1 },
  archive: { label: "Archive", fill: "#93482f", stroke: "#5c2e21", textureId: "archive", opacity: 1 },
  audio: { label: "Audio", fill: "#7a5893", stroke: "#4a355c", textureId: "audio", opacity: 1 },
  system: { label: "System", fill: "#8b929b", stroke: "#565c64", textureId: "system", opacity: 0.45 },
  other: { label: "Other", fill: "#454a56", stroke: "#25282f", textureId: "other", opacity: 1 },
};

// Derive coast (lighter edge) + deep (richer center) tones for each terrain's radial gradient.
const TERRAIN = Object.fromEntries(
  (Object.keys(BASE) as FileKind[]).map((kind) => {
    const b = BASE[kind];
    return [kind, { ...b, coast: lighten(b.fill, 0.2), deep: darken(b.fill, 0.17) }];
  }),
) as Record<FileKind, TerrainStyle>;

export function getTerrain(kind: FileKind): TerrainStyle {
  return TERRAIN[kind];
}

/** Border color brightened by nesting depth — deeper folders read as higher "elevation". */
export function elevatedStroke(kind: FileKind, depth: number): string {
  return lighten(TERRAIN[kind].stroke, Math.min(Math.max(depth - 1, 0), 5) * 0.12);
}

export const TERRAIN_LEGEND: { kind: FileKind; style: TerrainStyle }[] = (
  Object.keys(TERRAIN) as FileKind[]
).map((kind) => ({ kind, style: TERRAIN[kind] }));
