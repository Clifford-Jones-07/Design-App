/* eslint-disable @next/next/no-img-element */
"use client";

import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Save,
  Sparkles,
  Wand2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useBlueprints } from "@/components/layout/blueprint-context";
import { Badge, Button, Card, EmptyState, Modal, PageHeader, useToast } from "@/components/ui";
import { MATERIAL_TYPE_META } from "@/data/materials";
import { compileDesignBrief, FIDELITY_PROMPTS } from "@/lib/composer";
import { cn } from "@/lib/utils/cn";
import { useStoredValue } from "@/lib/utils/local-store";
import {
  DEFAULT_STYLE_PRESET,
  type DesignProject,
  type MaterialSwatch,
  type ProductBlueprint,
  type ProjectReference,
  type ReferenceImage,
  type StylePreset,
  type ZoneMaterialMapping,
} from "@/types";
import { DesignBriefInspector } from "./design-brief-inspector";
import { DraftSettingsPanel } from "./draft-settings-panel";
import { ReferenceTray } from "./reference-tray";
import { ZoneAssignmentBoard } from "./zone-assignment-board";

const GUIDE_KEY = "mtd-studio-guide";
const isGuideState = (v: string): v is "shown" | "hidden" => v === "shown" || v === "hidden";

export interface StudioWorkspaceProps {
  initialReferences: ReferenceImage[];
  initialMaterials: MaterialSwatch[];
  initialProjects: DesignProject[];
}

/**
 * Interactive Design Composer Workspace (spec 3.1 D):
 * Blueprint-driven wrapper that keys the inner editor by active blueprint ID so
 * switching blueprints cleanly loads the right saved project without effect cascades.
 */
