// Builds a vintage, share-ready map poster from the current regions and rasterizes it to PNG.
// Pure SVG string construction (no live DOM) so the export can be higher-resolution than the
// on-screen canvas and framed with title, legend, and compass like an old nautical chart.

import type { PositionedRegion } from "./regions";
import { getTerrain, elevatedStroke, TERRAIN_LEGEND, OCEAN_BACKGROUND, PARCHMENT } from "./terrain";

const SERIF = "Georgia, 'Iowan Old Style', 'Times New Roman', serif";

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function compassMarkup(cx: number, cy: number, radius: number, color: string, opacity: number): string {
  const polar = (ang: number, r: number): [number, number] => [cx + Math.sin(ang) * r, cy - Math.cos(ang) * r];
  let rays = "";
  for (let i = 0; i < 8; i++) {
    const major = i % 2 === 0;
    const ang = (i * Math.PI) / 4;
    const tip = polar(ang, major ? radius : radius * 0.58);
    const l = polar(ang - Math.PI / 8, radius * 0.16);
    const r = polar(ang + Math.PI / 8, radius * 0.16);
    rays += `<polygon points="${tip[0].toFixed(1)},${tip[1].toFixed(1)} ${l[0].toFixed(1)},${l[1].toFixed(1)} ${r[0].toFixed(1)},${r[1].toFixed(1)}" fill="${major ? color : "none"}" fill-opacity="${major ? 0.5 : 0}" stroke="${color}" stroke-width="1"/>`;
  }
  const n = polar(0, radius + radius * 0.18);
  return `<g opacity="${opacity}"><circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="${color}" stroke-width="1"/><circle cx="${cx}" cy="${cy}" r="${(radius * 0.82).toFixed(1)}" fill="none" stroke="${color}" stroke-width="0.6"/>${rays}<circle cx="${cx}" cy="${cy}" r="${(radius * 0.09).toFixed(1)}" fill="${color}"/><text x="${n[0].toFixed(1)}" y="${n[1].toFixed(1)}" text-anchor="middle" font-family="${SERIF}" font-size="${(radius * 0.22).toFixed(0)}" fill="${color}" font-weight="bold">N</text></g>`;
}

interface SnapshotOpts {
  rootName: string;
  subtitle: string;
  worldW: number;
  worldH: number;
}

