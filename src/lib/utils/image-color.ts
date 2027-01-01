import type { PaletteColor } from "@/types";

type Rgb = [number, number, number];

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => clampByte(n).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export function hexToRgb(hex: string): Rgb | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return null;
  const int = parseInt(match[1], 16);
  return [(int >> 16) & 255, (int >> 8) & 255, int & 255];
}

function rgbDistanceSq(a: Rgb, b: Rgb): number {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return dr * dr + dg * dg + db * db;
}

/**
 * Derive a lightweight, readable craft-friendly color name from an RGB triple
 * using HSL hue/saturation/lightness buckets.
 */
export function nameFromRgb(r: number, g: number, b: number): string {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));

  if (l < 0.14) return "Charcoal";
  if (l > 0.92 && s < 0.18) return "Ivory";
  if (s < 0.12) {
    if (l < 0.35) return "Slate";
    if (l < 0.65) return "Stone";
    return "Linen";
  }

  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
    else if (max === gn) h = ((bn - rn) / d + 2) * 60;
    else h = ((rn - gn) / d + 4) * 60;
  }

  if (h < 18 || h >= 345) return l < 0.42 ? "Burgundy" : l > 0.72 ? "Blush" : "Rust";
  if (h < 38) return l < 0.38 ? "Walnut" : l > 0.72 ? "Sand" : "Terracotta";
  if (h < 56) return l < 0.42 ? "Bronze" : l > 0.74 ? "Cream" : "Ochre";
  if (h < 78) return l < 0.45 ? "Olive" : "Mustard";
  if (h < 155) return l < 0.35 ? "Forest" : s < 0.35 ? "Sage" : "Moss";
  if (h < 200) return l < 0.4 ? "Teal" : "Seafoam";
  if (h < 250) return l < 0.35 ? "Indigo" : s < 0.35 ? "Denim" : "Cobalt";
  if (h < 290) return l < 0.4 ? "Plum" : "Lavender";
  return l < 0.42 ? "Berry" : "Rose";
}

export function nameFromHex(hex: string): string {
  const rgb = hexToRgb(hex);
  return rgb ? nameFromRgb(rgb[0], rgb[1], rgb[2]) : "Custom";
}

export interface ExtractColorsOptions {
  /** Number of dominant swatches to return (clamped to 3..5 by default). */
  maxColors?: number;
  /** Minimum perceptual RGB distance between returned swatches. */
  minDistance?: number;
}

/**
 * Deterministic k-means color quantizer over raw RGBA pixel buffers.
 * Pure TypeScript (no DOM dependency) so it can be unit-tested directly and
 * called from browser canvas analysis.
 */
export function extractDominantColorsFromPixels(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: ExtractColorsOptions = {},
): PaletteColor[] {
  const targetCount = Math.max(1, Math.min(8, options.maxColors ?? 5));
  const minDistSq = (options.minDistance ?? 28) ** 2;

  const totalPixels = Math.min(Math.floor(rgba.length / 4), width * height);
  if (totalPixels <= 0) return [];

  // Sample up to ~4,096 pixels evenly across the image for fast, deterministic results.
  const stride = Math.max(1, Math.floor(totalPixels / 4096));
  const samples: Rgb[] = [];
  for (let i = 0; i < totalPixels; i += stride) {
    const offset = i * 4;
    const alpha = rgba[offset + 3];
    if (alpha < 128) continue;
    samples.push([rgba[offset], rgba[offset + 1], rgba[offset + 2]]);
  }

  if (samples.length === 0) return [];

  // Seed centroids using deterministic farthest-point selection (k-means++ style).
  // Over-sample clusters slightly so merging similar hues still leaves up to targetCount distinct swatches.
  const k = Math.min(Math.max(targetCount + 2, 5), samples.length);
  const centroids: Rgb[] = [samples[Math.floor(samples.length / 2)]];

  while (centroids.length < k) {
    let bestIndex = -1;
    let bestDist = -1;
    for (let i = 0; i < samples.length; i++) {
      let nearest = Infinity;
      for (const c of centroids) {
        const d = rgbDistanceSq(samples[i], c);
        if (d < nearest) nearest = d;
      }
      if (nearest > bestDist) {
        bestDist = nearest;
        bestIndex = i;
      }
    }
    if (bestIndex === -1 || bestDist < 16) break;
    centroids.push([...samples[bestIndex]]);
  }

  const assignments = new Int32Array(samples.length);
  for (let iter = 0; iter < 8; iter++) {
    let changed = false;
    for (let i = 0; i < samples.length; i++) {
      let bestCluster = 0;
      let bestDist = Infinity;
      for (let c = 0; c < centroids.length; c++) {
        const d = rgbDistanceSq(samples[i], centroids[c]);
        if (d < bestDist) {
          bestDist = d;
          bestCluster = c;
        }
      }
      if (assignments[i] !== bestCluster) {
        assignments[i] = bestCluster;
        changed = true;
      }
    }

    const sums = centroids.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < samples.length; i++) {
      const bucket = sums[assignments[i]];
      bucket[0] += samples[i][0];
      bucket[1] += samples[i][1];
      bucket[2] += samples[i][2];
      bucket[3] += 1;
    }

    for (let c = 0; c < centroids.length; c++) {
      const count = sums[c][3];
      if (count > 0) {
        centroids[c] = [sums[c][0] / count, sums[c][1] / count, sums[c][2] / count];
      }
    }

    if (!changed) break;
  }

  const counts = new Array<number>(centroids.length).fill(0);
  for (let i = 0; i < samples.length; i++) counts[assignments[i]]++;

  const ranked = centroids
    .map((rgb, idx) => ({ rgb, count: counts[idx] }))
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.count - a.count);

  // Merge near-identical clusters so solid/minimal fabrics don't produce 5 identical swatches.
  const merged: Array<{ rgb: Rgb; count: number }> = [];
  for (const entry of ranked) {
    const similar = merged.find((existing) => rgbDistanceSq(existing.rgb, entry.rgb) < minDistSq);
    if (similar) {
      const total = similar.count + entry.count;
      similar.rgb = [
        (similar.rgb[0] * similar.count + entry.rgb[0] * entry.count) / total,
        (similar.rgb[1] * similar.count + entry.rgb[1] * entry.count) / total,
        (similar.rgb[2] * similar.count + entry.rgb[2] * entry.count) / total,
      ];
      similar.count = total;
    } else {
      merged.push({ rgb: [...entry.rgb], count: entry.count });
    }
  }

  const selected = merged.sort((a, b) => b.count - a.count).slice(0, targetCount);
  const selectedTotal = selected.reduce((sum, item) => sum + item.count, 0) || 1;

  return selected.map((item) => {
    const r = clampByte(item.rgb[0]);
    const g = clampByte(item.rgb[1]);
    const b = clampByte(item.rgb[2]);
    return {
      hex: rgbToHex(r, g, b),
      name: nameFromRgb(r, g, b),
      weight: Number((item.count / selectedTotal).toFixed(2)),
    };
  });
}

