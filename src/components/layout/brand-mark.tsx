import Link from "next/link";
import { cn } from "@/lib/utils/cn";

/** Wordmark: thread-spool mark + serif name. */
export function BrandMark({ collapsible = true, className }: { collapsible?: boolean; className?: string }) {
  return (
    <Link href="/" className={cn("flex items-center gap-2.5 rounded-md", className)} aria-label="Material-to-Draft Studio home">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-accent text-on-accent shadow-soft">
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden>
          <rect x="6" y="3" width="12" height="3" rx="1" />
          <rect x="6" y="18" width="12" height="3" rx="1" />
          <path d="M8 6v12M16 6v12M8 9h8M8 12h8M8 15h8" />
        </svg>
      </span>
      <span
        className={cn(
          "flex flex-col leading-none",
          collapsible && "hidden sidebar-expanded:flex",
        )}
      >
        <span className="font-serif text-[15px] font-semibold text-ink">Material-to-Draft</span>
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-subtle">Studio</span>
      </span>
    </Link>
  );
}
