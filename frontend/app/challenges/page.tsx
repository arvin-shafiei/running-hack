"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError } from "@/lib/api";
import { useSession } from "@/lib/auth";
import type {
  Challenge,
  ChallengeType,
  ChallengeUnit,
  CreateChallengeInput,
  TrackingMode,
} from "@/lib/types";
import { Button, Card, Skeleton } from "@/components/ui";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  IconArrowRight,
  IconCheck,
  IconPlus,
  IconTarget,
} from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import {
  challengeTypeLabel,
  trackingModeLabel,
} from "@/components/lobby/meta";
import {
  ErrorBanner,
  ErrorState,
  PageContainer,
  PageHeader,
} from "@/components/lobby/ui";
import { Reveal } from "@/components/motion";
import { ChallengeCard } from "./ChallengeCard";

const TYPE_OPTIONS: ChallengeType[] = ["pushup", "run", "plank", "custom"];
const UNIT_OPTIONS: ChallengeUnit[] = ["reps", "miles", "seconds"];
const TRACKING_OPTIONS: TrackingMode[] = ["honor", "manual", "browser_model"];

/** Sensible unit + win-rule defaults per challenge type. */
function suggestFor(type: ChallengeType): {
  unit: ChallengeUnit;
  higherWins: boolean;
} {
  switch (type) {
    case "run":
      return { unit: "miles", higherWins: true };
    case "plank":
      return { unit: "seconds", higherWins: true };
    case "pushup":
      return { unit: "reps", higherWins: true };
    case "custom":
    default:
      return { unit: "reps", higherWins: true };
  }
}