export interface MaterialImageAnalysis {
  colors: PaletteColor[];
  thumbnailBlob: Blob | null;
  thumbnailDataUrl: string | null;
  width: number;
  height: number;
}

async function decodeImageSource(file: File): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fall through to HTMLImageElement decoding.
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not decode image."));
      el.src = objectUrl;
    });
    return {
      source: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

/**
 * Browser helper: extracts 3–5 dominant hex color swatches from a material photo
 * and renders an optimized preview thumbnail (WebP with JPEG fallback).
 */
export async function analyzeMaterialImageFile(
  file: File,
  options: { maxColors?: number; thumbnailMaxEdge?: number } = {},
): Promise<MaterialImageAnalysis> {
  const { maxColors = 5, thumbnailMaxEdge = 480 } = options;
  const decoded = await decodeImageSource(file);

  try {
    const { source, width, height } = decoded;

    // 1. Sample colors on a small offscreen canvas (<= 128px max edge)
    const sampleScale = Math.min(1, 128 / Math.max(width, height, 1));
    const sampleW = Math.max(1, Math.round(width * sampleScale));
    const sampleH = Math.max(1, Math.round(height * sampleScale));
    const sampleCanvas = document.createElement("canvas");
    sampleCanvas.width = sampleW;
    sampleCanvas.height = sampleH;
    const sampleCtx = sampleCanvas.getContext("2d", { willReadFrequently: true });

    let colors: PaletteColor[] = [];
    if (sampleCtx) {
      sampleCtx.drawImage(source, 0, 0, sampleW, sampleH);
      const imageData = sampleCtx.getImageData(0, 0, sampleW, sampleH);
      colors = extractDominantColorsFromPixels(imageData.data, sampleW, sampleH, { maxColors });
    }

    // 2. Render an optimized preview thumbnail (<= 480px max edge)
    const thumbScale = Math.min(1, thumbnailMaxEdge / Math.max(width, height, 1));
    const thumbW = Math.max(1, Math.round(width * thumbScale));
    const thumbH = Math.max(1, Math.round(height * thumbScale));
    const thumbCanvas = document.createElement("canvas");
    thumbCanvas.width = thumbW;
    thumbCanvas.height = thumbH;
    const thumbCtx = thumbCanvas.getContext("2d");

    let thumbnailBlob: Blob | null = null;
    let thumbnailDataUrl: string | null = null;
    if (thumbCtx) {
      thumbCtx.drawImage(source, 0, 0, thumbW, thumbH);
      thumbnailBlob =
        (await canvasToBlob(thumbCanvas, "image/webp", 0.82)) ??
        (await canvasToBlob(thumbCanvas, "image/jpeg", 0.82));
      thumbnailDataUrl = thumbCanvas.toDataURL(
        thumbnailBlob?.type === "image/webp" ? "image/webp" : "image/jpeg",
        0.82,
      );
    }

    return { colors, thumbnailBlob, thumbnailDataUrl, width, height };
  } finally {
    decoded.cleanup();
  }
}
