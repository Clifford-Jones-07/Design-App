import type { Metadata } from "next";
import type { MaterialTypeFilter } from "@/components/materials";
import { getStorage } from "@/lib/storage";
import { materialTypeSchema } from "@/lib/validators/material";
import { LibraryView, type LibraryTab } from "./library-view";

export const metadata: Metadata = { title: "Library" };
export const dynamic = "force-dynamic";

export default async function LibraryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const storage = getStorage();
  const [params, initialReferences, initialMaterials] = await Promise.all([
    searchParams,
    storage.listReferences(),
    storage.listMaterials(),
  ]);

  const tab = Array.isArray(params.tab) ? params.tab[0] : params.tab;
  const rawMaterialType = Array.isArray(params.materialType)
    ? params.materialType[0]
    : params.materialType;

  const parsedType = rawMaterialType ? materialTypeSchema.safeParse(rawMaterialType) : null;
  const initialMaterialType: MaterialTypeFilter = parsedType?.success ? parsedType.data : "all";
  const initialTab: LibraryTab = tab === "materials" || parsedType?.success ? "materials" : "references";

  return (
    <LibraryView
      initialTab={initialTab}
      initialReferences={initialReferences}
      initialMaterials={initialMaterials}
      initialMaterialType={initialMaterialType}
    />
  );
}
