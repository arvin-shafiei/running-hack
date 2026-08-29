"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";
import { SKIN, GOLD, renderCoin, renderSparkle } from "./primitives";

export type MascotPose = "run" | "dance" | "cheer" | "idle";

export interface MascotProps {
  /** Body language. Defaults to a relaxed idle. */
  pose?: MascotPose;
  className?: string;
  /**
   * Accessible name. When omitted the mascot is treated as decorative
   * (`aria-hidden`). When present it becomes an `img` with a `<title>`.
   */
  title?: string;
}

/* ------------------------------------------------------------------ helpers */

/** A stubby limb: a round-capped stroke that reads as a soft capsule. */
function Limb({ d, w = 15 }: { d: string; w?: number }) {
  return (
    <path
      d={d}
      fill="none"
      stroke={SKIN.limb}
      strokeWidth={w}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

/** A mitten hand at the end of an arm. */
function Hand({ x, y, r = 12 }: { x: number; y: number; r?: number }) {
  return (
    <>
      <circle cx={x} cy={y} r={r} fill={SKIN.body} />
      <path
        d={`M${x - r} ${y} A ${r} ${r} 0 0 0 ${x + r} ${y} Z`}
        fill={SKIN.bodyLo}
        opacity={0.35}
      />
    </>
  );
}

/** A chunky running shoe, drawn toe-forward and mirrored via `dir`. */
function Shoe({ x, y, dir = 1 }: { x: number; y: number; dir?: 1 | -1 }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${dir} 1)`}>
      {/* upper */}
      <path
        d="M-11 9 Q-13 -11 5 -11 Q24 -11 30 9 Z"
        fill={SKIN.bodyLo}
      />
      {/* swoosh */}
      <path
        d="M-6 7 Q10 -4 26 8"
        fill="none"
        stroke={SKIN.body}
        strokeWidth={3.5}
        strokeLinecap="round"
      />
      {/* laces */}
      <circle cx={-2} cy={-4} r={1.9} fill={SKIN.ink} />
      <circle cx={3} cy={-6} r={1.9} fill={SKIN.ink} />
      {/* sole */}
      <rect x={-14} y={7} width={47} height={12} rx={6} fill={SKIN.sole} />
    </g>
  );
}

/* --------------------------------------------------------------- body + face */

type Expression = "soft" | "focused" | "grin";

function Face({ expression }: { expression: Expression }) {
  const browTilt = expression === "focused" ? 10 : expression === "grin" ? -8 : 0;
  const eyeRy = expression === "focused" ? 8 : 9.5;

  return (
    <g>
      {/* cheeks */}
      <ellipse cx={94} cy={176} rx={10} ry={6} fill={SKIN.blush} opacity={0.3} />
      <ellipse cx={166} cy={176} rx={10} ry={6} fill={SKIN.blush} opacity={0.3} />

      {/* eyes */}
      <ellipse cx={112} cy={160} rx={8} ry={eyeRy} fill={SKIN.ink} />
      <ellipse cx={148} cy={160} rx={8} ry={eyeRy} fill={SKIN.ink} />
      <circle cx={109} cy={156} r={2.6} fill={SKIN.glint} />
      <circle cx={145} cy={156} r={2.6} fill={SKIN.glint} />

      {/* brows */}
      <rect
        x={103}
        y={140}
        width={18}
        height={5}
        rx={2.5}
        fill={SKIN.ink}
        transform={`rotate(${browTilt} 112 142)`}
      />
      <rect
        x={139}
        y={140}
        width={18}
        height={5}
        rx={2.5}
        fill={SKIN.ink}
        transform={`rotate(${-browTilt} 148 142)`}
      />

      {/* mouth */}
      {expression === "soft" && (
        <path
          d="M116 182 Q130 194 144 182"
          fill="none"
          stroke={SKIN.ink}
          strokeWidth={5}
          strokeLinecap="round"
        />
      )}
      {expression === "focused" && (
        <g>
          <path
            d="M118 182 Q130 176 142 182 Q138 198 130 198 Q122 198 118 182 Z"
            fill={SKIN.ink}
          />
          <rect x={121} y={182} width={18} height={4} rx={2} fill={SKIN.glint} />
        </g>
      )}
      {expression === "grin" && (
        <g>
          <path
            d="M108 180 Q130 188 152 180 Q148 206 130 206 Q112 206 108 180 Z"
            fill={SKIN.ink}
          />
          <path
            d="M113 181 Q130 187 147 181 L147 185 Q130 191 113 185 Z"
            fill={SKIN.glint}
          />
          <ellipse cx={130} cy={200} rx={9} ry={5} fill="#f6788a" />
        </g>
      )}
    </g>
  );
}

/**
 * The foam-roller torso: a hollow cylinder with a lit top ring, a soft
 * dotted-foam texture, and a reflective highlight down the tube.
 */
function Body({ id, expression }: { id: string; expression: Expression }) {
  const bodyPath =
    "M 76 104 A 54 17 0 0 1 184 104 L 184 242 A 54 18 0 0 0 76 242 Z";
  return (
    <g>
      {/* underside base */}
      <ellipse cx={130} cy={250} rx={53} ry={15} fill={SKIN.bodyLo} />

      {/* tube wall */}
      <path d={bodyPath} fill={`url(#${id}-tube)`} />

      {/* foam texture, clipped to the tube */}
      <g clipPath={`url(#${id}-clip)`}>
        <rect
          x={70}
          y={88}
          width={120}
          height={172}
          fill={`url(#${id}-foam)`}
        />
        {/* reflective highlight down the left of the cylinder */}
        <rect
          x={92}
          y={112}
          width={15}
          height={128}
          rx={7.5}
          fill={SKIN.bodyHi}
          opacity={0.5}
        />
        {/* shade down the right */}
        <path
          d="M170 110 Q184 175 170 240 L188 240 L188 110 Z"
          fill={SKIN.bodyLo}
          opacity={0.28}
        />
      </g>

      {/* lit top ring (annulus) with the hollow core */}
      <ellipse cx={130} cy={104} rx={54} ry={17} fill={SKIN.bodyHi} />
      <ellipse cx={130} cy={104} rx={54} ry={17} fill={SKIN.cap} opacity={0.4} />
      <ellipse cx={130} cy={104} rx={24} ry={7.6} fill={SKIN.core} />
      <path
        d="M106 104 A 24 7.6 0 0 0 154 104"
        fill="none"
        stroke={SKIN.bodyLo}
        strokeWidth={2.4}
        opacity={0.7}
      />
      <ellipse cx={126} cy={101} rx={13} ry={3.4} fill={SKIN.glint} opacity={0.5} />

      <Face expression={expression} />
    </g>
  );
}

/* ---------------------------------------------------------------- assembly */

const STYLE = `
.stk-bob{animation:stkBob .62s cubic-bezier(.45,0,.55,1) infinite}
.stk-breathe{animation:stkBreathe 3.6s ease-in-out infinite;transform-box:fill-box;transform-origin:50% 100%}
.stk-sway{animation:stkSway 3s cubic-bezier(.65,0,.35,1) infinite;transform-box:fill-box;transform-origin:50% 94%}
.stk-hop{animation:stkHop 1.7s cubic-bezier(.3,0,.4,1) infinite}
.stk-float{animation:stkFloat 2.6s ease-in-out infinite;transform-box:fill-box;transform-origin:center}
.stk-twinkle{animation:stkTwinkle 2.1s ease-in-out infinite;transform-box:fill-box;transform-origin:center}
@keyframes stkBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}
@keyframes stkBreathe{0%,100%{transform:scaleY(1)}50%{transform:scaleY(1.022) translateY(-1px)}}
@keyframes stkSway{0%,100%{transform:rotate(-3.5deg)}50%{transform:rotate(3.5deg)}}
@keyframes stkHop{0%,100%{transform:translateY(0)}28%{transform:translateY(-7px)}48%{transform:translateY(-7px)}68%{transform:translateY(0)}}
@keyframes stkFloat{0%,100%{transform:translateY(2px)}50%{transform:translateY(-6px)}}
@keyframes stkTwinkle{0%,100%{transform:scale(.6);opacity:.45}50%{transform:scale(1.1);opacity:1}}
@media (prefers-reduced-motion:reduce){.stk-bob,.stk-breathe,.stk-sway,.stk-hop,.stk-float,.stk-twinkle{animation:none!important}}
`;

function Pose({ id, pose }: { id: string; pose: MascotPose }) {
  if (pose === "run") {
    return (
      <g className="stk-bob">
        <g transform="rotate(-7 130 250)">
          {/* speed lines */}
          <g stroke="#c8f83f" strokeLinecap="round" fill="none">
            <path d="M26 150 h30" strokeWidth={5} opacity={0.55} />
            <path d="M20 178 h34" strokeWidth={5} opacity={0.4} />
            <path d="M30 206 h26" strokeWidth={5} opacity={0.28} />
          </g>
          {/* back (far) arm + leg */}
          <Limb d="M84 156 Q64 162 56 182" />
          <Hand x={54} y={184} r={11} />
          <Limb d="M110 250 Q92 270 78 288" w={18} />
          <Shoe x={74} y={290} dir={1} />
          {/* body */}
          <Body id={id} expression="focused" />
          {/* front (near) arm + leg */}
          <Limb d="M180 152 Q198 146 202 126" />
          <Hand x={203} y={124} />
          <Limb d="M150 250 Q176 258 184 284" w={18} />
          <Shoe x={188} y={288} dir={1} />
        </g>
      </g>
    );
  }

  if (pose === "dance") {
    return (
      <g className="stk-sway">
        {/* twinkles */}
        <g className="stk-twinkle">{renderSparkle("d1", 42, 118, 9, "#dcff6e")}</g>
        <g className="stk-twinkle" style={{ animationDelay: "0.7s" }}>
          {renderSparkle("d2", 216, 150, 8, GOLD.hi)}
        </g>
        <g className="stk-twinkle" style={{ animationDelay: "1.3s" }}>
          {renderSparkle("d3", 205, 244, 7, GOLD.hi)}
        </g>
        <g className="stk-twinkle" style={{ animationDelay: "0.4s" }}>
          {renderSparkle("d4", 50, 236, 7, "#dcff6e")}
        </g>
        {/* far arm up-left + planted leg */}
        <Limb d="M80 150 Q56 132 60 106" />
        <Hand x={59} y={104} r={11} />
        <Limb d="M112 250 L106 288" w={18} />
        <Shoe x={104} y={290} dir={-1} />
        <Body id={id} expression="grin" />
        {/* near arm up-right + kicked leg */}
        <Limb d="M180 150 Q204 132 200 106" />
        <Hand x={201} y={104} />
        <Limb d="M148 250 Q172 266 190 268" w={18} />
        <Shoe x={194} y={270} dir={1} />
      </g>
    );
  }

  if (pose === "cheer") {
    return (
      <g className="stk-hop">
        {/* tossed coins */}
        <g className="stk-float">{renderCoin("t1", 130, 66, 15, { mark: true })}</g>
        <g className="stk-float" style={{ animationDelay: "0.5s" }}>
          {renderCoin("t2", 96, 88, 10, { squash: 0.7, rotate: -12 })}
        </g>
        <g className="stk-float" style={{ animationDelay: "1s" }}>
          {renderCoin("t3", 166, 84, 11, { squash: 0.85, rotate: 14 })}
        </g>
        <g className="stk-twinkle" style={{ animationDelay: "0.3s" }}>
          {renderSparkle("c1", 54, 132, 8, "#dcff6e")}
        </g>
        <g className="stk-twinkle" style={{ animationDelay: "0.9s" }}>
          {renderSparkle("c2", 208, 140, 7, GOLD.hi)}
        </g>
        {/* both arms up in a V */}
        <Limb d="M80 150 Q58 126 64 102" />
        <Hand x={63} y={100} r={11} />
        <Limb d="M114 250 Q106 270 102 288" w={18} />
        <Shoe x={100} y={290} dir={-1} />
        <Body id={id} expression="grin" />
        <Limb d="M180 150 Q202 126 196 102" />
        <Hand x={195} y={100} />
        <Limb d="M146 250 Q154 270 158 288" w={18} />
        <Shoe x={160} y={290} dir={1} />
      </g>
    );
  }

  // idle
  return (
    <g className="stk-breathe">
      {/* far arm resting */}
      <Limb d="M80 154 Q64 180 70 202" />
      <Hand x={70} y={204} r={11} />
      <Limb d="M114 250 Q106 270 100 288" w={18} />
      <Shoe x={98} y={290} dir={-1} />
      <Body id={id} expression="soft" />
      <Limb d="M180 154 Q196 180 190 202" />
      <Hand x={190} y={204} />
      <Limb d="M146 250 Q154 270 160 288" w={18} />
      <Shoe x={162} y={290} dir={1} />
    </g>
  );
}

/**
 * Rolly — the Stakes foam-roller mascot. A hollow lime cylinder with a face,
 * stubby limbs and running shoes. `pose` drives body language; a subtle,
 * reduced-motion-aware loop gives each pose life.
 */
export function Mascot({ pose = "idle", className, title }: MascotProps) {
  const id = "m" + useId().replace(/[^a-zA-Z0-9]/g, "");

  return (
    <svg
      viewBox="0 0 260 320"
      className={cn("block h-auto", className)}
      role={title ? "img" : undefined}
      aria-label={title || undefined}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {title ? <title>{title}</title> : null}
      <defs>
        <linearGradient id={`${id}-tube`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={SKIN.bodyHi} />
          <stop offset="46%" stopColor={SKIN.body} />
          <stop offset="100%" stopColor={SKIN.bodyLo} />
        </linearGradient>
        <pattern
          id={`${id}-foam`}
          width={13}
          height={13}
          patternUnits="userSpaceOnUse"
        >
          <circle cx={3} cy={3} r={1.7} fill={SKIN.bodyLo} opacity={0.32} />
          <circle cx={9.5} cy={9.5} r={1.7} fill={SKIN.bodyLo} opacity={0.32} />
        </pattern>
        <clipPath id={`${id}-clip`}>
          <path d="M 76 104 A 54 17 0 0 1 184 104 L 184 242 A 54 18 0 0 0 76 242 Z" />
        </clipPath>
      </defs>
      <style dangerouslySetInnerHTML={{ __html: STYLE }} />
      <Pose id={id} pose={pose} />
    </svg>
  );
}

export default Mascot;
