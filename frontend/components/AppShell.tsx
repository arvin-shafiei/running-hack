"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { useSession } from "@/lib/auth";
import { Button } from "./ui/Button";
import { Money } from "./ui/Money";
import { Avatar } from "./ui/Avatar";
import { Skeleton } from "./ui/Skeleton";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";
import { IconClose, IconMenu, IconPlus, IconWallet } from "./ui/icons";

interface NavItem {
  href: string;
  label: string;
}

const NAV: NavItem[] = [
  { href: "/lobbies", label: "Lobbies" },
  { href: "/challenges", label: "Challenges" },
  { href: "/loop", label: "Loop" },
  { href: "/verify", label: "Verify" },
];

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/* ------------------------------------------------------------ wallet chip -- */

function WalletChip() {
  const { status, user } = useSession();

  if (status === "loading") {
    return <Skeleton width={104} height={40} radius="rounded-full" />;
  }

  if (status !== "authenticated" || !user) {
    return (
      <Button href="/onboarding" size="sm">
        Sign in
      </Button>
    );
  }

  return (
    <Link
      href="/profile"
      className="group inline-flex items-center gap-2 rounded-full border border-line bg-surface-2 py-1 pl-2.5 pr-1.5 transition-colors duration-150 hover:border-line-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
      aria-label={`Wallet balance and profile for ${user.displayName}`}
    >
      <IconWallet className="h-4 w-4 text-pot-text" />
      <Money pence={user.walletPence} size="sm" weight="semibold" />
      <Avatar name={user.displayName} src={user.avatarUrl} size="xs" />
    </Link>
  );
}

/* -------------------------------------------------------------- app shell -- */

export function AppShell() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // Close the mobile menu on route change (sync during render — the React-
  // recommended "adjust state when a value changes" pattern, tracked in state).
  const [seenPath, setSeenPath] = useState(pathname);
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    if (open) setOpen(false);
  }

  return (
    <header className="sticky top-0 z-50 border-b border-line/80 bg-canvas/85 backdrop-blur-md supports-[backdrop-filter]:bg-canvas/70">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-4 px-4 sm:px-6">
        <Logo />

        <nav className="ml-3 hidden items-center gap-1 md:flex" aria-label="Primary">
          {NAV.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-md px-3 py-2 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas",
                  active
                    ? "text-ink-strong"
                    : "text-ink-muted hover:text-ink",
                )}
              >
                <span className="relative">
                  {item.label}
                  {active && (
                    <span className="absolute -bottom-[7px] left-0 h-0.5 w-full rounded-full bg-brand" />
                  )}
                </span>
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <Button
            href="/lobbies/new"
            variant="secondary"
            size="sm"
            iconLeft={<IconPlus />}
            className="hidden sm:inline-flex"
          >
            New lobby
          </Button>
          <div className="hidden sm:block">
            <WalletChip />
          </div>
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-line text-ink-muted hover:text-ink md:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
          >
            {open ? <IconClose className="h-5 w-5" /> : <IconMenu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {open && (
        <div className="border-t border-line md:hidden">
          <nav
            className="mx-auto flex w-full max-w-6xl flex-col gap-1 px-4 py-3"
            aria-label="Mobile"
          >
            {[...NAV, { href: "/lobbies/new", label: "New lobby" }, { href: "/profile", label: "Profile" }].map(
              (item) => {
                const active = isActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                      active
                        ? "bg-surface-2 text-ink-strong"
                        : "text-ink-muted hover:bg-surface-2 hover:text-ink",
                    )}
                  >
                    {item.label}
                  </Link>
                );
              },
            )}
            <div className="mt-2 border-t border-line-subtle pt-3">
              <WalletChip />
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
