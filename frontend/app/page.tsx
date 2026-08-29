import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Avatar } from "@/components/ui/Avatar";
import { Money } from "@/components/ui/Money";
import { StakeMeter } from "@/components/ui/StakeMeter";
import {
  Backdrop,
  CheerScene,
  HeroRunner,
  TrackConnector,
} from "@/components/brand";
import {
  IconArrowRight,
  IconFlame,
  IconShieldCheck,
  IconStopwatch,
  IconTarget,
  IconTrophy,
  IconWallet,
} from "@/components/ui/icons";

/* Demo content for the hero scoreboard — illustrative, not real users. */
const RUNNERS = [
  { name: "Priya Nair", time: "6:42", pace: "6:42/mi", leader: true },
  { name: "Marcus Bell", time: "6:58", pace: "6:58/mi", leader: false },
  { name: "Dan Okafor", time: "7:15", pace: "7:15/mi", leader: false },
  { name: "You", time: "—", pace: "warming up", leader: false },
];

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

export default function Home() {
  return (
    <>
      {/* ================================================================ HERO */}
      <section className="relative overflow-hidden border-b border-line">
        <div
          className="bg-lanes pointer-events-none absolute inset-0 opacity-70 [mask-image:radial-gradient(120%_90%_at_70%_0%,black,transparent_75%)]"
          aria-hidden
        />
        <Backdrop className="absolute inset-0 h-full w-full" />
        <div className="relative mx-auto grid w-full max-w-6xl gap-12 px-4 pb-20 pt-16 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10 lg:pb-28 lg:pt-24">
          {/* Left — the pitch */}
          <div className="flex max-w-xl flex-col justify-center">
            <div className="flex items-center gap-2 text-sm text-ink-muted">
              <Badge variant="brand" dot mono size="sm">
                Live pot
              </Badge>
              <span className="font-mono tabular-nums">
                <Money pence={2500} compact tone="pot" weight="semibold" /> on the
                line right now
              </span>
            </div>

            <h1 className="mt-5 text-balance font-display text-display-lg font-extrabold text-ink-strong">
              Settle the bet.
              <br />
              <span className="text-brand">Take the pot.</span>
            </h1>

            <p className="mt-6 max-w-lg text-pretty text-lg leading-relaxed text-ink-muted">
              Stakes turns a push-up contest or a Sunday mile into a friendly
              wager. Everyone stakes in, you compete, results get verified — and
              the winner takes the whole pot.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button href="/onboarding" size="lg" iconRight={<IconArrowRight />}>
                Start a lobby
              </Button>
              <Button href="/lobbies" size="lg" variant="outline">
                Browse public lobbies
              </Button>
            </div>

            <p className="mt-5 text-sm text-ink-subtle">
              Wallets start with play money. No card required.
            </p>
          </div>

          {/* Right — the live scoreboard, with Rolly chasing the pot below it */}
          <div className="relative flex flex-col justify-center">
            <Card
              elevated
              padding="lg"
              className="relative z-10 w-full animate-rise bg-surface/95"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <IconStopwatch className="h-4 w-4 text-brand-text" />
                    <span className="text-xs font-medium uppercase tracking-wider text-ink-muted">
                      Sunday Mile · Run
                    </span>
                  </div>
                  <h2 className="mt-1 font-display text-xl font-bold text-ink-strong">
                    The Track Club
                  </h2>
                </div>
                <Badge variant="success" dot>
                  Open
                </Badge>
              </div>

              <div className="mt-6">
                <StakeMeter paid={3} joined={4} capacity={5} stakePence={500} />
              </div>

              <ol className="mt-6 flex flex-col gap-1">
                {RUNNERS.map((r, i) => (
                  <li
                    key={r.name}
                    className="flex items-center gap-3 rounded-lg px-2 py-2 data-[lead=true]:bg-pot-soft"
                    data-lead={r.leader}
                  >
                    <span className="w-4 text-center font-mono text-xs text-ink-subtle">
                      {i + 1}
                    </span>
                    <Avatar name={r.name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-medium text-ink">
                          {r.name}
                        </span>
                        {r.leader && (
                          <IconTrophy className="h-3.5 w-3.5 text-pot-text" />
                        )}
                      </div>
                      <span className="text-xs text-ink-subtle">{r.pace}</span>
                    </div>
                    <span
                      className={
                        r.leader
                          ? "font-mono text-lg font-semibold tabular-nums text-pot-text"
                          : "font-mono text-lg tabular-nums text-ink"
                      }
                    >
                      {r.time}
                    </span>
                  </li>
                ))}
              </ol>

              <div className="mt-5 flex items-center justify-between border-t border-line-subtle pt-4 text-xs text-ink-muted">
                <span>Fastest mile takes the pot</span>
                <span className="font-mono">verify · settle · payout</span>
              </div>
            </Card>
            <HeroRunner className="-mt-1 h-40 w-full sm:h-48 lg:h-56" />
          </div>
        </div>
      </section>

      {/* ============================================================ HOW IT WORKS */}
      <section className="mx-auto w-full max-w-6xl px-4 py-20 sm:px-6 lg:py-28">
        <div className="max-w-2xl">
          <h2 className="text-balance font-display text-display-sm font-extrabold text-ink-strong">
            From a dare to a payout in four moves
          </h2>
          <p className="mt-3 text-lg leading-relaxed text-ink-muted">
            Every lobby runs the same honest loop, whether it&apos;s two friends
            or a full field of strangers.
          </p>
        </div>

        <div className="relative mt-14">
          <TrackConnector className="absolute inset-x-0 top-6 hidden h-3 md:block" />
          <ol className="grid gap-x-6 gap-y-12 md:grid-cols-4">
            {STEPS.map((step, i) => (
              <li key={step.title} className="relative flex flex-col gap-4">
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
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ============================================================== ASSURANCES */}
      <section className="border-y border-line bg-canvas-subtle">
        <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
          <div className="grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-3">
            {ASSURANCES.map((a) => (
              <div
                key={a.title}
                className="flex flex-col gap-3 bg-surface p-6 sm:p-7"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-success-soft text-success-text [&>svg]:h-5 [&>svg]:w-5">
                  {a.icon}
                </span>
                <h3 className="font-display text-base font-semibold text-ink-strong">
                  {a.title}
                </h3>
                <p className="text-sm leading-relaxed text-ink-muted">{a.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ================================================================ FINAL CTA */}
      <section className="mx-auto w-full max-w-6xl px-4 py-20 sm:px-6 lg:py-28">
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
            <p className="text-lg leading-relaxed text-ink-muted">
              Start a private lobby with your friends, or drop into a random
              public one and race strangers. Your first pot is on the house.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button href="/onboarding" size="lg" iconRight={<IconArrowRight />}>
                Create your account
              </Button>
              <Button href="/challenges" size="lg" variant="ghost">
                Explore challenges
              </Button>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
