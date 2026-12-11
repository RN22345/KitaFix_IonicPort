/** Map position of a shop branch (decimal degrees). */
export interface BranchPoint {
  lat: number;
  lng: number;
}

const EARTH_RADIUS_KM = 6371;
const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/** Straight-line distance in km between two map points (haversine). */
export function distanceKm(a: BranchPoint, b: BranchPoint): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

/**
 * The branch closest to `here`, or null when no branch has coordinates.
 * Runs on the phone: the customer's position is never sent anywhere.
 */
export function nearestBranch(
  branches: readonly string[],
  points: Readonly<Record<string, BranchPoint>>,
  here: BranchPoint,
): { name: string; km: number } | null {
  let best: { name: string; km: number } | null = null;
  for (const name of branches) {
    const point = points[name];
    if (!point) continue;
    const km = distanceKm(here, point);
    if (!best || km < best.km) best = { name, km };
  }
  return best;
}
