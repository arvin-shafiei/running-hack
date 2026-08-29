import Image from "next/image";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Money } from "@/components/ui/Money";
import { StatTile } from "@/components/ui/StatTile";
import { Backdrop, CheerScene, TrackConnector } from "@/components/brand";
import {
  IconArrowRight,
  IconFlame,
  IconShieldCheck,
  IconStopwatch,
  IconTarget,
  IconTrophy,
  IconUsers,
  IconWallet,
} from "@/components/ui/icons";
import { HERO_ART, artForChallengeType } from "@/components/lobby/art";
import { HomeScoreboard } from "@/components/home/HomeScoreboard";
import { Reveal } from "@/components/motion";

const STEPS = [
  {
    icon: <IconTarget />,
    title: "Set the challenge",
    body: "Push-ups, a mile run, a plank hold — or define your own with a unit and a winning rule.",
  },
  {
    icon: <IconWallet />,
    title: "Everyone stakes the pot",
    body: "Set the buy-in. Each player stakes the same amount from their wallet to claim a seat.",
  },
  {
    icon: <IconStopwatch />,
    title: "Compete & verify",
    body: "Track your result, submit it, and let peers verify the claim before anything pays out.",
  },
  {
    icon: <IconTrophy />,
    title: "Winner takes the pot",
    body: "When the lobby settles, the entire pot pays out to the winner. One result, one payout.",
  },
];

const ASSURANCES = [
  {
    icon: <IconShieldCheck />,
    title: "Verified before payout",
    body: "Results are peer-reviewed. The pot doesn't move on someone's word alone.",
  },
  {
    icon: <IconWallet />,
    title: "The pot is escrowed",
    body: "Stakes are held the moment you join and only released when the lobby settles.",
  },
  {
    icon: <IconFlame />,
    title: "Play money to start",
    body: "Every wallet begins with play money — find your feet before anything's real.",
  },
];

/** The four framed challenge cards, shown as the series they were drawn as. */
const DISCIPLINES = [
  { type: "run" as const, name: "Mile run", rule: "Fastest wins", unit: "miles" },
  { type: "pushup" as const, name: "Push-ups", rule: "Most reps", unit: "reps" },
  { type: "plank" as const, name: "Plank hold", rule: "Longest hold", unit: "seconds" },
  { type: "custom" as const, name: "Your own", rule: "You set the rule", unit: "any unit" },
];

