import Link from "next/link";
import { LogoMark } from "./Logo";

const LINKS: { href: string; label: string }[] = [
  { href: "/lobbies", label: "Lobbies" },
  { href: "/lobbies/new", label: "Start a lobby" },
  { href: "/challenges", label: "Challenges" },
  { href: "/verify", label: "Verify" },
  { href: "/profile", label: "Wallet" },
];

export function Footer() {
  return (
    <footer className="mt-auto border-t border-line bg-canvas-subtle">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 md:flex-row md:items-start md:justify-between">
        <div className="max-w-xs">
          <div className="flex items-center gap-2.5">
            <LogoMark className="h-7 w-7" />
            <span className="font-display text-base font-extrabold uppercase tracking-[0.14em] text-ink-strong">
              Stakes
            </span>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-ink-muted">
            Challenge your friends, stake the pot, winner takes it. Wallets start
            with play money — no card required.
          </p>
        </div>

        <nav aria-label="Footer" className="grid grid-cols-2 gap-x-12 gap-y-2.5 sm:grid-cols-3">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="text-sm text-ink-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
            >
              {l.label}
            </Link>
          ))}
        </nav>
      </div>
      <div className="border-t border-line-subtle">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-1 px-4 py-4 text-xs text-ink-subtle sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>Scaffold build — a working, extensible base.</span>
          <span className="font-mono">Play money · GBP · UTC</span>
        </div>
      </div>
    </footer>
  );
}
