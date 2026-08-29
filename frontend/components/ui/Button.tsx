import { forwardRef } from "react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { IconSpinner } from "./icons";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "outline"
  | "ghost"
  | "danger";
export type ButtonSize = "sm" | "md" | "lg";

interface CommonProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Show a spinner and block interaction (buttons only). */
  loading?: boolean;
  fullWidth?: boolean;
  iconLeft?: ReactNode;
  iconRight?: ReactNode;
  children?: ReactNode;
  className?: string;
}

export interface ButtonProps
  extends CommonProps,
    Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  /** When set, the button renders as a Next.js <Link>. */
  href?: string;
}

/**
 * Base styling WITHOUT a display utility. `cn` is a plain class joiner (no
 * tailwind-merge), so a caller passing `className="hidden sm:inline-flex"`
 * cannot beat a hard-coded `inline-flex` here — both are same-layer utilities
 * and CSS source order decides, not class order. Keeping `display` out of the
 * base and applying it conditionally (below) lets responsive-hide classes work.
 */
const base =
  "relative select-none items-center justify-center whitespace-nowrap rounded-lg font-medium tracking-[-0.01em] transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-out outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas active:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50";

/** Matches any caller-supplied display utility (`hidden`, `sm:inline-flex`, …). */
const DISPLAY_OVERRIDE =
  /(^|\s)(?:[a-z-]+:)*(hidden|block|flex|inline-flex|inline-block|grid|contents)(\s|$)/;

const variants: Record<ButtonVariant, string> = {
  primary:
    "bg-brand text-brand-fg font-semibold shadow-sm hover:bg-brand-strong",
  secondary:
    "bg-surface-2 text-ink border border-line-strong hover:bg-surface-3",
  outline:
    "border border-line-strong text-ink hover:bg-surface-2 hover:border-ink-subtle",
  ghost: "text-ink-muted hover:text-ink hover:bg-surface-2",
  danger: "bg-danger text-danger-fg font-semibold shadow-sm hover:brightness-110",
};

const sizes: Record<ButtonSize, string> = {
  sm: "h-9 gap-1.5 px-3 text-[0.8125rem] rounded-md",
  md: "h-11 gap-2 px-4 text-sm",
  lg: "h-14 gap-2.5 px-7 text-base",
};

function content(
  loading: boolean | undefined,
  iconLeft: ReactNode,
  iconRight: ReactNode,
  children: ReactNode,
) {
  return (
    <>
      {loading && (
        <IconSpinner
          className="h-[1.15em] w-[1.15em] animate-spin"
          aria-hidden
        />
      )}
      {!loading && iconLeft && (
        <span className="-ml-0.5 inline-flex shrink-0 [&>svg]:h-[1.15em] [&>svg]:w-[1.15em]">
          {iconLeft}
        </span>
      )}
      {children != null && <span>{children}</span>}
      {!loading && iconRight && (
        <span className="-mr-0.5 inline-flex shrink-0 [&>svg]:h-[1.15em] [&>svg]:w-[1.15em]">
          {iconRight}
        </span>
      )}
    </>
  );
}

/**
 * Button — the primary action control.
 *
 * Variants: `primary` (lime CTA) · `secondary` (filled subtle) · `outline` ·
 * `ghost` · `danger`. Sizes: `sm` · `md` · `lg`. Pass `href` to render a
 * Next.js <Link> styled identically; pass `loading` for the in-flight state.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    {
      variant = "primary",
      size = "md",
      loading = false,
      fullWidth = false,
      iconLeft,
      iconRight,
      className,
      children,
      href,
      type,
      disabled,
      ...props
    },
    ref,
  ) {
    // Only apply the default display when the caller hasn't supplied one, so
    // `className="hidden sm:inline-flex"` actually hides the button.
    const classes = cn(
      base,
      !DISPLAY_OVERRIDE.test(className ?? "") && "inline-flex",
      variants[variant],
      sizes[size],
      fullWidth && "w-full",
      className,
    );

    if (href) {
      // Link styled as a button. `loading`/`disabled` map to aria + styling.
      const { onClick, ...rest } = props as Record<string, unknown>;
      return (
        <Link
          href={href}
          className={classes}
          aria-disabled={disabled || loading || undefined}
          onClick={onClick as never}
          {...(rest as object)}
        >
          {content(loading, iconLeft, iconRight, children)}
        </Link>
      );
    }

    return (
      <button
        ref={ref}
        type={type ?? "button"}
        className={classes}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        {...props}
      >
        {content(loading, iconLeft, iconRight, children)}
      </button>
    );
  },
);
