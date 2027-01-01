import { NextResponse, type NextRequest } from "next/server";
import { getStorage } from "@/lib/storage";
import { updateMaterialMetaSchema } from "@/lib/validators/material";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: RouteParams) {
  const { id } = await params;
  const material = await getStorage().getMaterial(id);
  if (!material) {
    return NextResponse.json({ error: "Material swatch not found." }, { status: 404 });
  }
  return NextResponse.json({ material });
}

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  const { id } = await params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = updateMaterialMetaSchema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return NextResponse.json(
      { error: issue ? `${issue.path.join(".") || "body"}: ${issue.message}` : "Invalid update payload." },
      { status: 400 },
    );
  }

  const updated = await getStorage().updateMaterial(id, parsed.data);
  if (!updated) {
    return NextResponse.json({ error: "Material swatch not found." }, { status: 404 });
  }

  return NextResponse.json({ material: updated });
}

export async function DELETE(_request: NextRequest, { params }: RouteParams) {
  const { id } = await params;
  const deleted = await getStorage().deleteMaterial(id);
  if (!deleted) {
    return NextResponse.json({ error: "Material swatch not found." }, { status: 404 });
  }
  return NextResponse.json({ deleted: true, id });
}