export default function Home() {
  return (
    <>
      {/* ================================================================ HERO */}
      <section className="relative isolate overflow-hidden border-b border-line">
        {/* Layer 1 — photographic ground. Anchored right so the headline sits
            over the darkest part of the frame and keeps full contrast. */}
        <div className="pointer-events-none absolute inset-0 -z-30" aria-hidden>
          <Image
            src={HERO_ART.src}
            alt=""
            fill
            priority
            sizes="100vw"
            className="scale-105 object-cover object-[72%_55%] [mask-image:radial-gradient(120%_110%_at_78%_62%,black_30%,transparent_80%)]"
          />
        </div>

        {/* Layer 2 — a wash that guarantees type contrast on the left column
            while leaving the right half of the frame legible as a photograph.
            It stops at ~62% so the image is never flattened to a flat field. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-20 bg-[linear-gradient(to_right,var(--canvas)_0%,color-mix(in_oklab,var(--canvas)_88%,transparent)_38%,transparent_62%)]"
        />

        {/* Layer 3 — the timing grid, faded hard so it stays a texture. */}
        <div
          aria-hidden
          className="bg-lanes pointer-events-none absolute inset-0 -z-10 opacity-40 [mask-image:linear-gradient(to_bottom,black,transparent_85%)]"
        />
        <Backdrop className="pointer-events-none absolute inset-0 -z-10 h-full w-full opacity-30" />

        <div className="relative mx-auto grid w-full max-w-6xl gap-12 px-4 pb-16 pt-14 sm:px-6 sm:pb-20 sm:pt-20 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12 lg:pb-28 lg:pt-24">
          {/* --- The pitch --- */}
          <div className="flex min-w-0 max-w-xl flex-col justify-center">
            <Reveal
              index={0}
              className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm text-ink-muted"
            >
              <Badge variant="brand" dot mono size="sm">
                Live pot
              </Badge>
              <span>
                <Money
                  pence={2500}
                  compact
                  tone="pot"
                  weight="semibold"
                />{" "}
                on the line right now
              </span>
            </Reveal>

            <Reveal index={1} as="h1" className="mt-5">
              <span className="block text-balance font-display text-display-lg font-extrabold leading-[0.95] text-ink-strong">
                Settle the bet.
              </span>
              {/* The payoff line carries the only lime type on the page at this
                  scale — it points straight at the primary action below it. */}
              <span className="mt-1 block text-balance font-display text-display-lg font-extrabold leading-[0.95] text-brand">
                Take the pot.
              </span>
            </Reveal>

            <Reveal
              index={2}
              as="p"
              className="mt-6 max-w-lg text-pretty text-base leading-relaxed text-ink-muted sm:text-lg"
            >
              Stakes turns a push-up contest or a Sunday mile into a friendly
              wager. Everyone stakes in, you compete, results get verified — and
              the winner takes the whole pot.
            </Reveal>

            <Reveal index={3} className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button
                href="/onboarding"
                size="lg"
                iconRight={<IconArrowRight />}
                className="shadow-brand"
              >
                Start a lobby
              </Button>
              <Button href="/lobbies" size="lg" variant="ghost">
                Browse public lobbies
              </Button>
            </Reveal>

            <Reveal index={4} as="p" className="mt-5 text-sm text-ink-subtle">
              Wallets start with play money. No card required.
            </Reveal>

            {/* Proof row — mono figures, tying the pitch to the board beside it */}
            <Reveal
              index={5}
              className="mt-9 grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-line bg-line"
            >
              <StatTile
                label="Pots settled"
                value="1,284"
                bare
                className="bg-surface/70 p-3 backdrop-blur-sm sm:p-4"
              />
              <StatTile
                label="Paid out"
                value={<Money pence={4820000} compact tone="pot" />}
                bare
                className="bg-surface/70 p-3 backdrop-blur-sm sm:p-4"
              />
              <StatTile
                label="Verified"
                value="99.2"
                unit="%"
                sentiment="positive"
                bare
                className="bg-surface/70 p-3 backdrop-blur-sm sm:p-4"
              />
            </Reveal>
          </div>

          {/* --- The board --- */}
          <Reveal
            index={2}
            step={90}
            className="relative flex min-w-0 flex-col justify-center"
          >
            <HomeScoreboard />
          </Reveal>
        </div>
      </section>

      {/* ========================================================= DISCIPLINES */}
      <section className="border-b border-line bg-canvas-subtle">
        <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0 max-w-xl">
              <span className="text-xs font-medium uppercase tracking-wider text-ink-muted">
                The disciplines
              </span>
              <h2 className="mt-2 text-balance font-display text-display-sm font-extrabold text-ink-strong">
                Four ways to put a pot on it
              </h2>
            </div>
            <Button href="/challenges" variant="outline" iconRight={<IconArrowRight />}>
              Browse challenges
            </Button>
          </div>

          <ul className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {DISCIPLINES.map((d, i) => {
              const art = artForChallengeType(d.type);
              return (
                <Reveal
                  key={d.name}
                  as="li"
                  index={i}
                  className="group relative overflow-hidden rounded-lg border border-line bg-surface"
                >
                  {/* Dark plate in both themes — see ChallengeCard for why this
                      uses an edge rather than a fade into the surface. */}
                  <div className="relative aspect-[4/3] w-full overflow-hidden border-b border-line bg-canvas">
                    <Image
                      src={art.src}
                      alt={art.alt}
                      width={art.width}
                      height={art.height}
                      sizes="(min-width: 1024px) 280px, 45vw"
                      className="h-full w-full object-cover object-[50%_58%] transition-transform duration-700 ease-out group-hover:scale-105"
                    />
                  </div>
                  <div className="relative px-3.5 pb-3.5 pt-3 sm:px-4 sm:pb-4">
                    <h3 className="font-display text-base font-bold text-ink-strong">
                      {d.name}
                    </h3>
                    <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-ink-muted">
                      <span>{d.rule}</span>
                      <span aria-hidden className="text-ink-subtle">
                        ·
                      </span>
                      <span className="font-mono text-ink-subtle">{d.unit}</span>
                    </p>
                  </div>
                </Reveal>
              );
            })}
          </ul>
        </div>
      </section>

      {/* ============================================================ HOW IT WORKS */}
      <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
        <div className="max-w-2xl">
          <span className="text-xs font-medium uppercase tracking-wider text-ink-muted">
            The loop
          </span>
          <h2 className="mt-2 text-balance font-display text-display-sm font-extrabold text-ink-strong">
            From a dare to a payout in four moves
          </h2>
          <p className="mt-3 text-pretty text-base leading-relaxed text-ink-muted sm:text-lg">
            Every lobby runs the same honest loop, whether it&apos;s two friends
            or a full field of strangers.
          </p>
        </div>

        <div className="relative mt-12">
          <TrackConnector className="absolute inset-x-0 top-6 hidden h-3 md:block" />
          <ol className="grid gap-x-6 gap-y-10 sm:grid-cols-2 md:grid-cols-4">
            {STEPS.map((step, i) => (
              <Reveal
                key={step.title}
                as="li"
                index={i}
                step={80}
                className="relative flex flex-col gap-4"
              >
                <span className="relative z-10 inline-flex h-12 w-12 items-center justify-center rounded-full bg-canvas font-display text-lg font-extrabold text-brand ring-1 ring-line-strong">
                  {i + 1}
                </span>
                <span className="inline-flex text-brand-text [&>svg]:h-6 [&>svg]:w-6">
                  {step.icon}
                </span>
                <div className="flex flex-col gap-1.5">
                  <h3 className="font-display text-lg font-semibold text-ink-strong">
                    {step.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-ink-muted">
                    {step.body}
                  </p>
                </div>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      {/* ============================================================== ASSURANCES */}
      <section className="border-y border-line bg-canvas-subtle">
        <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
          <div className="grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-3">
            {ASSURANCES.map((a, i) => (
              <Reveal
                key={a.title}
                index={i}
                className="flex flex-col gap-3 bg-surface p-6 sm:p-7"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-success-soft text-success-text [&>svg]:h-5 [&>svg]:w-5">
                  {a.icon}
                </span>
                <h3 className="font-display text-base font-semibold text-ink-strong">
                  {a.title}
                </h3>
                <p className="text-sm leading-relaxed text-ink-muted">{a.body}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ================================================================ FINAL CTA */}
      <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
        <div className="relative overflow-hidden rounded-2xl border border-line bg-surface px-6 py-14 sm:px-12 lg:py-20">
          <div
            className="bg-lanes pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(90%_120%_at_100%_50%,black,transparent_70%)]"
            aria-hidden
          />
          <CheerScene className="pointer-events-none absolute bottom-0 right-4 hidden w-52 lg:right-10 lg:block xl:w-56" />
          <div className="relative z-10 flex max-w-2xl flex-col gap-6">
            <h2 className="text-balance font-display text-display-md font-extrabold text-ink-strong">
              Pick a challenge. Put a pot on it.
            </h2>
            <p className="text-pretty text-base leading-relaxed text-ink-muted sm:text-lg">
              Start a private lobby with your friends, or drop into a random
              public one and race strangers. Your first pot is on the house.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button
                href="/onboarding"
                size="lg"
                iconRight={<IconArrowRight />}
                className="shadow-brand"
              >
                Create your account
              </Button>
              <Button href="/lobbies" size="lg" variant="ghost" iconLeft={<IconUsers />}>
                See who&apos;s playing
              </Button>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
