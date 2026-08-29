/**
 * Pure 2D geometry helpers for pose-based rep counting.
 *
 * Everything here is deterministic and DOM-free so the rep-counting logic can
 * be unit-tested in isolation (no camera, no WASM). Coordinates are in the
 * MediaPipe *normalized* image space: x,y ∈ [0,1], origin top-left, y grows
 * DOWNWARD (so "above" means a smaller y).
 */

/** A single body keypoint (subset of MediaPipe's NormalizedLandmark). */
export interface Landmark {
  x: number;
  y: number;
  z?: number;
  /** model confidence that the joint is present & visible, 0..1 */
  visibility?: number;
}

/**
 * MediaPipe Pose 33-landmark indices (the ones the rep logic needs).
 * @see https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker
 */
export const LM = {
  nose: 0,
  leftShoulder: 11,
  rightShoulder: 12,
  leftElbow: 13,
  rightElbow: 14,
  leftWrist: 15,
  rightWrist: 16,
  leftHip: 23,
  rightHip: 24,
  leftKnee: 25,
  rightKnee: 26,
  leftAnkle: 27,
  rightAnkle: 28,
} as const;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Euclidean distance between two points in the image plane. */
export function dist(a: Landmark, b: Landmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Midpoint of two landmarks (visibility = min of the two). */
export function mid(a: Landmark, b: Landmark): Landmark {
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    visibility: Math.min(a.visibility ?? 1, b.visibility ?? 1),
  };
}

/**
 * Interior angle (degrees, 0..180) at vertex `b` formed by the segments b→a
 * and b→c. Used for the elbow angle (shoulder–elbow–wrist).
 */
export function angleDeg(a: Landmark, b: Landmark, c: Landmark): number {
  const ux = a.x - b.x;
  const uy = a.y - b.y;
  const vx = c.x - b.x;
  const vy = c.y - b.y;
  const un = Math.hypot(ux, uy);
  const vn = Math.hypot(vx, vy);
  if (un === 0 || vn === 0) return 180;
  const cos = clamp((ux * vx + uy * vy) / (un * vn), -1, 1);
  return (Math.acos(cos) * 180) / Math.PI;
}

/**
 * Tilt of the torso line (shoulders→hips) relative to the *horizontal* image
 * axis, in degrees. 0° = perfectly horizontal (plank / push-up), 90° = upright
 * (standing). Used to reject frames where the body isn't roughly horizontal.
 */
export function torsoTiltDeg(shoulderMid: Landmark, hipMid: Landmark): number {
  const dx = Math.abs(hipMid.x - shoulderMid.x);
  const dy = Math.abs(hipMid.y - shoulderMid.y);
  return (Math.atan2(dy, dx) * 180) / Math.PI;
}

/** Mean visibility over the given landmark indices (missing → 0). */
export function avgVisibility(lms: Landmark[], idxs: number[]): number {
  if (idxs.length === 0) return 0;
  let sum = 0;
  for (const i of idxs) sum += lms[i]?.visibility ?? 0;
  return sum / idxs.length;
}

/** True when every listed landmark exists and clears the visibility floor. */
export function allVisible(lms: Landmark[], idxs: number[], floor = 0.5): boolean {
  return idxs.every((i) => (lms[i]?.visibility ?? 0) >= floor);
}
