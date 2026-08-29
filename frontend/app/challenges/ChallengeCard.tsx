"use client";

/**
 * ChallengeCard — one challenge definition, art-led.
 *
 * The four card images are a deliberate series (shared ground, key light and
 * grain), so every card crops them identically: same aspect, same object
 * position, same gradient hand-off into the surface. Consistency across the
 * set is the point — a card that crops differently breaks the series.
 */

import Image from "next/image";
import { Badge, Button } from "@/components/ui";
import { IconArrowRight } from "@/components/ui/icons";
import type { Challenge } from "@/lib/types";
import {
  challengeTypeLabel,
  trackingModeLabel,
  winRuleLabel,
} from "@/components/lobby/meta";
import { artForChallenge } from "@/components/lobby/art";

export function ChallengeCard({ challenge }: { challenge: Challenge }) {
  const art = artForChallenge(challenge);

  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-lg border border-line bg-surface transition-colors duration-200 hover:border-line-strong">
      {/* Art plate — fixed 5/3 across the whole series. The subject sits at
          ~60% height and centre in every frame, so the crop is anchored there
          and left unscaled; zooming in pushes the figure out of the plate. */}
      <div className="relative aspect-[5/3] w-full shrink-0 overflow-hidden border-b border-line bg-canvas">
        <Image
          src={art.src}
          alt={art.alt}
          width={art.width}
          height={art.height}
          sizes="(min-width: 1024px) 420px, (min-width: 640px) 46vw, 92vw"
          className="h-full w-full object-cover object-[50%_58%] transition-transform duration-700 ease-out group-hover:scale-105"
        />
        {/* The art is a dark frame in BOTH themes, so it is treated as a plate
            with its own edge rather than blended into the surface — a
            `from-surface` fade would bleach a white band across it in light
            theme. A scrim anchored in the image's own ink keeps the top-row
            chips legible without touching the lit subject. */}
        <div
          aria-hidden
          className="absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-black/45 to-transparent"
        />
        {/* Type + unit ride on the art so the text block below stays clean */}
        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
          <Badge variant="brand" size="sm">
            {challengeTypeLabel(challenge.type)}
          </Badge>
          {/* Sits on the dark art plate in both themes, so it is pinned to a
              fixed dark chip + light text rather than theme-swapping tokens
              (which would put ink-strong-on-white over a dark photo). */}
          <span className="rounded-sm bg-black/55 px-1.5 py-0.5 font-mono text-[0.625rem] uppercase tracking-wider text-white backdrop-blur-sm">
            {challenge.unit}
          </span>
        </div>
      </div>

      <div className="relative flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="min-w-0 font-display text-lg font-bold leading-tight text-ink-strong">
            {challenge.title}
          </h3>
          <Badge variant="neutral" size="sm" className="shrink-0">
            {winRuleLabel(challenge)}
          </Badge>
        </div>

        <p className="mt-2 flex-1 text-pretty text-sm leading-relaxed text-ink-muted">
          {challenge.description}
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-3">
          <span className="text-xs text-ink-subtle">
            {trackingModeLabel(challenge.trackingMode)}
          </span>
          <Button
            href={`/lobbies/new?challenge=${challenge.id}`}
            variant="ghost"
            size="sm"
            iconRight={<IconArrowRight />}
          >
            Start a lobby
          </Button>
        </div>
      </div>
    </article>
  );
}
