import Image from "next/image";
import { cn, hashBucket, initials } from "@/lib/utils";

export type AvatarSize = "xs" | "sm" | "md" | "lg" | "xl";

export interface AvatarProps {
  /** Display name — drives the initials fallback and its hue. */
  name?: string;
  /** Optional avatar image URL. */
  src?: string;
  size?: AvatarSize;
  className?: string;
}

const sizePx: Record<AvatarSize, number> = {
  xs: 24,
  sm: 32,
  md: 40,
  lg: 56,
  xl: 80,
};

const sizeText: Record<AvatarSize, string> = {
  xs: "text-[0.625rem]",
  sm: "text-xs",
  md: "text-sm",
  lg: "text-lg",
  xl: "text-2xl",
};

// Deterministic accent per name — reuses semantic soft tokens.
const hues = [
  "bg-brand-soft text-brand-text",
  "bg-success-soft text-success-text",
  "bg-pot-soft text-pot-text",
  "bg-info-soft text-info-text",
  "bg-danger-soft text-danger-text",
];

/**
 * Avatar — a user's image, or their initials on a deterministic accent when no
 * image is set. Sizes: xs · sm · md · lg · xl.
 */
export function Avatar({ name = "", src, size = "md", className }: AvatarProps) {
  const px = sizePx[size];
  const label = name || "User";

  if (src) {
    return (
      <Image
        src={src}
        alt={label}
        width={px}
        height={px}
        unoptimized
        className={cn(
          "shrink-0 rounded-full object-cover ring-1 ring-inset ring-line-strong",
          className,
        )}
        style={{ width: px, height: px }}
      />
    );
  }

  const hue = hues[hashBucket(label, hues.length)];

  return (
    <span
      role="img"
      aria-label={label}
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center rounded-full font-display font-semibold ring-1 ring-inset ring-current/15",
        hue,
        sizeText[size],
        className,
      )}
      style={{ width: px, height: px }}
    >
      {initials(label)}
    </span>
  );
}
