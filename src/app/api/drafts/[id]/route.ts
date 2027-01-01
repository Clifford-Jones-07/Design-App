import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getStorage } from "@/lib/storage";
import { DRAFT_CURATION_STATUSES } from "@/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteParams = { params: Promise<{ id: string }> };

const updateDraftSchema = z
  .object({
    curationStatus: z.enum(DRAFT_CURATION_STATUSES).optional(),
    notes: z.string().trim().max(2000).optional(),
  })
  .refine((data) => data.curationStatus !== undefined || data.notes !== undefined, {
    message: "Provide curationStatus or notes to update.",
  });

export async function GET(_request: NextRequest, { params }: RouteParams) {
  const { id } = await params;
  const draft = await getStorage().getDraft(id);
  if (!draft) {
    return NextResponse.json({ error: "Draft not found." }, { status: 404 });
  }
  return NextResponse.json({ draft });
}

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  const { id } = await params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = updateDraftSchema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return NextResponse.json(
      { error: issue ? `${issue.path.join(".") || "body"}: ${issue.message}` : "Invalid update payload." },
      { status: 400 },
    );
  }

  const updated = await getStorage().updateDraft(id, parsed.data);
  if (!updated) {
    return NextResponse.json({ error: "Draft not found." }, { status: 404 });
  }

  return NextResponse.json({ draft: updated });
}

export async function DELETE(_request: NextRequest, { params }: RouteParams) {
  const { id } = await params;
  const deleted = await getStorage().deleteDraft(id);
  if (!deleted) {
    return NextResponse.json({ error: "Draft not found." }, { status: 404 });
  }
  return NextResponse.json({ deleted: true, id });
}
