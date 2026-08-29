"use client";

/**
 * CalloutDialog — "call out" a specific player.
 *
 * A callout is a *private* lobby named after the two competitors, created with
 * the existing `POST /lobbies` endpoint. Because nothing on the backend links a
 * lobby to an invited user, the targeting is carried by the private join code:
 * the callout is only joinable by whoever you hand the code to.
 *
 * Flow: pick a rival -> pick a challenge + stake -> create -> share the code.
 */

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { api, ApiError } from "@/lib/api";
import { useSession } from "@/lib/auth";
import type { Challenge, CreateLobbyInput, Lobby, User } from "@/lib/types";
import {
  Avatar,
  Badge,
  Button,
  Money,
  Skeleton,
} from "@/components/ui";
import { Field, Input, Select } from "@/components/ui/Field";
import { IconArrowRight, IconFlame, IconTrophy } from "@/components/ui/icons";
import { Dialog } from "@/components/wallet/Dialog";
import { ErrorBanner } from "@/components/lobby/ui";
import { challengeTypeLabel } from "@/components/lobby/meta";
import { displayNameFor } from "@/components/lobby/useUsers";
import { cn } from "@/lib/utils";
import { recordLabel, rivalryEdge, type Rivalry } from "./stats";
import { ShareSheet } from "./ShareSheet";

const STAKE_PRESETS = [100, 250, 500, 1000, 2500];

export interface CalloutDialogProps {
  open: boolean;
  onClose: () => void;
  /** Candidate opponents, most-met first. */
  rivalries: Rivalry[];
  users: Record<string, User>;
  /** Preselect a specific rival (e.g. the "Call out" button on their row). */
  targetUserId?: string;
  /** Called with the freshly created lobby so the caller can refresh. */
  onCreated?: (lobby: Lobby) => void;
}

export function CalloutDialog({
  open,
  onClose,
  rivalries,
  users,
  targetUserId,
  onCreated,
}: CalloutDialogProps) {
  // Remounting per opening is what resets the form — see CalloutForm below.
  if (!open) return null;

  return (
    <CalloutForm
      onClose={onClose}
      rivalries={rivalries}
      users={users}
      targetUserId={targetUserId}
      onCreated={onCreated}
    />
  );
}

/**
 * The dialog body. Mounted only while open, so its initial state *is* the
 * reset — no effect needed to clear the form between openings.
 */
