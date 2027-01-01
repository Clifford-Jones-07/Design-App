import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  /** "dashed" = drop-zone-like outline, "plain" = no border (inside cards/canvas). */
  tone?: "dashed" | "plain";
  className?: string;
}

export function EmptyState({ icon, title, description, action, tone = "dashed", className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 px-6 py-12 text-center",
        tone === "dashed" && "rounded-[var(--radius-card)] border-2 border-dashed border-line-strong/70 bg-surface/60",
        className,
      )}
    >
      {icon && (
        <div className="flex size-14 items-center justify-center rounded-full bg-kraft-soft text-kraft [&_svg]:size-7">
          {icon}
        </div>
      )}
      <div className="max-w-sm space-y-1">
        <h3 className="text-lg font-semibold text-ink">{title}</h3>
        {description && <p className="text-sm text-ink-muted">{description}</p>}
      </div>
      {action && <div className="mt-2 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}
