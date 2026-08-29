import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

type Padding = "none" | "sm" | "md" | "lg";

const paddings: Record<Padding, string> = {
  none: "",
  sm: "p-4",
  md: "p-5 sm:p-6",
  lg: "p-6 sm:p-8",
};

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  padding?: Padding;
  /** Add hover elevation + pointer affordance (for clickable cards). */
  interactive?: boolean;
  /** Draw with a slightly raised surface + larger shadow. */
  elevated?: boolean;
}

/**
 * Card — the standard surface container. Radius 14px, single-source elevation
 * (border on rest, shadow on `elevated`/hover — never both stacked as a ghost).
 * Compose with CardHeader / CardTitle / CardDescription / CardBody / CardFooter.
 */
export function Card({
  padding = "md",
  interactive = false,
  elevated = false,
  className,
  children,
  ...props
}: CardProps) {
  return (
    <div
      className={cn(
        "rounded-lg border border-line bg-surface text-ink",
        elevated ? "shadow-lg" : "shadow-sm",
        interactive &&
          "transition-[transform,box-shadow,border-color] duration-200 ease-out hover:-translate-y-0.5 hover:border-line-strong hover:shadow-lg",
        paddings[padding],
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)} {...props}>
      {children}
    </div>
  );
}

export function CardTitle({
  className,
  children,
  as: As = "h3",
  ...props
}: HTMLAttributes<HTMLHeadingElement> & { as?: "h2" | "h3" | "h4" }) {
  return (
    <As
      className={cn(
        "font-display text-lg font-semibold tracking-[-0.01em] text-ink-strong",
        className,
      )}
      {...props}
    >
      {children}
    </As>
  );
}

export function CardDescription({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p className={cn("text-sm leading-relaxed text-ink-muted", className)} {...props}>
      {children}
    </p>
  );
}

export function CardBody({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("mt-4", className)} {...props}>
      {children}
    </div>
  );
}

export function CardFooter({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & { children?: ReactNode }) {
  return (
    <div
      className={cn(
        "mt-5 flex items-center gap-3 border-t border-line-subtle pt-4",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}
