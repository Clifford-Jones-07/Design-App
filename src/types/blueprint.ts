import type { Id, LengthUnit, ProductCategory, QuantityUnit } from "./common";
import type { MaterialType } from "./material";

/** Where a zone sits in the construction. Drives UI grouping and prompt wording. */
export const ZONE_ROLES = ["outer", "inner", "structural", "accent", "hardware"] as const;
export type ZoneRole = (typeof ZONE_ROLES)[number];

/** A region of a product that gets one material assigned to it. */
export interface BlueprintZone {
  /** kebab-case, unique within the blueprint (e.g. "crown"). */
  id: Id;
  label: string;
  role: ZoneRole;
  required: boolean;
  compatibleMaterialTypes: MaterialType[];
  notes: string;
  /** Optional typical material usage, used for quantity-on-hand warnings. */
  estimatedQuantity?: { amount: number; unit: QuantityUnit };
}

/** A camera angle for the turnaround viewer. */
export interface ViewAngle {
  id: Id;
  label: string;
  /** Horizontal rotation around the product, 0 = front, 90 = right side. */
  azimuthDeg: number;
  /** Vertical camera tilt, 0 = eye level, positive = looking down. */
  elevationDeg: number;
}

/** Units the blueprint uses for its dimensions and material estimates. */
export interface DimensionUnits {
  /** Default unit for product dimensions. */
  length: LengthUnit;
  /** Other length units the UI should offer. */
  alternateLength?: LengthUnit[];
  /** Default unit for material quantities (yardage etc.). */
  materialQuantity: QuantityUnit;
}

/** A product-specific measurement field the user can fill in (e.g. head circumference). */
export interface MeasurementField {
  id: Id;
  label: string;
  defaultValue?: number;
  min?: number;
  max?: number;
  notes?: string;
}

/** Data-driven compatibility / warning rules (spec 4.3 C). */
export type CompatibilityRule =
  | {
      id: Id;
      kind: "requires-companion-zone";
      severity: "info" | "warning";
      /** If this zone is filled… */
      zoneId: Id;
      /** …this zone should also be filled. */
      companionZoneId: Id;
      message: string;
    }
  | {
      id: Id;
      kind: "min-contrast";
      severity: "info" | "warning";
      /** Two zones whose dominant colors should be distinguishable. */
      zoneIds: [Id, Id];
      /** Minimum WCAG-style contrast ratio between dominant colors. */
      minRatio: number;
      message: string;
    }
  | {
      id: Id;
      kind: "max-contrast";
      severity: "info" | "warning";
      /** Two zones whose colors should blend (e.g. topstitching vs. outer). */
      zoneIds: [Id, Id];
      maxRatio: number;
      message: string;
    };

/** The data-driven definition of a product type. Lives in src/blueprints/<category>/<id>.json. */
export interface ProductBlueprint {
  /** kebab-case, globally unique (e.g. "bucket-hat"). */
  id: Id;
  name: string;
  category: ProductCategory;
  /** Blueprint schema/content version for migrations. */
  version: number;
  description?: string;
  zones: BlueprintZone[];
  defaultViewAngles: ViewAngle[];
  dimensionUnits: DimensionUnits;
  measurements?: MeasurementField[];
  compatibilityRules?: CompatibilityRule[];
  /** Short product description injected into compiled prompts. */
  promptHints?: string[];
}
