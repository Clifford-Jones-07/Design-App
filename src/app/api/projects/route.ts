import { NextResponse, type NextRequest } from "next/server";
import { findBlueprint } from "@/blueprints/registry";
import { getStorage } from "@/lib/storage";
import { createProjectSchema } from "@/lib/validators/project";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const blueprintId = request.nextUrl.searchParams.get("blueprintId") ?? undefined;
  const projects = await getStorage().listProjects(blueprintId);
  return NextResponse.json({ projects });
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = createProjectSchema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return NextResponse.json(
      { error: issue ? `${issue.path.join(".") || "body"}: ${issue.message}` : "Invalid project payload." },
      { status: 400 },
    );
  }

  if (!findBlueprint(parsed.data.blueprintId)) {
    return NextResponse.json({ error: `Unknown blueprint "${parsed.data.blueprintId}".` }, { status: 400 });
  }

  const storage = getStorage();
  if (parsed.data.id) {
    const existing = await storage.getProject(parsed.data.id);
    if (existing) {
      const updated = await storage.updateProject(parsed.data.id, parsed.data);
      return NextResponse.json({ project: updated });
    }
  }

  const project = await storage.createProject(parsed.data);
  return NextResponse.json({ project }, { status: 201 });
}