function CalloutForm({
  onClose,
  rivalries,
  users,
  targetUserId,
  onCreated,
}: Omit<CalloutDialogProps, "open">) {
  const { user, refresh } = useSession();

  const [challenges, setChallenges] = useState<Challenge[] | null>(null);
  const [target, setTarget] = useState<string>(
    targetUserId ?? rivalries[0]?.userId ?? "",
  );
  const [challengeId, setChallengeId] = useState("");
  const [stake, setStake] = useState("500");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState<Lobby | null>(null);

  const open = true;

  useEffect(() => {
    let cancelled = false;
    api.challenges
      .list()
      .then((list) => {
        if (cancelled) return;
        setChallenges(list);
        setChallengeId((cur) => cur || list[0]?.id || "");
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof ApiError ? err.message : "Couldn't load challenges.",
        );
        setChallenges([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedChallenge = useMemo(
    () => challenges?.find((c) => c.id === challengeId),
    [challenges, challengeId],
  );

  const stakePence = Math.round(Number(stake)) || 0;
  const walletPence = user?.walletPence ?? 0;
  const overWallet = stakePence > walletPence;
  const targetName = target ? displayNameFor(users, target) : "";

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!target) {
      setError("Pick someone to call out.");
      return;
    }
    if (!challengeId) {
      setError("Pick a challenge to settle it on.");
      return;
    }
    if (stakePence < 1) {
      setError("Set a stake of at least 1 coin.");
      return;
    }
    if (overWallet) {
      setError("That's more than your wallet holds — you fund your own seat.");
      return;
    }

    setSubmitting(true);
    // Head-to-head: two seats, private so only the code-holder can take the
    // other one.
    const input: CreateLobbyInput = {
      challengeId,
      name: `${user?.displayName ?? "You"} vs ${targetName}`,
      visibility: "private",
      stakePence,
      maxMembers: 2,
    };

    try {
      const lobby = await api.lobbies.create(input);
      setCreated(lobby);
      onCreated?.(lobby);
      void refresh();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Couldn't create the callout. Try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  /* ------------------------------------------------ created: share state -- */

  if (created) {
    return (
      <Dialog
        open={open}
        onClose={onClose}
        title="Callout sent"
        description={`Hand ${targetName} the code and the clock starts.`}
      >
        <div className="flex flex-col gap-4">
          <ShareSheet
            bare
            lobby={created}
            challengeTitle={selectedChallenge?.title}
          />
          <div className="flex flex-wrap gap-2">
            <Button href={`/lobbies/${created.id}`} iconRight={<IconArrowRight />}>
              Open the lobby
            </Button>
            <Button variant="ghost" onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      </Dialog>
    );
  }

  /* -------------------------------------------------------- form state --- */

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Call someone out"
      description="Creates a private two-player lobby. Share the code to make it real."
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        {error && <ErrorBanner message={error} />}

        {/* Opponent picker */}
        <div>
          <span className="text-xs font-medium uppercase tracking-wider text-ink-muted">
            Who are you calling out?
          </span>
          {rivalries.length === 0 ? (
            <p className="mt-2 rounded-lg border border-dashed border-line bg-surface-2 px-3.5 py-3 text-sm text-ink-muted">
              You haven&apos;t shared a lobby with anyone yet. Play a public
              lobby first — everyone you meet becomes callable here.
            </p>
          ) : (
            <ul className="mt-2 flex max-h-56 flex-col gap-1.5 overflow-y-auto">
              {rivalries.map((rival) => {
                const name = displayNameFor(users, rival.userId);
                const selected = rival.userId === target;
                const edge = rivalryEdge(rival);
                return (
                  <li key={rival.userId}>
                    <button
                      type="button"
                      onClick={() => setTarget(rival.userId)}
                      aria-pressed={selected}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface",
                        selected
                          ? "border-brand bg-brand-soft"
                          : "border-line bg-surface-2 hover:border-line-strong",
                      )}
                    >
                      <Avatar
                        name={name}
                        src={users[rival.userId]?.avatarUrl}
                        size="sm"
                      />
                      <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">
                        {name}
                      </span>
                      {rival.played > 0 && (
                        <span
                          className={cn(
                            "font-mono text-xs font-semibold tabular-nums",
                            edge === "ahead"
                              ? "text-success-text"
                              : edge === "behind"
                                ? "text-danger-text"
                                : "text-ink-muted",
                          )}
                        >
                          {recordLabel(rival)}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Challenge */}
        {challenges === null ? (
          <Skeleton height={44} radius="rounded-md" />
        ) : (
          <Field label="Challenge" required>
            <Select
              value={challengeId}
              onChange={(e) => setChallengeId(e.target.value)}
            >
              {challenges.map((c) => (
                <option key={c.id} value={c.id}>
                  {challengeTypeLabel(c.type)} · {c.title}
                </option>
              ))}
            </Select>
          </Field>
        )}

        {/* Stake */}
        <Field
          label="Stake each"
          hint={
            <span>
              Winner takes <Money pence={stakePence * 2} compact /> · your
              wallet holds <Money pence={walletPence} compact />
            </span>
          }
          error={overWallet ? "More than your wallet holds." : undefined}
          required
        >
          <Input
            type="number"
            min={1}
            value={stake}
            onChange={(e) => setStake(e.target.value)}
            inputMode="numeric"
            prefix="£"
            invalid={overWallet}
          />
        </Field>

        <div className="flex flex-wrap gap-1.5">
          {STAKE_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setStake(String(preset))}
              aria-pressed={stakePence === preset}
              className={cn(
                "rounded-md border px-2.5 py-1 font-mono text-xs tabular-nums transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface",
                stakePence === preset
                  ? "border-brand bg-brand-soft text-brand-text"
                  : "border-line bg-surface-2 text-ink-muted hover:border-line-strong",
              )}
            >
              <Money pence={preset} compact />
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-line-subtle pt-4">
          <Button
            type="submit"
            loading={submitting}
            disabled={rivalries.length === 0 || !target}
            iconLeft={<IconFlame />}
          >
            Send the callout
          </Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** The badge shown on a rival row — exported so the strip can reuse the tint. */
export function RecordBadge({ rivalry }: { rivalry: Rivalry }) {
  const edge = rivalryEdge(rivalry);
  return (
    <Badge
      variant={edge === "ahead" ? "success" : edge === "behind" ? "danger" : "neutral"}
      size="sm"
      mono
    >
      {recordLabel(rivalry)}
    </Badge>
  );
}

/** Small trophy marker for a rivalry the viewer leads. */
export function LeadMarker() {
  return <IconTrophy className="h-3.5 w-3.5 text-pot-text" aria-hidden />;
}
