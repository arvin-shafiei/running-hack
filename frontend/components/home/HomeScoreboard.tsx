"use client";

/**
 * HomeScoreboard — the hero's floating race panel.
 *
 * Client-only because it advances a demo clock: the leader's split ticks and
 * the pot grows, so the first thing a visitor sees is the product *behaving*
 * like a live timing board rather than a screenshot of one. All figures are
 * illustrative demo data, never real users.
 *
 * Under reduced motion the interval is never started, so the panel renders as a
 * static, correct scoreboard.
 */

import { useEffect, useState } from "react";
import { Avatar, Badge, LiveDot, Money, StakeMeter } from "@/components/ui";
import { IconStopwatch, IconTrophy } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

interface Runner {
  name: string;
  /** Elapsed seconds — formatted to m:ss so the column stays tabular. */
  seconds: number;
  note: string;
}

const RUNNERS: Runner[] = [
  { name: "Priya Nair", seconds: 402, note: "6:42/mi" },
  { name: "Marcus Bell", seconds: 418, note: "6:58/mi" },
  { name: "Dan Okafor", seconds: 435, note: "7:15/mi" },
];

const STAKE_PENCE = 500;
const CAPACITY = 5;

function mmss(total: number): string {
  const m = Math.floor(total / 60);
  const s = Math.floor(total % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function HomeScoreboard() {
  // `tick` drives the still-running fourth runner's clock.
  const [tick, setTick] = useState(0);
  const [paid, setPaid] = useState(3);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const clock = window.setInterval(() => setTick((t) => t + 1), 1000);
    // One staged "someone just staked in" beat, to show the pot filling.
    const stake = window.setTimeout(() => setPaid(4), 2600);
    return () => {
      window.clearInterval(clock);
      window.clearTimeout(stake);
    };
  }, []);

  const potPence = paid * STAKE_PENCE;

  return (
    <div className="relative w-full">
      {/* Lime bloom behind the panel — establishes it as the lit object in the
          frame without adding a second elevation on the card itself. */}
      <div
        aria-hidden
        className="pointer-events-none absolute -inset-6 rounded-[2rem] bg-brand/10 blur-3xl"
      />

      <div className="relative overflow-hidden rounded-xl border border-line-strong bg-surface/80 shadow-xl backdrop-blur-md">
        {/* Header strip — reads as the board's title bar */}
        <div className="flex items-start justify-between gap-4 border-b border-line-subtle bg-surface-2/60 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[0.6875rem] font-medium uppercase tracking-wider text-ink-muted">
              <IconStopwatch className="h-3.5 w-3.5 text-brand-text" />
              <span className="truncate">Sunday Mile · Run</span>
            </div>
            <h2 className="mt-1 truncate font-display text-lg font-bold text-ink-strong sm:text-xl">
              The Track Club
            </h2>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1.5">
            <Badge variant="success" dot size="sm">
              Open
            </Badge>
            <LiveDot label="LIVE" size="sm" />
          </div>
        </div>

        {/* The pot — the single biggest figure on the board, as it should be. */}
        <div className="flex items-end justify-between gap-4 border-b border-line-subtle px-5 py-4 sm:px-6">
          <div>
            <span className="text-[0.6875rem] font-medium uppercase tracking-wider text-ink-muted">
              Pot on the line
            </span>
            <div role="status" aria-live="polite" className="mt-0.5">
              <Money pence={potPence} tone="pot" size="lg" weight="bold" />
            </div>
          </div>
          <span className="pb-1 font-mono text-xs tabular-nums text-ink-subtle">
            <Money pence={STAKE_PENCE} compact tone="muted" weight="medium" />{" "}
            each
          </span>
        </div>

        <div className="px-5 py-5 sm:px-6">
          {/* Seats carry the fill state; the pot figure sits beside them so the
              two readouts complement rather than repeat each other. */}
          <StakeMeter
            paid={paid}
            joined={4}
            capacity={CAPACITY}
            stakePence={STAKE_PENCE}
            size="sm"
          />

          {/* The board itself. Ranks are mono so the column never shifts. */}
          <ol className="mt-5 flex flex-col">
            {RUNNERS.map((r, i) => {
              const leader = i === 0;
              return (
                <li
                  key={r.name}
                  className={cn(
                    "flex items-center gap-3 rounded-md px-2 py-2",
                    leader && "bg-pot-soft",
                  )}
                >
                  <span className="w-4 shrink-0 text-center font-mono text-xs tabular-nums text-ink-subtle">
                    {i + 1}
                  </span>
                  <Avatar name={r.name} size="sm" />
                  <div className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-medium text-ink">
                        {r.name}
                      </span>
                      {leader && (
                        <IconTrophy className="h-3.5 w-3.5 shrink-0 text-pot-text" />
                      )}
                    </span>
                    <span className="text-xs text-ink-subtle">{r.note}</span>
                  </div>
                  <span
                    className={cn(
                      "shrink-0 font-mono text-lg tabular-nums",
                      leader
                        ? "font-semibold text-pot-text"
                        : "text-ink",
                    )}
                  >
                    {mmss(r.seconds)}
                  </span>
                </li>
              );
            })}

            {/* The viewer's own row — still running, so its clock ticks. */}
            <li className="flex items-center gap-3 rounded-md border border-dashed border-brand/40 px-2 py-2">
              <span className="w-4 shrink-0 text-center font-mono text-xs tabular-nums text-ink-subtle">
                4
              </span>
              <Avatar name="You" size="sm" />
              <div className="min-w-0 flex-1">
                <span className="truncate text-sm font-medium text-brand-text">
                  You
                </span>
                <span className="block text-xs text-ink-subtle">
                  on the start line
                </span>
              </div>
              <span
                className="shrink-0 font-mono text-lg tabular-nums text-ink-muted"
                suppressHydrationWarning
              >
                {mmss(tick)}
              </span>
            </li>
          </ol>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-line-subtle bg-surface-2/60 px-5 py-3 text-[0.6875rem] uppercase tracking-wider text-ink-subtle sm:px-6">
          <span>Fastest mile takes the pot</span>
          <span className="font-mono">verify · settle · payout</span>
        </div>
      </div>
    </div>
  );
}
