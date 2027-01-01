import type { Metadata } from "next";
import { getStorage } from "@/lib/storage";
import { LibraryView, type LibraryTab } from "./library-view";

export const metadata: Metadata = { title: "Library" };
export const dynamic = "force-dynamic";

export default async function LibraryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ tab }, initialReferences] = await Promise.all([
    searchParams,
    getStorage().listReferences(),
  ]);
  const initialTab: LibraryTab = tab === "materials" ? "materials" : "references";
  return <LibraryView initialTab={initialTab} initialReferences={initialReferences} />;
}
