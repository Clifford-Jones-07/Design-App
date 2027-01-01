/* eslint-disable @next/next/no-img-element */
"use client";

import {
  Columns2,
  CopyPlus,
  Eye,
  FileSpreadsheet,
  History,
  Images,
  PenTool,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useBlueprints } from "@/components/layout/blueprint-context";
import { CategoryIcon } from "@/components/layout/category-icon";
import { Badge, Button, ButtonLink, Card, EmptyState, PageHeader, useToast } from "@/components/ui";
import { CATEGORY_META } from "@/data/categories";
import { CURATION_STATUS_LABELS } from "@/lib/drafts";
import { cn } from "@/lib/utils/cn";
import {
  DRAFT_CURATION_STATUSES,
  PRODUCT_CATEGORIES,
  type DesignDraft,
  type DesignProject,
  type DraftCurationStatus,
  type MaterialSwatch,
  type ProductBlueprint,
  type ProductCategory,
  type ReferenceImage,
} from "@/types";
import { DraftCompareView } from "./draft-compare-view";
import { DraftDetailModal } from "./draft-detail-modal";
import { SpecSheetModal } from "./spec-sheet-modal";

export type GalleryTab = "drafts" | "compare";

export interface GalleryViewProps {
  initialTab: GalleryTab;
  initialDrafts: DesignDraft[];
  initialProjects: DesignProject[];
  initialReferences: ReferenceImage[];
  initialMaterials: MaterialSwatch[];
}

const STATUS_BADGE_VARIANT: Record<DraftCurationStatus, "neutral" | "accent" | "success" | "kraft"> = {
  draft: "neutral",
  shortlisted: "accent",
  finalized: "kraft",
  built: "success",
};

/**
 * Draft Gallery, Comparison & Maker Spec Sheet Export view (`/gallery`).
 */
