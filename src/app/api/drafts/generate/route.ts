import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { findBlueprint } from "@/blueprints/registry";
import {
  compileDraftPrompt,
  DraftEngineError,
  executeDraftEngine,
  resolveDraftEngine,
} from "@/lib/ai";
import { getStorage } from "@/lib/storage";
import { createProjectSchema } from "@/lib/validators/project";
import type { DesignProject } from "@/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const generateDraftBodySchema = z
  .object({
    /** Existing saved project ID to generate from (or update if snapshot fields are also sent). */
    projectId: z.string().trim().min(1).max(120).optional(),
    /** Optional full/inline project snapshot (creates or updates the project first). */
    project: createProjectSchema.optional(),
    /** Optional engine mode override ("auto" | "mock" | "live"). */
    engineMode: z.enum(["auto", "mock", "live"]).optional(),
    /** Optional per-request note attached to the generated draft version. */
    notes: z.string().trim().max(1000).optional(),
  })
  .refine((data) => Boolean(data.projectId || data.project), {
    message: "Provide either projectId or project payload to generate a draft.",
  });

export async function POST(request: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body.", code: "VALIDATION_ERROR", retryable: false },
      { status: 400 },
    );
  }

  const parsed = generateDraftBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return NextResponse.json(
      {
        error: issue ? `${issue.path.join(".") || "body"}: ${issue.message}` : "Invalid generation request.",
        code: "VALIDATION_ERROR",
        retryable: false,
      },
      { status: 400 },
    );
  }

  const storage = getStorage();
  const { projectId, project: projectInput, engineMode, notes } = parsed.data;

  // 1. Resolve or upsert the DesignProject
  let project: DesignProject | null = null;
  if (projectId) {
    project = await storage.getProject(projectId);
    if (project && projectInput) {
      project = await storage.updateProject(projectId, {
        title: projectInput.title,
        blueprintId: projectInput.blueprintId,
        references: projectInput.references,
        zoneMaterials: projectInput.zoneMaterials,
        stylePreset: projectInput.stylePreset,
        measurements: projectInput.measurements,
        notes: projectInput.notes,
      });
    }
  }

  if (!project && projectInput) {
    if (!findBlueprint(projectInput.blueprintId)) {
      return NextResponse.json(
        {
          error: `Unknown blueprint "${projectInput.blueprintId}".`,
          code: "VALIDATION_ERROR",
          retryable: false,
        },
        { status: 400 },
      );
    }
    project = await storage.createProject({ ...projectInput, id: projectId ?? projectInput.id });
  }

  if (!project) {
    return NextResponse.json(
      { error: "Project not found. Save the project first or include it in the request.", code: "VALIDATION_ERROR", retryable: false },
      { status: 404 },
    );
  }

  // 2. Load blueprint & library records
  const blueprint = findBlueprint(project.blueprintId);
  if (!blueprint) {
    return NextResponse.json(
      { error: `Blueprint "${project.blueprintId}" is not registered.`, code: "VALIDATION_ERROR", retryable: false },
      { status: 400 },
    );
  }

  const [references, materials] = await Promise.all([
    storage.listReferences(),
    storage.listMaterials(),
  ]);

  // 3. Compile multimodal prompt & validate required blueprint zones
  const compiled = compileDraftPrompt({
    project,
    blueprint,
    references,
    materials,
  });

  if (!compiled.brief.compatibility.readyToGenerate) {
    const missing = compiled.brief.compatibility.missingRequiredZones;
    return NextResponse.json(
      {
        error: `Assign materials to all required zones before generating: ${missing.map((z) => z.label).join(", ")}.`,
        code: "VALIDATION_ERROR",
        retryable: false,
        missingRequiredZones: missing.map((z) => ({ id: z.id, label: z.label })),
      },
      { status: 400 },
    );
  }

  // 4. Resolve provider & execute with timeout, retries, and request abort propagation
  try {
    const engine = resolveDraftEngine(engineMode);
    const generated = await executeDraftEngine(engine, compiled, {
      signal: request.signal,
    });

    // 5. Persist generated DesignDraft with auto-incremented version number
    const draft = await storage.createDraft({
      projectId: project.id,
      selectedReferenceIds: project.references.map((r) => r.referenceId),
      zoneMaterials: project.zoneMaterials,
      stylePreset: project.stylePreset,
      compiledPrompt: compiled.prompt,
      engineId: generated.engineId,
      status: "complete",
      notes: notes ?? project.notes,
      hero: generated.hero,
      turnaroundFrames: generated.turnaroundFrames,
    });

    return NextResponse.json(
      {
        draft,
        project,
        engine: {
          id: engine.id,
          label: engine.label,
          isLive: engine.isLive,
        },
        templateVersion: compiled.templateVersion,
      },
      { status: 201 },
    );
  } catch (err) {
    if (err instanceof DraftEngineError) {
      return NextResponse.json(
        {
          error: err.message,
          code: err.code,
          retryable: err.retryable,
        },
        { status: err.statusCode },
      );
    }

    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to generate draft.",
        code: "PROVIDER_ERROR",
        retryable: true,
      },
      { status: 500 },
    );
  }
}