export function buildSnapshotSvg(
  regions: PositionedRegion[],
  opts: SnapshotOpts,
): { svg: string; width: number; height: number } {
  const MAP_W = 1600;
  const scale = MAP_W / Math.max(opts.worldW, 1);
  const MAP_H = Math.round(Math.max(opts.worldH, 1) * scale);
  const PAD = 60;
  const TITLE_H = 150;
  const LEGEND_H = 110;
  const W = MAP_W + PAD * 2;
  const H = TITLE_H + MAP_H + LEGEND_H + PAD * 2;
  const mapX = PAD;
  const mapY = PAD + TITLE_H;

  const gradientDefs = TERRAIN_LEGEND.map(
    ({ kind, style }) =>
      `<radialGradient id="snap-grad-${kind}" cx="50%" cy="45%" r="75%"><stop offset="0%" stop-color="${style.deep}"/><stop offset="55%" stop-color="${style.fill}"/><stop offset="100%" stop-color="${style.coast}"/></radialGradient>`,
  ).join("");

  const defs =
    `<defs>` +
    `<filter id="snap-wobble" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="0.016 0.024" numOctaves="2" seed="8" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="3"/></filter>` +
    `<linearGradient id="snap-parchment" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${PARCHMENT.light}"/><stop offset="55%" stop-color="${PARCHMENT.mid}"/><stop offset="100%" stop-color="${PARCHMENT.dark}"/></linearGradient>` +
    gradientDefs +
    `</defs>`;

  let cells = "";
  for (const r of regions) {
    const x = mapX + r.rect.x * scale;
    const y = mapY + r.rect.y * scale;
    const w = r.rect.w * scale;
    const h = r.rect.h * scale;
    if (w <= 0.5 || h <= 0.5) continue;
    const t = getTerrain(r.node.kind);
    const stroke = elevatedStroke(r.node.kind, r.depth);
    const rx = (Math.min(w, h) * 0.04).toFixed(1);
    cells += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${rx}" fill="url(#snap-grad-${r.node.kind})" fill-opacity="${t.opacity}" stroke="${stroke}" stroke-width="${Math.max(w, h) > 30 ? 1.1 : 0.5}" filter="url(#snap-wobble)"/>`;
    if (w > 66 && h > 26) {
      const fs = Math.max(11, Math.min(26, Math.sqrt(w * h) * 0.12));
      const maxChars = Math.max(3, Math.floor(w / (fs * 0.56)));
      const raw = r.isDeepTerritory ? "Dive Deeper" : r.node.name;
      const label = raw.length > maxChars ? `${raw.slice(0, Math.max(1, maxChars - 1))}…` : raw;
      cells += `<text x="${(x + w / 2).toFixed(1)}" y="${(y + h / 2 + fs * 0.34).toFixed(1)}" text-anchor="middle" font-family="${SERIF}" font-size="${fs.toFixed(1)}" fill="#f2ead6" paint-order="stroke" stroke="rgba(0,0,0,0.5)" stroke-width="${(fs * 0.12).toFixed(1)}">${esc(label)}</text>`;
    }
  }

  // Bottom legend row.
  let legend = "";
  const legY = mapY + MAP_H + 46;
  const slot = MAP_W / TERRAIN_LEGEND.length;
  TERRAIN_LEGEND.forEach(({ style }, i) => {
    const lx = mapX + slot * i + 14;
    legend +=
      `<rect x="${lx}" y="${legY - 14}" width="26" height="18" rx="3" fill="${style.fill}" fill-opacity="${style.opacity}" stroke="${style.stroke}" stroke-width="1.2"/>` +
      `<text x="${lx + 34}" y="${legY}" font-family="${SERIF}" font-size="20" fill="${PARCHMENT.ink}">${esc(style.label)}</text>`;
  });

  const frame =
    `<rect x="0" y="0" width="${W}" height="${H}" fill="url(#snap-parchment)"/>` +
    `<rect x="18" y="18" width="${W - 36}" height="${H - 36}" fill="none" stroke="${PARCHMENT.ink}" stroke-width="3"/>` +
    `<rect x="30" y="30" width="${W - 60}" height="${H - 60}" fill="none" stroke="${PARCHMENT.edge}" stroke-width="1.5"/>`;

  const title =
    `<text x="${W / 2}" y="${PAD + 82}" text-anchor="middle" font-family="${SERIF}" font-size="64" fill="${PARCHMENT.ink}" letter-spacing="2">${esc(opts.rootName)}</text>` +
    `<text x="${W / 2}" y="${PAD + 120}" text-anchor="middle" font-family="${SERIF}" font-size="24" font-style="italic" fill="${PARCHMENT.edge}">${esc(opts.subtitle)}</text>`;

  const oceanPanel =
    `<rect x="${mapX}" y="${mapY}" width="${MAP_W}" height="${MAP_H}" fill="${OCEAN_BACKGROUND}"/>` +
    `<g>${cells}</g>` +
    `<rect x="${mapX}" y="${mapY}" width="${MAP_W}" height="${MAP_H}" fill="none" stroke="${PARCHMENT.ink}" stroke-width="2.5"/>`;

  const compass = compassMarkup(mapX + MAP_W - 120, mapY + MAP_H - 120, 78, "#f2ead6", 0.55);

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
    defs +
    frame +
    title +
    oceanPanel +
    compass +
    legend +
    `</svg>`;

  return { svg, width: W, height: H };
}

/** Rasterize an SVG string to a PNG data URL at `scale`× the given dimensions. */
export function rasterizeSvg(svg: string, width: number, height: number, scale = 2): Promise<string> {
  return new Promise((resolve, reject) => {
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(width * scale);
        canvas.height = Math.round(height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          throw new Error("Canvas 2D context unavailable");
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL("image/png");
        URL.revokeObjectURL(url);
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Failed to rasterize snapshot SVG"));
    };
    img.src = url;
  });
}
