import { MATERIAL_TYPE_META } from "@/data/materials";
import { hexToRgb } from "@/lib/utils/image-color";
import type {
  BlueprintZone,
  MaterialSwatch,
  ProductBlueprint,
  ZoneMaterialMapping,
} from "@/types";

export interface DesignAdvisory {
  id: string;
  severity: "error" | "warning" | "info";
  zoneIds: string[];
  message: string;
}

export interface CompatibilityReport {
  readyToGenerate: boolean;
  missingRequiredZones: BlueprintZone[];
  mismatchedZoneIds: Set<string>;
  advisories: DesignAdvisory[];
}

/**
 * Check whether a MaterialSwatch matches a BlueprintZone's compatibleMaterialTypes,
 * honoring both exact MaterialType and broad blueprintFamily (e.g. canvas/denim/lining -> fabric).
 */
export function isMaterialCompatibleWithZone(material: MaterialSwatch, zone: BlueprintZone): boolean {
  const family = MATERIAL_TYPE_META[material.materialType].blueprintFamily;
  return (
    zone.compatibleMaterialTypes.includes(material.materialType) ||
    zone.compatibleMaterialTypes.includes(family)
  );
}

function relativeLuminance(hex: string): number | null {
  const rgb = hexToRgb(hex);
  if (!rgb) return null;
  const toLinear = (channel: number) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLinear(rgb[0]) + 0.7152 * toLinear(rgb[1]) + 0.0722 * toLinear(rgb[2]);
}

/** WCAG 2.1 contrast ratio between two 6-digit hex colors (1.0 .. 21.0). */
export function wcagContrastRatio(hexA: string, hexB: string): number | null {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  if (lumA === null || lumB === null) return null;
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

/**
 * Evaluates required zone coverage, material-type compatibility, stock/quantity
 * flags, and data-driven blueprint compatibilityRules.
 */
export function evaluateDesignCompatibility(
  blueprint: ProductBlueprint,
  zoneMaterials: ZoneMaterialMapping[],
  materialsById: Map<string, MaterialSwatch>,
): CompatibilityReport {
  const mappingByZone = new Map<string, ZoneMaterialMapping>();
  for (const m of zoneMaterials) {
    if (materialsById.has(m.materialId)) {
      mappingByZone.set(m.zoneId, m);
    }
  }

  const missingRequiredZones: BlueprintZone[] = [];
  const mismatchedZoneIds = new Set<string>();
  const advisories: DesignAdvisory[] = [];

  for (const zone of blueprint.zones) {
    const assigned = mappingByZone.get(zone.id);
    if (!assigned) {
      if (zone.required) {
        missingRequiredZones.push(zone);
      }
      continue;
    }

    const material = materialsById.get(assigned.materialId);
    if (!material) continue;

    if (!isMaterialCompatibleWithZone(material, zone)) {
      mismatchedZoneIds.add(zone.id);
      advisories.push({
        id: `mismatch-${zone.id}`,
        severity: "warning",
        zoneIds: [zone.id],
        message: `${zone.label}: "${material.name}" (${MATERIAL_TYPE_META[material.materialType].label}) is outside the typical ${zone.compatibleMaterialTypes.join(" / ")} types for this zone.`,
      });
    }

    if (material.stockStatus === "out-of-stock") {
      advisories.push({
        id: `stock-out-${zone.id}`,
        severity: "warning",
        zoneIds: [zone.id],
        message: `${zone.label}: "${material.name}" is marked out of stock.`,
      });
    } else if (
      zone.estimatedQuantity &&
      zone.estimatedQuantity.unit === material.unit &&
      material.quantityOnHand < zone.estimatedQuantity.amount
    ) {
      advisories.push({
        id: `qty-short-${zone.id}`,
        severity: "info",
        zoneIds: [zone.id],
        message: `${zone.label}: "${material.name}" has ${material.quantityOnHand} ${material.unit} on hand (zone typically needs ~${zone.estimatedQuantity.amount} ${zone.estimatedQuantity.unit}).`,
      });
    }
  }

  // Evaluate blueprint-defined compatibility rules (spec 4.3 C)
  for (const rule of blueprint.compatibilityRules ?? []) {
    if (rule.kind === "requires-companion-zone") {
      if (mappingByZone.has(rule.zoneId) && !mappingByZone.has(rule.companionZoneId)) {
        advisories.push({
          id: rule.id,
          severity: rule.severity,
          zoneIds: [rule.zoneId, rule.companionZoneId],
          message: rule.message,
        });
      }
    } else if (rule.kind === "min-contrast" || rule.kind === "max-contrast") {
      const [zA, zB] = rule.zoneIds;
      const matA = mappingByZone.has(zA) ? materialsById.get(mappingByZone.get(zA)!.materialId) : undefined;
      const matB = mappingByZone.has(zB) ? materialsById.get(mappingByZone.get(zB)!.materialId) : undefined;
      const hexA = matA?.colorPalette[0]?.hex;
      const hexB = matB?.colorPalette[0]?.hex;
      if (!hexA || !hexB) continue;
      const ratio = wcagContrastRatio(hexA, hexB);
      if (ratio === null) continue;

      if (rule.kind === "min-contrast" && ratio < rule.minRatio) {
        advisories.push({
          id: rule.id,
          severity: rule.severity,
          zoneIds: [zA, zB],
          message: `${rule.message} (measured contrast ${ratio}:1 < ${rule.minRatio}:1)`,
        });
      } else if (rule.kind === "max-contrast" && ratio > rule.maxRatio) {
        advisories.push({
          id: rule.id,
          severity: rule.severity,
          zoneIds: [zA, zB],
          message: `${rule.message} (measured contrast ${ratio}:1 > ${rule.maxRatio}:1)`,
        });
      }
    }
  }

  return {
    readyToGenerate: missingRequiredZones.length === 0,
    missingRequiredZones,
    mismatchedZoneIds,
    advisories,
  };
}
