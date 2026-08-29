import { cn } from "@/lib/utils";
import { Mascot } from "./Mascot";
import { Coin, renderCoin } from "./primitives";

/* ------------------------------------------------------------------ backdrop */

/**
 * Ambient brand glow for hero / CTA grounds. Two soft blooms — lime (action)
 * and gold (the pot) — drawn from stable brand hues so the wash reads the same
 * in both themes. Decorative: sits behind content and never intercepts events.
 */
export function Backdrop({ className }: { className?: string }) {
  return (
    <svg
      className={cn("pointer-events-none", className)}
      viewBox="0 0 800 600"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id="bd-lime" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0%" stopColor="#b6ef1e" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#b6ef1e" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="bd-gold" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#fbbf24" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="360" y="-140" width="620" height="620" fill="url(#bd-lime)" />
      <rect x="-160" y="300" width="560" height="560" fill="url(#bd-gold)" />
    </svg>
  );
}

/* --------------------------------------------------------------------- track */

/**
 * An abstract running-track strip — curved lanes receding to the right with a
 * finish gate. Stretches to fill its box (`preserveAspectRatio="none"`) so the
 * runner and coins placed over it line up by percentage at any width.
 */
function TrackArc({ className }: { className?: string }) {
  const lanes = [122, 136, 150];
  return (
    <svg
      className={className}
      viewBox="0 0 360 160"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      {/* track bed — follows the theme's recessed surface */}
      <path
        d="M-10 160 L-10 128 Q180 96 370 122 L370 160 Z"
        style={{ fill: "var(--surface-2, #141a26)" }}
        opacity="0.6"
      />
      {/* lanes */}
      {lanes.map((y, i) => (
        <path
          key={y}
          d={`M-10 ${y} Q180 ${y - 30} 370 ${y - 6}`}
          fill="none"
          stroke="#b6ef1e"
          strokeWidth="2"
          opacity={0.26 - i * 0.07}
        />
      ))}
      {/* start/finish tick line */}
      <path
        d="M300 150 L316 116"
        stroke="#c8f83f"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray="2 7"
        opacity="0.7"
      />
      {/* soft contact shadow for the runner (lower-left) */}
      <ellipse cx="86" cy="150" rx="60" ry="9" fill="#000" opacity="0.22" />
    </svg>
  );
}

/** The pot at the finish — a small pile of coins the runner is chasing. */
function CoinStack({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 96 72"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <ellipse cx="48" cy="62" rx="34" ry="7" fill="#000" opacity="0.2" />
      {renderCoin("s1", 32, 52, 15, { mark: false })}
      {renderCoin("s2", 60, 50, 15, { mark: false })}
      {renderCoin("s3", 46, 40, 16, { mark: true })}
      {renderCoin("s4", 44, 26, 16, { mark: true })}
    </svg>
  );
}

/**
 * The hero illustration: Rolly mid-run on a curved track, gold coins arcing
 * from the stride up toward the pot at the finish. Decorative as a whole.
 */
export function HeroRunner({ className }: { className?: string }) {
  return (
    <div className={cn("relative", className)} aria-hidden="true">
      <TrackArc className="absolute inset-0 h-full w-full" />

      {/* coins arcing from the runner toward the pot */}
      <div className="stk-arc absolute bottom-[42%] left-[34%] w-6 sm:w-7">
        <Coin className="w-full" squash={0.85} />
      </div>
      <div
        className="stk-arc absolute bottom-[54%] left-[48%] w-5 sm:w-6"
        style={{ animationDelay: "0.4s" }}
      >
        <Coin className="w-full" squash={0.6} />
      </div>
      <div
        className="stk-arc absolute bottom-[60%] left-[62%] w-4 sm:w-5"
        style={{ animationDelay: "0.8s" }}
      >
        <Coin className="w-full" squash={0.95} />
      </div>

      {/* the pot at the finish */}
      <CoinStack className="absolute bottom-[6%] right-[6%] w-16 sm:w-20" />

      {/* the runner */}
      <Mascot pose="run" className="absolute bottom-[5%] left-[4%] w-24 sm:w-28" />

      <style
        dangerouslySetInnerHTML={{
          __html:
            ".stk-arc{animation:stkArc 3s ease-in-out infinite;transform-box:fill-box;transform-origin:center}@keyframes stkArc{0%,100%{transform:translateY(3px)}50%{transform:translateY(-7px)}}@media (prefers-reduced-motion:reduce){.stk-arc{animation:none!important}}",
        }}
      />
    </div>
  );
}

/* --------------------------------------------------------- section connector */

/**
 * The lane that threads the "how it works" steps together — a dashed track
 * line (ink under a faint lime) running left→right. Replaces a plain divider
 * with something from the product's world.
 */
export function TrackConnector({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 1000 24"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <line
        x1="0"
        y1="12"
        x2="964"
        y2="12"
        style={{ stroke: "var(--line-strong, #35435c)" }}
        strokeWidth="2"
        strokeDasharray="1 12"
        strokeLinecap="round"
      />
      <line
        x1="0"
        y1="12"
        x2="964"
        y2="12"
        stroke="#b6ef1e"
        strokeWidth="2"
        strokeDasharray="1 12"
        strokeLinecap="round"
        opacity="0.5"
      />
    </svg>
  );
}

/* --------------------------------------------------------------- CTA cheer */

/**
 * A celebratory Rolly for the closing CTA — cheering under a shower of coins.
 * Sits inside the CTA card's own decorative layer.
 */
export function CheerScene({ className }: { className?: string }) {
  return (
    <div className={cn("relative", className)} aria-hidden="true">
      <Coin
        className="stk-fall absolute right-[6%] top-[2%] w-6"
        squash={0.8}
      />
      <Coin
        className="stk-fall absolute left-[10%] top-[10%] w-5"
        squash={0.55}
      />
      <Coin
        className="stk-fall absolute right-[30%] top-[0%] w-4"
        squash={0.95}
      />
      <Mascot pose="cheer" className="mx-auto w-40 sm:w-44" />
      <style
        dangerouslySetInnerHTML={{
          __html:
            ".stk-fall{animation:stkFall 3.4s ease-in-out infinite;transform-box:fill-box;transform-origin:center}@keyframes stkFall{0%,100%{transform:translateY(0) rotate(0)}50%{transform:translateY(8px) rotate(8deg)}}@media (prefers-reduced-motion:reduce){.stk-fall{animation:none!important}}",
        }}
      />
    </div>
  );
}
