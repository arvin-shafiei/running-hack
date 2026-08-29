"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { IconMoon, IconSun } from "./ui/icons";

type Theme = "dark" | "light";
const STORAGE_KEY = "stakes.theme";

function apply(theme: Theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    /* ignore */
  }
}

/**
 * ThemeToggle — flips between dark (default) and light. The initial theme is
 * set pre-hydration by the inline script in app/layout.tsx, so there is no flash.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const [theme, setTheme] = useState<Theme>("dark");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    // One-time read of the pre-hydration theme set by the inline script.
    /* eslint-disable react-hooks/set-state-in-effect */
    const current =
      (document.documentElement.dataset.theme as Theme | undefined) ?? "dark";
    setTheme(current);
    setMounted(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  const toggle = () => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    setTheme(next);
    apply(next);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={
        mounted
          ? `Switch to ${theme === "dark" ? "light" : "dark"} theme`
          : "Toggle theme"
      }
      className={cn(
        "inline-flex h-10 w-10 items-center justify-center rounded-full border border-line text-ink-muted transition-colors duration-150 hover:border-line-strong hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas",
        className,
      )}
    >
      <span className="sr-only">Toggle color theme</span>
      {mounted && theme === "dark" ? (
        <IconMoon className="h-[18px] w-[18px]" />
      ) : (
        <IconSun className="h-[18px] w-[18px]" />
      )}
    </button>
  );
}
