"use client";

/**
 * ShareSheet — the invite surface for a lobby.
 *
 * Three affordances, in order of how well they work on a given device:
 *  1. the native share sheet (`navigator.share`) when the browser has one,
 *  2. copy-link / copy-code buttons that always work (see `useCopy`),
 *  3. plain mailto / SMS links as a last resort.
 *
 * The shared link points at `/lobbies/{id}`, which renders the app's OG image
 * (`app/opengraph-image.jpg`) in link previews.
 */

import { useCallback, useSyncExternalStore } from "react";
import { Badge, Button, Card, CardTitle } from "@/components/ui";
import { IconCheck, IconArrowUpRight, IconUsers } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { formatMoney } from "@/lib/utils";
import type { Lobby } from "@/lib/types";
import { useCopy } from "./useCopy";

export interface ShareSheetProps {
  lobby: Lobby;
  /** Challenge title, folded into the share message when known. */
  challengeTitle?: string;
  /**
   * Render without the surrounding Card. Set this when the sheet is already
   * inside a surface (e.g. a Dialog panel) — nesting cards is not allowed.
   */
  bare?: boolean;
  className?: string;
}

/**
 * These snapshots never change for the life of the page, so the store has
 * nothing to subscribe to — the unsubscribe is a no-op.
 */
function subscribeNever(): () => void {
  return () => {};
}

export function ShareSheet({
  lobby,
  challengeTitle,
  bare = false,
  className,
}: ShareSheetProps) {
  const [linkState, copyLink] = useCopy();
  const [codeState, copyCode] = useCopy();

  // Origin and share support are browser-only facts. useSyncExternalStore gives
  // the server/hydration pass the relative path, then swaps in the real values
  // on the client — no effect, no cascading render, no hydration mismatch.
  const origin = useSyncExternalStore(
    subscribeNever,
    () => window.location.origin,
    () => "",
  );
  const canNativeShare = useSyncExternalStore(
    subscribeNever,
    () => typeof navigator.share === "function",
    () => false,
  );
  const url = origin ? `${origin}/lobbies/${lobby.id}` : `/lobbies/${lobby.id}`;

  const stake = formatMoney(lobby.stakePence, { compact: true });
  const title = `Stakes · ${lobby.name}`;
  const message = challengeTitle
    ? `I've put ${stake} on ${challengeTitle}. Think you can beat me?`
    : `I've put ${stake} on the line. Think you can beat me?`;
  const shareText =
    lobby.visibility === "private" && lobby.joinCode
      ? `${message} Join code: ${lobby.joinCode}`
      : message;

  const nativeShare = useCallback(async () => {
    try {
      await navigator.share({ title, text: shareText, url });
    } catch {
      // AbortError just means the user dismissed the sheet — nothing to report.
    }
  }, [title, shareText, url]);

  const mailto = `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(`${shareText}\n\n${url}`)}`;
  const sms = `sms:?&body=${encodeURIComponent(`${shareText} ${url}`)}`;

  const Container = bare ? "div" : Card;
  const containerProps = bare ? {} : ({ padding: "md" } as const);

  return (
    <Container
      {...containerProps}
      className={cn("flex flex-col gap-4", className)}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <CardTitle as="h3" className="flex items-center gap-2">
            <IconUsers className="h-5 w-5 text-brand-text" />
            Invite players
          </CardTitle>
          <p className="mt-1 text-sm text-ink-muted">
            {lobby.visibility === "private"
              ? "Share the code and the link — both are needed to take a seat."
              : "Anyone with the link can stake in while seats remain."}
          </p>
        </div>
        <Badge
          variant={lobby.visibility === "private" ? "info" : "success"}
          size="sm"
          mono
        >
          {lobby.visibility}
        </Badge>
      </div>

      {/* Join code — private lobbies only */}
      {lobby.visibility === "private" && lobby.joinCode && (
        <div>
          <span className="text-xs font-medium uppercase tracking-wider text-ink-muted">
            Join code
          </span>
          <div className="mt-1.5 flex items-center gap-2">
            <code className="flex-1 rounded-lg border border-line-strong bg-surface-2 px-3.5 py-2.5 font-mono text-lg font-semibold tracking-[0.2em] text-ink-strong">
              {lobby.joinCode}
            </code>
            <Button
              variant={codeState === "copied" ? "secondary" : "outline"}
              onClick={() => void copyCode(lobby.joinCode)}
              iconLeft={codeState === "copied" ? <IconCheck /> : undefined}
            >
              {codeState === "copied"
                ? "Copied"
                : codeState === "error"
                  ? "Select it"
                  : "Copy"}
            </Button>
          </div>
          {codeState === "error" && (
            <p className="mt-1.5 text-xs text-danger-text">
              Clipboard is blocked here — select the code above and copy it
              manually.
            </p>
          )}
        </div>
      )}

      {/* Link */}
      <div>
        <span className="text-xs font-medium uppercase tracking-wider text-ink-muted">
          Lobby link
        </span>
        <div className="mt-1.5 flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate rounded-lg border border-line bg-surface-2 px-3.5 py-2.5 font-mono text-sm text-ink-muted">
            {url}
          </span>
          <Button
            variant={linkState === "copied" ? "secondary" : "outline"}
            onClick={() => void copyLink(url)}
            iconLeft={linkState === "copied" ? <IconCheck /> : undefined}
          >
            {linkState === "copied"
              ? "Copied"
              : linkState === "error"
                ? "Select it"
                : "Copy"}
          </Button>
        </div>
        {linkState === "error" && (
          <p className="mt-1.5 text-xs text-danger-text">
            Clipboard is blocked here — select the link above and copy it
            manually.
          </p>
        )}
      </div>

      {/* Share actions */}
      <div className="flex flex-wrap items-center gap-2 border-t border-line-subtle pt-4">
        {canNativeShare && (
          <Button onClick={() => void nativeShare()} iconRight={<IconArrowUpRight />}>
            Share
          </Button>
        )}
        <Button variant="ghost" href={mailto}>
          Email
        </Button>
        <Button variant="ghost" href={sms}>
          Text
        </Button>
      </div>
    </Container>
  );
}
