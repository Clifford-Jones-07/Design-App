import { Columns2, History, Images, PenTool } from "lucide-react";
import type { Metadata } from "next";
import { ButtonLink, EmptyState, PageHeader, Tabs } from "@/components/ui";

export const metadata: Metadata = { title: "Gallery" };

function CompareSlot({ label }: { label: string }) {
  return (
    <figure className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface">
      <div className="flex aspect-square items-center justify-center bg-swatch-surround">
        <span className="rounded-full bg-surface/90 px-3 py-1 font-mono text-xs text-ink-muted">{label}</span>
      </div>
      <figcaption className="border-t border-line px-4 py-2.5 text-sm text-ink-subtle">No draft selected</figcaption>
    </figure>
  );
}

export default function GalleryPage() {
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-8">
      <PageHeader
        eyebrow="Gallery"
        title="Drafts & iteration history"
        description="Every generated draft is kept as a numbered version so you can compare choices side by side."
      />
      <Tabs
        ariaLabel="Gallery views"
        items={[
          {
            value: "drafts",
            label: "All drafts",
            icon: <History />,
            content: (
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
            ),
          },
          {
            value: "compare",
            label: "Compare",
            icon: <Columns2 />,
            content: (
              <div className="space-y-4">
                <p className="text-sm text-ink-muted">
                  Pick two versions of a project to compare materials and rendering side by side.
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <CompareSlot label="v1" />
                  <CompareSlot label="v2" />
                </div>
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