export default function ChallengesPage() {
  const { status } = useSession();

  const [challenges, setChallenges] = useState<Challenge[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [type, setType] = useState<ChallengeType>("pushup");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [unit, setUnit] = useState<ChallengeUnit>("reps");
  const [higherWins, setHigherWins] = useState(true);
  const [trackingMode, setTrackingMode] = useState<TrackingMode>("honor");

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [justCreated, setJustCreated] = useState<string | null>(null);

  const load = () => {
    setLoadError(null);
    setChallenges(null);
    api.challenges
      .list()
      .then(setChallenges)
      .catch((err) =>
        setLoadError(
          err instanceof ApiError
            ? err.message
            : "Couldn't load challenges. Check that the API is running.",
        ),
      );
  };

  // The challenge library is public — load it for everyone, including the card
  // artwork, rather than hiding it behind the session.
  useEffect(() => {
    if (status === "loading") return;
    // Fetch-on-mount: `load` resets to its pending state before the request
    // resolves. That synchronous reset is intended, not a cascading render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [status]);

  const onTypeChange = (next: ChallengeType) => {
    setType(next);
    const s = suggestFor(next);
    setUnit(s.unit);
    setHigherWins(s.higherWins);
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setJustCreated(null);
    const errs: Record<string, string> = {};
    if (!title.trim()) errs.title = "Give the challenge a title.";
    if (!description.trim()) errs.description = "Describe how it's performed.";
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const input: CreateChallengeInput = {
      type,
      title: title.trim(),
      description: description.trim(),
      unit,
      higherWins,
      trackingMode,
    };
    setSubmitting(true);
    try {
      const created = await api.challenges.create(input);
      setChallenges((prev) => (prev ? [created, ...prev] : [created]));
      setJustCreated(created.title);
      setTitle("");
      setDescription("");
    } catch (err) {
      setSubmitError(
        err instanceof ApiError
          ? err.message
          : "Couldn't create the challenge. Try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (status === "loading") {
    return (
      <PageContainer>
        <Skeleton height={92} radius="rounded-lg" />
        <Skeleton height={420} radius="rounded-lg" className="mt-8" />
      </PageContainer>
    );
  }

  const isAnonymous = status !== "authenticated";

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Challenges"
        title="Challenge library"
        description="Definitions of the activities lobbies compete on. Each sets a unit and whether higher or lower wins."
      />

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        {/* Library — the art series, two-up once there's room. */}
        <div>
          {loadError ? (
            <ErrorState message={loadError} onRetry={load} />
          ) : challenges === null ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} height={320} radius="rounded-lg" />
              ))}
            </div>
          ) : challenges.length === 0 ? (
            <EmptyState
              icon={<IconTarget />}
              title="No challenges yet"
              description="Define the first challenge with the form — then anyone can start a lobby on it."
            />
          ) : (
            <>
              <p className="mb-4 text-sm text-ink-muted">
                <span className="font-mono tabular-nums text-ink">
                  {challenges.length}
                </span>{" "}
                {challenges.length === 1 ? "definition" : "definitions"} in the
                library.
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                {challenges.map((c, i) => (
                  <Reveal key={c.id} index={i} step={55}>
                    <ChallengeCard challenge={c} />
                  </Reveal>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Create form — reading the library is public, authoring is not. */}
        <div>
          <Card padding="lg" className="flex flex-col gap-5 lg:sticky lg:top-24">
            <div>
              <h2 className="font-display text-lg font-bold text-ink-strong">
                New challenge
              </h2>
              <p className="mt-1 text-sm text-ink-muted">
                Define an activity for lobbies to compete on.
              </p>
            </div>

            {isAnonymous ? (
              <>
                <p className="text-sm text-ink-muted">
                  Anyone can browse the library. Sign in to add your own
                  challenge and start a lobby on it.
                </p>
                <Button href="/onboarding" fullWidth iconRight={<IconArrowRight />}>
                  Sign in to add a challenge
                </Button>
              </>
            ) : (
              <>

            {justCreated && (
              <div className="flex items-center gap-2 rounded-lg border border-success/30 bg-success-soft px-3.5 py-2.5 text-sm text-success-text">
                <IconCheck className="h-4 w-4 shrink-0" />
                Added “{justCreated}” to the library.
              </div>
            )}

            <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
              <Field label="Type" required>
                <Select
                  value={type}
                  onChange={(e) => onTypeChange(e.target.value as ChallengeType)}
                >
                  {TYPE_OPTIONS.map((t) => (
                    <option key={t} value={t}>
                      {challengeTypeLabel(t)}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field label="Title" required error={fieldErrors.title}>
                <Input
                  value={title}
                  placeholder="e.g. Max push-ups in 60s"
                  onChange={(e) => setTitle(e.target.value)}
                  invalid={Boolean(fieldErrors.title)}
                />
              </Field>

              <Field
                label="Description"
                required
                error={fieldErrors.description}
              >
                <Textarea
                  value={description}
                  placeholder="How is it performed and measured?"
                  onChange={(e) => setDescription(e.target.value)}
                  invalid={Boolean(fieldErrors.description)}
                />
              </Field>

              <div className="grid grid-cols-2 gap-4">
                <Field label="Unit" required>
                  <Select
                    value={unit}
                    onChange={(e) => setUnit(e.target.value as ChallengeUnit)}
                  >
                    {UNIT_OPTIONS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </Select>
                </Field>

                <Field label="Tracking" required>
                  <Select
                    value={trackingMode}
                    onChange={(e) =>
                      setTrackingMode(e.target.value as TrackingMode)
                    }
                  >
                    {TRACKING_OPTIONS.map((m) => (
                      <option key={m} value={m}>
                        {trackingModeLabel(m)}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>

              <Field label="Win rule" required>
                <div
                  role="radiogroup"
                  aria-label="Win rule"
                  className="grid grid-cols-2 gap-1 rounded-lg border border-line-strong bg-surface-2 p-1"
                >
                  {(
                    [
                      { value: true, label: "Higher wins" },
                      { value: false, label: "Lower wins" },
                    ] as const
                  ).map((opt) => {
                    const active = higherWins === opt.value;
                    return (
                      <button
                        key={String(opt.value)}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setHigherWins(opt.value)}
                        className={cn(
                          "inline-flex h-9 items-center justify-center rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          active
                            ? "bg-surface text-ink-strong shadow-sm"
                            : "text-ink-muted hover:text-ink",
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </Field>

              {submitError && <ErrorBanner message={submitError} />}

              <Button
                type="submit"
                fullWidth
                loading={submitting}
                iconLeft={<IconPlus />}
              >
                Create challenge
              </Button>
            </form>
              </>
            )}
          </Card>
        </div>
      </div>
    </PageContainer>
  );
}
