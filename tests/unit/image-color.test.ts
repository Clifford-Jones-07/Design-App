import { describe, expect, it } from "vitest";
import { extractDominantColorsFromPixels, hexToRgb, nameFromRgb, rgbToHex } from "@/lib/utils/image-color";

function buildStripedRgba(
  width: number,
  height: number,
  bands: Array<{ rgb: [number, number, number]; ratio: number }>,
): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    const frac = y / height;
    let acc = 0;
    let rgb = bands[bands.length - 1].rgb;
    for (const band of bands) {
      acc += band.ratio;
      if (frac < acc) {
        rgb = band.rgb;
        break;
      }
    }
    for (let x = 0; x < width; x++) {
      const off = (y * width + x) * 4;
      buf[off] = rgb[0];
      buf[off + 1] = rgb[1];
      buf[off + 2] = rgb[2];
      buf[off + 3] = 255;
    }
  }
  return buf;
}

describe("image color extraction utilities", () => {
  it("extracts distinct dominant hex swatches sorted by area dominance", () => {
    // 50% terracotta, 30% indigo, 15% sage, 5% ochre
    const rgba = buildStripedRgba(80, 100, [
      { rgb: [168, 85, 47], ratio: 0.5 },
      { rgb: [45, 68, 108], ratio: 0.3 },
      { rgb: [108, 134, 96], ratio: 0.15 },
      { rgb: [212, 162, 64], ratio: 0.05 },
    ]);

    const palette = extractDominantColorsFromPixels(rgba, 80, 100, { maxColors: 5 });
    expect(palette.length).toBe(4);
    expect(palette[0].hex).toBe("#A8552F");
    expect(palette[1].hex).toBe("#2D446C");
    expect(palette[2].hex).toBe("#6C8660");
    expect(palette[3].hex).toBe("#D4A240");

    // Weights descend and sum close to 1
    expect((palette[0].weight ?? 0)).toBeGreaterThan(palette[1].weight ?? 0);
    const totalWeight = palette.reduce((s, c) => s + (c.weight ?? 0), 0);
    expect(totalWeight).toBeGreaterThan(0.95);
    expect(totalWeight).toBeLessThanOrEqual(1.05);
  });

  it("merges near-identical shades on a single-color swatch", () => {
    const rgba = buildStripedRgba(40, 40, [
      { rgb: [168, 85, 47], ratio: 0.5 },
      { rgb: [170, 87, 49], ratio: 0.5 },
    ]);

    const palette = extractDominantColorsFromPixels(rgba, 40, 40, { maxColors: 5 });
    expect(palette.length).toBe(1);
    expect(palette[0].weight).toBe(1);
  });

  it("converts between hex and rgb and produces readable craft names", () => {
    expect(rgbToHex(168, 85, 47)).toBe("#A8552F");
    expect(hexToRgb("#A8552F")).toEqual([168, 85, 47]);
    expect(hexToRgb("invalid")).toBeNull();
    expect(nameFromRgb(168, 85, 47)).toBe("Terracotta");
    expect(nameFromRgb(30, 30, 30)).toBe("Charcoal");
  });
});
