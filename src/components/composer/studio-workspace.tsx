"use client";

import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  CopyPlus,
  Loader2,
  RefreshCw,
  Save,
  Wand2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBlueprints } from "@/components/layout/blueprint-context";
import { Badge, Button, EmptyState, PageHeader, useToast } from "@/components/ui";
import type { ActiveEngineInfo } from "@/lib/ai";
import { compileDesignBrief, FIDELITY_PROMPTS } from "@/lib/composer";
import { cn } from "@/lib/utils/cn";
import { useStoredValue } from "@/lib/utils/local-store";
import {
  DEFAULT_STYLE_PRESET,
  type DesignDraft,
  type DesignProject,
  type MaterialSwatch,
  type ProductBlueprint,
  type ProjectReference,
  type ReferenceImage,
  type StylePreset,
  type ZoneMaterialMapping,
} from "@/types";
import { DesignBriefInspector } from "./design-brief-inspector";
import { DraftPreviewStage } from "./draft-preview-stage";
import { DraftSettingsPanel } from "./draft-settings-panel";
import { ReferenceTray } from "./reference-tray";
import { ZoneAssignmentBoard } from "./zone-assignment-board";

const GUIDE_KEY = "mtd-studio-guide";
const isGuideState = (v: string): v is "shown" | "hidden" => v === "shown" || v === "hidden";

export interface StudioWorkspaceProps {
  initialReferences: ReferenceImage[];
  initialMaterials: MaterialSwatch[];
  initialProjects: DesignProject[];
  initialDrafts: DesignDraft[];
  /** Optional draft snapshot loaded via "Duplicate & Tweak in Studio" (/studio?fromDraft=...). */
  initialForkDraft?: DesignDraft | null;
  /** Safe server-derived summary of active engine (Mock vs Gemini Live). */
  engineInfo: ActiveEngineInfo;
}

/**
 * Interactive Design Composer Workspace (spec 3.1 D):
 * Blueprint-driven wrapper that keys the inner editor by active blueprint ID so
 * switching blueprints cleanly loads the right saved project and draft history.
 */
export function StudioWorkspace({
  initialReferences,
  initialMaterials,
  initialProjects,
  initialDrafts,
  initialForkDraft = null,
  engineInfo,
}: StudioWorkspaceProps) {
  const { active } = useBlueprints();
  const [projects, setProjects] = useState<DesignProject[]>(initialProjects);
  const [drafts, setDrafts] = useState<DesignDraft[]>(initialDrafts);

  if (!active) {
    return (
      <EmptyState
        title="No blueprints registered"
        description="Add a blueprint JSON file in src/blueprints and register it to start composing."
      />
    );
  }

  const forkParentProject = initialForkDraft
    ? (projects.find((p) => p.id === initialForkDraft.projectId) ?? null)
    : null;
  const effectiveForkDraft =
    initialForkDraft && (!forkParentProject || forkParentProject.blueprintId === active.id)
      ? initialForkDraft
      : null;

  const savedForBlueprint =
    (effectiveForkDraft && forkParentProject) ||
    projects.find((p) => p.blueprintId === active.id) ||
    null;
  const projectDrafts = savedForBlueprint
    ? drafts.filter((d) => d.projectId === savedForBlueprint.id)
    : [];

  return (
    <StudioComposerEditor
      key={`${active.id}:${effectiveForkDraft?.id ?? "live"}`}
      blueprint={active}
      initialProject={savedForBlueprint}
      forkSourceDraft={effectiveForkDraft}
      projectDrafts={projectDrafts}
      references={initialReferences}
      materials={initialMaterials}
      engineInfo={engineInfo}
      onProjectSaved={(saved) => {
        setProjects((prev) => {
          const exists = prev.some((p) => p.id === saved.id);
          return exists ? prev.map((p) => (p.id === saved.id ? saved : p)) : [saved, ...prev];
        });
      }}
      onDraftGenerated={(draft) => {
        setDrafts((prev) => [draft, ...prev.filter((d) => d.id !== draft.id)]);
      }}
    />
  );
}

