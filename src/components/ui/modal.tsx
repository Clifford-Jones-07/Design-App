"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils/cn";
import { Button } from "./button";

export interface ModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  /** "center" = dialog, "left" = slide-in sheet (used for the mobile nav drawer). */
  placement?: "center" | "left";
  className?: string;
}

/**
 * Accessible modal built on the native <dialog> element: focus trapping,
 * Escape-to-close and inert background come from the browser.
 */
export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  placement = "center",
  className,
}: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onClose={() => onOpenChange(false)}
      onClick={(e) => {
        // Click on the backdrop (the dialog element itself) closes it.
        if (e.target === e.currentTarget) onOpenChange(false);
      }}
      className={cn(
        "max-h-[calc(100dvh-2rem)] border border-line bg-surface p-0 text-ink shadow-lifted open:animate-fade-in",
        placement === "center" && "m-auto w-[min(32rem,calc(100vw-2rem))] rounded-[var(--radius-card)]",
        placement === "left" && "my-0 ml-0 mr-auto h-dvh max-h-dvh w-[min(18rem,85vw)] rounded-none border-y-0 border-l-0",
        className,
      )}
    >
      <div className="flex h-full flex-col">
        <div className="flex items-start justify-between gap-4 px-5 pt-5">
          <div>
            <h2 id={titleId} className="text-xl font-semibold">
              {title}
            </h2>
            {description && (
              <p id={descId} className="mt-1 text-sm text-ink-muted">
                {description}
              </p>
            )}
          </div>
          <Button variant="ghost" size="icon" aria-label="Close" onClick={() => onOpenChange(false)} className="-mr-2 -mt-2">
            <X />
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </dialog>
  );
}
