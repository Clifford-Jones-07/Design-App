import type { CompiledDraftRequest, CompiledZoneSpec } from "./prompt-compiler";
import { DraftEngineError, type DraftEngine, type DraftGenerationOptions, type DraftGenerationResult } from "./provider";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function truncate(value: string, max: number): string {
  const trimmed = value.trim();
  return trimmed.length <= max ? trimmed : `${trimmed.slice(0, max - 1)}…`;
}

function primaryHexForZone(zone: CompiledZoneSpec, fallback: string): string {
  return zone.hexPalette[0] ?? fallback;
}

/**
 * Renders a deterministic, product-agnostic composite moodboard & labeled zone
 * preview SVG for a single angle. Uses exact assigned swatch hex palettes so
 * makers can verify zone color balance, contrast, and settings with zero API cost.
 */
export function renderMockCompositeSvg(
  request: CompiledDraftRequest,
  angle: { id: string; label: string; azimuthDeg: number; elevationDeg: number },
): string {
  const isSketch = request.stylePreset.renderMode === "sketch";
  const isTech = request.stylePreset.renderMode === "technical-spec";
  const bg = isTech ? "#F3EFE8" : request.stylePreset.backdrop === "neutral-gray" ? "#CFCFCF" : "#E9E1D3";
  const cardBg = "#FBF7F0";
  const ink = "#2B2420";
  const muted = "#65584C";
  const line = "#D8CCB8";
  const accent = "#A8552F";

  const heroRef = request.attachments.find((a) => a.kind === "reference" && a.isPrimary) ??
    request.attachments.find((a) => a.kind === "reference");

  const zones = request.zoneSpecs;
  const fallbackSwatches = ["#B05B35", "#2E4057", "#5C402C", "#6C8660", "#C9A678", "#4D3B2C"];

  // Left composite preview: layered zone bands representing the blueprint's assigned zones
  const bandTop = 148;
  const bandTotalH = 264;
  const bandCount = Math.max(1, zones.length);
  const bandGap = 8;
  const bandH = Math.max(26, Math.floor((bandTotalH - bandGap * (bandCount - 1)) / bandCount));

  const zoneBandsSvg =
    zones.length > 0
      ? zones
          .map((z, idx) => {
            const y = bandTop + idx * (bandH + bandGap);
            const hex = primaryHexForZone(z, fallbackSwatches[idx % fallbackSwatches.length]);
            const secondary = z.hexPalette[1] ?? hex;
            const strokeDash = isSketch || isTech ? ' stroke-dasharray="6 4"' : "";
            return `
    <g>
      <rect x="64" y="${y}" width="372" height="${bandH}" rx="10" fill="${escapeXml(hex)}" stroke="${ink}" stroke-width="${isTech ? "2" : "1.5"}"${strokeDash}/>
      <rect x="376" y="${y}" width="60" height="${bandH}" rx="8" fill="${escapeXml(secondary)}" opacity="0.85"/>
      <rect x="76" y="${y + Math.max(4, Math.floor(bandH / 2 - 11))}" width="210" height="22" rx="6" fill="#2B2420" fill-opacity="0.76"/>
      <text x="86" y="${y + Math.max(18, Math.floor(bandH / 2 + 4))}" fill="#FFFAF5" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11.5" font-weight="600">${escapeXml(truncate(z.label, 24))}</text>
      <text x="424" y="${y + Math.max(18, Math.floor(bandH / 2 + 4))}" text-anchor="end" fill="#FFFAF5" font-family="ui-monospace, monospace" font-size="10.5" font-weight="600">${escapeXml(hex)}</text>
    </g>`;
          })
          .join("")
      : `<rect x="64" y="180" width="372" height="180" rx="12" fill="#DDD5C7" stroke="${line}" stroke-width="2" stroke-dasharray="6 4"/>
         <text x="250" y="274" text-anchor="middle" fill="${muted}" font-family="ui-sans-serif, sans-serif" font-size="13">No zones assigned</text>`;

  // Right panel: structured zone legend with full color strip per zone
  const legendRowsSvg = zones
    .slice(0, 6)
    .map((z, idx) => {
      const y = 136 + idx * 66;
      const palette = z.hexPalette.length > 0 ? z.hexPalette.slice(0, 4) : [fallbackSwatches[idx % fallbackSwatches.length]];
      const swatchW = Math.floor(108 / palette.length);
      const stripSvg = palette
        .map(
          (hex, pIdx) =>
            `<rect x="${494 + pIdx * swatchW}" y="${y + 34}" width="${swatchW}" height="12" fill="${escapeXml(hex)}"/>`,
        )
        .join("");

      return `
    <g>
      <rect x="480" y="${y}" width="440" height="56" rx="10" fill="${cardBg}" stroke="${line}" stroke-width="1.2"/>
      <text x="494" y="${y + 19}" fill="${ink}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12.5" font-weight="700">${escapeXml(truncate(z.label, 24))}</text>
      <text x="906" y="${y + 19}" text-anchor="end" fill="${muted}" font-family="ui-monospace, monospace" font-size="10.5">${escapeXml(z.role.toUpperCase())}</text>
      <text x="614" y="${y + 44}" fill="${muted}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11">${escapeXml(truncate(`${z.materialName} · ${z.finishLabel}`, 40))}</text>
      <g clip-path="inset(0 round 4px)">${stripSvg}</g>
      <rect x="494" y="${y + 34}" width="${swatchW * palette.length}" height="12" rx="3" fill="none" stroke="${ink}" stroke-opacity="0.25"/>
    </g>`;
    })
    .join("");

  const notesLine = request.makerNotes
    ? truncate(request.makerNotes, 96)
    : `${request.backdropLabel} · ${request.stylePreset.creativeFreedom} fidelity`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 640" fill="none">
  <rect width="960" height="640" fill="${bg}"/>
  <!-- Subtle drafting grid -->
  <g stroke="#2B2420" stroke-opacity="0.06" stroke-width="1">
    <path d="M0 80H960M0 160H960M0 240H960M0 320H960M0 400H960M0 480H960M0 560H960"/>
    <path d="M80 0V640M160 0V640M240 0V640M320 0V640M400 0V640M480 0V640M560 0V640M640 0V640M720 0V640M800 0V640M880 0V640"/>
  </g>

  <!-- Header banner -->
  <rect x="32" y="24" width="896" height="72" rx="14" fill="${cardBg}" stroke="${line}" stroke-width="1.5"/>
  <text x="54" y="51" fill="${accent}" font-family="ui-monospace, monospace" font-size="11" font-weight="700" letter-spacing="1.4">MOCK COMPOSITE DRAFT · ${escapeXml(request.blueprint.name.toUpperCase())} · ${escapeXml(request.stylePreset.renderMode.toUpperCase())}</text>
  <text x="54" y="79" fill="${ink}" font-family="Georgia, serif" font-size="22" font-weight="700">${escapeXml(truncate(request.projectTitle, 44))}</text>
  <rect x="706" y="42" width="200" height="34" rx="17" fill="#F3DFD2" stroke="${accent}" stroke-opacity="0.4"/>
  <text x="806" y="63" text-anchor="middle" fill="${accent}" font-family="ui-monospace, monospace" font-size="11.5" font-weight="700">${escapeXml(`${angle.label.toUpperCase()} · ${angle.azimuthDeg}°`)}</text>

  <!-- Left panel: Composite Zone Colorway Map -->
  <rect x="32" y="112" width="432" height="428" rx="14" fill="${cardBg}" stroke="${line}" stroke-width="1.5"/>
  <text x="56" y="136" fill="${muted}" font-family="ui-monospace, monospace" font-size="10.5" letter-spacing="1.2">ZONE COLORWAY MAP · ${escapeXml(request.stylePreset.creativeFreedom.toUpperCase())} FIDELITY</text>
  ${zoneBandsSvg}
  <rect x="56" y="438" width="384" height="82" rx="10" fill="#EFE6D7" stroke="${line}"/>
  <text x="70" y="460" fill="${muted}" font-family="ui-monospace, monospace" font-size="10" letter-spacing="1">REFERENCE SILHOUETTE CUE</text>
  <text x="70" y="482" fill="${ink}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="13" font-weight="700">${escapeXml(truncate(heroRef ? heroRef.label : "Blueprint Proportions Only", 42))}</text>
  <text x="70" y="502" fill="${muted}" font-family="ui-monospace, monospace" font-size="10.5">${escapeXml(`${request.attachments.filter((a) => a.kind === "reference").length} ref(s) · ${request.attachments.filter((a) => a.kind === "material").length} swatch(es) · template v${request.templateVersion}`)}</text>

  <!-- Right panel: Assigned Swatch Legend -->
  <text x="484" y="128" fill="${muted}" font-family="ui-monospace, monospace" font-size="10.5" letter-spacing="1.2">ASSIGNED SWATCHES (${zones.length})</text>
  ${legendRowsSvg}

  <!-- Footer bar -->
  <rect x="32" y="556" width="896" height="60" rx="12" fill="${cardBg}" stroke="${line}" stroke-width="1.5"/>
  <text x="52" y="581" fill="${muted}" font-family="ui-monospace, monospace" font-size="10" letter-spacing="1">STAGING &amp; MAKER NOTES</text>
  <text x="52" y="601" fill="${ink}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12.5">${escapeXml(notesLine)}</text>
  <text x="908" y="592" text-anchor="end" fill="${muted}" font-family="ui-monospace, monospace" font-size="10.5">ENGINE: mock-composite</text>
</svg>`;
}

/**
 * Deterministic Mock/Preview DraftEngine (default when no API key is configured).
 * Runs locally with zero external calls or API cost so the full Studio -> Draft
 * persistence & preview loop is testable offline.
 */
export class MockDraftEngine implements DraftEngine {
  readonly id = "mock-composite";
  readonly label = "Mock Preview Engine";
  readonly isLive = false;

  async generate(request: CompiledDraftRequest, options?: DraftGenerationOptions): Promise<DraftGenerationResult> {
    if (options?.signal?.aborted) {
      throw new DraftEngineError("Draft generation was cancelled.", {
        code: "ABORTED",
        retryable: false,
        statusCode: 499,
      });
    }

    const encoder = new TextEncoder();
    const angles =
      request.angles.length > 0
        ? request.angles
        : [{ id: "front", label: "Front", azimuthDeg: 0, elevationDeg: 10 }];

    const frames = angles.map((angle) => {
      const svg = renderMockCompositeSvg(request, angle);
      return {
        angleId: angle.id,
        bytes: encoder.encode(svg),
        mimeType: "image/svg+xml" as const,
        extension: ".svg" as const,
      };
    });

    const hero = frames[0];
    return {
      engineId: this.id,
      hero: {
        bytes: hero.bytes,
        mimeType: hero.mimeType,
        extension: hero.extension,
      },
      turnaroundFrames: frames,
    };
  }
}
