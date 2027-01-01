"use client";

import { Camera, ImagePlus, Images, Layers, Lightbulb } from "lucide-react";
import { useState } from "react";
import { Button, EmptyState, FileInputTrigger, Modal, PageHeader, Tabs, useToast } from "@/components/ui";

export type LibraryTab = "references" | "materials";

export function LibraryView({ initialTab }: { initialTab: LibraryTab }) {
  const { toast } = useToast();
  const [tipsOpen, setTipsOpen] = useState(false);

  // Phase 2: files are only acknowledged, not stored.
  const onPicked = (kind: string) => (files: File[]) =>
    toast({
      title: `${files.length} ${kind} selected`,
      description: "Saving to your Library arrives in the next phase — nothing was uploaded.",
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
            content: (
              <EmptyState
                icon={<Images />}
                title="No reference images yet"
                description="Add inspiration photos, then tag each one by what it contributes: silhouette, structure, detail or mood."
                action={
                  <FileInputTrigger icon={<ImagePlus />} onFilesSelected={onPicked("reference image(s)")}>
                    Add reference images
                  </FileInputTrigger>
                }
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
                  <FileInputTrigger icon={<Camera />} onFilesSelected={onPicked("material photo(s)")}>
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
        title="Photographing materials"
        description="Better photos mean more faithful drafts."
        footer={<Button onClick={() => setTipsOpen(false)}>Got it</Button>}
      >
        <ul className="list-disc space-y-2 pl-5 text-sm text-ink-muted">
          <li>Lay the material flat and fill the frame.</li>
          <li>Use soft daylight — avoid warm lamps and direct flash.</li>
          <li>Include a ruler or coin so pattern scale can be preserved.</li>
          <li>Shoot both sides if the reverse will show (e.g. brim underside).</li>
        </ul>
      </Modal>
    </div>
  );
}