export function GalleryView({
  initialTab,
  initialDrafts,
  initialProjects,
  initialReferences,
  initialMaterials,
}: GalleryViewProps) {
  const { blueprints } = useBlueprints();
  const { toast } = useToast();

  const [tab, setTab] = useState<GalleryTab>(initialTab);
  const [drafts, setDrafts] = useState<DesignDraft[]>(initialDrafts);
  const [categoryFilter, setCategoryFilter] = useState<"all" | ProductCategory>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | DraftCurationStatus>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [auditingDraftId, setAuditingDraftId] = useState<string | null>(null);
  const [specDraftId, setSpecDraftId] = useState<string | null>(null);
  const [comparePair, setComparePair] = useState<[string, string] | null>(null);

  const projectsById = useMemo(() => new Map(initialProjects.map((p) => [p.id, p])), [initialProjects]);
  const blueprintsById = useMemo(() => new Map(blueprints.map((b) => [b.id, b])), [blueprints]);
  const referencesById = useMemo(() => new Map(initialReferences.map((r) => [r.id, r])), [initialReferences]);
  const materialsById = useMemo(() => new Map(initialMaterials.map((m) => [m.id, m])), [initialMaterials]);

  const switchTab = (next: GalleryTab) => {
    setTab(next);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    window.history.replaceState(null, "", url);
  };

  const handleStatusChange = async (draftId: string, nextStatus: DraftCurationStatus) => {
    const response = await fetch(`/api/drafts/${encodeURIComponent(draftId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ curationStatus: nextStatus }),
    });
    const payload = (await response.json().catch(() => ({}))) as { draft?: DesignDraft; error?: string };
    if (!response.ok || !payload.draft) {
      toast({
        title: "Status update failed",
        description: payload.error || "Could not update draft status.",
        variant: "error",
      });
      return;
    }
    setDrafts((prev) => prev.map((d) => (d.id === draftId ? payload.draft! : d)));
    toast({
      title: `Marked v${payload.draft.version} as ${CURATION_STATUS_LABELS[nextStatus]}`,
    });
  };

  const handleDeleted = (deletedId: string) => {
    setDrafts((prev) => prev.filter((d) => d.id !== deletedId));
    if (auditingDraftId === deletedId) setAuditingDraftId(null);
    if (specDraftId === deletedId) setSpecDraftId(null);
  };

  const statusCounts = useMemo(() => {
    const map: Record<DraftCurationStatus, number> = {
      draft: 0,
      shortlisted: 0,
      finalized: 0,
      built: 0,
    };
    for (const d of drafts) {
      map[d.curationStatus] = (map[d.curationStatus] ?? 0) + 1;
    }
    return map;
  }, [drafts]);

  const filteredDrafts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return drafts.filter((d) => {
      const project = projectsById.get(d.projectId);
      const bp = project ? blueprintsById.get(project.blueprintId) : undefined;
      if (categoryFilter !== "all" && bp?.category !== categoryFilter) return false;
      if (statusFilter !== "all" && d.curationStatus !== statusFilter) return false;
      if (!q) return true;
      if (project?.title.toLowerCase().includes(q)) return true;
      if (bp?.name.toLowerCase().includes(q)) return true;
      if (`v${d.version}`.includes(q)) return true;
      if (d.notes.toLowerCase().includes(q)) return true;
      if (
        d.zoneMaterials.some((zm) =>
          materialsById.get(zm.materialId)?.name.toLowerCase().includes(q),
        )
      ) {
        return true;
      }
      return false;
    });
  }, [drafts, projectsById, blueprintsById, materialsById, categoryFilter, statusFilter, searchQuery]);

  // Group filtered drafts by project (newest draft activity first)
  const groupedProjects = useMemo(() => {
    const groups = new Map<
      string,
      { project: DesignProject | null; blueprint: ProductBlueprint | null; drafts: DesignDraft[] }
    >();
    for (const draft of filteredDrafts) {
      const existing = groups.get(draft.projectId);
      if (existing) {
        existing.drafts.push(draft);
      } else {
        const project = projectsById.get(draft.projectId) ?? null;
        const blueprint = project ? (blueprintsById.get(project.blueprintId) ?? null) : null;
        groups.set(draft.projectId, { project, blueprint, drafts: [draft] });
      }
    }
    return [...groups.entries()].map(([projectId, group]) => ({
      projectId,
      project: group.project,
      blueprint: group.blueprint,
      drafts: [...group.drafts].sort((a, b) => b.version - a.version),
    }));
  }, [filteredDrafts, projectsById, blueprintsById]);

  const auditingDraft = drafts.find((d) => d.id === auditingDraftId) ?? null;
  const auditingProject = auditingDraft ? (projectsById.get(auditingDraft.projectId) ?? null) : null;
  const auditingBlueprint = auditingProject
    ? (blueprintsById.get(auditingProject.blueprintId) ?? null)
    : null;

  const specDraft = drafts.find((d) => d.id === specDraftId) ?? null;
  const specProject = specDraft ? (projectsById.get(specDraft.projectId) ?? null) : null;
  const specBlueprint = specProject ? (blueprintsById.get(specProject.blueprintId) ?? null) : null;

  const hasFilters = categoryFilter !== "all" || statusFilter !== "all" || searchQuery.trim().length > 0;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-7">
      <PageHeader
        eyebrow="Gallery"
        title="Drafts & iteration history"
        description="Every generated draft is saved as a numbered version. Audit inputs, compare v1 vs v2 side by side, or export a Maker Spec Sheet."
        actions={
          <ButtonLink href="/studio" leadingIcon={<PenTool />}>
            Open Studio
          </ButtonLink>
        }
      />

      {/* Top view switcher */}
      <div
        role="tablist"
        aria-label="Gallery views"
        className="flex gap-1 overflow-x-auto shadow-[inset_0_-1px_0_var(--line)]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "drafts"}
          onClick={() => switchTab("drafts")}
          className={cn(
            "inline-flex h-11 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 text-sm font-medium transition-colors sm:px-4 [&_svg]:size-4",
            tab === "drafts"
              ? "border-accent text-ink"
              : "border-transparent text-ink-muted hover:border-line-strong hover:text-ink",
          )}
        >
          <History />
          All drafts
          <Badge variant="neutral" mono className="px-1.5">
            {drafts.length}
          </Badge>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === "compare"}
          onClick={() => switchTab("compare")}
          className={cn(
            "inline-flex h-11 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 text-sm font-medium transition-colors sm:px-4 [&_svg]:size-4",
            tab === "compare"
              ? "border-accent text-ink"
              : "border-transparent text-ink-muted hover:border-line-strong hover:text-ink",
          )}
        >
          <Columns2 />
          Compare
        </button>
      </div>

      {tab === "drafts" ? (
        <div className="flex flex-col gap-6">
          {/* Category, Status & Search Filters */}
          {drafts.length > 0 && (
            <div className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-line bg-surface/80 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                {/* Product category pills */}
                <div role="group" aria-label="Filter drafts by product category" className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    aria-pressed={categoryFilter === "all"}
                    onClick={() => setCategoryFilter("all")}
                    className={cn(
                      "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors",
                      categoryFilter === "all"
                        ? "border-accent bg-accent text-on-accent"
                        : "border-line-strong bg-surface-raised text-ink-muted hover:text-ink",
                    )}
                  >
                    All products
                  </button>
                  {PRODUCT_CATEGORIES.map((catId) => {
                    const meta = CATEGORY_META[catId];
                    const active = categoryFilter === catId;
                    return (
                      <button
                        key={catId}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setCategoryFilter(catId)}
                        className={cn(
                          "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors [&_svg]:size-3.5",
                          active
                            ? "border-accent bg-accent text-on-accent"
                            : "border-line-strong bg-surface-raised text-ink-muted hover:text-ink",
                        )}
                      >
                        <CategoryIcon icon={meta.icon} />
                        {meta.label}
                      </button>
                    );
                  })}
                </div>

                {/* Search */}
                <div className="relative w-full sm:w-72">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search drafts, materials…"
                    aria-label="Search drafts"
                    className="h-9 w-full rounded-[var(--radius-control)] border border-line-strong bg-surface-raised pl-9 pr-8 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="Clear draft search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-ink-subtle hover:text-ink"
                    >
                      <X className="size-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Status chips */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                <div role="group" aria-label="Filter drafts by curation status" className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 font-mono text-[11px] uppercase tracking-wider text-ink-subtle">
                    Status:
                  </span>
                  <button
                    type="button"
                    aria-pressed={statusFilter === "all"}
                    onClick={() => setStatusFilter("all")}
                    className={cn(
                      "inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs font-medium transition-colors",
                      statusFilter === "all"
                        ? "border-accent bg-accent-soft text-accent"
                        : "border-line bg-surface-raised text-ink-muted hover:text-ink",
                    )}
                  >
                    All <span className="font-mono text-[10px]">{drafts.length}</span>
                  </button>
                  {DRAFT_CURATION_STATUSES.map((status) => {
                    const active = statusFilter === status;
                    return (
                      <button
                        key={status}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setStatusFilter(status)}
                        className={cn(
                          "inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs font-medium transition-colors",
                          active
                            ? "border-accent bg-accent-soft text-accent"
                            : "border-line bg-surface-raised text-ink-muted hover:text-ink",
                        )}
                      >
                        {CURATION_STATUS_LABELS[status]}
                        <span className="font-mono text-[10px]">{statusCounts[status]}</span>
                      </button>
                    );
                  })}
                </div>

                {hasFilters && (
                  <Button
                    size="sm"
                    variant="ghost"
                    leadingIcon={<RotateCcw />}
                    onClick={() => {
                      setCategoryFilter("all");
                      setStatusFilter("all");
                      setSearchQuery("");
                    }}
                  >
                    Reset
                  </Button>
                )}
              </div>
            </div>
          )}

          {/* Grouped by project */}
          {drafts.length === 0 ? (
            <EmptyState
              icon={<Images />}
              title="No drafts yet"
              description="Generate your first draft in the Studio. Versions (v1, v2, …) will be grouped by project here."
              action={
                <ButtonLink href="/studio" leadingIcon={<PenTool />}>
                  Go to Studio
                </ButtonLink>
              }
            />
          ) : groupedProjects.length === 0 ? (
            <EmptyState
              icon={<Search />}
              title="No matching drafts"
              description="Try clearing your category, status, or search filter."
              action={
                <Button
                  variant="secondary"
                  leadingIcon={<RotateCcw />}
                  onClick={() => {
                    setCategoryFilter("all");
                    setStatusFilter("all");
                    setSearchQuery("");
                  }}
                >
                  Clear filters
                </Button>
              }
            />
          ) : (
            <div className="flex flex-col gap-8">
              {groupedProjects.map(({ projectId, project, blueprint, drafts: groupDrafts }) => {
                const canCompareGroup = groupDrafts.length >= 2;
                const latestTwo: [string, string] | null = canCompareGroup
                  ? [groupDrafts[1].id, groupDrafts[0].id]
                  : null;
                const categoryMeta = blueprint ? CATEGORY_META[blueprint.category] : null;

                return (
                  <section key={projectId} className="flex flex-col gap-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-xl font-semibold text-ink">
                          {project?.title ?? `Project ${projectId.slice(0, 8)}`}
                        </h2>
                        {blueprint && <Badge variant="outline">{blueprint.name}</Badge>}
                        {categoryMeta && <Badge variant="neutral">{categoryMeta.label}</Badge>}
                        <Badge variant="kraft" mono>
                          {groupDrafts.length} version{groupDrafts.length === 1 ? "" : "s"}
                        </Badge>
                      </div>

                      {latestTwo && (
                        <Button
                          size="sm"
                          variant="secondary"
                          leadingIcon={<Columns2 />}
                          onClick={() => {
                            setComparePair(latestTwo);
                            switchTab("compare");
                          }}
                        >
                          Compare v{groupDrafts[1].version} vs v{groupDrafts[0].version}
                        </Button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                      {groupDrafts.map((draft) => {
                        const swatchHexes = draft.zoneMaterials
                          .map((zm) => materialsById.get(zm.materialId)?.colorPalette[0]?.hex)
                          .filter((hex): hex is string => Boolean(hex));

                        return (
                          <Card
                            key={draft.id}
                            data-draft-version={`v${draft.version}`}
                            className="flex flex-col overflow-hidden transition-all hover:border-line-strong hover:shadow-lifted"
                          >
                            {/* Slim card header bar so version/status badges never overlap image artwork */}
                            <div className="flex items-center justify-between gap-2 border-b border-line bg-surface-sunken/40 px-3.5 py-2">
                              <div className="flex items-center gap-1.5">
                                <Badge variant="accent" mono>
                                  v{draft.version}
                                </Badge>
                                <span className="font-mono text-[11px] text-ink-subtle">
                                  {draft.engineId}
                                </span>
                              </div>
                              <Badge variant={STATUS_BADGE_VARIANT[draft.curationStatus]}>
                                {CURATION_STATUS_LABELS[draft.curationStatus]}
                              </Badge>
                            </div>

                            {/* Clickable preview -> Audit Detail modal */}
                            <button
                              type="button"
                              onClick={() => setAuditingDraftId(draft.id)}
                              className="group relative aspect-[3/2] w-full overflow-hidden border-b border-line bg-swatch-surround/25 text-left"
                            >
                              {draft.outputImageUrl ? (
                                <img
                                  src={draft.outputImageUrl}
                                  alt={`${project?.title ?? "Draft"} v${draft.version}`}
                                  loading="lazy"
                                  className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.02]"
                                />
                              ) : (
                                <div className="flex h-full items-center justify-center text-xs text-ink-subtle">
                                  No preview
                                </div>
                              )}
                            </button>

                            {/* Dominant assigned-zone color strip */}
                            {swatchHexes.length > 0 && (
                              <div className="flex h-2 w-full border-b border-line">
                                {swatchHexes.map((hex, i) => (
                                  <span key={`${hex}-${i}`} style={{ backgroundColor: hex }} className="flex-1" />
                                ))}
                              </div>
                            )}

                            {/* Metadata + inline status selector */}
                            <div className="flex flex-1 flex-col gap-3 p-4">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-[11px] text-ink-subtle">
                                  {draft.stylePreset.renderMode} · {draft.stylePreset.creativeFreedom}
                                </span>
                                <select
                                  aria-label={`Status for v${draft.version}`}
                                  value={draft.curationStatus}
                                  onChange={(e) =>
                                    void handleStatusChange(draft.id, e.target.value as DraftCurationStatus)
                                  }
                                  className="h-7 rounded-md border border-line-strong bg-surface-raised px-2 text-xs font-medium text-ink focus:border-accent focus:outline-none"
                                >
                                  {DRAFT_CURATION_STATUSES.map((s) => (
                                    <option key={s} value={s}>
                                      {CURATION_STATUS_LABELS[s]}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <p className="line-clamp-2 text-xs text-ink-muted">
                                {draft.notes || `${draft.zoneMaterials.length} assigned zones · ${draft.engineId}`}
                              </p>

                              {/* Quick actions */}
                              <div className="mt-auto flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  leadingIcon={<Eye />}
                                  onClick={() => setAuditingDraftId(draft.id)}
                                >
                                  Audit
                                </Button>
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  leadingIcon={<FileSpreadsheet />}
                                  onClick={() => setSpecDraftId(draft.id)}
                                >
                                  Spec Sheet
                                </Button>
                                <ButtonLink
                                  href={`/studio?fromDraft=${encodeURIComponent(draft.id)}`}
                                  size="sm"
                                  variant="ghost"
                                  leadingIcon={<CopyPlus />}
                                  className="ml-auto"
                                >
                                  Duplicate &amp; Tweak
                                </ButtonLink>
                              </div>
                            </div>
                          </Card>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <DraftCompareView
          drafts={drafts}
          projectsById={projectsById}
          blueprintsById={blueprintsById}
          referencesById={referencesById}
          materialsById={materialsById}
          initialPair={comparePair}
          onInspectDraft={(d) => setAuditingDraftId(d.id)}
          onOpenSpecSheet={(d) => setSpecDraftId(d.id)}
        />
      )}

      {/* Draft Detail & Audit Modal */}
      <DraftDetailModal
        draft={auditingDraft}
        project={auditingProject}
        blueprint={auditingBlueprint}
        referencesById={referencesById}
        materialsById={materialsById}
        onClose={() => setAuditingDraftId(null)}
        onStatusChange={handleStatusChange}
        onDeleted={handleDeleted}
        onOpenSpecSheet={(d) => setSpecDraftId(d.id)}
      />

      {/* Maker Spec Sheet Modal */}
      <SpecSheetModal
        draft={specDraft}
        project={specProject}
        blueprint={specBlueprint}
        referencesById={referencesById}
        materialsById={materialsById}
        onClose={() => setSpecDraftId(null)}
      />
    </div>
  );
}
