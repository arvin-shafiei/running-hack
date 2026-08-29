"use client";

/**
 * Profile — the user's wallet home. Shows the coin balance (with £ equivalent),
 * quick deposit / withdraw actions (as modals), and the transaction ledger.
 * Guards signed-out users with a sign-in prompt.
 */

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ApiError } from "@/lib/api";
import { useSession } from "@/lib/auth";
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardTitle,
  EmptyState,
  Skeleton,
} from "@/components/ui";
import { IconArrowRight, IconWallet } from "@/components/ui/icons";
import { BalanceCard } from "@/components/wallet/BalanceCard";
import { DepositForm } from "@/components/wallet/DepositForm";
import { WithdrawForm } from "@/components/wallet/WithdrawForm";
import { LedgerTable } from "@/components/wallet/LedgerTable";
import { ProfileStats } from "@/components/wallet/ProfileStats";
import { Dialog } from "@/components/wallet/Dialog";
import { formatCoins } from "@/components/wallet/ledger";
import { Reveal } from "@/components/motion";
import {
  walletApi,
  type WalletMutation,
  type WalletSnapshot,
} from "@/components/wallet/wallet-api";
import { IconCoins, IconReceipt } from "@/components/wallet/icons";
import { IconCheck, IconFlame } from "@/components/ui/icons";
import { useUsers } from "@/components/lobby/useUsers";
import {
  CalloutDialog,
  RivalriesStrip,
  StreakCard,
  useSocialGraph,
} from "@/components/social";

type Modal = "deposit" | "withdraw" | null;
type Flash = { kind: "deposit" | "withdraw"; amountPence: number };

