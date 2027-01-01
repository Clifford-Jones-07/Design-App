import { NextResponse, type NextRequest } from "next/server";
import { getStorage, SAFE_DRAFT_FILENAME_REGEX } from "@/lib/storage";

export const runtime = "nodejs";

type RouteParams = { params: Promise<{ filename: string }> };

export async function GET(_request: NextRequest, { params }: RouteParams) {
  const { filename } = await params;
  if (!SAFE_DRAFT_FILENAME_REGEX.test(filename)) {
    return NextResponse.json({ error: "Invalid draft file path." }, { status: 400 });
  }

  const file = await getStorage().readDraftFile(filename);
  if (!file) {
    return NextResponse.json({ error: "Draft file not found." }, { status: 404 });
  }

  const headers: Record<string, string> = {
    "Content-Type": file.mimeType,
    "Content-Length": String(file.bytes.byteLength),
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
  };

  // Sandbox SVGs so scripts can never execute if opened directly in a tab.
  if (file.mimeType === "image/svg+xml") {
    headers["Content-Security-Policy"] = "sandbox";
  }

  return new NextResponse(Buffer.from(file.bytes), { status: 200, headers });
}
