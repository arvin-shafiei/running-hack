/** Shared shapes passed between TrackerPanel and its studio components. */

import type { Evidence } from "@/lib/types";

/** A live reading rendered by TrackerPanel while a studio is tracking. */
export interface LivePartial {
  /** reps (pose) or distance (run). */
  value: number;
  /** model/GPS confidence 0..1. */
  confidence: number;
  elapsedMs: number;
  state: string;
  /** live pace in min/unit, for run mode. */
  paceMinPerUnit?: number | null;
}

/** The finished measurement a studio hands back on stop. */
export interface TrackerFinal {
  value: number;
  unit: string;
  evidence?: Evidence;
}
