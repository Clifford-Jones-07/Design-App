import { NextResponse, type NextRequest } from "next/server";
import { getStorage } from "@/lib/storage";
import {
  createReferenceMetaSchema,
  detectImageMimeFromBytes,
  MAX_BATCH_UPLOAD_COUNT,
  MIME_TO_EXTENSION,
  productCategorySchema,
  titleFromFilename,
  validateImageFileMeta,
} from "@/lib/validators/reference";
import type { ReferenceImage } from "@/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const q = searchParams.get("q") ?? undefined;
  const rawCategory = searchParams.get("category");

  let category: ReturnType<typeof productCategorySchema.parse> | undefined;
  if (rawCategory && rawCategory !== "all") {
    const parsed = productCategorySchema.safeParse(rawCategory);
    if (!parsed.success) {
      return NextResponse.json({ error: `Unknown product category "${rawCategory}".` }, { status: 400 });
    }
    category = parsed.data;
  }

  const references = await getStorage().listReferences({ q, category });
  return NextResponse.json({ references });
}

interface RawMetaEntry {
  title?: unknown;
  category?: unknown;
  tags?: unknown;
  silhouetteNotes?: unknown;
  pins?: unknown;
}

function parseJsonField(raw: FormDataEntryValue | null): unknown {
  if (typeof raw !== "string" || !raw.trim()) return undefined;
  return JSON.parse(raw);
}

export async function POST(request: NextRequest) {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart/form-data request body." }, { status: 400 });
  }

  const rawFiles = [...formData.getAll("files"), ...formData.getAll("file")].filter(
    (entry): entry is File => entry instanceof File,
  );

  if (rawFiles.length === 0) {
    return NextResponse.json({ error: "Select at least one image file to upload." }, { status: 400 });
  }

  if (rawFiles.length > MAX_BATCH_UPLOAD_COUNT) {
    return NextResponse.json(
      { error: `You can upload up to ${MAX_BATCH_UPLOAD_COUNT} images at a time.` },
      { status: 400 },
    );
  }

  let metadataList: RawMetaEntry[] | null = null;
  if (formData.has("metadata")) {
    try {
      const parsed = parseJsonField(formData.get("metadata"));
      if (!Array.isArray(parsed)) {
        return NextResponse.json({ error: '"metadata" must be a JSON array matching uploaded files.' }, { status: 400 });
      }
      metadataList = parsed as RawMetaEntry[];
    } catch {
      return NextResponse.json({ error: 'Invalid JSON in "metadata" field.' }, { status: 400 });
    }
  }

  let fallbackPins: unknown = [];
  if (formData.has("pins")) {
    try {
      fallbackPins = parseJsonField(formData.get("pins")) ?? [];
    } catch {
      return NextResponse.json({ error: 'Invalid JSON in "pins" field.' }, { status: 400 });
    }
  }

  const fallbackCategory = formData.get("category");
  const fallbackTitle = formData.get("title");
  const fallbackTags = formData.get("tags");
  const fallbackNotes = formData.get("silhouetteNotes");

  const prepared: Array<{
    title: string;
    category: ReturnType<typeof productCategorySchema.parse>;
    tags: string[];
    silhouetteNotes: string;
    pins: ReturnType<typeof createReferenceMetaSchema.parse>["pins"];
    bytes: Uint8Array;
    originalFilename: string;
    mimeType: keyof typeof MIME_TO_EXTENSION;
    extension: string;
  }> = [];

  for (let i = 0; i < rawFiles.length; i++) {
    const file = rawFiles[i];
    const metaCheck = validateImageFileMeta({ name: file.name, type: file.type, size: file.size });
    if (!metaCheck.ok) {
      return NextResponse.json({ error: metaCheck.error }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    const detectedMime = detectImageMimeFromBytes(bytes);
    if (!detectedMime) {
      return NextResponse.json(
        { error: `"${file.name || "File"}" does not look like a valid JPEG, PNG, WebP, AVIF, or GIF image.` },
        { status: 400 },
      );
    }

    const entry = metadataList?.[i];
    const rawTitle =
      typeof entry?.title === "string" && entry.title.trim()
        ? entry.title
        : rawFiles.length === 1 && typeof fallbackTitle === "string" && fallbackTitle.trim()
          ? fallbackTitle
          : titleFromFilename(file.name);

    const parsedMeta = createReferenceMetaSchema.safeParse({
      title: rawTitle,
      category: entry?.category ?? (typeof fallbackCategory === "string" ? fallbackCategory : "headwear"),
      tags: entry?.tags ?? (typeof fallbackTags === "string" ? fallbackTags : []),
      silhouetteNotes: entry?.silhouetteNotes ?? (typeof fallbackNotes === "string" ? fallbackNotes : ""),
      pins: entry?.pins ?? fallbackPins,
    });

    if (!parsedMeta.success) {
      const issue = parsedMeta.error.issues[0];
      return NextResponse.json(
        {
          error: issue ? `${issue.path.join(".") || "metadata"}: ${issue.message}` : "Invalid reference metadata.",
        },
        { status: 400 },
      );
    }

    prepared.push({
      ...parsedMeta.data,
      bytes,
      originalFilename: file.name || `reference${MIME_TO_EXTENSION[detectedMime]}`,
      mimeType: detectedMime,
      extension: MIME_TO_EXTENSION[detectedMime],
    });
  }

  const storage = getStorage();
  const created: ReferenceImage[] = [];
  for (const item of prepared) {
    const record = await storage.createReference({
      title: item.title,
      category: item.category,
      tags: item.tags,
      silhouetteNotes: item.silhouetteNotes,
      pins: item.pins,
      file: {
        bytes: item.bytes,
        originalFilename: item.originalFilename,
        mimeType: item.mimeType,
        extension: item.extension,
      },
    });
    created.push(record);
  }

  return NextResponse.json({ references: created, reference: created[0] }, { status: 201 });
}