function memberSince(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

export default function ProfilePage() {
  const { status, user, updateUser } = useSession();

  const [snapshot, setSnapshot] = useState<WalletSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [modal, setModal] = useState<Modal>(null);
  const [flash, setFlash] = useState<Flash | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Social layer: rivalries + streaks are derived from the viewer's lobbies.
  const [calloutOpen, setCalloutOpen] = useState(false);
  const [calloutTarget, setCalloutTarget] = useState<string | undefined>();
  const { lobbies, rivalries, streak, reload: reloadSocial } = useSocialGraph(
    user?.id,
    status === "authenticated",
  );
  const socialLoading = lobbies === null;
  const rivalUsers = useUsers(
    rivalries.map((r) => r.userId),
    user,
  );

  const openCallout = useCallback((userId?: string) => {
    setCalloutTarget(userId);
    setCalloutOpen(true);
  }, []);

  // Load the authoritative balance + ledger once authenticated.
  useEffect(() => {
    if (status !== "authenticated") return;
    let cancelled = false;
    // Entering the loading state on mount is the intended behaviour here.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setLoadError(null);
    walletApi
      .get()
      .then((data) => {
        if (cancelled) return;
        setSnapshot(data);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(
          err instanceof ApiError ? err.message : "Couldn't load your wallet.",
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [status]);

  useEffect(() => {
    return () => {
      if (flashTimer.current) clearTimeout(flashTimer.current);
    };
  }, []);

  const showFlash = useCallback((next: Flash) => {
    setFlash(next);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), 6000);
  }, []);

  const onMutation = useCallback(
    (kind: "deposit" | "withdraw", result: WalletMutation) => {
      // Sync the session (updates the header wallet chip) + local ledger.
      updateUser({ walletPence: result.user.walletPence });
      setSnapshot((prev) => ({
        balancePence: result.user.walletPence,
        transactions: [result.transaction, ...(prev?.transactions ?? [])],
      }));
      setModal(null);
      showFlash({
        kind,
        amountPence: Math.abs(result.transaction.amountPence),
      });
    },
    [updateUser, showFlash],
  );

  const retry = useCallback(() => {
    setLoading(true);
    setLoadError(null);
    walletApi
      .get()
      .then(setSnapshot)
      .catch((err) =>
        setLoadError(
          err instanceof ApiError ? err.message : "Couldn't load your wallet.",
        ),
      )
      .finally(() => setLoading(false));
  }, []);

  /* ------------------------------------------------------------- guards -- */

  if (status === "loading") {
    return (
      <Container>
        <div className="flex flex-col gap-5">
          <Skeleton height={72} radius="rounded-lg" />
          <div className="grid gap-5 lg:grid-cols-3">
            <Skeleton
              height={260}
              radius="rounded-lg"
              className="lg:col-span-2"
            />
            <Skeleton height={260} radius="rounded-lg" />
          </div>
          <Skeleton height={280} radius="rounded-lg" />
        </div>
      </Container>
    );
  }

  if (status !== "authenticated" || !user) {
    return (
      <Container>
        <Card padding="lg" elevated className="mx-auto max-w-md text-center">
          <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-brand-soft text-brand-text">
            <IconWallet className="h-6 w-6" />
          </span>
          <h1 className="mt-4 font-display text-xl font-bold text-ink-strong">
            Sign in to see your wallet
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            Your coin balance, deposits and payouts live here. Sign in or create
            an account to get started — new wallets come with play money.
          </p>
          <div className="mt-6">
            <Button href="/onboarding" size="lg" iconRight={<IconArrowRight />}>
              Sign in
            </Button>
          </div>
        </Card>
      </Container>
    );
  }

  const balancePence = snapshot?.balancePence ?? user.walletPence;
  const transactions = snapshot?.transactions ?? [];

  /* ------------------------------------------------------------- content -- */

  return (
    <Container>
      {/* Identity header */}
      <div className="flex items-center gap-4">
        <Avatar name={user.displayName} src={user.avatarUrl} size="lg" />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl font-bold tracking-[-0.01em] text-ink-strong">
              {user.displayName}
            </h1>
            {user.roles?.includes("admin") && (
              <Badge variant="info" size="sm">
                Admin
              </Badge>
            )}
          </div>
          <p className="truncate text-sm text-ink-muted">{user.email}</p>
        </div>
      </div>

      {/* Success flash */}
      {flash && (
        <div
          role="status"
          className="mt-5 flex items-center gap-2.5 rounded-lg border border-success/40 bg-success-soft px-4 py-3 text-sm text-success-text"
        >
          <IconCheck className="h-4 w-4 shrink-0" />
          <span>
            {flash.kind === "deposit" ? "Deposited " : "Withdrew "}
            <span className="font-mono font-semibold tabular-nums">
              {formatCoins(flash.amountPence)}
            </span>{" "}
            coins.{" "}
            {flash.kind === "deposit"
              ? "They're in your wallet."
              : "Sent as play money."}
          </span>
          <button
            type="button"
            onClick={() => setFlash(null)}
            className="ml-auto rounded-sm text-xs font-medium text-success-text/80 outline-none hover:text-success-text focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <BalanceCard
            balancePence={balancePence}
            onDeposit={() => setModal("deposit")}
            onWithdraw={() => setModal("withdraw")}
          />
        </div>

        <Card padding="lg" className="flex flex-col gap-4">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-ink-muted">
            <IconCoins className="h-4 w-4" />
            Account
          </div>
          <dl className="flex flex-col gap-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-ink-muted">Coins</dt>
              <dd className="font-mono font-semibold tabular-nums text-ink">
                {formatCoins(balancePence)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-ink-muted">Ledger entries</dt>
              <dd className="font-mono tabular-nums text-ink">
                {loading ? "—" : transactions.length}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-ink-muted">Member since</dt>
              <dd className="text-ink">{memberSince(user.createdAt)}</dd>
            </div>
          </dl>
        </Card>
      </div>

      {/* Record — earned figures derived from the ledger */}
      {!loading && !loadError && (
        <Reveal className="mt-5">
          <ProfileStats
            transactions={transactions}
            lobbies={lobbies}
            userId={user.id}
          />
        </Reveal>
      )}

      {/* Social layer — form and head-to-head records */}
      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_1.2fr]">
        <StreakCard streak={streak} loading={socialLoading} />
        <RivalriesStrip
          rivalries={rivalries}
          users={rivalUsers}
          loading={socialLoading}
          onCallOut={openCallout}
        />
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-line bg-surface-2 px-4 py-3.5">
        <IconFlame className="h-5 w-5 shrink-0 text-brand-text" />
        <p className="min-w-0 flex-1 text-sm text-ink-muted">
          Settle a score with someone — a callout opens a private two-player
          lobby you can share by code.
        </p>
        <Button size="sm" onClick={() => openCallout(undefined)}>
          Call someone out
        </Button>
      </div>

      {/* Transaction history */}
      <Card padding="none" className="mt-5">
        <div className="flex items-center justify-between gap-3 border-b border-line-subtle p-4 sm:px-5">
          <div className="flex items-center gap-2">
            <IconReceipt className="h-4 w-4 text-ink-muted" />
            <CardTitle as="h2" className="text-base">
              Transaction history
            </CardTitle>
          </div>
          {transactions.length > 0 && (
            <span className="font-mono text-xs tabular-nums text-ink-subtle">
              {transactions.length} total
            </span>
          )}
        </div>

        {loading ? (
          <div className="flex flex-col divide-y divide-line-subtle">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 px-4 py-3">
                <Skeleton variant="circle" width={36} height={36} />
                <div className="flex-1">
                  <Skeleton width={90} height={14} />
                  <Skeleton width={130} height={10} className="mt-2" />
                </div>
                <Skeleton width={64} height={16} />
              </div>
            ))}
          </div>
        ) : loadError ? (
          <div className="p-4 sm:p-5">
            <EmptyState
              icon={<IconReceipt />}
              title="Couldn't load your history"
              description={loadError}
              size="sm"
              action={
                <Button size="sm" variant="outline" onClick={retry}>
                  Retry
                </Button>
              }
            />
          </div>
        ) : (
          <LedgerTable
            transactions={transactions}
            balancePence={balancePence}
            emptyAction={
              <Button size="sm" onClick={() => setModal("deposit")}>
                Add coins
              </Button>
            }
          />
        )}
      </Card>

      {/* Deposit / withdraw modals */}
      <Dialog
        open={modal === "deposit"}
        onClose={() => setModal(null)}
        title="Add coins"
        description="Top up your wallet with a mock card."
      >
        <DepositForm
          onSuccess={(result) => onMutation("deposit", result)}
          onCancel={() => setModal(null)}
          submitLabel="Deposit"
        />
      </Dialog>

      <Dialog
        open={modal === "withdraw"}
        onClose={() => setModal(null)}
        title="Withdraw coins"
        description="Cash coins back out as play money."
      >
        <WithdrawForm
          balancePence={balancePence}
          onSuccess={(result) => onMutation("withdraw", result)}
          onCancel={() => setModal(null)}
        />
      </Dialog>

      {/* Call out a rival — creates a private head-to-head lobby */}
      <CalloutDialog
        key={calloutOpen ? `callout-${calloutTarget ?? "any"}` : "closed"}
        open={calloutOpen}
        onClose={() => setCalloutOpen(false)}
        rivalries={rivalries}
        users={rivalUsers}
        targetUserId={calloutTarget}
        onCreated={reloadSocial}
      />
    </Container>
  );
}

function Container({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
      {children}
    </div>
  );
}
