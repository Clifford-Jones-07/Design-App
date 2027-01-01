import type { Metadata } from "next";
import { StudioWorkspace } from "@/components/composer/studio-workspace";
import { getStorage } from "@/lib/storage";

export const metadata: Metadata = { title: "Studio" };
export const dynamic = "force-dynamic";

export default async function StudioPage() {
  const storage = getStorage();
  const [initialReferences, initialMaterials, initialProjects, initialDrafts] = await Promise.all([
    storage.listReferences(),
    storage.listMaterials(),
    storage.listProjects(),
    storage.listDrafts(),
  ]);

  return (
    <StudioWorkspace
      initialReferences={initialReferences}
      initialMaterials={initialMaterials}
      initialProjects={initialProjects}
      initialDrafts={initialDrafts}
    />
  );
}
