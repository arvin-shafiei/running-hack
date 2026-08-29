import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface EmptyStateProps {
  /** An authored icon (from ./icons), shown in a soft medallion. */
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  /** A primary action, typically a <Button>. */
  action?: ReactNode;
  /** A secondary action or hint below the primary one. */
  secondaryAction?: ReactNode;
  size?: "sm" | "md";
  className?: string;
}

/**
 * EmptyState — the zero-data placeholder for lists and panels. Give it a clear
 * title, a short description, and a way forward (`action`).
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  secondaryAction,
  size = "md",
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-lg border border-dashed border-line-strong bg-surface/40 text-center",
        size === "sm" ? "gap-3 px-6 py-8" : "gap-4 px-6 py-14",
        className,
      )}
    >
      {icon && (
        <span
          className="inline-flex items-center justify-center rounded-full bg-surface-3 text-ink-muted [&>svg]:h-6 [&>svg]:w-6"
          style={{ width: size === "sm" ? 44 : 56, height: size === "sm" ? 44 : 56 }}
          aria-hidden
        >
          {icon}
        </span>
      )}
      <div className="flex max-w-sm flex-col gap-1.5">
        <h3 className="font-display text-base font-semibold text-ink-strong">
          {title}
        </h3>
        {description && (
          <p className="text-sm leading-relaxed text-ink-muted">{description}</p>
        )}
      </div>
      {(action || secondaryAction) && (
        <div className="mt-1 flex flex-col items-center gap-2">
          {action}
          {secondaryAction}
        </div>
      )}
    </div>
  );
}