export function StudioWorkspace({
  initialReferences,
  initialMaterials,
  initialProjects,
}: StudioWorkspaceProps) {
  const { active } = useBlueprints();
  const [projects, setProjects] = useState<DesignProject[]>(initialProjects);

  if (!active) {
    return (
      <EmptyState
        title="No blueprints registered"
        description="Add a blueprint JSON file in src/blueprints and register it to start composing."
      />
    );
  }

  const savedForBlueprint = projects.find((p) => p.blueprintId === active.id) ?? null;

  return (
    <StudioComposerEditor
      key={active.id}
      blueprint={active}
      initialProject={savedForBlueprint}
      references={initialReferences}
      materials={initialMaterials}
      onProjectSaved={(saved) => {
        setProjects((prev) => {
          const exists = prev.some((p) => p.id === saved.id);
          return exists ? prev.map((p) => (p.id === saved.id ? saved : p)) : [saved, ...prev];
        });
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
  references,
  materials,
  onProjectSaved,
}: {
  blueprint: ProductBlueprint;
  initialProject: DesignProject | null;
  references: ReferenceImage[];
  materials: MaterialSwatch[];
  onProjectSaved: (saved: DesignProject) => void;
}) {
  const { toast } = useToast();
  const [guide, setGuide] = useStoredValue<"shown" | "hidden">(GUIDE_KEY, "shown", isGuideState);

  const [state, setState] = useState<EditorDraftState>(() => ({
    projectId: initialProject?.id ?? null,
    title: initialProject?.title ?? `Untitled ${blueprint.name}`,
    references: initialProject?.references ?? [],
    zoneMaterials: initialProject?.zoneMaterials ?? [],
    stylePreset: initialProject?.stylePreset
      ? { ...DEFAULT_STYLE_PRESET, ...initialProject.stylePreset }
      : DEFAULT_STYLE_PRESET,
    notes: initialProject?.notes ?? "",
  }));

  const [saveStatus, setSaveStatus] = useState<"saved" | "dirty" | "saving" | "error">(
    initialProject ? "saved" : "saved",
  );
  const [showValidation, setShowValidation] = useState(false);
  const [phase6ModalOpen, setPhase6ModalOpen] = useState(false);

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

  const updateDraft = (updater: (prev: EditorDraftState) => EditorDraftState) => {
    setState(updater);
    setSaveStatus("dirty");
  };

  const handleGenerateClick = async () => {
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
    if (saveStatus === "dirty" || !state.projectId) {
      await persistProject(state, false);
    }
    setPhase6ModalOpen(true);
  };

  const requiredZones = blueprint.zones.filter((z) => z.required);
  const filledRequired = requiredZones.length - brief.compatibility.missingRequiredZones.length;
  const heroRef = brief.structured.references[0] ?? null;
  const assignedZones = brief.structured.zones.filter((z) => z.assignedMaterial !== null);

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
      label: "Compile & Generate",
      hint: brief.compatibility.readyToGenerate ? "Ready for Phase 6 Engine" : "Complete required zones",
      done: false,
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
              disabled={saveStatus === "saving"}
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
            <Button leadingIcon={<Wand2 />} onClick={() => void handleGenerateClick()}>
              Generate draft
            </Button>
          </div>
        }
      />

      {/* Project title + save bar */}
      <div className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-line bg-surface/80 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <label className="flex flex-1 items-center gap-2.5">
          <span className="shrink-0 font-mono text-[11px] uppercase tracking-wider text-ink-subtle">
            Project title
          </span>
          <input
            type="text"
            value={state.title}
            onChange={(e) => updateDraft((p) => ({ ...p, title: e.target.value }))}
            maxLength={120}
            aria-label="Project title"
            className="h-9 w-full max-w-md rounded-[var(--radius-control)] border border-line-strong bg-surface-raised px-3 text-sm font-medium text-ink focus:border-accent focus:outline-none"
          />
        </label>
        <div className="flex items-center gap-2 text-xs text-ink-muted">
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

      {/* Split-screen workspace: Reference Tray | Center Canvas + Settings + Brief | Zone Assignment Board */}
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

        {/* Center: Live Composition Stage + Draft Settings + Compiled Brief Inspector */}
        <div className="order-1 flex min-w-0 flex-col gap-5 xl:order-2">
          {/* Live Composition Preview Stage */}
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
              <div className="flex items-center gap-2">
                <Sparkles className="size-4 text-accent" />
                <span className="text-sm font-semibold text-ink">Composition Preview</span>
              </div>
              <Badge variant={brief.compatibility.readyToGenerate ? "success" : "outline"} mono>
                {brief.compatibility.readyToGenerate
                  ? "All required zones ready"
                  : `${brief.compatibility.missingRequiredZones.length} required remaining`}
              </Badge>
            </div>

            <div className="grid gap-4 bg-swatch-surround/25 p-4 md:grid-cols-[1.1fr_1fr]">
              {/* Hero reference preview */}
              <div className="flex flex-col overflow-hidden rounded-[var(--radius-control)] border border-line bg-surface">
                <div className="aspect-[4/3] w-full bg-swatch-surround/25">
                  {heroRef ? (
                    <img
                      src={heroRef.imageUrl}
                      alt={heroRef.title}
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center p-4 text-center text-xs text-ink-subtle">
                      Pick a primary hero reference in the Reference Tray
                    </div>
                  )}
                </div>
                <div className="border-t border-line px-3 py-2">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                    Hero Silhouette
                  </p>
                  <p className="truncate text-xs font-semibold text-ink">
                    {heroRef ? heroRef.title : "Blueprint proportions only"}
                  </p>
                </div>
              </div>

              {/* Assigned zone swatch summary */}
              <div className="flex flex-col justify-between gap-3 rounded-[var(--radius-control)] border border-line bg-surface p-3.5">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                    Assigned Zone Swatches ({assignedZones.length}/{blueprint.zones.length})
                  </p>
                  {assignedZones.length > 0 ? (
                    <ul className="mt-2 space-y-2">
                      {assignedZones.map((z) => {
                        const mat = materialsById.get(z.assignedMaterial!.id);
                        return (
                          <li key={z.zoneId} className="flex items-center gap-2 text-xs">
                            <span className="size-7 shrink-0 overflow-hidden rounded border border-line bg-swatch-surround/25">
                              {mat && (
                                <img
                                  src={mat.thumbnailUrl ?? mat.photoUrl}
                                  alt={mat.name}
                                  className="h-full w-full object-cover"
                                />
                              )}
                            </span>
                            <div className="min-w-0 flex-1">
                              <span className="block truncate font-semibold text-ink">{z.label}</span>
                              <span className="block truncate text-[11px] text-ink-muted">
                                {z.assignedMaterial!.name}
                              </span>
                            </div>
                            <div className="flex shrink-0 gap-0.5">
                              {z.assignedMaterial!.dominantHexes.slice(0, 3).map((hex) => (
                                <span
                                  key={hex}
                                  title={hex}
                                  style={{ backgroundColor: hex }}
                                  className="size-3.5 rounded-full border border-ink/20"
                                />
                              ))}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="mt-3 text-xs text-ink-muted">
                      Assign material swatches on the right to see your zone colorway assemble live.
                    </p>
                  )}
                </div>

                <div className="border-t border-line pt-2.5 text-[11px] text-ink-subtle">
                  Phase 6 <span className="font-mono">DraftEngine</span> will render this brief into visual drafts.
                </div>
              </div>
            </div>
          </Card>

          {/* Draft Settings */}
          <DraftSettingsPanel
            blueprint={blueprint}
            stylePreset={state.stylePreset}
            makerNotes={state.notes}
            onStylePresetChange={(stylePreset) => updateDraft((p) => ({ ...p, stylePreset }))}
            onMakerNotesChange={(notes) => updateDraft((p) => ({ ...p, notes }))}
          />

          {/* Live Compiled Design Brief Inspector */}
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

      {/* Phase 6 Engine Readiness Preview Modal (no live AI calls yet) */}
      <Modal
        open={phase6ModalOpen}
        onOpenChange={setPhase6ModalOpen}
        title="Ready for Phase 6 Engine"
        description="All required blueprint zones are validated and your Design Brief is compiled."
        className="w-[min(46rem,calc(100vw-2rem))]"
        footer={
          <Button onClick={() => setPhase6ModalOpen(false)}>Back to Studio</Button>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="flex items-start gap-2.5 rounded-[var(--radius-control)] border border-success/35 bg-success-soft/45 px-3.5 py-3 text-sm text-success">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            <div>
              <p className="font-semibold">
                {blueprint.name} brief validated &amp; saved
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">
                Live image generation is deferred to Phase 6 (<span className="font-mono">DraftEngine</span>).
                Below is the exact payload queued for generation.
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-[var(--radius-control)] border border-line bg-surface-raised p-3">
              <p className="font-mono text-[11px] uppercase tracking-wider text-ink-subtle">
                References ({brief.structured.references.length})
              </p>
              <p className="mt-1 text-sm font-semibold text-ink">
                {heroRef ? heroRef.title : "Blueprint proportions only"}
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">
                {brief.structured.draftSettings.renderMode} · {brief.structured.draftSettings.angles.length} view
                angle{brief.structured.draftSettings.angles.length === 1 ? "" : "s"} ·{" "}
                {FIDELITY_PROMPTS[brief.structured.draftSettings.creativeFreedom].label} fidelity
              </p>
            </div>

            <div className="rounded-[var(--radius-control)] border border-line bg-surface-raised p-3">
              <p className="font-mono text-[11px] uppercase tracking-wider text-ink-subtle">
                Assigned Zones ({assignedZones.length}/{blueprint.zones.length})
              </p>
              <ul className="mt-1 space-y-0.5 text-xs text-ink-muted">
                {assignedZones.map((z) => (
                  <li key={z.zoneId} className="truncate">
                    <span className="font-medium text-ink">{z.label}:</span> {z.assignedMaterial!.name} (
                    {MATERIAL_TYPE_META[z.assignedMaterial!.materialType as keyof typeof MATERIAL_TYPE_META]?.label ??
                      z.assignedMaterial!.materialType}
                    )
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <pre className="max-h-60 overflow-auto rounded-[var(--radius-control)] border border-line bg-surface-sunken/70 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap text-ink">
            {brief.prompt}
          </pre>
        </div>
      </Modal>
    </div>
  );
}
