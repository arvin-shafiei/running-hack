import type { Config } from "tailwindcss";

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * NOTE: Tailwind v4 is CSS-first. The SOURCE OF TRUTH for this project's design
 * tokens is `app/globals.css` (the `@theme` block) — NOT this file. Tailwind
 * does not auto-load this config; it is here to (a) document the token namespace
 * for editors/tooling and (b) hold future JS-only Tailwind plugins. To activate
 * a plugin, add `@config "../tailwind.config.ts";` at the top of globals.css.
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * Token namespace generated from globals.css (utilities shown in parentheses):
 *
 *   Colors  canvas / canvas-subtle           (bg-canvas, …)
 *           surface / surface-2 / surface-3  (bg-surface-2, …)
 *           line / line-strong / line-subtle (border-line, …)
 *           ink / ink-strong / ink-muted / ink-subtle   (text-ink, …)
 *           brand / brand-strong / brand-fg / brand-text / brand-soft
 *           success / success-fg / success-text / success-soft
 *           pot / pot-fg / pot-text / pot-soft
 *           danger / danger-fg / danger-text / danger-soft
 *           info / info-fg / info-text / info-soft
 *           ring, overlay
 *   Fonts   font-sans (Inter) · font-display (Archivo) · font-mono (JetBrains)
 *   Type    text-display-sm | -md | -lg | -xl   (fluid scoreboard headings)
 *   Radius  rounded-sm 6 · -md 10 · -lg 14 · -xl 20 · -2xl 28
 *   Shadow  shadow-sm | -md | -lg | -xl · shadow-brand
 *   Motion  ease-out | ease-in-out | ease-spring · animate-shimmer | -rise
 *
 * Theming: light mode is `:root[data-theme="light"]`; dark is the default.
 * Components consume SEMANTIC tokens only — never raw scales, never `dark:`.
 */
const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    // Tokens live in app/globals.css @theme. Extend here only for JS plugins.
    extend: {},
  },
  plugins: [],
};

export default config;
