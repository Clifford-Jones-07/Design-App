import { NextResponse, type NextRequest } from "next/server";
import { getStorage } from "@/lib/storage";
import {
  createMaterialMetaSchema,
  deriveDefaultStockStatus,
  materialStockStatusSchema,
  materialTypeSchema,
} from "@/lib/validators/material";
import {
  detectImageMimeFromBytes,
  MIME_TO_EXTENSION,
  titleFromFilename,
  validateImageFileMeta,
} from "@/lib/validators/reference";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const q = searchParams.get("q") ?? undefined;
  const rawType = searchParams.get("materialType");
  const rawStock = searchParams.get("stockStatus");

  let materialType: ReturnType<typeof materialTypeSchema.parse> | undefined;
  if (rawType && rawType !== "all") {
    const parsed = materialTypeSchema.safeParse(rawType);
    if (!parsed.success) {
      return NextResponse.json({ error: `Unknown material type "${rawType}".` }, { status: 400 });
    }
    materialType = parsed.data;
  }

  let stockStatus: ReturnType<typeof materialStockStatusSchema.parse> | undefined;
  if (rawStock && rawStock !== "all") {
    const parsed = materialStockStatusSchema.safeParse(rawStock);
    if (!parsed.success) {
      return NextResponse.json({ error: `Unknown stock status "${rawStock}".` }, { status: 400 });
    }
    stockStatus = parsed.data;
  }

  const materials = await getStorage().listMaterials({ q, materialType, stockStatus });
  return NextResponse.json({ materials });
}

function parseJsonEntry(raw: FormDataEntryValue | null): unknown {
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

  const fileEntry = formData.get("file") ?? formData.get("photo");
  if (!(fileEntry instanceof File)) {
    return NextResponse.json({ error: "Please attach a material photo." }, { status: 400 });
  }

  const metaCheck = validateImageFileMeta({
    name: fileEntry.name,
    type: fileEntry.type,
    size: fileEntry.size,
  });
  if (!metaCheck.ok) {
    return NextResponse.json({ error: metaCheck.error }, { status: 400 });
  }

  const photoBytes = new Uint8Array(await fileEntry.arrayBuffer());
  const detectedMime = detectImageMimeFromBytes(photoBytes);
  if (!detectedMime) {
    return NextResponse.json(
      { error: `"${fileEntry.name || "Photo"}" does not look like a valid JPEG, PNG, WebP, AVIF, or GIF image.` },
      { status: 400 },
    );
  }

  // Optional optimized preview thumbnail generated client-side.
  let thumbnail:
    | {
        bytes: Uint8Array;
        mimeType: keyof typeof MIME_TO_EXTENSION;
        extension: string;
      }
    | undefined;

  const thumbEntry = formData.get("thumbnail");
  if (thumbEntry instanceof File && thumbEntry.size > 0) {
    const thumbCheck = validateImageFileMeta({
      name: thumbEntry.name || "thumb.webp",
      type: thumbEntry.type,
      size: thumbEntry.size,
    });
    if (thumbCheck.ok) {
      const thumbBytes = new Uint8Array(await thumbEntry.arrayBuffer());
      const thumbMime = detectImageMimeFromBytes(thumbBytes);
      if (thumbMime) {
        thumbnail = {
          bytes: thumbBytes,
          mimeType: thumbMime,
          extension: MIME_TO_EXTENSION[thumbMime],
        };
      }
    }
  }

  let rawMeta: Record<string, unknown> = {};
  if (formData.has("metadata")) {
    try {
      const parsed = parseJsonEntry(formData.get("metadata"));
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return NextResponse.json({ error: '"metadata" must be a JSON object.' }, { status: 400 });
      }
      rawMeta = parsed as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'Invalid JSON in "metadata" field.' }, { status: 400 });
    }
  } else {
    let parsedPalette: unknown = [];
    if (formData.has("colorPalette")) {
      try {
        parsedPalette = parseJsonEntry(formData.get("colorPalette")) ?? [];
      } catch {
        return NextResponse.json({ error: 'Invalid JSON in "colorPalette" field.' }, { status: 400 });
      }
    }
    rawMeta = {
      name: formData.get("name"),
      materialType: formData.get("materialType") ?? undefined,
      colorPalette: parsedPalette,
      finish: formData.get("finish") ?? undefined,
      textureNotes: formData.get("textureNotes") ?? "",
      quantityOnHand: formData.get("quantityOnHand") ?? undefined,
      unit: formData.get("unit") ?? undefined,
      stockStatus: formData.get("stockStatus") ?? undefined,
    };
  }

  const parsedMeta = createMaterialMetaSchema.safeParse({
    ...rawMeta,
    name:
      typeof rawMeta.name === "string" && rawMeta.name.trim()
        ? rawMeta.name
        : titleFromFilename(fileEntry.name),
  });

  if (!parsedMeta.success) {
    const issue = parsedMeta.error.issues[0];
    return NextResponse.json(
      { error: issue ? `${issue.path.join(".") || "metadata"}: ${issue.message}` : "Invalid material metadata." },
      { status: 400 },
    );
  }

  const stockStatus =
    parsedMeta.data.stockStatus ?? deriveDefaultStockStatus(parsedMeta.data.quantityOnHand);

  const material = await getStorage().createMaterial({
    name: parsedMeta.data.name,
    materialType: parsedMeta.data.materialType,
    colorPalette: parsedMeta.data.colorPalette,
    finish: parsedMeta.data.finish,
    textureNotes: parsedMeta.data.textureNotes,
    quantityOnHand: parsedMeta.data.quantityOnHand,
    unit: parsedMeta.data.unit,
    stockStatus,
    file: {
      bytes: photoBytes,
      originalFilename: fileEntry.name || `material${MIME_TO_EXTENSION[detectedMime]}`,
      mimeType: detectedMime,
      extension: MIME_TO_EXTENSION[detectedMime],
    },
    thumbnail,
  });

  return NextResponse.json({ material }, { status: 201 });
}
