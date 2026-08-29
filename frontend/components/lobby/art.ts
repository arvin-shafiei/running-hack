/**
 * Challenge → card artwork mapping.
 *
 * The four card images in /public/img are a deliberate SERIES (shared ground,
 * key light, grain and lane-tick motif — see public/img/src/build-cards.py), so
 * they only read correctly when used together as a set. Anything without its
 * own art falls back to the run frame, which is the most generic of the four.
 *
 * Pure + server-safe, like the rest of components/lobby/meta.ts.
 */
import type { Challenge, ChallengeType } from "@/lib/types";
import type { TrackerMode } from "./meta";

export interface ChallengeArt {
  src: string;
  /** Intrinsic size of the asset on disk — required by next/image. */
  width: number;
  height: number;
  /** Describes the picture, not the challenge: alt text is for non-visual users. */
  alt: string;
}

const CARD_SIZE = { width: 800, height: 800 } as const;

const PUSHUP_ART: ChallengeArt = {
  ...CARD_SIZE,
  src: "/img/card-pushups.webp",
  alt: "An athlete holding the bottom of a push-up, rim-lit in lime against a dark floor.",
};

const STARJUMP_ART: ChallengeArt = {
  ...CARD_SIZE,
  src: "/img/card-star-jumps.webp",
  alt: "An athlete airborne mid star jump, arms and legs spread, lit from behind in lime.",
};

const RUN_ART: ChallengeArt = {
  ...CARD_SIZE,
  src: "/img/card-mile-run.webp",
  alt: "A runner on a floodlit track at night, lane lines converging into the dark.",
};

const PLANK_ART: ChallengeArt = {
  ...CARD_SIZE,
  src: "/img/card-plank.webp",
  alt: "An athlete holding a forearm plank, body held in a level line above the deck.",
};

/** Art for a challenge type. `custom` has no frame of its own — use the run one. */
export function artForChallengeType(type: ChallengeType): ChallengeArt {
  switch (type) {
    case "pushup":
      return PUSHUP_ART;
    case "plank":
      return PLANK_ART;
    case "run":
      return RUN_ART;
    case "custom":
    default:
      return RUN_ART;
  }
}

/** Art for a tracker mode, for surfaces keyed on the tracker rather than the type. */
export function artForTrackerMode(mode: TrackerMode): ChallengeArt {
  switch (mode) {
    case "pushup":
      return PUSHUP_ART;
    case "starjump":
      return STARJUMP_ART;
    case "run":
    default:
      return RUN_ART;
  }
}

/**
 * Art for a challenge. Star jumps are a `pushup`-typed, `starjump`-tracked
 * challenge in this domain, so the title is the only signal that separates
 * them — check it before falling back to the type.
 */
export function artForChallenge(challenge: Challenge | undefined): ChallengeArt {
  if (!challenge) return RUN_ART;
  if (/star\s*jump|jumping\s*jack/i.test(challenge.title)) return STARJUMP_ART;
  return artForChallengeType(challenge.type);
}

export const HERO_ART = {
  src: "/img/hero.webp",
  width: 2000,
  height: 1125,
  alt: "Runners under stadium floodlights at night, lane lines streaking past in long exposure.",
} as const;

export const EMPTY_LOBBIES_ART = {
  src: "/img/empty-lobbies.webp",
  width: 1280,
  height: 800,
  alt: "Empty starting blocks on a floodlit lane, with nobody on the start line yet.",
} as const;
