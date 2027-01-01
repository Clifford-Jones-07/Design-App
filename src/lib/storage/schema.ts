import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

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

export const storageMetaTable = sqliteTable("storage_meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export type ReferenceImageRow = typeof referenceImagesTable.$inferSelect;
export type NewReferenceImageRow = typeof referenceImagesTable.$inferInsert;
