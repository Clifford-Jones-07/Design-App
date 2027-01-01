import type { Metadata } from "next";
import { StudioWorkspace } from "@/components/composer/studio-workspace";
import { describeActiveDraftEngine } from "@/lib/ai";
import { getStorage } from "@/lib/storage";

export const metadata: Metadata = { title: "Studio" };
export const dynamic = "force-dynamic";

export default async function StudioPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const storage = getStorage();
  const [params, initialReferences, initialMaterials, initialProjects, initialDrafts] = await Promise.all([
    searchParams,
    storage.listReferences(),
    storage.listMaterials(),
    storage.listProjects(),
    storage.listDrafts(),
  ]);

  const rawFromDraft = Array.isArray(params.fromDraft) ? params.fromDraft[0] : params.fromDraft;
  const initialForkDraft = rawFromDraft
    ? (initialDrafts.find((d) => d.id === rawFromDraft) ?? null)
    : null;
  const engineInfo = describeActiveDraftEngine();

  return (
    <StudioWorkspace
      initialReferences={initialReferences}
      initialMaterials={initialMaterials}
      initialProjects={initialProjects}
      initialDrafts={initialDrafts}
      initialForkDraft={initialForkDraft}
      engineInfo={engineInfo}
    />
  );
}
