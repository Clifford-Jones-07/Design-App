import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const referenceImagesTable = sqliteTable("reference_images", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().default("local-studio"),
  title: text("title").notNull(),
  category: text("category").notNull(),
  tagsJson: text("tags_json").notNull().default("[]"),
  imageUrl: text("image_url").notNull(),
  storageKey: text("storage_key"),
  originalFilename: text("original_filename"),
  mimeType: text("mime_type"),
  fileSizeBytes: integer("file_size_bytes"),
  silhouetteNotes: text("silhouette_notes").notNull().default(""),
  pinsJson: text("pins_json").notNull().default("[]"),
  isSample: integer("is_sample").notNull().default(0),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const materialSwatchesTable = sqliteTable("material_swatches", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().default("local-studio"),
  name: text("name").notNull(),
  materialType: text("material_type").notNull(),
  colorPaletteJson: text("color_palette_json").notNull().default("[]"),
  finish: text("finish").notNull().default("matte"),
  textureNotes: text("texture_notes").notNull().default(""),
  quantityOnHand: real("quantity_on_hand").notNull().default(1),
  unit: text("unit").notNull().default("yd"),
  stockStatus: text("stock_status").notNull().default("in-stock"),
  photoUrl: text("photo_url").notNull(),
  thumbnailUrl: text("thumbnail_url"),
  photoStorageKey: text("photo_storage_key"),
  thumbnailStorageKey: text("thumbnail_storage_key"),
  originalFilename: text("original_filename"),
  mimeType: text("mime_type"),
  fileSizeBytes: integer("file_size_bytes"),
  isSample: integer("is_sample").notNull().default(0),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const designProjectsTable = sqliteTable("design_projects", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().default("local-studio"),
  title: text("title").notNull(),
  blueprintId: text("blueprint_id").notNull(),
  referencesJson: text("references_json").notNull().default("[]"),
  zoneMaterialsJson: text("zone_materials_json").notNull().default("[]"),
  stylePresetJson: text("style_preset_json").notNull(),
  measurementsJson: text("measurements_json"),
  notes: text("notes").notNull().default(""),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const designDraftsTable = sqliteTable("design_drafts", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  version: integer("version").notNull(),
  selectedReferenceIdsJson: text("selected_reference_ids_json").notNull().default("[]"),
  zoneMaterialsJson: text("zone_materials_json").notNull().default("[]"),
  stylePresetJson: text("style_preset_json").notNull(),
  compiledPrompt: text("compiled_prompt").notNull(),
  outputImageUrl: text("output_image_url"),
  outputStorageKey: text("output_storage_key"),
  turnaroundFramesJson: text("turnaround_frames_json").notNull().default("[]"),
  frameStorageKeysJson: text("frame_storage_keys_json").notNull().default("[]"),
  engineId: text("engine_id").notNull(),
  status: text("status").notNull().default("complete"),
  curationStatus: text("curation_status").notNull().default("draft"),
  notes: text("notes").notNull().default(""),
  createdAt: text("created_at").notNull(),
});

export const storageMetaTable = sqliteTable("storage_meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export type ReferenceImageRow = typeof referenceImagesTable.$inferSelect;
export type NewReferenceImageRow = typeof referenceImagesTable.$inferInsert;
export type MaterialSwatchRow = typeof materialSwatchesTable.$inferSelect;
export type NewMaterialSwatchRow = typeof materialSwatchesTable.$inferInsert;
export type DesignProjectRow = typeof designProjectsTable.$inferSelect;
export type NewDesignProjectRow = typeof designProjectsTable.$inferInsert;
export type DesignDraftRow = typeof designDraftsTable.$inferSelect;
export type NewDesignDraftRow = typeof designDraftsTable.$inferInsert;
