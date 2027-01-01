import type { ComponentProps } from "react";
import { cn } from "@/lib/utils/cn";

export type BadgeVariant = "neutral" | "accent" | "kraft" | "success" | "warning" | "danger" | "outline";

const variants: Record<BadgeVariant, string> = {
  neutral: "bg-surface-sunken text-ink-muted",
  accent: "bg-accent-soft text-accent",
  kraft: "bg-kraft-soft text-ink-muted",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
  outline: "border border-line-strong text-ink-muted",
};

export interface BadgeProps extends ComponentProps<"span"> {
  variant?: BadgeVariant;
  /** Use the mono face — for measurements, counts, spec callouts. */
  mono?: boolean;
}

export function Badge({ variant = "neutral", mono, className, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium [&_svg]:size-3",
        mono && "font-mono tracking-tight",
        variants[variant],
        className,
      )}
      {...props}
    />
  );
}
