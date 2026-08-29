"use client";

import { Suspense, useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { useSession } from "@/lib/auth";
import type { Challenge, CreateLobbyInput, LobbyVisibility } from "@/lib/types";
import { Button, Card, Money, Skeleton } from "@/components/ui";
import { Field, Input, Select } from "@/components/ui/Field";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  IconArrowRight,
  IconPlus,
  IconShieldCheck,
  IconStopwatch,
  IconTarget,
  IconUsers,
} from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import {
  challengeTypeLabel,
  trackerModeForChallenge,
  winRuleLabel,
  type TrackerMode,
} from "@/components/lobby/meta";
import {
  ErrorBanner,
  ErrorState,
  PageContainer,
  PageHeader,
} from "@/components/lobby/ui";
import { InlineAuthPanel } from "@/components/auth/InlineAuthPanel";

const STAKE_PRESETS = [100, 250, 500, 1000, 2500];
const MEMBER_OPTIONS = [2, 3, 4, 5, 6, 8, 10, 12];

/**
 * How the result actually gets measured, keyed off the tracker the lobby will
 * open. This is the honest answer to "how is this counted?" — it reads from
 * `trackerModeForChallenge`, the same function the lobby room uses to pick the
 * recorder, so the copy can never drift from the behaviour.
 */
const TRACKER_COPY: Record<
  TrackerMode,
  { label: string; how: string; icon: React.ReactNode }
> = {
  pushup: {
    label: "Counted on camera",
    how: "Your camera counts each rep as you go. Nothing is uploaded.",
    icon: <IconTarget />,
  },
  starjump: {
    label: "Counted on camera",
    how: "Your camera counts each star jump as you go. Nothing is uploaded.",
    icon: <IconTarget />,
  },
  run: {
    label: "Tracked by GPS",
    how: "Your phone's GPS records the distance while you run.",
    icon: <IconStopwatch />,
  },
};

function NewLobbyForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { status, user, refresh } = useSession();

  const [challenges, setChallenges] = useState<Challenge[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [challengeId, setChallengeId] = useState("");
  const [typedName, setTypedName] = useState("");
  const [nameEdited, setNameEdited] = useState(false);
  const [stake, setStake] = useState("100");
  const [visibility, setVisibility] = useState<LobbyVisibility>("public");
  const [maxMembers, setMaxMembers] = useState(6);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadChallenges = () => {
    setLoadError(null);
    setChallenges(null);
    api.challenges
      .list()
      .then((list) => {
        setChallenges(list);
        const preselect = searchParams.get("challenge");
        setChallengeId((cur) => {
          if (cur) return cur;
          if (preselect && list.some((c) => c.id === preselect)) return preselect;
          return list[0]?.id ?? "";
        });
      })
      .catch((err) => {
        setLoadError(
          err instanceof ApiError
            ? err.message
            : "Couldn't load challenges. Check that the API is running.",
        );
      });
  };

  useEffect(() => {
    // Fetch-on-mount: the loader resets to its pending state before the request
    // resolves. That synchronous reset is intended, not a cascading render.
    // The challenge list is public, so it loads for signed-out visitors too —
    // they can shape the lobby first and sign in at the last step.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (status !== "loading") loadChallenges();
    // `loadChallenges` is redefined every render; `status` is the real trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  const selected = useMemo(
    () => challenges?.find((c) => c.id === challengeId),
    [challenges, challengeId],
  );

  // The name tracks the picked challenge until the user edits it, so it is
  // derived during render rather than synced through an effect.
  const name = nameEdited ? typedName : (selected?.title ?? "");

  const stakePence = Math.round(Number(stake)) || 0;
  const walletPence = user?.walletPence ?? 0;
  const signedIn = status === "authenticated";
  // Only a signed-in user has a real balance to compare against; an anonymous
  // visitor must not be told their stake is unaffordable.
  const overWallet = signedIn && stakePence > walletPence;
  const potPence = stakePence * maxMembers;
  const trackerMode = trackerModeForChallenge(selected);
  const tracker = TRACKER_COPY[trackerMode];

  if (status === "loading") {
    return (
      <PageContainer className="max-w-3xl">
        <Skeleton height={92} radius="rounded-lg" />
        <Skeleton height={420} radius="rounded-lg" className="mt-8" />
      </PageContainer>
    );
  }

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (!challengeId) errs.challenge = "Pick a challenge to compete on.";
    if (!name.trim()) errs.name = "Give your lobby a name.";
    if (!Number.isFinite(stakePence) || stakePence < 1)
      errs.stake = "Set a stake of at least 1 coin.";
    else if (overWallet)
      errs.stake = "That's more than your wallet holds — you fund your own seat.";
    if (maxMembers < 2) errs.maxMembers = "A lobby needs room for at least 2.";
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!validate()) return;

    setSubmitting(true);
    const input: CreateLobbyInput = {
      challengeId,
      name: name.trim(),
      visibility,
      stakePence,
      maxMembers,
    };
    try {
      const lobby = await api.lobbies.create(input);
      void refresh();
      router.push(`/lobbies/${lobby.id}`);
    } catch (err) {
      setSubmitError(
        err instanceof ApiError
          ? err.message
          : "Couldn't create the lobby. Try again.",
      );
      setSubmitting(false);
    }
  };

  return (
    <PageContainer className="max-w-3xl">
      <PageHeader
        eyebrow="New lobby"
        title="Start a lobby"
        description="Pick the exercise, set the buy-in, and choose who can join. You stake your own seat when the lobby opens."
      />

      {loadError ? (
        <div className="mt-10">
          <ErrorState message={loadError} onRetry={loadChallenges} />
        </div>
      ) : challenges === null ? (
        <div className="mt-8 flex flex-col gap-6">
          <Skeleton height={260} radius="rounded-lg" />
          <Skeleton height={300} radius="rounded-lg" />
        </div>
      ) : challenges.length === 0 ? (
        <div className="mt-10">
          <EmptyState
            icon={<IconTarget />}
            title="No challenges to stake on yet"
            description="Create a challenge definition first — that sets the activity, unit, and win rule."
            action={
              <Button href="/challenges" iconRight={<IconArrowRight />}>
                Create a challenge
              </Button>
            }
          />
        </div>
      ) : (
        <form onSubmit={onSubmit} className="mt-8 flex flex-col gap-6" noValidate>
          {/* ---------------------------------------------- 1. the exercise -- */}
          <Card padding="lg" className="flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <h2 className="font-display text-lg font-bold text-ink-strong">
                1 · Pick the exercise
              </h2>
              <p className="text-sm text-ink-muted">
                Everyone in this lobby competes on the same one.
              </p>
            </div>

            <fieldset className="min-w-0">
              <legend className="sr-only">Challenge</legend>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {challenges.map((c) => {
                  const active = c.id === challengeId;
                  const mode = TRACKER_COPY[trackerModeForChallenge(c)];
                  return (
                    <button
                      key={c.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => {
                        setChallengeId(c.id);
                        setFieldErrors((p) => ({ ...p, challenge: "" }));
                      }}
                      className={cn(
                        "flex min-w-0 flex-col gap-2 rounded-lg border p-3.5 text-left transition-colors",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas",
                        active
                          ? "border-brand bg-brand-soft"
                          : "border-line-strong bg-surface-2 hover:border-line-strong hover:bg-surface-3",
                      )}
                    >
                      <span className="flex items-start justify-between gap-2">
                        <span
                          className={cn(
                            "font-display text-sm font-bold",
                            active ? "text-brand-text" : "text-ink-strong",
                          )}
                        >
                          {c.title}
                        </span>
                        {active && (
                          <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-brand text-brand-fg">
                            <svg
                              viewBox="0 0 24 24"
                              className="h-3 w-3"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="3.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden
                            >
                              <path d="M20 6 9 17l-5-5" />
                            </svg>
                          </span>
                        )}
                      </span>
                      <span className="flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
                        <span>{challengeTypeLabel(c.type)}</span>
                        <span aria-hidden className="text-ink-subtle">
                          ·
                        </span>
                        <span>{winRuleLabel(c)}</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-xs text-ink-subtle [&>svg]:h-3.5 [&>svg]:w-3.5">
                        {mode.icon}
                        {mode.label}
                      </span>
                    </button>
                  );
                })}
              </div>
              {fieldErrors.challenge && (
                <p role="alert" className="mt-2 text-sm text-danger-text">
                  {fieldErrors.challenge}
                </p>
              )}
            </fieldset>

            {selected && (
              <div className="flex flex-col gap-2 rounded-lg border border-line bg-surface-2 px-3.5 py-3 text-xs">
                <span className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-ink-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <IconTarget className="h-3.5 w-3.5 text-brand-text" />
                    {winRuleLabel(selected)}
                  </span>
                  <span className="text-ink-subtle">
                    Measured in{" "}
                    <span className="font-mono text-ink">{selected.unit}</span>
                  </span>
                </span>
                <span className="flex items-start gap-1.5 text-ink-subtle [&>svg]:mt-px [&>svg]:h-3.5 [&>svg]:w-3.5 [&>svg]:shrink-0">
                  {tracker.icon}
                  <span>{tracker.how}</span>
                </span>
              </div>
            )}

            <Field label="Lobby name" required error={fieldErrors.name}>
              <Input
                value={name}
                placeholder="e.g. Sunday Mile Showdown"
                onChange={(e) => {
                  setTypedName(e.target.value);
                  setNameEdited(true);
                }}
                invalid={Boolean(fieldErrors.name)}
              />
            </Field>
          </Card>

          {/* ------------------------------------------------- 2. the stakes -- */}
          <Card padding="lg" className="flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <h2 className="font-display text-lg font-bold text-ink-strong">
                2 · Set the buy-in
              </h2>
              <p className="text-sm text-ink-muted">
                Every player stakes the same amount. Winner takes the lot.
              </p>
            </div>

            <Field
              label="Stake per player"
              required
              error={fieldErrors.stake}
              hint="Coins each player stakes to claim a seat. 1 coin = 1p."
            >
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap gap-2">
                  {STAKE_PRESETS.map((preset) => {
                    const active = stakePence === preset;
                    const affordable = !signedIn || preset <= walletPence;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setStake(String(preset))}
                        aria-pressed={active}
                        className={cn(
                          "rounded-md border px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas",
                          active
                            ? "border-brand bg-brand-soft text-brand-text"
                            : affordable
                              ? "border-line-strong text-ink-muted hover:text-ink"
                              : "border-line text-ink-subtle hover:text-ink-muted",
                        )}
                      >
                        {preset.toLocaleString("en-GB")}
                      </button>
                    );
                  })}
                </div>
                <Input
                  type="number"
                  min={1}
                  inputMode="numeric"
                  value={stake}
                  onChange={(e) => setStake(e.target.value)}
                  invalid={Boolean(fieldErrors.stake)}
                  prefix={<span className="font-mono text-xs">coins</span>}
                  suffix={
                    <span className="font-mono text-xs text-ink-subtle">
                      = <Money pence={stakePence} tone="pot" size="sm" />
                    </span>
                  }
                />
              </div>
            </Field>

            {signedIn && (
              <div className="flex items-center justify-between rounded-lg bg-surface-2 px-3.5 py-2.5 text-sm">
                <span className="text-ink-muted">Your wallet</span>
                <span className="flex items-center gap-2">
                  <Money
                    pence={walletPence}
                    tone={overWallet ? "danger" : "pot"}
                    weight="semibold"
                  />
                  {overWallet && (
                    <Button variant="ghost" size="sm" href="/wallet">
                      Top up
                    </Button>
                  )}
                </span>
              </div>
            )}

            <div className="grid gap-5 sm:grid-cols-2">
              <Field
                label="Max players"
                error={fieldErrors.maxMembers}
                hint="Seats in the lobby, including you."
              >
                <Select
                  value={String(maxMembers)}
                  onChange={(e) => setMaxMembers(Number(e.target.value))}
                >
                  {MEMBER_OPTIONS.map((n) => (
                    <option key={n} value={n}>
                      {n} players
                    </option>
                  ))}
                </Select>
              </Field>

              <Field
                label="Visibility"
                hint={
                  visibility === "private"
                    ? "A join code is generated when the lobby opens — share it to invite."
                    : "Anyone can find and join this lobby from the browse page."
                }
              >
                <div
                  role="radiogroup"
                  aria-label="Visibility"
                  className="grid grid-cols-2 gap-1 rounded-lg border border-line-strong bg-surface-2 p-1"
                >
                  {(
                    [
                      { value: "public", label: "Public", icon: <IconUsers /> },
                      { value: "private", label: "Private", icon: <IconShieldCheck /> },
                    ] as const
                  ).map((opt) => {
                    const active = visibility === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setVisibility(opt.value)}
                        className={cn(
                          "inline-flex h-9 items-center justify-center gap-1.5 rounded-md text-sm font-medium transition-colors [&>svg]:h-4 [&>svg]:w-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          active
                            ? "bg-surface text-ink-strong shadow-sm"
                            : "text-ink-muted hover:text-ink",
                        )}
                      >
                        {opt.icon}
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </Field>
            </div>

            {/* The pot maths, spelled out. This is the number that makes the
                stake feel worth playing for, so it gets its own plate. */}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border border-pot/35 bg-pot-soft px-4 py-3">
              <span className="flex flex-wrap items-baseline gap-1.5 text-sm text-ink-muted">
                <span className="font-mono font-semibold text-ink-strong">
                  {maxMembers}
                </span>
                <span>players ×</span>
                <Money pence={stakePence} tone="inherit" weight="semibold" />
                <span>each</span>
              </span>
              <span className="flex items-baseline gap-2">
                <span className="text-xs uppercase tracking-wider text-ink-muted">
                  Full pot
                </span>
                <Money
                  pence={potPence}
                  tone="pot"
                  weight="semibold"
                  size="lg"
                />
              </span>
            </div>
          </Card>

          {submitError && <ErrorBanner message={submitError} />}

          {/* ------------------------------------------ 3. sign in, or create -- */}
          {signedIn ? (
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
              <Button variant="ghost" href="/lobbies">
                Cancel
              </Button>
              <Button
                type="submit"
                size="lg"
                loading={submitting}
                iconLeft={<IconPlus />}
              >
                Create lobby
              </Button>
            </div>
          ) : (
            <Card padding="lg" className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <h2 className="font-display text-lg font-bold text-ink-strong">
                  3 · Sign in to open it
                </h2>
                <p className="text-sm text-ink-muted">
                  Your lobby setup above is kept. Play money, no card.
                </p>
              </div>
              <InlineAuthPanel
                submitLabel="Create account & open lobby"
                onDone={() => {
                  /* Session flips to authenticated; the button below becomes
                     live and the form keeps every choice already made. */
                }}
              />
            </Card>
          )}
        </form>
      )}
    </PageContainer>
  );
}

export default function NewLobbyPage() {
  return (
    <Suspense
      fallback={
        <PageContainer className="max-w-3xl">
          <Skeleton height={92} radius="rounded-lg" />
          <Skeleton height={420} radius="rounded-lg" className="mt-8" />
        </PageContainer>
      }
    >
      <NewLobbyForm />
    </Suspense>
  );
}
