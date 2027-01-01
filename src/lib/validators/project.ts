import { z } from "zod";
import {
  CREATIVE_FREEDOM_LEVELS,
  DEFAULT_STYLE_PRESET,
  REFERENCE_ROLES,
  RENDER_MODES,
  VIEW_ANGLE_MODES,
  VIEW_CONTEXTS,
  type ProjectReference,
  type StylePreset,
  type ZoneMaterialMapping,
} from "@/types";
import { pinAnnotationSchema } from "./reference";

export const stylePresetSchema = z.object({
  renderMode: z.enum(RENDER_MODES).default(DEFAULT_STYLE_PRESET.renderMode),
  viewContext: z.enum(VIEW_CONTEXTS).default(DEFAULT_STYLE_PRESET.viewContext),
  viewAngleMode: z.enum(VIEW_ANGLE_MODES).default(DEFAULT_STYLE_PRESET.viewAngleMode),
  creativeFreedom: z.enum(CREATIVE_FREEDOM_LEVELS).default(DEFAULT_STYLE_PRESET.creativeFreedom),
  backdrop: z.string().trim().max(80).optional(),
}) satisfies z.ZodType<StylePreset>;

export const projectReferenceSchema = z.object({
  referenceId: z.string().trim().min(1).max(120),
  role: z.enum(REFERENCE_ROLES).default("silhouette"),
  isPrimary: z.boolean().optional(),
  pins: z.array(pinAnnotationSchema).max(12).default([]),
}) satisfies z.ZodType<ProjectReference>;

export const zoneMaterialMappingSchema = z.object({
  zoneId: z.string().trim().min(1).max(80),
  materialId: z.string().trim().min(1).max(120),
  notes: z.string().trim().max(400).optional(),
}) satisfies z.ZodType<ZoneMaterialMapping>;

export const createProjectSchema = z.object({
  id: z.string().trim().min(1).max(120).optional(),
  title: z.string().trim().min(1, "Project title is required").max(120).default("Untitled Project"),
  blueprintId: z.string().trim().min(1, "Blueprint ID is required").max(80),
  references: z.array(projectReferenceSchema).max(12).default([]),
  zoneMaterials: z.array(zoneMaterialMappingSchema).max(32).default([]),
  stylePreset: stylePresetSchema.default(DEFAULT_STYLE_PRESET),
  measurements: z.record(z.string(), z.number().finite()).optional(),
  notes: z.string().trim().max(2000).default(""),
});

export type CreateProjectInput = z.infer<typeof createProjectSchema>;

export const updateProjectSchema = z
  .object({
    title: z.string().trim().min(1, "Project title is required").max(120).optional(),
    blueprintId: z.string().trim().min(1).max(80).optional(),
    references: z.array(projectReferenceSchema).max(12).optional(),
    zoneMaterials: z.array(zoneMaterialMappingSchema).max(32).optional(),
    stylePreset: stylePresetSchema.optional(),
    measurements: z.record(z.string(), z.number().finite()).optional(),
    notes: z.string().trim().max(2000).optional(),
  })
  .refine(
    (data) =>
      data.title !== undefined ||
      data.blueprintId !== undefined ||
      data.references !== undefined ||
      data.zoneMaterials !== undefined ||
      data.stylePreset !== undefined ||
      data.measurements !== undefined ||
      data.notes !== undefined,
    { message: "Provide at least one field to update." },
  );

export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
