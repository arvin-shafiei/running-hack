/**
 * Small presentational scaffolding shared by the game-loop screens so every
 * page frames its header, error and sign-in states identically. These compose
 * the shared `@/components/ui` primitives — they don't restyle them.
 */
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Button, EmptyState } from "@/components/ui";
import { IconArrowRight, IconFlame, IconShieldCheck } from "@/components/ui/icons";

/* ---------------------------------------------------------- page container -- */

export function PageContainer({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10",
        className,
      )}
    >
      {children}
    </div>
  );
}

/* -------------------------------------------------------------- page header -- */

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-5 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between sm:gap-8">
      <div className="flex min-w-0 flex-col gap-2">
        {eyebrow && (
          <span className="text-xs font-medium uppercase tracking-wider text-ink-muted">
            {eyebrow}
          </span>
        )}
        <h1 className="text-balance font-display text-display-sm font-extrabold text-ink-strong">
          {title}
        </h1>
        {description && (
          <p className="max-w-2xl text-pretty text-base leading-relaxed text-ink-muted">
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
          {actions}
        </div>
      )}
    </div>
  );
}

/* --------------------------------------------------------------- notices --- */

/** A dismissible-looking inline error banner (matches the onboarding style). */
export function ErrorBanner({
  message,
  className,
}: {
  message: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "rounded-lg border border-danger/40 bg-danger-soft px-3.5 py-2.5 text-sm text-danger-text",
        className,
      )}
    >
      {message}
    </div>
  );
}

/** Full-panel error state with a retry affordance, for failed data loads. */
export function ErrorState({
  title = "Something went wrong",
  message,
  onRetry,
}: {
  title?: string;
  message: ReactNode;
  onRetry?: () => void;
}) {
  return (
    <EmptyState
      icon={<IconFlame />}
      title={title}
      description={message}
      action={
        onRetry ? (
          <Button variant="secondary" onClick={onRetry}>
            Try again
          </Button>
        ) : undefined
      }
    />
  );
}

/** Prompt shown to anonymous visitors in place of an authenticated screen. */
export function SignInGate({
  title = "Sign in to continue",
  description = "You need an account to browse, stake, and settle lobbies. Wallets start with play money.",
}: {
  title?: string;
  description?: string;
}) {
  return (
    <EmptyState
      icon={<IconShieldCheck />}
      title={title}
      description={description}
      action={
        <Button href="/onboarding" iconRight={<IconArrowRight />}>
          Sign in or create an account
        </Button>
      }
    />
  );
}
