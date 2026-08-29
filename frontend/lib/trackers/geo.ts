/**
 * Geospatial helpers for GPS run tracking. Pure functions + a hard-coded
 * simulation track so the run tracker is testable without a real GPS fix.
 */

export interface GeoPoint {
  lat: number;
  lng: number;
  /** horizontal accuracy in metres, if known */
  accuracy?: number;
  /** epoch ms, if known */
  t?: number;
}

const EARTH_RADIUS_M = 6_371_000;
const M_PER_MILE = 1609.344;
const M_PER_KM = 1000;

const toRad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance between two coordinates, in metres. */
export function haversineMeters(a: GeoPoint, b: GeoPoint): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(s)));
}

export function metersToMiles(m: number): number {
  return m / M_PER_MILE;
}
export function metersToKm(m: number): number {
  return m / M_PER_KM;
}
export function metersTo(m: number, unit: "miles" | "km"): number {
  return unit === "km" ? metersToKm(m) : metersToMiles(m);
}

/**
 * Pace in min/mile (or min/km) from distance + elapsed time. Returns null when
 * there isn't enough distance to be meaningful.
 */
export function pace(
  meters: number,
  elapsedMs: number,
  unit: "miles" | "km",
): number | null {
  const d = metersTo(meters, unit);
  if (d < 0.02 || elapsedMs <= 0) return null;
  return elapsedMs / 60_000 / d;
}

/** Format a pace (min per unit) as m:ss. */
export function formatPace(minPerUnit: number | null): string {
  if (minPerUnit == null || !Number.isFinite(minPerUnit)) return "—";
  const mins = Math.floor(minPerUnit);
  const secs = Math.round((minPerUnit - mins) * 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

/**
 * Interpolate a point a given fraction of the way from `a` to `b`.
 *
 * Linear in lat/lng, which is accurate to well under a metre over the ~30 m
 * gaps between waypoints on the simulated track — far below GPS noise.
 */
export function lerpPoint(a: GeoPoint, b: GeoPoint, f: number): GeoPoint {
  return { lat: a.lat + (b.lat - a.lat) * f, lng: a.lng + (b.lng - a.lng) * f };
}

/**
 * Walk a fixed distance along a polyline from a position expressed as
 * (segment index, metres already consumed into that segment). Wraps at the end
 * so a looped track can be run indefinitely.
 *
 * This is what makes the simulated run *honest about speed*: the replay advances
 * by a real-world distance per tick rather than jumping a whole waypoint, so the
 * resulting fixes are separated by a plausible runner's stride instead of an
 * implausible teleport that the tracker's speed guard would (correctly) discard.
 */
export function advanceAlongTrack(
  track: GeoPoint[],
  segIndex: number,
  segOffsetM: number,
  advanceM: number,
): { point: GeoPoint; segIndex: number; segOffsetM: number } {
  if (track.length < 2) {
    return { point: track[0] ?? { lat: 0, lng: 0 }, segIndex: 0, segOffsetM: 0 };
  }
  let i = segIndex % track.length;
  let remaining = segOffsetM + advanceM;
  // Guard against a pathological loop if every segment were zero-length.
  for (let guard = 0; guard < track.length * 4; guard += 1) {
    const a = track[i];
    const b = track[(i + 1) % track.length];
    const segLen = haversineMeters(a, b);
    if (segLen <= 0) {
      i = (i + 1) % track.length;
      continue;
    }
    if (remaining < segLen) {
      return { point: lerpPoint(a, b, remaining / segLen), segIndex: i, segOffsetM: remaining };
    }
    remaining -= segLen;
    i = (i + 1) % track.length;
  }
  return { point: track[i], segIndex: i, segOffsetM: 0 };
}

/**
 * A hard-coded loop (a lap of a park in central London) used by the run
 * tracker's simulate mode.
 *
 * NOTE: these waypoints are ~29 m apart, so they are *route geometry*, not a
 * fix-per-second stream. The simulator interpolates along them at a set running
 * speed (see `advanceAlongTrack`); replaying them one-per-tick would imply ~70 mph
 * and every segment would be thrown out by the tracker's teleport guard.
 */
export const SIMULATED_RUN_TRACK: GeoPoint[] = [
  { lat: 51.50239, lng: -0.15963 },
  { lat: 51.50252, lng: -0.15939 },
  { lat: 51.50268, lng: -0.15912 },
  { lat: 51.50285, lng: -0.15882 },
  { lat: 51.50303, lng: -0.15849 },
  { lat: 51.50321, lng: -0.15815 },
  { lat: 51.50338, lng: -0.15779 },
  { lat: 51.50353, lng: -0.1574 },
  { lat: 51.50366, lng: -0.15699 },
  { lat: 51.50376, lng: -0.15655 },
  { lat: 51.50382, lng: -0.15609 },
  { lat: 51.50384, lng: -0.15562 },
  { lat: 51.50382, lng: -0.15515 },
  { lat: 51.50375, lng: -0.15471 },
  { lat: 51.50364, lng: -0.1543 },
  { lat: 51.50349, lng: -0.15393 },
  { lat: 51.50331, lng: -0.15361 },
  { lat: 51.5031, lng: -0.15335 },
  { lat: 51.50287, lng: -0.15316 },
  { lat: 51.50262, lng: -0.15304 },
  { lat: 51.50236, lng: -0.153 },
  { lat: 51.50211, lng: -0.15305 },
  { lat: 51.50187, lng: -0.15318 },
  { lat: 51.50166, lng: -0.15338 },
  { lat: 51.50149, lng: -0.15365 },
  { lat: 51.50136, lng: -0.15397 },
  { lat: 51.50128, lng: -0.15433 },
  { lat: 51.50126, lng: -0.15471 },
  { lat: 51.50129, lng: -0.15509 },
  { lat: 51.50138, lng: -0.15546 },
  { lat: 51.50152, lng: -0.1558 },
  { lat: 51.5017, lng: -0.15609 },
  { lat: 51.50191, lng: -0.15633 },
  { lat: 51.50213, lng: -0.15653 },
];
