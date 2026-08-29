"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError } from "@/lib/api";
import { useSession } from "@/lib/auth";
import { elevenLabsConfigured, useSpeak } from "@/lib/useSpeak";
import type {
  Confidence,
  TrendDirection,
  WellnessGoal,
  WellnessInsight,
  WellnessProfile,
} from "@/lib/types";
import { Badge, Button, Card, Skeleton, StatTile } from "@/components/ui";
import { Field, Input } from "@/components/ui/Field";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  ErrorBanner,
  ErrorState,
  PageContainer,
  PageHeader,
  SignInGate,
} from "@/components/lobby/ui";
import {
  IconArrowRight,
  IconCheck,
  IconFlame,
  IconPlus,
  IconStopwatch,
  type IconProps,
} from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { Sparkline } from "@/components/wellness/Sparkline";

const GOALS: { value: WellnessGoal; label: string; blurb: string }[] = [
  { value: "cardio_fitness", label: "Cardio fitness", blurb: "Resting heart rate" },
  { value: "recovery", label: "Recovery", blurb: "Heart-rate variability" },
  { value: "sleep", label: "Sleep", blurb: "Hours slept" },
];

const directionSentiment: Record<TrendDirection, "positive" | "negative" | "neutral"> = {
  improving: "positive",
  worsening: "negative",
  flat: "neutral",
};

const directionBadge: Record<TrendDirection, "success" | "danger" | "neutral"> = {
  improving: "success",
  worsening: "danger",
  flat: "neutral",
};

const confidenceBadge: Record<Confidence, "success" | "info" | "neutral"> = {
  high: "success",
  moderate: "info",
  low: "neutral",
  none: "neutral",
};

function fmt(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

/** Small inline speaker glyph (the shared icon set has no audio icon). */
function IconSpeaker(p: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      width="1em"
      height="1em"
      aria-hidden
      {...p}
    >
      <path d="M11 5 6 9H3v6h3l5 4V5Z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7" />
      <path d="M18.5 5.5a9 9 0 0 1 0 13" />
    </svg>
  );
}

