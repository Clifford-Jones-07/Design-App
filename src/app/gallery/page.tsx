import type { Metadata } from "next";
import { GalleryView, type GalleryTab } from "@/components/drafts";
import { getStorage } from "@/lib/storage";

export const metadata: Metadata = { title: "Gallery" };
export const dynamic = "force-dynamic";

export default async function GalleryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const storage = getStorage();
  const [params, initialDrafts, initialProjects, initialReferences, initialMaterials] = await Promise.all([
    searchParams,
    storage.listDrafts(),
    storage.listProjects(),
    storage.listReferences(),
    storage.listMaterials(),
  ]);

  const tab = Array.isArray(params.tab) ? params.tab[0] : params.tab;
  const initialTab: GalleryTab = tab === "compare" ? "compare" : "drafts";

  return (
    <GalleryView
      initialTab={initialTab}
      initialDrafts={initialDrafts}
      initialProjects={initialProjects}
      initialReferences={initialReferences}
      initialMaterials={initialMaterials}
    />
  );
}
