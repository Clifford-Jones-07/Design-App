import { NextResponse, type NextRequest } from "next/server";
import { getStorage } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const projectId = request.nextUrl.searchParams.get("projectId") ?? undefined;
  const drafts = await getStorage().listDrafts(projectId);
  return NextResponse.json({ drafts });
}
