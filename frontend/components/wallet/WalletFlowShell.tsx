"use client";

/**
 * WalletFlowShell — shared frame for the dedicated /wallet/* flow pages: the
 * page container, a back link to the wallet home, the title, and the signed-out
 * guard. Renders its children with the authenticated user.
 */

import Link from "next/link";
import type { ReactNode } from "react";
import { useSession } from "@/lib/auth";
import { Button, Card, Skeleton } from "@/components/ui";
import { IconArrowRight, IconWallet } from "@/components/ui/icons";
import type { User } from "@/lib/types";

export interface WalletFlowShellProps {
  title: string;
  description?: string;
  children: (user: User) => ReactNode;
}

function Container({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-lg flex-1 px-4 py-8 sm:px-6 sm:py-12">
      {children}
    </div>
  );
}

export function WalletFlowShell({
  title,
  description,
  children,
}: WalletFlowShellProps) {
  const { status, user } = useSession();

  if (status === "loading") {
    return (
      <Container>
        <Skeleton width={120} height={16} className="mb-6" />
        <Skeleton height={420} radius="rounded-lg" />
      </Container>
    );
  }

  if (status !== "authenticated" || !user) {
    return (
      <Container>
        <Card padding="lg" elevated className="text-center">
          <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-brand-soft text-brand-text">
            <IconWallet className="h-6 w-6" />
          </span>
          <h1 className="mt-4 font-display text-xl font-bold text-ink-strong">
            Sign in first
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            You need an account to manage your wallet.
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

  return (
    <Container>
      <Link
        href="/profile"
        className="inline-flex items-center gap-1 text-sm text-ink-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
      >
        <span aria-hidden>&larr;</span> Back to wallet
      </Link>
      <div className="mt-4">
        <h1 className="font-display text-2xl font-bold tracking-[-0.01em] text-ink-strong">
          {title}
        </h1>
        {description && (
          <p className="mt-1 text-sm leading-relaxed text-ink-muted">
            {description}
          </p>
        )}
      </div>
      <Card padding="lg" elevated className="mt-6">
        {children(user)}
      </Card>
    </Container>
  );
}
