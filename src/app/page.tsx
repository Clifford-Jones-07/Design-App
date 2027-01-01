import { FolderOpen, Sparkles } from "lucide-react";
import { listBlueprints } from "@/blueprints/registry";
import { LockedCategoryCard, QuickStartCard } from "@/components/composer/blueprint-cards";
import { ButtonLink, EmptyState, PageHeader } from "@/components/ui";
import { CATEGORY_META } from "@/data/categories";
import { PRODUCT_CATEGORIES } from "@/types";

export default function DashboardPage() {
  const blueprints = listBlueprints();

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-12">
      <PageHeader
        eyebrow="Dashboard"
        title="Welcome to the studio"
        description="Pair inspiration with the materials already on your shelf and preview the finished piece before you cut a single thread."
        actions={
          <ButtonLink href="/library" variant="secondary">
            Open Library
          </ButtonLink>
        }
      />

      <section aria-labelledby="projects-heading" className="space-y-4">
        <h2 id="projects-heading" className="text-2xl font-semibold">
          Active projects
        </h2>
        <EmptyState
          icon={<FolderOpen />}
          title="No projects yet"
          description="Projects you start in the Studio will appear here with their latest draft and version history."
          action={
            <ButtonLink href="#start" leadingIcon={<Sparkles />}>
              Choose a product to start
            </ButtonLink>
          }
        />
      </section>

      <section id="start" aria-labelledby="start-heading" className="scroll-mt-24 space-y-4">
        <div>
          <h2 id="start-heading" className="text-2xl font-semibold">
            Start a new draft
          </h2>
          <p className="text-ink-muted">Each product is a blueprint with its own zones, angles and material rules.</p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {PRODUCT_CATEGORIES.flatMap((category) => {
            const meta = CATEGORY_META[category];
            const inCategory = blueprints.filter((b) => b.category === category);
            return inCategory.length > 0
              ? inCategory.map((bp) => <QuickStartCard key={bp.id} blueprint={bp} meta={meta} />)
              : [<LockedCategoryCard key={category} meta={meta} />];
          })}
        </div>
      </section>
    </div>
  );
}
