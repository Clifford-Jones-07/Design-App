import { NextResponse, type NextRequest } from "next/server";
import { getStorage } from "@/lib/storage";
import { SAFE_STORED_FILENAME_REGEX } from "@/lib/validators/reference";

export const runtime = "nodejs";

type RouteParams = { params: Promise<{ filename: string }> };

export async function GET(_request: NextRequest, { params }: RouteParams) {
  const { filename } = await params;
  if (!SAFE_STORED_FILENAME_REGEX.test(filename)) {
    return NextResponse.json({ error: "Invalid file path." }, { status: 400 });
  }

  const file = await getStorage().readReferenceFile(filename);
  if (!file) {
    return NextResponse.json({ error: "File not found." }, { status: 404 });
  }

  return new NextResponse(Buffer.from(file.bytes), {
    status: 200,
    headers: {
      "Content-Type": file.mimeType,
      "Content-Length": String(file.bytes.byteLength),
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
