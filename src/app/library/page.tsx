import type { Metadata } from "next";
import { LibraryView, type LibraryTab } from "./library-view";

export const metadata: Metadata = { title: "Library" };

export default async function LibraryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { tab } = await searchParams;
  const initialTab: LibraryTab = tab === "materials" ? "materials" : "references";
  return <LibraryView initialTab={initialTab} />;
}
