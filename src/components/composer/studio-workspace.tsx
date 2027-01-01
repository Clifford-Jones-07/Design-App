"use client";

import { ChevronDown, ChevronUp, Images, Layers, RotateCw, Sparkles, Wand2 } from "lucide-react";
import type { ReactNode } from "react";
import { useBlueprints } from "@/components/layout/blueprint-context";
import { Badge, Button, ButtonLink, Card, CardContent, CardHeader, CardTitle, EmptyState, PageHeader } from "@/components/ui";
import { cn } from "@/lib/utils/cn";
import { useStoredValue } from "@/lib/utils/local-store";
import { RENDER_MODES, type BlueprintZone, type RenderMode } from "@/types";

const STEPS = [
  { id: "references", label: "References", hint: "Pick inspiration & tag roles" },
  { id: "materials", label: "Materials", hint: "Choose swatches on hand" },
  { id: "zones", label: "Zones", hint: "Assign a material to each zone" },
  { id: "generate", label: "Generate", hint: "Render & compare drafts" },
] as const;

const RENDER_LABEL: Record<RenderMode, string> = {
  photoreal: "Photoreal",
  sketch: "Sketch",
  "technical-spec": "Tech spec",
};

const GUIDE_KEY = "mtd-studio-guide";
const isGuideState = (v: string): v is "shown" | "hidden" => v === "shown" || v === "hidden";

/** Design Composer frame (spec 3.1 D): guided step rail + split-screen workspace. */
export function StudioWorkspace() {
  const { active } = useBlueprints();
  const [guide, setGuide] = useStoredValue<"shown" | "hidden">(GUIDE_KEY, "shown", isGuideState);

  if (!active) {
    return (
      <EmptyState
        title="No blueprints registered"
        description="Add a blueprint JSON file in src/blueprints and register it to start composing."
      />
    );
  }

  const requiredCount = active.zones.filter((z) => z.required).length;

  return (
    <div className="mx-auto flex max-w-[96rem] flex-col gap-6">
      <PageHeader
        eyebrow="Studio · Untitled project"
        title={`${active.name} draft`}
        description={`${active.zones.length} zones · ${requiredCount} required · strict material fidelity`}
        actions={
          <Button leadingIcon={<Wand2 />} disabled title="Assign all required zones first">
            Generate draft
          </Button>
        }
      />

      {/* Guided step rail */}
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
            {STEPS.map((step, i) => (
              <li
                key={step.id}
                aria-current={i === 0 ? "step" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-[var(--radius-control)] border px-3 py-2.5",
                  i === 0 ? "border-accent/40 bg-accent-soft/60" : "border-line bg-surface",
                )}
              >
                <span
                  className={cn(
                    "flex size-7 shrink-0 items-center justify-center rounded-full font-mono text-xs font-semibold",
                    i === 0 ? "bg-accent text-on-accent" : "bg-surface-sunken text-ink-subtle",
                  )}
                >
                  {i + 1}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-ink">{step.label}</span>
                  <span className="block truncate text-xs text-ink-muted">{step.hint}</span>
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* Split-screen workspace: sources | canvas | zone inspector */}
      <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_18rem] xl:grid-cols-[17rem_minmax(0,1fr)_19rem]">
        {/* Canvas */}
        <Card className="order-1 overflow-hidden xl:order-2">
          <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
            <div role="group" aria-label="Render mode" className="flex rounded-[var(--radius-control)] bg-surface-sunken p-1">
              {RENDER_MODES.map((mode, i) => (
                <span
                  key={mode}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-xs font-medium",
                    i === 0 ? "bg-surface-raised text-ink shadow-soft" : "text-ink-subtle",
                  )}
                >
                  {RENDER_LABEL[mode]}
                </span>
              ))}
            </div>
            <Badge variant="outline" className="ml-auto">
              Studio backdrop
            </Badge>
          </div>
          <div className="flex aspect-[4/3] items-center justify-center bg-swatch-surround p-6">
            <div className="rounded-[var(--radius-card)] bg-surface/90 shadow-soft backdrop-blur">
              <EmptyState
                tone="plain"
                icon={<Sparkles />}
                title="Your draft preview appears here"
                description="Add references and assign materials to every required zone, then generate."
                className="py-8"
              />
            </div>
          </div>
          <div className="flex items-center gap-2 overflow-x-auto border-t border-line px-4 py-3">
            <RotateCw className="size-4 shrink-0 text-ink-subtle" aria-label="Turnaround angles" />
            {active.defaultViewAngles.map((angle) => (
              <span
                key={angle.id}
                className="shrink-0 rounded-md border border-dashed border-line-strong px-2 py-1 font-mono text-[11px] text-ink-subtle"
                title={`${angle.azimuthDeg}° / ${angle.elevationDeg}°`}
              >
                {angle.label}
              </span>
            ))}
          </div>
        </Card>

        {/* Zone inspector */}
        <Card className="order-2 xl:order-3">
          <CardHeader>
            <CardTitle>Zones</CardTitle>
            <p className="text-sm text-ink-muted">From the {active.name} blueprint</p>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {active.zones.map((zone) => (
                <ZoneRow key={zone.id} zone={zone} />
              ))}
            </ul>
          </CardContent>
        </Card>

        {/* Sources */}
        <div className="order-3 grid gap-5 sm:grid-cols-2 md:col-span-2 xl:order-1 xl:col-span-1 xl:grid-cols-1 xl:content-start">
          <SourcePanel
            title="References"
            icon={<Images />}
            empty="No references selected"
            href="/library?tab=references"
          />
          <SourcePanel title="Materials" icon={<Layers />} empty="No materials selected" href="/library?tab=materials" />
        </div>
      </div>
    </div>
  );
}

function ZoneRow({ zone }: { zone: BlueprintZone }) {
  return (
    <li className="rounded-[var(--radius-control)] border border-line bg-surface-raised p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink">{zone.label}</p>
          <p className="font-mono text-[11px] text-ink-subtle">{zone.compatibleMaterialTypes.join(" · ")}</p>
        </div>
        <div className="flex shrink-0 gap-1">
          <Badge variant="neutral" className="capitalize">
            {zone.role}
          </Badge>
          {zone.required && <Badge variant="accent">Req</Badge>}
        </div>
      </div>
      <div className="mt-2 flex h-9 items-center justify-center rounded-md border border-dashed border-line-strong text-xs text-ink-subtle">
        Unassigned
      </div>
    </li>
  );
}

function SourcePanel({ title, icon, empty, href }: { title: string; icon: ReactNode; empty: string; href: string }) {
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <EmptyState
          icon={icon}
          title={empty}
          className="py-6"
          action={
            <ButtonLink href={href} variant="secondary" size="sm">
              Browse Library
            </ButtonLink>
          }
        />
      </CardContent>
    </Card>
  );
}
