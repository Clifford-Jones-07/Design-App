"use client";

import { Images, Layers, Lightbulb } from "lucide-react";
import { useState } from "react";
import { MaterialsPanel, type MaterialTypeFilter } from "@/components/materials";
import { ReferencesPanel } from "@/components/references";
import { Badge, Button, Modal, PageHeader, Tabs } from "@/components/ui";
import type { MaterialSwatch, ReferenceImage } from "@/types";

export type LibraryTab = "references" | "materials";

export function LibraryView({
  initialTab,
  initialReferences,
  initialMaterials,
  initialMaterialType,
}: {
  initialTab: LibraryTab;
  initialReferences: ReferenceImage[];
  initialMaterials: MaterialSwatch[];
  initialMaterialType: MaterialTypeFilter;
}) {
  const [tipsOpen, setTipsOpen] = useState(false);
  const [referenceCount, setReferenceCount] = useState(initialReferences.length);
  const [materialCount, setMaterialCount] = useState(initialMaterials.length);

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
          if (value !== "materials") {
            url.searchParams.delete("materialType");
          }
          window.history.replaceState(null, "", url);
        }}
        items={[
          {
            value: "references",
            label: "References",
            icon: <Images />,
            meta: (
              <Badge variant="neutral" mono className="px-1.5">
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
            meta: (
              <Badge variant="neutral" mono className="px-1.5">
                {materialCount}
              </Badge>
            ),
            content: (
              <MaterialsPanel
                initialMaterials={initialMaterials}
                initialMaterialType={initialMaterialType}
                onCountChange={setMaterialCount}
              />
            ),
          },
        ]}
      />

      <Modal
        open={tipsOpen}
        onOpenChange={setTipsOpen}
        title="Photographing references & materials"
        description="Clear, evenly lit photos produce truer color swatches and silhouettes."
        footer={<Button onClick={() => setTipsOpen(false)}>Got it</Button>}
      >
        <ul className="list-disc space-y-2 pl-5 text-sm text-ink-muted">
          <li>Lay materials flat and fill the frame so dominant hex swatches extract cleanly.</li>
          <li>Use soft daylight — avoid warm lamps and direct flash that shift color temperature.</li>
          <li>Include a ruler or coin when pattern scale matters (plaids, prints, grain).</li>
          <li>Shoot silhouettes against a calm backdrop so seams, brim slopes, and proportions read clearly.</li>
        </ul>
      </Modal>
    </div>
  );
}