export default function LoopPage() {
  const { status } = useSession();

  const [profile, setProfile] = useState<WellnessProfile | null | undefined>(undefined);
  const [insight, setInsight] = useState<WellnessInsight | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [interventionLabel, setInterventionLabel] = useState("");

  // Voice: ElevenLabs when a key is configured (Best-Voice track), else the
  // browser's speech synthesis — so the verdict can be heard hands-free.
  const { speak, stop, speaking } = useSpeak();
  const speakVerdict = (text: string) => (speaking ? stop() : void speak(text));

  const load = () => {
    setLoadError(null);
    setProfile(undefined);
    Promise.all([api.wellness.get(), api.wellness.insight()])
      .then(([p, i]) => {
        setProfile(p);
        setInsight(i);
      })
      .catch((err) =>
        setLoadError(
          err instanceof ApiError
            ? err.message
            : "Couldn't load your loop. Check that the API is running.",
        ),
      );
  };

  useEffect(() => {
    if (status !== "authenticated") return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch-on-mount resets to a pending state
    load();
  }, [status]);

  const runAction = async (fn: () => Promise<unknown>) => {
    setActionError(null);
    setBusy(true);
    stop();
    try {
      await fn();
      const [p, i] = await Promise.all([api.wellness.get(), api.wellness.insight()]);
      setProfile(p);
      setInsight(i);
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "That didn't work. Try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const onGenerateDemo = () => runAction(() => api.wellness.generateDemo());
  const onSetGoal = (goal: WellnessGoal) => runAction(() => api.wellness.setGoal(goal));
  const onLogIntervention = (e: FormEvent) => {
    e.preventDefault();
    if (!interventionLabel.trim()) return;
    const label = interventionLabel.trim();
    runAction(() => api.wellness.addIntervention(label)).then(() =>
      setInterventionLabel(""),
    );
  };

  if (status === "loading") {
    return (
      <PageContainer>
        <Skeleton height={92} radius="rounded-lg" />
        <Skeleton height={360} radius="rounded-lg" className="mt-8" />
      </PageContainer>
    );
  }

  if (status !== "authenticated") {
    return (
      <PageContainer>
        <PageHeader
          eyebrow="Healf · Feedback loop"
          title="Is it actually working?"
          description="Log what you change; get a clear verdict on whether it moved your body's numbers — spoken aloud, with the uncertainty made visible."
        />
        <div className="mt-8">
          <SignInGate
            title="Sign in to open your loop"
            description="Your wellness data is private to you. Sign in to see whether your latest change is working."
          />
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Healf · Feedback loop"
        title="Is it actually working?"
        description="Stakes already gets you to take the action and verifies it. The loop closes it: log a change and see whether your body's numbers moved — one decision, not another dashboard."
        actions={
          <div className="flex items-center gap-1 rounded-lg border border-line-strong bg-surface-2 p-1" role="group" aria-label="Wellness goal">
            {GOALS.map((g) => {
              const active = profile?.goal === g.value;
              return (
                <button
                  key={g.value}
                  type="button"
                  aria-pressed={active}
                  disabled={busy}
                  onClick={() => onSetGoal(g.value)}
                  title={g.blurb}
                  className={cn(
                    "inline-flex h-9 items-center rounded-md px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
                    active ? "bg-surface text-ink-strong shadow-sm" : "text-ink-muted hover:text-ink",
                  )}
                >
                  {g.label}
                </button>
              );
            })}
          </div>
        }
      />

      {loadError ? (
        <div className="mt-8">
          <ErrorState message={loadError} onRetry={load} />
        </div>
      ) : profile === undefined ? (
        <div className="mt-8 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <Skeleton height={380} radius="rounded-lg" />
          <Skeleton height={380} radius="rounded-lg" />
        </div>
      ) : profile === null || !insight ? (
        <div className="mt-8">
          <EmptyState
            icon={<IconStopwatch />}
            title="No data in your loop yet"
            description="Connect a wearable and log a change to start measuring — or drop in a realistic sample dataset to see how the loop reads it."
            action={
              <Button onClick={onGenerateDemo} loading={busy} iconLeft={<IconFlame />}>
                Generate sample data
              </Button>
            }
          />
          {actionError && <ErrorBanner className="mt-4" message={actionError} />}
        </div>
      ) : (
        <div className="mt-8 grid items-start gap-6 lg:grid-cols-[1.55fr_1fr]">
          <VerdictCard
            insight={insight}
            speaking={speaking}
            onSpeak={() => speakVerdict(insight.spoken)}
          />

          <div className="flex flex-col gap-6">
            <NextStepCard insight={insight} />

            <Card padding="lg" className="flex flex-col gap-4">
              <div>
                <h2 className="font-display text-lg font-bold text-ink-strong">
                  Log a change
                </h2>
                <p className="mt-1 text-sm text-ink-muted">
                  Started a supplement, changed training, cut caffeine? Log it and
                  the loop measures its effect from today.
                </p>
              </div>
              <form onSubmit={onLogIntervention} className="flex flex-col gap-3" noValidate>
                <Field label="What changed?">
                  <Input
                    value={interventionLabel}
                    placeholder="e.g. Magnesium before bed"
                    onChange={(e) => setInterventionLabel(e.target.value)}
                    disabled={busy}
                  />
                </Field>
                <Button
                  type="submit"
                  fullWidth
                  loading={busy}
                  disabled={!interventionLabel.trim()}
                  iconLeft={<IconPlus />}
                >
                  Log change
                </Button>
              </form>
              {actionError && <ErrorBanner message={actionError} />}
              <Button
                variant="ghost"
                size="sm"
                onClick={onGenerateDemo}
                disabled={busy}
                className="self-start"
              >
                Reset with fresh sample data
              </Button>
            </Card>
          </div>
        </div>
      )}
    </PageContainer>
  );
}

/* ------------------------------------------------------------- verdict card -- */

function VerdictCard({
  insight,
  speaking,
  onSpeak,
}: {
  insight: WellnessInsight;
  speaking: boolean;
  onSpeak: () => void;
}) {
  const sentiment = directionSentiment[insight.direction];
  const hasVerdict = insight.confidence !== "none";
  const changed = insight.deltaPct !== 0;
  const voiceLabel = elevenLabsConfigured() ? "ElevenLabs" : "browser";

  return (
    <Card padding="lg" elevated className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="brand" dot>
          {insight.metric}
        </Badge>
        {hasVerdict && (
          <>
            <Badge variant={directionBadge[insight.direction]}>
              {insight.direction}
            </Badge>
            <Badge variant={confidenceBadge[insight.confidence]} mono>
              {insight.confidence} confidence
            </Badge>
          </>
        )}
        <div className="ml-auto">
          <Button
            variant="secondary"
            size="sm"
            onClick={onSpeak}
            iconLeft={<IconSpeaker />}
            aria-pressed={speaking}
          >
            {speaking ? "Stop" : "Play verdict"}
          </Button>
        </div>
      </div>

      <p className="text-balance font-display text-2xl font-bold leading-snug text-ink-strong">
        {insight.verdict}
      </p>

      {insight.intervention && (
        <p className="-mt-2 text-sm text-ink-muted">
          Measuring since you logged{" "}
          <span className="font-medium text-ink">“{insight.intervention}”</span>.
        </p>
      )}

      {hasVerdict && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatTile
            label="Before"
            value={fmt(insight.beforeMean)}
            unit={insight.unit}
            hint={`${insight.beforeDays} days`}
          />
          <StatTile
            label="After"
            value={fmt(insight.afterMean)}
            unit={insight.unit}
            sentiment={sentiment}
            hint={`${insight.afterDays} days`}
          />
          {changed && (
            <StatTile
              label="Change"
              value={`${insight.deltaPct > 0 ? "+" : ""}${fmt(insight.deltaPct)}`}
              unit="%"
              sentiment={sentiment}
            />
          )}
          <StatTile
            label="Days tracked"
            value={insight.beforeDays + insight.afterDays}
            unit="days"
          />
        </div>
      )}

      {insight.series.length > 1 && (
        <Sparkline
          points={insight.series}
          direction={insight.direction}
          unit={insight.unit}
        />
      )}

      <p className="flex items-start gap-2 rounded-lg border border-line-subtle bg-surface-2 px-3.5 py-2.5 text-xs text-ink-subtle">
        <IconShieldGlyph className="mt-px h-3.5 w-3.5 shrink-0" />
        <span>
          {insight.disclaimer}
          <span className="text-ink-muted"> Voice: {voiceLabel}.</span>
        </span>
      </p>
    </Card>
  );
}

function NextStepCard({ insight }: { insight: WellnessInsight }) {
  return (
    <Card padding="lg" className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-brand-soft text-brand-text">
          <IconArrowRight className="h-4 w-4" />
        </span>
        <h2 className="font-display text-lg font-bold text-ink-strong">
          Your next step
        </h2>
      </div>
      <p className="text-pretty text-base leading-relaxed text-ink">
        {insight.nextStep}
      </p>
      {insight.confidence === "none" && (
        <p className="flex items-center gap-1.5 text-sm text-ink-muted">
          <IconCheck className="h-4 w-4 text-ink-subtle" />
          The loop won’t guess — it waits for enough data before calling it.
        </p>
      )}
    </Card>
  );
}

/** Tiny privacy/shield glyph for the disclaimer row. */
function IconShieldGlyph(p: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...p}
    >
      <path d="M12 3 5 6v6c0 4 3 6.5 7 8 4-1.5 7-4 7-8V6l-7-3Z" />
    </svg>
  );
}
