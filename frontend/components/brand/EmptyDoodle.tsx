import { cn } from "@/lib/utils";
import { Mascot } from "./Mascot";

/**
 * EmptyDoodle — a friendly zero-state illustration for lists and panels: Rolly
 * waiting inside an empty lane ring with a lone coin, for "no lobbies yet" /
 * "nothing here yet" moments. Drop it above an `EmptyState` title, or use on
 * its own. Decorative by default; pass a `title` to give it an accessible name.
 */
export function EmptyDoodle({
  className,
  title,
}: {
  className?: string;
  title?: string;
}) {
  return (
    <div
      className={cn("relative inline-flex", className)}
      role={title ? "img" : undefined}
      aria-label={title || undefined}
      aria-hidden={title ? undefined : true}
    >
      <svg
        viewBox="0 0 200 160"
        className="h-auto w-full"
        aria-hidden="true"
        focusable="false"
      >
        {/* empty lane ring — the seat waiting to be filled */}
        <ellipse
          cx="100"
          cy="132"
          rx="78"
          ry="16"
          fill="none"
          style={{ stroke: "var(--line-strong, #35435c)" }}
          strokeWidth="2"
          strokeDasharray="3 9"
          strokeLinecap="round"
        />
        <ellipse cx="100" cy="134" rx="52" ry="9" fill="#000" opacity="0.14" />
        {/* a single coin, waiting for the pot to fill */}
        <g opacity="0.9">
          <ellipse cx="164" cy="120" rx="12" ry="12" fill="#d97706" />
          <ellipse cx="164" cy="120" rx="10" ry="10" fill="#fbbf24" />
          <ellipse cx="164" cy="116" rx="6" ry="3" fill="#fcd34d" />
        </g>
      </svg>
      <Mascot
        pose="idle"
        className="absolute bottom-[6%] left-1/2 w-20 -translate-x-1/2"
      />
    </div>
  );
}