interface EditorDraftState {
  projectId: string | null;
  title: string;
  references: ProjectReference[];
  zoneMaterials: ZoneMaterialMapping[];
  stylePreset: StylePreset;
  notes: string;
}

function StudioComposerEditor({
  blueprint,
  initialProject,
  forkSourceDraft,
  projectDrafts,
  references,
  materials,
  engineInfo,
  onProjectSaved,
  onDraftGenerated,
}: {
  blueprint: ProductBlueprint;
  initialProject: DesignProject | null;
  forkSourceDraft: DesignDraft | null;
  projectDrafts: DesignDraft[];
  references: ReferenceImage[];
  materials: MaterialSwatch[];
  engineInfo: ActiveEngineInfo;
  onProjectSaved: (saved: DesignProject) => void;
  onDraftGenerated: (draft: DesignDraft) => void;
}) {
  const { toast } = useToast();
  const [guide, setGuide] = useStoredValue<"shown" | "hidden">(GUIDE_KEY, "shown", isGuideState);
  const [forkBannerDismissed, setForkBannerDismissed] = useState(false);
  const [engineMode, setEngineMode] = useState<"auto" | "mock">(engineInfo.isLive ? "auto" : "mock");

  const [state, setState] = useState<EditorDraftState>(() => {
    if (forkSourceDraft) {
      const existingRefs = new Map((initialProject?.references ?? []).map((r) => [r.referenceId, r]));
      const hydratedRefs: ProjectReference[] = forkSourceDraft.selectedReferenceIds.map((refId, idx) => {
        const existing = existingRefs.get(refId);
        return (
          existing ?? {
            referenceId: refId,
            role: idx === 0 ? "silhouette" : "detail",
            isPrimary: idx === 0,
            pins: [],
          }
        );
      });
      return {
        projectId: initialProject?.id ?? forkSourceDraft.projectId,
        title: initialProject?.title ?? `Untitled ${blueprint.name}`,
        references: hydratedRefs,
        zoneMaterials: forkSourceDraft.zoneMaterials.map((z) => ({ ...z })),
        stylePreset: { ...DEFAULT_STYLE_PRESET, ...forkSourceDraft.stylePreset },
        notes: forkSourceDraft.notes,
      };
    }

    return {
      projectId: initialProject?.id ?? null,
      title: initialProject?.title ?? `Untitled ${blueprint.name}`,
      references: initialProject?.references ?? [],
      zoneMaterials: initialProject?.zoneMaterials ?? [],
      stylePreset: initialProject?.stylePreset
        ? { ...DEFAULT_STYLE_PRESET, ...initialProject.stylePreset }
        : DEFAULT_STYLE_PRESET,
      notes: initialProject?.notes ?? "",
    };
  });

  // Clean `?fromDraft=...` from URL once hydrated so refreshes load the latest saved state.
  useEffect(() => {
    if (!forkSourceDraft) return;
    const url = new URL(window.location.href);
    if (url.searchParams.has("fromDraft")) {
      url.searchParams.delete("fromDraft");
      window.history.replaceState(null, "", url);
    }
  }, [forkSourceDraft]);

  const [saveStatus, setSaveStatus] = useState<"saved" | "dirty" | "saving" | "error">("saved");
  const [showValidation, setShowValidation] = useState(false);

  // Phase 6 generation state
  const [generating, setGenerating] = useState(false);
  const [generationError, setGenerationError] = useState<{
    message: string;
    retryable?: boolean;
    cancelled?: boolean;
  } | null>(null);
  const [activeDraftId, setActiveDraftId] = useState<string | null>(projectDrafts[0]?.id ?? null);
  const abortRef = useRef<AbortController | null>(null);

  const referencesById = useMemo(() => new Map(references.map((r) => [r.id, r])), [references]);
  const materialsById = useMemo(() => new Map(materials.map((m) => [m.id, m])), [materials]);

  // Compile Design Brief live on every state change
  const brief = useMemo(
    () =>
      compileDesignBrief({
        projectTitle: state.title,
        blueprint,
        projectReferences: state.references,
        zoneMaterials: state.zoneMaterials,
        stylePreset: state.stylePreset,
        makerNotes: state.notes,
        referencesById,
        materialsById,
      }),
    [state, blueprint, referencesById, materialsById],
  );

  const persistProject = useCallback(
    async (snapshot: EditorDraftState, showToast = false): Promise<DesignProject | null> => {
      setSaveStatus("saving");
      try {
        const payload = {
          id: snapshot.projectId ?? undefined,
          title: snapshot.title.trim() || `Untitled ${blueprint.name}`,
          blueprintId: blueprint.id,
          references: snapshot.references,
          zoneMaterials: snapshot.zoneMaterials,
          stylePreset: snapshot.stylePreset,
          notes: snapshot.notes,
        };

        const url = snapshot.projectId
          ? `/api/projects/${encodeURIComponent(snapshot.projectId)}`
          : "/api/projects";
        const method = snapshot.projectId ? "PATCH" : "POST";

        const response = await fetch(url, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = (await response.json().catch(() => ({}))) as {
          project?: DesignProject;
          error?: string;
        };

        if (!response.ok || !data.project) {
          throw new Error(data.error || "Could not save project.");
        }

        const saved = data.project;
        setState((prev) => (prev.projectId === saved.id ? prev : { ...prev, projectId: saved.id }));
        setSaveStatus("saved");
        onProjectSaved(saved);

        if (showToast) {
          toast({
            title: "Project saved",
            description: `"${saved.title}" is persisted locally.`,
            variant: "success",
          });
        }
        return saved;
      } catch (err) {
        setSaveStatus("error");
        if (showToast) {
          toast({
            title: "Save failed",
            description: err instanceof Error ? err.message : "Could not save project.",
            variant: "error",
          });
        }
        return null;
      }
    },
    [blueprint.id, blueprint.name, onProjectSaved, toast],
  );

  // Debounced autosave whenever the draft becomes dirty.
  useEffect(() => {
    if (saveStatus !== "dirty") return;
    const timer = window.setTimeout(() => {
      void persistProject(state, false);
    }, 650);
    return () => window.clearTimeout(timer);
  }, [state, saveStatus, persistProject]);

  // Abort any in-flight generation on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const updateDraft = (updater: (prev: EditorDraftState) => EditorDraftState) => {
    setState(updater);
    setSaveStatus("dirty");
  };

  const handleCancelGeneration = () => {
    abortRef.current?.abort();
  };

  const handleGenerateClick = async () => {
    if (generating) return;

    if (!brief.compatibility.readyToGenerate) {
      setShowValidation(true);
      const missingNames = brief.compatibility.missingRequiredZones.map((z) => z.label).join(", ");
      toast({
        title: "Missing required zones",
        description: `Assign materials to: ${missingNames}.`,
        variant: "error",
      });
      return;
    }

    setShowValidation(false);
    setGenerationError(null);
    setGenerating(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetch("/api/drafts/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          projectId: state.projectId ?? undefined,
          engineMode: engineInfo.hasLiveKey ? engineMode : "mock",
          project: {
            id: state.projectId ?? undefined,
            title: state.title.trim() || `Untitled ${blueprint.name}`,
            blueprintId: blueprint.id,
            references: state.references,
            zoneMaterials: state.zoneMaterials,
            stylePreset: state.stylePreset,
            notes: state.notes,
          },
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        draft?: DesignDraft;
        project?: DesignProject;
        engine?: { id: string; label: string; isLive: boolean };
        error?: string;
        retryable?: boolean;
      };

      if (!response.ok || !payload.draft) {
        setGenerationError({
          message: payload.error || "Draft generation failed. Please try again.",
          retryable: payload.retryable ?? response.status >= 500,
        });
        toast({
          title: "Generation failed",
          description: payload.error || "Could not generate draft.",
          variant: "error",
        });
        return;
      }

      if (payload.project) {
        setState((prev) =>
          prev.projectId === payload.project!.id ? prev : { ...prev, projectId: payload.project!.id },
        );
        setSaveStatus("saved");
        onProjectSaved(payload.project);
      }

      onDraftGenerated(payload.draft);
      setActiveDraftId(payload.draft.id);
      toast({
        title: `Draft v${payload.draft.version} generated`,
        description: `Saved via ${payload.engine?.label ?? payload.draft.engineId}.`,
        variant: "success",
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setGenerationError({
          message: "Draft generation was cancelled before completion.",
          cancelled: true,
          retryable: true,
        });
        toast({ title: "Generation cancelled", description: "No draft version was saved." });
      } else {
        const message = err instanceof Error ? err.message : "Network error while generating draft.";
        setGenerationError({ message, retryable: true });
        toast({ title: "Generation failed", description: message, variant: "error" });
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setGenerating(false);
    }
  };

  const requiredZones = blueprint.zones.filter((z) => z.required);
  const filledRequired = requiredZones.length - brief.compatibility.missingRequiredZones.length;
  const heroRef = brief.structured.references[0] ?? null;
  const latestDraft = projectDrafts[0] ?? null;

  const guideSteps = [
    {
      id: "references",
      label: "References",
      hint: heroRef ? `Hero: ${heroRef.title}` : "Pick hero silhouette & cues",
      done: Boolean(heroRef),
    },
    {
      id: "zones",
      label: "Zone Swatches",
      hint: `${filledRequired}/${requiredZones.length} required zones assigned`,
      done: brief.compatibility.readyToGenerate,
    },
    {
      id: "settings",
      label: "Draft Settings",
      hint: `${state.stylePreset.renderMode} · ${FIDELITY_PROMPTS[state.stylePreset.creativeFreedom].label} fidelity`,
      done: true,
    },
    {
      id: "generate",
      label: "Generate Draft",
      hint: latestDraft
        ? `Latest: v${latestDraft.version} (${latestDraft.engineId})`
        : brief.compatibility.readyToGenerate
          ? "Ready to render v1"
          : "Complete required zones",
      done: Boolean(latestDraft),
    },
  ];

  const activeStepIndex = guideSteps.findIndex((s) => !s.done);

  return (
    <div className="mx-auto flex max-w-[96rem] flex-col gap-6">
      <PageHeader
        eyebrow={`Studio · ${blueprint.name}`}
        title={state.title.trim() || `Untitled ${blueprint.name}`}
        description={`${blueprint.zones.length} zones · ${filledRequired}/${requiredZones.length} required assigned · ${FIDELITY_PROMPTS[state.stylePreset.creativeFreedom].label.toLowerCase()} fidelity`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void persistProject(state, true)}
              disabled={saveStatus === "saving" || generating}
              leadingIcon={
                saveStatus === "saving" ? (
                  <Loader2 className="animate-spin" />
                ) : saveStatus === "saved" && state.projectId ? (
                  <Check />
                ) : (
                  <Save />
                )
              }
            >
              {saveStatus === "saving"
                ? "Saving…"
                : saveStatus === "saved" && state.projectId
                  ? "Saved"
                  : "Save project"}
            </Button>
            <Button
              leadingIcon={generating ? <Loader2 className="animate-spin" /> : <Wand2 />}
              onClick={() => void handleGenerateClick()}
              disabled={generating}
            >
              {generating ? "Generating…" : latestDraft ? `Generate v${latestDraft.version + 1}` : "Generate draft"}
            </Button>
          </div>
        }
      />

      {/* Project title + save bar */}
      <div className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-line bg-surface/80 px-4 py-3 xl:flex-row xl:flex-wrap xl:items-center xl:justify-between">
        <label className="flex min-w-0 flex-1 items-center gap-2.5">
          <span className="shrink-0 font-mono text-[11px] uppercase tracking-wider text-ink-subtle">
            Project title
          </span>
          <input
            type="text"
            value={state.title}
            onChange={(e) => updateDraft((p) => ({ ...p, title: e.target.value }))}
            maxLength={120}
            aria-label="Project title"
            className="h-9 min-w-[12rem] flex-1 rounded-[var(--radius-control)] border border-line-strong bg-surface-raised px-3 text-sm font-medium text-ink focus:border-accent focus:outline-none sm:max-w-md"
          />
        </label>
        <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
          {engineInfo.hasLiveKey ? (
            <div
              role="group"
              aria-label="Draft engine mode"
              className="flex rounded-full border border-line-strong bg-surface-sunken p-0.5"
            >
              <button
                type="button"
                aria-pressed={engineMode === "auto"}
                onClick={() => setEngineMode("auto")}
                className={cn(
                  "rounded-full px-2.5 py-0.5 font-mono text-[11px] font-medium transition-colors",
                  engineMode === "auto" ? "bg-accent text-on-accent" : "text-ink-muted hover:text-ink",
                )}
              >
                {engineInfo.label}
              </button>
              <button
                type="button"
                aria-pressed={engineMode === "mock"}
                onClick={() => setEngineMode("mock")}
                className={cn(
                  "rounded-full px-2.5 py-0.5 font-mono text-[11px] font-medium transition-colors",
                  engineMode === "mock" ? "bg-surface-raised text-ink shadow-soft" : "text-ink-muted hover:text-ink",
                )}
              >
                Mock
              </button>
            </div>
          ) : (
            <Badge
              variant="outline"
              mono
              title="Add GEMINI_API_KEY in .env.local and restart dev server to enable live Gemini product renders"
            >
              Engine: Mock (set GEMINI_API_KEY for live)
            </Badge>
          )}
          {latestDraft && (
            <Badge variant="accent" mono>
              {projectDrafts.length} draft{projectDrafts.length === 1 ? "" : "s"} · v{latestDraft.version}
            </Badge>
          )}
          <Badge variant={saveStatus === "error" ? "danger" : saveStatus === "dirty" ? "warning" : "neutral"} mono>
            {saveStatus === "saving"
              ? "Auto-saving…"
              : saveStatus === "dirty"
                ? "Unsaved changes"
                : saveStatus === "error"
                  ? "Save error"
                  : state.projectId
                    ? "Saved locally"
                    : "New draft"}
          </Badge>
        </div>
      </div>

      {/* Forked draft banner when arriving via "Duplicate & Tweak in Studio" */}
      {forkSourceDraft && !forkBannerDismissed && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-card)] border border-accent/40 bg-accent-soft/35 px-4 py-2.5 text-xs text-ink">
          <div className="flex items-center gap-2">
            <CopyPlus className="size-4 shrink-0 text-accent" />
            <span>
              Loaded snapshot from <strong className="font-mono">v{forkSourceDraft.version}</strong> — swap any swatch
              or setting and click <strong>Generate v{(latestDraft?.version ?? forkSourceDraft.version) + 1}</strong>{" "}
              to iterate without overwriting v{forkSourceDraft.version}.
            </span>
          </div>
          <Button
            size="icon"
            variant="ghost"
            aria-label="Dismiss banner"
            onClick={() => setForkBannerDismissed(true)}
            className="size-7"
          >
            <X className="size-3.5" />
          </Button>
        </div>
      )}

      {/* Required-zones validation banner when Generate clicked early */}
      {showValidation && !brief.compatibility.readyToGenerate && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-[var(--radius-card)] border border-danger/45 bg-danger-soft/65 px-4 py-3 text-sm text-danger"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-semibold">Complete required blueprint zones before generating</p>
            <p className="mt-0.5 text-xs">
              Missing required zones:{" "}
              <strong>{brief.compatibility.missingRequiredZones.map((z) => z.label).join(", ")}</strong>. Assign a
              material swatch to each highlighted row in the Zone Assignment Board.
            </p>
          </div>
        </div>
      )}

      {/* Generation error / cancel banner */}
      {generationError && (
        <div
          role="alert"
          className={cn(
            "flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-card)] border px-4 py-3 text-sm",
            generationError.cancelled
              ? "border-warning/45 bg-warning-soft/55 text-warning"
              : "border-danger/45 bg-danger-soft/65 text-danger",
          )}
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <div>
              <p className="font-semibold">
                {generationError.cancelled ? "Draft generation cancelled" : "Could not generate draft"}
              </p>
              <p className="mt-0.5 text-xs">{generationError.message}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {generationError.retryable && (
              <Button
                size="sm"
                variant="secondary"
                leadingIcon={<RefreshCw />}
                onClick={() => void handleGenerateClick()}
              >
                Try again
              </Button>
            )}
            <Button
              size="icon"
              variant="ghost"
              aria-label="Dismiss error"
              onClick={() => setGenerationError(null)}
              className="size-8"
            >
              <X className="size-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Guided collapsible step rail (spec 3.1 D) */}
      <section aria-label="Drafting steps" className="rounded-[var(--radius-card)] border border-line bg-surface/70">
        <div className="flex items-center justify-between px-4 py-2">
          <p className="font-mono text-xs uppercase tracking-wider text-ink-subtle">Guide</p>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setGuide(guide === "shown" ? "hidden" : "shown")}
            aria-expanded={guide === "shown"}
            trailingIcon={guide === "shown" ? <ChevronUp /> : <ChevronDown />}
          >
            {guide === "shown" ? "Hide steps" : "Show steps"}
          </Button>
        </div>
        {guide === "shown" && (
          <ol className="grid gap-2 px-4 pb-4 sm:grid-cols-2 lg:grid-cols-4">
            {guideSteps.map((step, i) => {
              const current = i === activeStepIndex;
              return (
                <li
                  key={step.id}
                  aria-current={current ? "step" : undefined}
                  className={cn(
                    "flex items-center gap-3 rounded-[var(--radius-control)] border px-3 py-2.5",
                    step.done
                      ? "border-success/35 bg-success-soft/35"
                      : current
                        ? "border-accent/40 bg-accent-soft/60"
                        : "border-line bg-surface",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-7 shrink-0 items-center justify-center rounded-full font-mono text-xs font-semibold",
                      step.done
                        ? "bg-success text-on-accent"
                        : current
                          ? "bg-accent text-on-accent"
                          : "bg-surface-sunken text-ink-subtle",
                    )}
                  >
                    {step.done ? <Check className="size-3.5" /> : i + 1}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-ink">{step.label}</span>
                    <span className="block truncate text-xs text-ink-muted">{step.hint}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {/* Split-screen workspace: Reference Tray | Center Stage + Settings + Brief | Zone Assignment Board */}
      <div className="grid gap-5 xl:grid-cols-[18rem_minmax(0,1fr)_22rem] xl:items-start">
        {/* Left: Reference Tray */}
        <div className="order-2 min-w-0 xl:order-1">
          <ReferenceTray
            blueprintCategory={blueprint.category}
            allReferences={references}
            selected={state.references}
            onChange={(nextRefs) => updateDraft((p) => ({ ...p, references: nextRefs }))}
          />
        </div>

        {/* Center: Draft Preview Stage + Draft Settings + Compiled Brief Inspector */}
        <div className="order-1 flex min-w-0 flex-col gap-5 xl:order-2">
          <DraftPreviewStage
            blueprint={blueprint}
            brief={brief}
            materialsById={materialsById}
            drafts={projectDrafts}
            activeDraftId={activeDraftId}
            onSelectDraft={setActiveDraftId}
            generating={generating}
            onCancelGeneration={handleCancelGeneration}
          />

          <DraftSettingsPanel
            blueprint={blueprint}
            stylePreset={state.stylePreset}
            makerNotes={state.notes}
            onStylePresetChange={(stylePreset) => updateDraft((p) => ({ ...p, stylePreset }))}
            onMakerNotesChange={(notes) => updateDraft((p) => ({ ...p, notes }))}
          />

          <DesignBriefInspector brief={brief} />
        </div>

        {/* Right: Blueprint-driven Zone Assignment Board */}
        <div className="order-3 min-w-0">
          <ZoneAssignmentBoard
            blueprint={blueprint}
            allMaterials={materials}
            zoneMaterials={state.zoneMaterials}
            highlightMissing={showValidation}
            onChange={(zoneMaterials) => updateDraft((p) => ({ ...p, zoneMaterials }))}
          />
        </div>
      </div>
    </div>
  );
}
