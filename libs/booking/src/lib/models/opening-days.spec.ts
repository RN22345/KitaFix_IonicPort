import { describe, expect, it } from 'vitest';
import { isOpenDay, isSunday, nextOpenDate } from './repair.model';
import { distanceKm, nearestBranch } from './branch.model';

describe('Sunday rule', () => {
  it('knows Sundays', () => {
    expect(isSunday('2026-12-13')).toBe(true); // Sunday
    expect(isSunday('2026-12-14')).toBe(false); // Monday
    expect(isSunday('2026-12-12T10:00:00')).toBe(false); // Saturday, with a time part
    expect(isOpenDay('2026-12-13')).toBe(false);
  });

  it('moves a Sunday start to Monday and keeps other days', () => {
    expect(nextOpenDate(new Date(2026, 11, 13))).toBe('2026-12-14');
    expect(nextOpenDate(new Date(2026, 11, 12))).toBe('2026-12-12');
  });
});

describe('nearestBranch', () => {
  const points = {
    Downtown: { lat: 14.5995, lng: 120.9842 },
    North: { lat: 14.6566, lng: 121.0293 },
  };

  it('picks the closer branch', () => {
    expect(nearestBranch(['Downtown', 'North'], points, { lat: 14.65, lng: 121.03 })?.name).toBe('North');
    expect(nearestBranch(['Downtown', 'North'], points, { lat: 14.59, lng: 120.98 })?.name).toBe('Downtown');
  });

  it('skips branches without coordinates and returns null when none have them', () => {
    expect(nearestBranch(['Unknown', 'North'], points, { lat: 0, lng: 0 })?.name).toBe('North');
    expect(nearestBranch(['Unknown'], points, { lat: 0, lng: 0 })).toBeNull();
  });

  it('measures km', () => {
    // Downtown to North is about 8 km.
    expect(distanceKm(points.Downtown, points.North)).toBeGreaterThan(7);
    expect(distanceKm(points.Downtown, points.North)).toBeLessThan(9);
  });
});
