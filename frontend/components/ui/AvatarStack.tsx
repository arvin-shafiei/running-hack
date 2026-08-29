import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";
import { Avatar, type AvatarSize } from "./Avatar";

export interface AvatarStackEntry {
  /** Stable key — a userId when you have one. */
  id?: string;
  name?: string;
  src?: string;
}

export interface AvatarStackProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  /** Competitors, in display order. */
  people: AvatarStackEntry[];
  /** How many avatars to show before collapsing into "+N" (default 4). */
  max?: number;
  size?: AvatarSize;
  /**
   * Total roster size when `people` is only a page of it. Overflow is computed
   * against this instead of `people.length`.
   */
  total?: number;
  /** Accessible name for the group (default "Competitors"). */
  label?: string;
}

// Negative margin per size — roughly a third of the avatar, so faces stay legible.
const overlap: Record<AvatarSize, string> = {
  xs: "-ml-2",
  sm: "-ml-2.5",
  md: "-ml-3",
  lg: "-ml-4",
  xl: "-ml-6",
};

const chipText: Record<AvatarSize, string> = {
  xs: "text-[0.5625rem]",
  sm: "text-[0.625rem]",
  md: "text-xs",
  lg: "text-sm",
  xl: "text-lg",
};

const chipPx: Record<AvatarSize, number> = {
  xs: 24,
  sm: 32,
  md: 40,
  lg: 56,
  xl: 80,
};

/**
 * AvatarStack — overlapping competitor avatars with a "+N" overflow chip.
 * The ring is drawn in the canvas color so avatars punch cleanly out of each
 * other regardless of theme.
 */
export function AvatarStack({
  people,
  max = 4,
  size = "sm",
  total,
  label = "Competitors",
  className,
  ...props
}: AvatarStackProps) {
  const roster = total ?? people.length;
  // Only collapse when it actually saves a slot — a lone "+1" chip is worse
  // than just showing the avatar.
  const shown = roster > max ? people.slice(0, Math.max(max - 1, 1)) : people;
  const overflow = roster - shown.length;
  const px = chipPx[size];

  const names = people
    .map((p) => p.name)
    .filter((n): n is string => Boolean(n));
  const summary =
    names.length > 0
      ? `${label}: ${names.join(", ")}${overflow > 0 ? ` and ${overflow} more` : ""}`
      : `${label}: ${roster}`;

  return (
    <div
      className={cn("flex items-center", className)}
      role="group"
      aria-label={summary}
      {...props}
    >
      {shown.map((person, i) => (
        <span
          key={person.id ?? `${person.name ?? "anon"}-${i}`}
          className={cn(
            "rounded-full ring-2 ring-canvas",
            i > 0 && overlap[size],
          )}
        >
          <Avatar name={person.name} src={person.src} size={size} />
        </span>
      ))}

      {overflow > 0 && (
        <span
          className={cn(
            "inline-flex shrink-0 select-none items-center justify-center rounded-full bg-surface-3 font-mono font-semibold tabular-nums text-ink-muted ring-2 ring-canvas",
            chipText[size],
            shown.length > 0 && overlap[size],
          )}
          style={{ width: px, height: px }}
          aria-hidden
        >
          +{overflow}
        </span>
      )}
    </div>
  );
}
