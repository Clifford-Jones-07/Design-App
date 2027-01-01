import { Armchair, Shirt, type LucideProps } from "lucide-react";
import type { CategoryMeta } from "@/data/categories";

/** Simple bucket-hat glyph (lucide has no hat icon). */
function HatIcon(props: LucideProps) {
  const { size = 24, strokeWidth = 2, ...rest } = props;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...rest}
    >
      <path d="M7 14 8 7.5C8.3 6 9.9 5 12 5s3.7 1 4 2.5l1 6.5" />
      <path d="M2.5 16.5C4 14.8 7.5 14 12 14s8 .8 9.5 2.5c-1.6 1.3-5.3 2-9.5 2s-7.9-.7-9.5-2Z" />
    </svg>
  );
}

const ICONS = { hat: HatIcon, shirt: Shirt, armchair: Armchair } as const;

export function CategoryIcon({ icon, ...props }: { icon: CategoryMeta["icon"] } & LucideProps) {
  const Icon = ICONS[icon];
  return <Icon {...props} />;
}
