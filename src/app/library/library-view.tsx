"use client";

import { Camera, Images, Layers, Lightbulb } from "lucide-react";
import { useState } from "react";
import { ReferencesPanel } from "@/components/references";
import { Badge, Button, EmptyState, FileInputTrigger, Modal, PageHeader, Tabs, useToast } from "@/components/ui";
import type { ReferenceImage } from "@/types";

export type LibraryTab = "references" | "materials";

export function LibraryView({
  initialTab,
  initialReferences,
}: {
  initialTab: LibraryTab;
  initialReferences: ReferenceImage[];
}) {
  const { toast } = useToast();
  const [tipsOpen, setTipsOpen] = useState(false);
  const [referenceCount, setReferenceCount] = useState(initialReferences.length);

  // Materials-on-Hand capture arrives in a later phase — out of scope for Phase 3.
  const onMaterialPicked = (files: File[]) =>
    toast({
      title: `${files.length} material photo(s) selected`,
      description: "Materials-on-Hand capture arrives in the next phase — nothing was uploaded.",
    });

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-8">
      <PageHeader
        eyebrow="Library"
        title="Your references & materials"
        description="Inspiration images define the silhouette. Material photos define what it's actually made of."
        actions={
          <Button variant="secondary" leadingIcon={<Lightbulb />} onClick={() => setTipsOpen(true)}>
            Photo tips
          </Button>
        }
      />

      <Tabs
        ariaLabel="Library sections"
        defaultValue={initialTab}
        onValueChange={(value) => {
          const url = new URL(window.location.href);
          url.searchParams.set("tab", value);
          window.history.replaceState(null, "", url);
        }}
        items={[
          {
            value: "references",
            label: "References",
            icon: <Images />,
            meta: (
              <Badge variant="neutral" mono>
                {referenceCount}
              </Badge>
            ),
            content: (
              <ReferencesPanel
                initialReferences={initialReferences}
                onCountChange={setReferenceCount}
              />
            ),
          },
          {
            value: "materials",
            label: "Materials on Hand",
            icon: <Layers />,
            content: (
              <EmptyState
                icon={<Layers />}
                title="No materials on hand"
                description="Photograph fabrics, interfacing, thread and trims. Colors are extracted automatically and you can track how much you have."
                action={
                  <FileInputTrigger icon={<Camera />} onFilesSelected={onMaterialPicked}>
                    Add material photos
                  </FileInputTrigger>
                }
              />
            ),
          },
        ]}
      />

      <Modal
        open={tipsOpen}
        onOpenChange={setTipsOpen}
        title="Photographing references & materials"
        description="Clear, evenly lit photos make silhouettes and details easier to preserve."
        footer={<Button onClick={() => setTipsOpen(false)}>Got it</Button>}
      >
        <ul className="list-disc space-y-2 pl-5 text-sm text-ink-muted">
          <li>Shoot silhouettes against a calm backdrop so edges and brim slopes read cleanly.</li>
          <li>Use soft daylight — avoid harsh shadows or direct flash.</li>
          <li>Drop pins on key details (stitching rows, seam joins, proportions) right inside the detail modal.</li>
          <li>Include multiple angles when construction details differ on the front, side, or underside.</li>
        </ul>
      </Modal>
    </div>
  );
}
