import type { Metadata, Viewport } from "next";
import { Archivo, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { AppShell } from "@/components/AppShell";
import { Footer } from "@/components/Footer";

const display = Archivo({
  subsets: ["latin"],
  variable: "--font-archivo",
  display: "swap",
});
const sans = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});
const mono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  display: "swap",
});

// Absolute base for og/twitter image URLs. Vercel injects VERCEL_URL without a
// scheme; NEXT_PUBLIC_SITE_URL overrides it for any other host.
const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Stakes — challenge your friends, stake the pot",
    template: "%s · Stakes",
  },
  description:
    "Rally your friends into a fitness challenge, everyone stakes the pot, compete, verify the results — winner takes it. Wallets start with play money.",
  applicationName: "Stakes",
};

export const viewport: Viewport = {
  colorScheme: "dark light",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#080a0f" },
    { media: "(prefers-color-scheme: light)", color: "#f3f6fb" },
  ],
};

// Set the theme before first paint (dark-first) to avoid a flash.
const themeScript = `(function(){try{var t=localStorage.getItem('stakes.theme');if(t!=='light'&&t!=='dark')t='dark';document.documentElement.dataset.theme=t;document.documentElement.style.colorScheme=t;}catch(e){document.documentElement.dataset.theme='dark';}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${display.variable} ${sans.variable} ${mono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="flex min-h-full flex-col bg-canvas font-sans text-ink">
        {/*
          DIRECTION — "The Timing Board"  ·  seed: n/a (unattended subagent;
          impeccable concept-roll substituted, direction inferred from the brief)
          THESIS: A fitness wager reads like a race-timing scoreboard, not a
            betting slip — it refuses the casino/neon-glow default; trust is
            earned by precise, tabular figures.
          OWN-WORLD: Ink ground, hi-vis athletic lime as the signal-of-action,
            gold for the pot, emerald for wins; Archivo display, JetBrains Mono
            for every figure; running-lane texture as structural material.
          STORY: A visitor sees the pot filling and the leaderboard live,
            understands "stake → compete → verify → winner takes it," and starts.
          FIRST VIEWPORT: Left — display headline + primary CTA into onboarding;
            right — a live scoreboard panel (StakeMeter pot + tabular splits).
          FORM: scoreboard/timing-board (ranked #1 of the derived set).
          FINISH: unreviewed and undocumented is unfinished; this build ends with
            the finish review, the verdict, DESIGN.md, and every shipping raster
            carrying its provenance.
        */}
        <Providers>
          <AppShell />
          <main className="flex flex-1 flex-col">{children}</main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
