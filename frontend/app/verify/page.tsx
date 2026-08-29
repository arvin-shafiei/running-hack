"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { useSession } from "@/lib/auth";
import type { Lobby, Verification, VoteDecision } from "@/lib/types";
import { Avatar, Badge, Button, Card, Skeleton } from "@/components/ui";
import { Field, Select, Textarea } from "@/components/ui/Field";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  IconArrowRight,
  IconCheck,
  IconClose,
  IconShieldCheck,
} from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { useUsers, displayNameFor } from "@/components/lobby/useUsers";
import {
  statusLabel,
  verificationStatusVariant,
} from "@/components/lobby/meta";
import {
  ErrorBanner,
  ErrorState,
  PageContainer,
  PageHeader,
  SignInGate,
} from "@/components/lobby/ui";

function VerifyCenter() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { status: sessionStatus, user } = useSession();

  const [myLobbies, setMyLobbies] = useState<Lobby[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string>(
    searchParams.get("lobby") ?? "",
  );
  const [lobby, setLobby] = useState<Lobby | null>(null);
  const [verifications, setVerifications] = useState<Verification[] | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [notes, setNotes] = useState<Record<string, string>>({});
  const [voting, setVoting] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  /* ------------------------------------------------------- load lobbies -- */

  const loadLobbies = () => {
    setListError(null);
    setMyLobbies(null);
    api.lobbies
      .list()
      .then((all) => {
        const mine = all.filter(
          (l) =>
            l.members.some((m) => m.userId === user?.id) ||
            l.createdBy === user?.id,
        );
        setMyLobbies(mine);
        setSelectedId((cur) => {
          if (cur) return cur;
          return mine[0]?.id ?? "";
        });
      })
      .catch((err) =>
        setListError(
          err instanceof ApiError
            ? err.message
            : "Couldn't load your lobbies. Check that the API is running.",
        ),
      );
  };

  useEffect(() => {
    // Fetch-on-mount: the loader resets to its pending state before the request
    // resolves. That synchronous reset is intended, not a cascading render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (sessionStatus === "authenticated") loadLobbies();
    // `loadLobbies` is redefined every render; `sessionStatus` is the trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionStatus]);

  /* --------------------------------------------- load selected lobby data -- */

  const loadDetail = (lobbyId: string) => {
    if (!lobbyId) {
      setLobby(null);
      setVerifications(null);
      return;
    }
    setDetailError(null);
    setVerifications(null);
    Promise.all([
      api.lobbies.get(lobbyId),
      api.lobbies.verifications.list(lobbyId),
    ])
      .then(([l, v]) => {
        setLobby(l);
        setVerifications(v);
      })
      .catch((err) =>
        setDetailError(
          err instanceof ApiError
            ? err.message
            : "Couldn't load verifications for this lobby.",
        ),
      );
  };

  useEffect(() => {
    // Fetch-on-select: `loadDetail` clears the previous lobby's data before the
    // new request resolves. That synchronous reset is intended.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (sessionStatus === "authenticated") loadDetail(selectedId);
  }, [selectedId, sessionStatus]);

  const onSelect = (nextId: string) => {
    setSelectedId(nextId);
    router.replace(nextId ? `/verify?lobby=${nextId}` : "/verify");
  };

  /* ----------------------------------------------------- hydrate users --- */

  const participantIds = useMemo(() => {
    const ids = new Set<string>();
    lobby?.members.forEach((m) => ids.add(m.userId));
    verifications?.forEach((v) => {
      ids.add(v.userId);
      v.votes.forEach((vote) => ids.add(vote.reviewerId));
    });
    return Array.from(ids);
  }, [lobby, verifications]);
  const users = useUsers(participantIds, user);

  /* --------------------------------------------------------------- vote -- */

  const vote = async (verification: Verification, decision: VoteDecision) => {
    setActionError(null);
    setVoting(`${verification.id}:${decision}`);
    try {
      await api.verifications.vote(verification.id, {
        decision,
        note: notes[verification.id]?.trim() || undefined,
      });
      loadDetail(selectedId);
    } catch (err) {
      setActionError(
        err instanceof ApiError
          ? err.message
          : "Couldn't record your vote. Try again.",
      );
      setVoting(null);
    }
  };

  /* --------------------------------------------------------------- gates -- */

  if (sessionStatus === "loading") {
    return (
      <PageContainer>
        <Skeleton height={92} radius="rounded-lg" />
        <Skeleton height={360} radius="rounded-lg" className="mt-8" />
      </PageContainer>
    );
  }

  if (sessionStatus === "anonymous") {
    return (
      <PageContainer>
        <PageHeader
          eyebrow="Verify"
          title="Verification center"
          description="Review other players' results and vote before the pot pays out."
        />
        <div className="mt-10">
          <SignInGate description="Sign in to review results and vote on verification requests." />
        </div>
      </PageContainer>
    );
  }

  const pending = verifications?.filter((v) => v.status === "pending") ?? [];
  const resolved = verifications?.filter((v) => v.status !== "pending") ?? [];
  const isMember = Boolean(lobby?.members.some((m) => m.userId === user?.id));
  const isAdmin = Boolean(user?.roles.includes("admin"));

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Verify"
        title="Verification center"
        description="Peer-review submitted results. A claim needs enough approvals before the pot moves — and you can't vote on your own."
        actions={
          myLobbies && myLobbies.length > 0 ? (
            <div className="w-full sm:w-64">
              <Select
                aria-label="Choose a lobby"
                value={selectedId}
                onChange={(e) => onSelect(e.target.value)}
              >
                <option value="" disabled>
                  Choose a lobby…
                </option>
                {myLobbies.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </Select>
            </div>
          ) : undefined
        }
      />

      {actionError && <ErrorBanner message={actionError} className="mt-6" />}

      <div className="mt-8">
        {listError ? (
          <ErrorState message={listError} onRetry={loadLobbies} />
        ) : myLobbies === null ? (
          <Skeleton height={320} radius="rounded-lg" />
        ) : !selectedId ? (
          <EmptyState
            icon={<IconShieldCheck />}
            title="No lobbies to review"
            description="Join or start a lobby, then submitted results will show up here for verification."
            action={
              <Button href="/lobbies" iconRight={<IconArrowRight />}>
                Browse lobbies
              </Button>
            }
          />
        ) : detailError ? (
          <ErrorState message={detailError} onRetry={() => loadDetail(selectedId)} />
        ) : verifications === null ? (
          <div className="flex flex-col gap-4">
            {Array.from({ length: 2 }).map((_, i) => (
              <Skeleton key={i} height={200} radius="rounded-lg" />
            ))}
          </div>
        ) : verifications.length === 0 ? (
          <EmptyState
            icon={<IconCheck />}
            title="Nothing to verify"
            description={
              lobby
                ? `No verification requests are open for ${lobby.name} yet.`
                : "No verification requests yet."
            }
            secondaryAction={
              lobby ? (
                <Button variant="ghost" size="sm" href={`/lobbies/${lobby.id}`}>
                  Back to the lobby
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="flex flex-col gap-8">
            {/* Pending */}
            <section className="flex flex-col gap-4">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg font-bold text-ink-strong">
                  Pending
                </h2>
                <Badge variant="pot" size="sm">
                  {pending.length}
                </Badge>
              </div>
              {pending.length === 0 ? (
                <p className="text-sm text-ink-muted">
                  All caught up — no pending requests here.
                </p>
              ) : (
                pending.map((v) => (
                  <VerificationCard
                    key={v.id}
                    verification={v}
                    claimantName={displayNameFor(users, v.userId)}
                    claimantAvatar={users[v.userId]?.avatarUrl}
                    reviewerName={(rid) => displayNameFor(users, rid)}
                    isOwnClaim={v.userId === user?.id}
                    canVote={(isMember || isAdmin) && v.userId !== user?.id}
                    alreadyVoted={v.votes.some(
                      (vote) => vote.reviewerId === user?.id,
                    )}
                    note={notes[v.id] ?? ""}
                    onNote={(text) =>
                      setNotes((prev) => ({ ...prev, [v.id]: text }))
                    }
                    voting={voting}
                    onVote={(decision) => vote(v, decision)}
                  />
                ))
              )}
            </section>

            {/* Resolved */}
            {resolved.length > 0 && (
              <section className="flex flex-col gap-4">
                <h2 className="font-display text-lg font-bold text-ink-strong">
                  Resolved
                </h2>
                {resolved.map((v) => (
                  <VerificationCard
                    key={v.id}
                    verification={v}
                    claimantName={displayNameFor(users, v.userId)}
                    claimantAvatar={users[v.userId]?.avatarUrl}
                    reviewerName={(rid) => displayNameFor(users, rid)}
                    isOwnClaim={v.userId === user?.id}
                    canVote={false}
                    alreadyVoted={v.votes.some(
                      (vote) => vote.reviewerId === user?.id,
                    )}
                    note=""
                    onNote={() => {}}
                    voting={voting}
                    onVote={() => {}}
                  />
                ))}
              </section>
            )}
          </div>
        )}
      </div>
    </PageContainer>
  );
}

/* -------------------------------------------------------- verification card -- */

function VerificationCard({
  verification: v,
  claimantName,
  claimantAvatar,
  reviewerName,
  isOwnClaim,
  canVote,
  alreadyVoted,
  note,
  onNote,
  voting,
  onVote,
}: {
  verification: Verification;
  claimantName: string;
  claimantAvatar?: string;
  reviewerName: (reviewerId: string) => string;
  isOwnClaim: boolean;
  canVote: boolean;
  alreadyVoted: boolean;
  note: string;
  onNote: (text: string) => void;
  voting: string | null;
  onVote: (decision: VoteDecision) => void;
}) {
  const approvals = v.votes.filter((vote) => vote.decision === "approve").length;
  const rejects = v.votes.filter((vote) => vote.decision === "reject").length;
  const isPending = v.status === "pending";
  const payloadEntries = Object.entries(v.evidence.payload ?? {}).slice(0, 6);

  return (
    <Card padding="md" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <Avatar name={claimantName} src={claimantAvatar} size="md" />
          <div>
            <div className="flex items-center gap-2">
              <span className="font-medium text-ink">{claimantName}</span>
              <Badge variant="neutral" size="sm" mono>
                {v.kind}
              </Badge>
            </div>
            <div className="mt-0.5 text-xs text-ink-subtle">
              Requested {new Date(v.createdAt).toLocaleDateString()}
            </div>
          </div>
        </div>
        <Badge variant={verificationStatusVariant(v.status)} dot>
          {statusLabel(v.status)}
        </Badge>
      </div>

      {/* Evidence */}
      <div className="rounded-lg border border-line bg-surface-2 px-3.5 py-3">
        <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-ink-subtle">
          <IconShieldCheck className="h-3.5 w-3.5" />
          Evidence · {v.evidence.type}
        </div>
        {payloadEntries.length > 0 ? (
          <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-1.5">
            {payloadEntries.map(([k, val]) => (
              <div key={k} className="flex items-baseline gap-1.5">
                <dt className="text-xs text-ink-subtle">{k}</dt>
                <dd className="font-mono text-sm tabular-nums text-ink">
                  {typeof val === "object" ? JSON.stringify(val) : String(val)}
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="mt-2 text-sm text-ink-muted">No evidence payload.</p>
        )}
      </div>

      {/* Tally */}
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <span className="inline-flex items-center gap-1.5 text-success-text">
          <IconCheck className="h-4 w-4" />
          <span className="font-mono tabular-nums">
            {approvals}/{v.requiredApprovals}
          </span>{" "}
          approvals
        </span>
        {rejects > 0 && (
          <span className="inline-flex items-center gap-1.5 text-danger-text">
            <IconClose className="h-4 w-4" />
            <span className="font-mono tabular-nums">{rejects}</span> rejected
          </span>
        )}
      </div>

      {/* Existing votes */}
      {v.votes.length > 0 && (
        <ul className="flex flex-col gap-1.5 border-t border-line-subtle pt-3">
          {v.votes.map((vote, i) => (
            <li
              key={`${vote.reviewerId}-${i}`}
              className="flex items-center gap-2 text-sm"
            >
              <span
                className={cn(
                  "inline-flex h-5 w-5 items-center justify-center rounded-full",
                  vote.decision === "approve"
                    ? "bg-success-soft text-success-text"
                    : "bg-danger-soft text-danger-text",
                )}
              >
                {vote.decision === "approve" ? (
                  <IconCheck className="h-3 w-3" />
                ) : (
                  <IconClose className="h-3 w-3" />
                )}
              </span>
              <span className="text-ink">{reviewerName(vote.reviewerId)}</span>
              {vote.note && (
                <span className="truncate text-ink-subtle">— {vote.note}</span>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* Vote controls */}
      {isPending && (
        <div className="border-t border-line-subtle pt-4">
          {isOwnClaim ? (
            <p className="text-sm text-ink-muted">
              This is your claim — you can&apos;t vote on your own result.
            </p>
          ) : alreadyVoted ? (
            <p className="text-sm text-success-text">
              You&apos;ve already voted on this request.
            </p>
          ) : !canVote ? (
            <p className="text-sm text-ink-muted">
              Only lobby members can vote on this request.
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              <Field label="Note" hint="Optional — why you approve or reject.">
                <Textarea
                  value={note}
                  onChange={(e) => onNote(e.target.value)}
                  placeholder="Looks legit — clear reps in the clip."
                  className="min-h-16"
                />
              </Field>
              <div className="flex gap-2">
                <Button
                  variant="primary"
                  loading={voting === `${v.id}:approve`}
                  disabled={Boolean(voting)}
                  iconLeft={<IconCheck />}
                  onClick={() => onVote("approve")}
                >
                  Approve
                </Button>
                <Button
                  variant="danger"
                  loading={voting === `${v.id}:reject`}
                  disabled={Boolean(voting)}
                  iconLeft={<IconClose />}
                  onClick={() => onVote("reject")}
                >
                  Reject
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

export default function VerifyPage() {
  return (
    <Suspense
      fallback={
        <PageContainer>
          <Skeleton height={92} radius="rounded-lg" />
          <Skeleton height={360} radius="rounded-lg" className="mt-8" />
        </PageContainer>
      }
    >
      <VerifyCenter />
    </Suspense>
  );
}
