import type {
  BlueprintZone,
  DesignDraft,
  MaterialSwatch,
  ProductBlueprint,
  ReferenceImage,
  ZoneMaterialMapping,
} from "@/types";

export type ZoneDiffKind = "unchanged" | "swapped" | "added" | "removed" | "notes-changed";

export interface ZoneDiffItem {
  zone: BlueprintZone;
  kind: ZoneDiffKind;
  changed: boolean;
  mappingA: ZoneMaterialMapping | null;
  mappingB: ZoneMaterialMapping | null;
  materialA: MaterialSwatch | null;
  materialB: MaterialSwatch | null;
}

export interface StyleDiffItem {
  field: "renderMode" | "viewAngleMode" | "viewContext" | "backdrop" | "creativeFreedom";
  label: string;
  valueA: string;
  valueB: string;
  changed: boolean;
}

export interface ReferenceDiffSummary {
  changed: boolean;
  added: Array<{ id: string; reference: ReferenceImage | null }>;
  removed: Array<{ id: string; reference: ReferenceImage | null }>;
  shared: Array<{ id: string; reference: ReferenceImage | null }>;
}

export interface DraftComparisonDiff {
  zoneDiffs: ZoneDiffItem[];
  changedZones: ZoneDiffItem[];
  unchangedZones: ZoneDiffItem[];
  styleDiffs: StyleDiffItem[];
  changedStyles: StyleDiffItem[];
  references: ReferenceDiffSummary;
  notesChanged: boolean;
  totalChanges: number;
}

/**
 * Compares any two DesignDraft snapshots (e.g. v1 vs v2) and returns exact
 * zone-by-zone material diffs, style setting diffs, reference diffs, and notes diff.
 */
export function compareDraftVersions(
  draftA: DesignDraft,
  draftB: DesignDraft,
  blueprint: ProductBlueprint | null,
  materialsById: Map<string, MaterialSwatch>,
  referencesById: Map<string, ReferenceImage>,
): DraftComparisonDiff {
  const mapA = new Map(draftA.zoneMaterials.map((m) => [m.zoneId, m]));
  const mapB = new Map(draftB.zoneMaterials.map((m) => [m.zoneId, m]));

  // Build ordered zone list from blueprint, falling back to any extra zoneIds present in snapshots
  const orderedZones: BlueprintZone[] = blueprint ? [...blueprint.zones] : [];
  const knownIds = new Set(orderedZones.map((z) => z.id));
  for (const id of [...mapA.keys(), ...mapB.keys()]) {
    if (!knownIds.has(id)) {
      knownIds.add(id);
      orderedZones.push({
        id,
        label: id,
        role: "outer",
        required: false,
        compatibleMaterialTypes: [],
        notes: "",
      });
    }
  }

  const zoneDiffs: ZoneDiffItem[] = orderedZones.map((zone) => {
    const mappingA = mapA.get(zone.id) ?? null;
    const mappingB = mapB.get(zone.id) ?? null;
    const materialA = mappingA ? (materialsById.get(mappingA.materialId) ?? null) : null;
    const materialB = mappingB ? (materialsById.get(mappingB.materialId) ?? null) : null;

    let kind: ZoneDiffKind = "unchanged";
    if (!mappingA && mappingB) {
      kind = "added";
    } else if (mappingA && !mappingB) {
      kind = "removed";
    } else if (mappingA && mappingB) {
      if (mappingA.materialId !== mappingB.materialId) {
        kind = "swapped";
      } else if ((mappingA.notes ?? "").trim() !== (mappingB.notes ?? "").trim()) {
        kind = "notes-changed";
      }
    }

    return {
      zone,
      kind,
      changed: kind !== "unchanged",
      mappingA,
      mappingB,
      materialA,
      materialB,
    };
  });

  const styleFields: Array<{
    field: StyleDiffItem["field"];
    label: string;
    valueA: string;
    valueB: string;
  }> = [
    {
      field: "renderMode",
      label: "Output Style",
      valueA: draftA.stylePreset.renderMode,
      valueB: draftB.stylePreset.renderMode,
    },
    {
      field: "viewAngleMode",
      label: "View Angle",
      valueA: draftA.stylePreset.viewAngleMode,
      valueB: draftB.stylePreset.viewAngleMode,
    },
    {
      field: "viewContext",
      label: "Viewing Context",
      valueA: draftA.stylePreset.viewContext,
      valueB: draftB.stylePreset.viewContext,
    },
    {
      field: "backdrop",
      label: "Backdrop & Lighting",
      valueA: draftA.stylePreset.backdrop ?? "warm-linen",
      valueB: draftB.stylePreset.backdrop ?? "warm-linen",
    },
    {
      field: "creativeFreedom",
      label: "Material Fidelity",
      valueA: draftA.stylePreset.creativeFreedom,
      valueB: draftB.stylePreset.creativeFreedom,
    },
  ];

  const styleDiffs: StyleDiffItem[] = styleFields.map((item) => ({
    ...item,
    changed: item.valueA !== item.valueB,
  }));

  const setA = new Set(draftA.selectedReferenceIds);
  const setB = new Set(draftB.selectedReferenceIds);
  const added = draftB.selectedReferenceIds
    .filter((id) => !setA.has(id))
    .map((id) => ({ id, reference: referencesById.get(id) ?? null }));
  const removed = draftA.selectedReferenceIds
    .filter((id) => !setB.has(id))
    .map((id) => ({ id, reference: referencesById.get(id) ?? null }));
  const shared = draftA.selectedReferenceIds
    .filter((id) => setB.has(id))
    .map((id) => ({ id, reference: referencesById.get(id) ?? null }));

  const references: ReferenceDiffSummary = {
    changed: added.length > 0 || removed.length > 0,
    added,
    removed,
    shared,
  };

  const notesChanged = draftA.notes.trim() !== draftB.notes.trim();
  const changedZones = zoneDiffs.filter((z) => z.changed);
  const unchangedZones = zoneDiffs.filter((z) => !z.changed);
  const changedStyles = styleDiffs.filter((s) => s.changed);

  return {
    zoneDiffs,
    changedZones,
    unchangedZones,
    styleDiffs,
    changedStyles,
    references,
    notesChanged,
    totalChanges:
      changedZones.length + changedStyles.length + (references.changed ? 1 : 0) + (notesChanged ? 1 : 0),
  };
}
