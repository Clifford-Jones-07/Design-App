"use client";

import { useRef, type ReactNode } from "react";
import { Button, type ButtonSize, type ButtonVariant } from "./button";

export interface FileInputTriggerProps {
  /** Receives the chosen files. Upload/persistence is handled by the caller. */
  onFilesSelected: (files: File[]) => void;
  accept?: string;
  multiple?: boolean;
  children: ReactNode;
  icon?: ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  disabled?: boolean;
  className?: string;
}

/**
 * A button that opens the native file picker (photo library / Files on tablets).
 * It only hands back File objects — no uploading happens here.
 */
export function FileInputTrigger({
  onFilesSelected,
  accept = "image/*",
  multiple = true,
  children,
  icon,
  variant = "primary",
  size = "md",
  disabled,
  className,
}: FileInputTriggerProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <Button
        variant={variant}
        size={size}
        leadingIcon={icon}
        disabled={disabled}
        className={className}
        onClick={() => inputRef.current?.click()}
      >
        {children}
      </Button>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        tabIndex={-1}
        aria-hidden
        className="sr-only"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          if (files.length > 0) onFilesSelected(files);
          e.target.value = ""; // allow re-selecting the same file
        }}
      />
    </>
  );
}
