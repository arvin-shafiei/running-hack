"use client";

/**
 * Clipboard helper with a graceful fallback.
 *
 * `navigator.clipboard` needs a secure context, so it is absent on plain-HTTP
 * LAN/Tailscale origins — exactly where this app gets demoed. The fallback
 * writes through a hidden textarea + `document.execCommand("copy")`, which is
 * deprecated but remains the only thing that works there.
 */

import { useCallback, useEffect, useRef, useState } from "react";

export type CopyState = "idle" | "copied" | "error";

/** Copy `text`, resolving false if every strategy failed. */
export async function copyText(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      /* fall through to the legacy path (permission denied / insecure origin) */
    }
  }

  if (typeof document === "undefined") return false;

  try {
    const el = document.createElement("textarea");
    el.value = text;
    // Keep it off-screen but still selectable, and avoid scroll jumps on iOS.
    el.setAttribute("readonly", "");
    el.style.position = "fixed";
    el.style.top = "-1000px";
    el.style.opacity = "0";
    document.body.appendChild(el);
    el.select();
    el.setSelectionRange(0, el.value.length);
    const ok = document.execCommand("copy");
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

/**
 * `[state, copy]` — `state` flips to "copied" for `resetMs` then back to idle,
 * so a button can show its confirmation without the caller owning a timer.
 */
export function useCopy(resetMs = 2000): [CopyState, (text: string) => Promise<void>] {
  const [state, setState] = useState<CopyState>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const copy = useCallback(
    async (text: string) => {
      const ok = await copyText(text);
      setState(ok ? "copied" : "error");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setState("idle"), resetMs);
    },
    [resetMs],
  );

  return [state, copy];
}
