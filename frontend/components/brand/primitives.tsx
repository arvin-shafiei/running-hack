import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Brand illustration primitives shared by the mascot and the landing scenes.
 *
 * Colour strategy: a mascot needs a STABLE identity across the light/dark
 * theme swap, so its skin is drawn from the Stakes brand hues (the lime family
 * + pot gold) — the exact same values the token layer maps to `--lime-*` /
 * `--gold-*`, which are identical in both themes. They're written as literal
 * hex (not `var()`) on purpose: SVG presentation attributes don't reliably
 * resolve `var()`, and the character is meant to look the same in every theme.
 * Elements that SHOULD follow the theme (track beds, dividers) use an inline
 * `style` with `var()` instead, which CSS always resolves. Money always reads
 * gold; wins read emerald — matching the "Timing Board" palette.
 */

/** Foam-roller mascot palette — the lime family + ink features. */
export const SKIN = {
  body: "#b6ef1e", // lime-500
  bodyHi: "#dcff6e", // lime-300
  bodyLo: "#6d9a0b", // lime-700
  cap: "#c8f83f", // lime-400
  limb: "#98cc10", // lime-600
  sole: "#ecffb0", // lime-200
  core: "#141a26", // the hollow tube reads as a hole in any theme
  ink: "#0a0d05", // face features (same ink Stakes uses on lime fills)
  glint: "#f7fff0",
  blush: "#fbbf24", // gold-400
} as const;

/** Coin / pot gold — money is always gold, in both themes. */
export const GOLD = {
  face: "#fbbf24", // gold-400
  hi: "#fcd34d", // gold-300
  lo: "#d97706", // gold-600
  edge: "#b45309", // gold-700
} as const;

export const WIN = "#34d399"; // emerald-400

/**
 * A flat, three-tone coin embossed with the Stakes tally mark (the same
 * ascending-bars glyph as the product logo). `squash` (0–1) narrows it on the
 * x-axis to imply a spin/edge-on flip.
 */
export function renderCoin(
  key: React.Key,
  cx: number,
  cy: number,
  r: number,
  opts: { squash?: number; mark?: boolean; rotate?: number } = {},
): React.ReactElement {
  const sx = opts.squash ?? 1;
  const rx = r * sx;
  const mark = (opts.mark ?? r >= 11) && sx > 0.55;
  return (
    <g
      key={key}
      transform={opts.rotate ? `rotate(${opts.rotate} ${cx} ${cy})` : undefined}
    >
      <ellipse cx={cx} cy={cy} rx={rx} ry={r} fill={GOLD.edge} />
      <ellipse cx={cx} cy={cy} rx={rx * 0.86} ry={r * 0.86} fill={GOLD.face} />
      <ellipse
        cx={cx}
        cy={cy - r * 0.3}
        rx={rx * 0.58}
        ry={r * 0.32}
        fill={GOLD.hi}
        opacity={0.9}
      />
      {mark && (
        <g fill={GOLD.lo} opacity={0.92}>
          <rect
            x={cx - rx * 0.36}
            y={cy - r * 0.1}
            width={rx * 0.2}
            height={r * 0.4}
            rx={rx * 0.1}
          />
          <rect
            x={cx - rx * 0.1}
            y={cy - r * 0.3}
            width={rx * 0.2}
            height={r * 0.6}
            rx={rx * 0.1}
          />
          <rect
            x={cx + rx * 0.16}
            y={cy - r * 0.48}
            width={rx * 0.2}
            height={r * 0.78}
            rx={rx * 0.1}
          />
        </g>
      )}
    </g>
  );
}

/** A concave four-point twinkle. */
export function renderSparkle(
  key: React.Key,
  cx: number,
  cy: number,
  s: number,
  color: string,
): React.ReactElement {
  const a = s * 0.22;
  const d = `M${cx} ${cy - s} Q${cx + a} ${cy - a} ${cx + s} ${cy} Q${cx + a} ${cy + a} ${cx} ${cy + s} Q${cx - a} ${cy + a} ${cx - s} ${cy} Q${cx - a} ${cy - a} ${cx} ${cy - s} Z`;
  return <path key={key} d={d} fill={color} />;
}

/**
 * A standalone spinning coin as its own SVG — for scattering into layouts
 * (hero, CTA) where it floats independently of the mascot.
 */
export function Coin({
  className,
  squash = 1,
  title,
}: {
  className?: string;
  squash?: number;
  title?: string;
}) {
  return (
    <svg
      viewBox="0 0 48 48"
      className={cn("block h-auto", className)}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {title ? <title>{title}</title> : null}
      {renderCoin("c", 24, 24, 21, { squash, mark: squash > 0.55 })}
    </svg>
  );
}
