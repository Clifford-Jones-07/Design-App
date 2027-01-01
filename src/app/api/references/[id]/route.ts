import { NextResponse, type NextRequest } from "next/server";
import { getStorage } from "@/lib/storage";
import { updateReferenceMetaSchema } from "@/lib/validators/reference";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: RouteParams) {
  const { id } = await params;
  const reference = await getStorage().getReference(id);
  if (!reference) {
    return NextResponse.json({ error: "Reference image not found." }, { status: 404 });
  }
  return NextResponse.json({ reference });
}

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  const { id } = await params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = updateReferenceMetaSchema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return NextResponse.json(
      { error: issue ? `${issue.path.join(".") || "body"}: ${issue.message}` : "Invalid update payload." },
      { status: 400 },
    );
  }

  const updated = await getStorage().updateReference(id, parsed.data);
  if (!updated) {
    return NextResponse.json({ error: "Reference image not found." }, { status: 404 });
  }

  return NextResponse.json({ reference: updated });
}

export async function DELETE(_request: NextRequest, { params }: RouteParams) {
  const { id } = await params;
  const deleted = await getStorage().deleteReference(id);
  if (!deleted) {
    return NextResponse.json({ error: "Reference image not found." }, { status: 404 });
  }
  return NextResponse.json({ deleted: true, id });
}
