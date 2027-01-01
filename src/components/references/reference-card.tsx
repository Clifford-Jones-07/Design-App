/* eslint-disable @next/next/no-img-element */
"use client";

import { MapPin, Sparkles } from "lucide-react";
import { CategoryIcon } from "@/components/layout/category-icon";
import { Badge, Card } from "@/components/ui";
import { CATEGORY_META } from "@/data/categories";
import type { ReferenceImage } from "@/types";

export interface ReferenceCardProps {
  reference: ReferenceImage;
  onSelect: (reference: ReferenceImage) => void;
}

/** Tactile reference card in the Library grid. */
export function ReferenceCard({ reference, onSelect }: ReferenceCardProps) {
  const category = CATEGORY_META[reference.category];
  const visibleTags = reference.tags.slice(0, 3);
  const extraTags = reference.tags.length - visibleTags.length;

  return (
    <Card className="group flex flex-col overflow-hidden transition-all hover:border-line-strong hover:shadow-lifted">
      <button
        type="button"
        onClick={() => onSelect(reference)}
        className="flex flex-1 flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset"
      >
        {/* Image frame on neutral surround so colors and silhouette lines read true */}
        <div className="relative aspect-[4/3] w-full overflow-hidden border-b border-line bg-swatch-surround/25">
          <img
            src={reference.imageUrl}
            alt={reference.title}
            loading="lazy"
            className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.02]"
          />

          {/* Top badges */}
          <div className="pointer-events-none absolute inset-x-2.5 top-2.5 flex items-start justify-between gap-2">
            {reference.isSample ? (
              <Badge variant="warning" mono className="shadow-soft">
                <Sparkles />
                Sample
              </Badge>
            ) : (
              <span />
            )}

            {reference.pins.length > 0 && (
              <Badge variant="neutral" mono className="bg-surface/90 text-ink shadow-soft backdrop-blur-xs">
                <MapPin />
                {reference.pins.length}
              </Badge>
            )}
          </div>
        </div>

        {/* Metadata body */}
        <div className="flex flex-1 flex-col gap-2.5 p-4">
          <div className="flex items-start justify-between gap-2">
            <h3 className="line-clamp-1 text-base font-semibold leading-snug text-ink group-hover:text-accent">
              {reference.title}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline">
              <CategoryIcon icon={category.icon} />
              {category.label}
            </Badge>
            {visibleTags.map((tag) => (
              <Badge key={tag} variant="kraft" mono>
                #{tag}
              </Badge>
            ))}
            {extraTags > 0 && (
              <Badge variant="neutral" mono>
                +{extraTags}
              </Badge>
            )}
          </div>

          {reference.silhouetteNotes ? (
            <p className="line-clamp-2 text-xs leading-relaxed text-ink-muted">
              {reference.silhouetteNotes}
            </p>
          ) : (
            <p className="text-xs italic text-ink-subtle">No silhouette notes yet — click to annotate.</p>
          )}
        </div>
      </button>
    </Card>
  );
}
