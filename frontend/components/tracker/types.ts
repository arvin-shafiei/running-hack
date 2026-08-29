/** Shared shapes passed between TrackerPanel and its studio components. */

import type { Evidence } from "@/lib/types";
import type { GeoQuality, PoseQuality } from "@/lib/trackers";

/** A live reading rendered by TrackerPanel while a studio is tracking. */
export interface LivePartial {
  /** reps (pose) or distance (run). */
  value: number;
  /** model/GPS confidence 0..1. */
  confidence: number;
  elapsedMs: number;
  state: string;
  /**
   * Live pace in min/unit, for run mode. `null` means "not trustworthy yet" —
   * render an em-dash, never a number.
   */
  paceMinPerUnit?: number | null;

  /* -- pose-only coaching detail -- */
  /** Rep-cycle progress 0..1; 1 = at full depth. */
  depth?: number;
  /** True while held at the confirmed bottom/open position. */
  atBottom?: boolean;
  /** Coaching phase, e.g. "lowering". */
  phase?: string;
  /** Mean depth across counted reps, 0..1. */
  meanDepth?: number | null;
  /** Mean rep tempo in ms. */
  meanTempoMs?: number | null;

  /* -- signal health -- */
  poseQuality?: PoseQuality;
  geoQuality?: GeoQuality;
  /** Accuracy of the latest accepted GPS fix, in metres. */
  accuracyM?: number | null;
}

/** The finished measurement a studio hands back on stop. */
export interface TrackerFinal {
  value: number;
  unit: string;
  evidence?: Evidence;
  /**
   * How long the attempt took. Time-scored challenges ("1-Mile Time Trial" is
   * `seconds` + `higherWins:false`) are graded on the clock, not on the
   * distance the GPS accumulated, so the recorder needs the duration to submit
   * the right number. Optional: pose studios don't always have a meaningful
   * elapsed window.
   */
  elapsedMs?: number;
}
