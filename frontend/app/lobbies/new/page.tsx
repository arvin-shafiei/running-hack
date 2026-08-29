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
  IconTarget,
  IconUsers,
} from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import {
  challengeTypeLabel,
  trackingModeLabel,
  winRuleLabel,
} from "@/components/lobby/meta";
import {
  ErrorBanner,
  ErrorState,
  PageContainer,
  PageHeader,
  SignInGate,
} from "@/components/lobby/ui";

const STAKE_PRESETS = [100, 250, 500, 1000, 2500];
const MEMBER_OPTIONS = [2, 3, 4, 5, 6, 8, 10, 12];

function NewLobbyForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { status, user, refresh } = useSession();

  const [challenges, setChallenges] = useState<Challenge[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [challengeId, setChallengeId] = useState("");
  const [typedName, setTypedName] = useState("");
  const [nameEdited, setNameEdited] = useState(false);
  const [stake, setStake] = useState("500");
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
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (status === "authenticated") loadChallenges();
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
  const overWallet = stakePence > walletPence;

  if (status === "loading") {
    return (
      <PageContainer className="max-w-3xl">
        <Skeleton height={92} radius="rounded-lg" />
        <Skeleton height={420} radius="rounded-lg" className="mt-8" />
      </PageContainer>
    );
  }

  if (status === "anonymous") {
    return (
      <PageContainer className="max-w-3xl">
        <PageHeader eyebrow="New lobby" title="Start a lobby" />
        <div className="mt-10">
          <SignInGate description="Sign in to create a lobby, set the buy-in, and invite players." />
        </div>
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
        description="Pick a challenge, set the buy-in, and choose who can join. You stake your own seat when the lobby opens."
      />

      {loadError ? (
        <div className="mt-10">
          <ErrorState message={loadError} onRetry={loadChallenges} />
        </div>
      ) : challenges === null ? (
        <Skeleton height={460} radius="rounded-lg" className="mt-8" />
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
          <Card padding="lg" className="flex flex-col gap-5">
            <Field
              label="Challenge"
              required
              error={fieldErrors.challenge}
              hint="What everyone in this lobby competes on."
            >
              <Select
                value={challengeId}
                onChange={(e) => setChallengeId(e.target.value)}
                invalid={Boolean(fieldErrors.challenge)}
              >
                {challenges.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} · {challengeTypeLabel(c.type)}
                  </option>
                ))}
              </Select>
            </Field>

            {selected && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg border border-line bg-surface-2 px-3.5 py-3 text-xs text-ink-muted">
                <span className="inline-flex items-center gap-1.5">
                  <IconTarget className="h-3.5 w-3.5 text-brand-text" />
                  {winRuleLabel(selected)}
                </span>
                <span className="text-ink-subtle">
                  Unit:{" "}
                  <span className="font-mono text-ink">{selected.unit}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <IconShieldCheck className="h-3.5 w-3.5" />
                  {trackingModeLabel(selected.trackingMode)}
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

          <Card padding="lg" className="flex flex-col gap-5">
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
                            : "border-line-strong text-ink-muted hover:text-ink",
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
          </Card>

          {submitError && <ErrorBanner message={submitError} />}

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Button variant="ghost" href="/lobbies">
              Cancel
            </Button>
            <div className="flex items-center gap-3 text-sm text-ink-muted sm:justify-end">
              <span>
                Pot fills to{" "}
                <Money
                  pence={stakePence * maxMembers}
                  tone="pot"
                  weight="semibold"
                />
              </span>
              <Button
                type="submit"
                size="lg"
                loading={submitting}
                iconLeft={<IconPlus />}
              >
                Create lobby
              </Button>
            </div>
          </div>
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
