import type { Id, IsoDateString } from "./common";
import type { PinAnnotation, ReferenceRole } from "./reference";

/** Draft rendering look (spec 2.1). */
export const RENDER_MODES = ["photoreal", "sketch", "technical-spec"] as const;
export type RenderMode = (typeof RENDER_MODES)[number];

/** Viewing context (spec 2.2). */
export const VIEW_CONTEXTS = ["studio-backdrop", "lifestyle-scene"] as const;
export type ViewContext = (typeof VIEW_CONTEXTS)[number];

/** Camera coverage mode for a draft (Phase 5 draft settings). */
export const VIEW_ANGLE_MODES = ["single-hero", "front-side", "turnaround"] as const;
export type ViewAngleMode = (typeof VIEW_ANGLE_MODES)[number];

/** Creative freedom levels (spec 2.3). "strict" is the default. */
export const CREATIVE_FREEDOM_LEVELS = ["strict", "subtle", "balanced", "expressive"] as const;
export type CreativeFreedom = (typeof CREATIVE_FREEDOM_LEVELS)[number];

/** All style choices that shape a generated draft. */
export interface StylePreset {
  renderMode: RenderMode;
  viewContext: ViewContext;
  viewAngleMode: ViewAngleMode;
  creativeFreedom: CreativeFreedom;
  /** Backdrop/lighting preset key (e.g. "warm-linen", "neutral-gray", "atelier-table"). */
  backdrop?: string;
}

export const DEFAULT_STYLE_PRESET: StylePreset = {
  renderMode: "photoreal",
  viewContext: "studio-backdrop",
  viewAngleMode: "single-hero",
  creativeFreedom: "strict",
  backdrop: "warm-linen",
};

/** One blueprint zone -> one material swatch. */
export interface ZoneMaterialMapping {
  zoneId: Id;
  materialId: Id;
  notes?: string;
}

/** A reference selected for a project, with its role and optional pins. */
export interface ProjectReference {
  referenceId: Id;
  role: ReferenceRole;
  /** Marks the primary hero silhouette reference when multiple references are selected. */
  isPrimary?: boolean;
  pins: PinAnnotation[];
}

/** A rendered image for one turnaround angle. */
export interface TurnaroundFrame {
  angleId: Id;
  imageUrl: string;
}

export type DraftStatus = "pending" | "generating" | "complete" | "failed";

/** Maker curation lifecycle for saved drafts in the Gallery (Phase 7). */
export const DRAFT_CURATION_STATUSES = ["draft", "shortlisted", "finalized", "built"] as const;
export type DraftCurationStatus = (typeof DRAFT_CURATION_STATUSES)[number];

/** A working design: one blueprint, a set of references, many draft versions. */
export interface DesignProject {
  id: Id;
  /** Single-user today; kept for future multi-user support (spec 4.5). */
  ownerId: Id;
  title: string;
  blueprintId: Id;
  references: ProjectReference[];
  /** Current working zone assignments (drafts snapshot these). */
  zoneMaterials: ZoneMaterialMapping[];
  stylePreset: StylePreset;
  /** Blueprint measurement values keyed by MeasurementField.id. */
  measurements?: Record<Id, number>;
  notes: string;
  createdAt: IsoDateString;
  updatedAt: IsoDateString;
}

/** An immutable, versioned generation result for a project. */
export interface DesignDraft {
  id: Id;
  projectId: Id;
  /** 1, 2, 3… increments per project; used for v1 vs v2 comparison. */
  version: number;
  /** Snapshot of the reference IDs used for this draft. */
  selectedReferenceIds: Id[];
  /** Snapshot of zone -> material assignments used for this draft. */
  zoneMaterials: ZoneMaterialMapping[];
  stylePreset: StylePreset;
  /** Final prompt sent to the DraftEngine. */
  compiledPrompt: string;
  /** Hero (front) output image. */
  outputImageUrl: string | null;
  /** Optional multi-angle frames for the turnaround viewer. */
  turnaroundFrames: TurnaroundFrame[];
  /** Which DraftEngine adapter produced it (e.g. "mock", "gemini"). */
  engineId: string;
  status: DraftStatus;
  /** Curation workflow state in the Gallery (Draft / Shortlisted / Finalized / Built). */
  curationStatus: DraftCurationStatus;
  notes: string;
  createdAt: IsoDateString;
}
