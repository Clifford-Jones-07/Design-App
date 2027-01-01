"use client";

import { ArrowRight, Lock, RotateCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useBlueprints } from "@/components/layout/blueprint-context";
import { CategoryIcon } from "@/components/layout/category-icon";
import { Badge, Button, Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui";
import type { CategoryMeta } from "@/data/categories";
import type { ProductBlueprint } from "@/types";

/** Quick-start card for any registered blueprint. */
export function QuickStartCard({ blueprint, meta }: { blueprint: ProductBlueprint; meta: CategoryMeta }) {
  const { setActiveId, active } = useBlueprints();
  const router = useRouter();
  const isActive = active?.id === blueprint.id;

  return (
    <Card className="flex flex-col">
      <CardHeader>
        <div className="flex items-center justify-between">
          <span className="flex size-11 items-center justify-center rounded-xl bg-accent-soft text-accent">
            <CategoryIcon icon={meta.icon} className="size-6" aria-hidden />
          </span>
          {isActive && <Badge variant="accent">Active</Badge>}
        </div>
        <p className="pt-3 font-mono text-[11px] uppercase tracking-wider text-ink-subtle">{meta.label}</p>
        <CardTitle className="text-xl">{blueprint.name}</CardTitle>
        {blueprint.description && <CardDescription>{blueprint.description}</CardDescription>}
      </CardHeader>
      <CardContent className="flex-1 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {blueprint.zones.map((zone) => (
            <Badge key={zone.id} variant={zone.required ? "kraft" : "outline"}>
              {zone.label}
            </Badge>
          ))}
        </div>
        <p className="flex items-center gap-1.5 font-mono text-xs text-ink-subtle">
          <RotateCw className="size-3.5" aria-hidden />
          {blueprint.zones.length} zones · {blueprint.defaultViewAngles.length} turnaround angles
        </p>
      </CardContent>
      <CardFooter>
        <Button
          className="w-full"
          trailingIcon={<ArrowRight />}
          onClick={() => {
            setActiveId(blueprint.id);
            router.push("/studio");
          }}
        >
          Start a {blueprint.name} draft
        </Button>
      </CardFooter>
    </Card>
  );
}

/** Placeholder for a category with no registered blueprints yet. */
export function LockedCategoryCard({ meta }: { meta: CategoryMeta }) {
  return (
    <Card className="flex flex-col border-dashed bg-surface/50 shadow-none" aria-disabled="true">
      <CardHeader>
        <div className="flex items-center justify-between">
          <span className="flex size-11 items-center justify-center rounded-xl bg-surface-sunken text-ink-subtle">
            <CategoryIcon icon={meta.icon} className="size-6" aria-hidden />
          </span>
          <Badge variant="outline">
            <Lock aria-hidden /> Coming soon
          </Badge>
        </div>
        <p className="pt-3 font-mono text-[11px] uppercase tracking-wider text-ink-subtle">Category</p>
        <CardTitle className="text-xl text-ink-muted">{meta.label}</CardTitle>
        <CardDescription>{meta.description}</CardDescription>
      </CardHeader>
      <CardContent className="flex-1">
        <div className="flex flex-wrap gap-1.5">
          {meta.examples.map((ex) => (
            <Badge key={ex} variant="neutral">
              {ex}
            </Badge>
          ))}
        </div>
      </CardContent>
      <CardFooter>
        <Button variant="secondary" className="w-full" disabled>
          Blueprints on the way
        </Button>
      </CardFooter>
    </Card>
  );
}
