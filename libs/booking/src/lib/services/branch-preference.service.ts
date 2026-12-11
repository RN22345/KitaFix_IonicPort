import { Injectable, inject, signal } from '@angular/core';
import { BOOKING_CONFIG } from '../data-access/config';
import { nearestBranch } from '../models/branch.model';

const STORAGE_KEY = 'kf-preferred-branch';
/** Free-text location from before 2026-12-11 (showed raw coordinates). */
const OLD_LOCATION_KEY = 'kf-customer-location';

/**
 * The customer's usual branch: picked in the top bar, or found as the nearest
 * one from the phone's position. The booking form starts with it.
 * Kept on this device only; the position itself is never stored or sent.
 */
@Injectable({ providedIn: 'root' })
export class BranchPreferenceService {
  private readonly config = inject(BOOKING_CONFIG);

  readonly branches = this.config.locations;
  /** True when "Find my nearest branch" can work (branches have coordinates). */
  readonly canFindNearest = Object.keys(this.config.branchPoints ?? {}).length > 0;
  readonly branch = signal(this.read());

  set(name: string): void {
    if (!this.branches.includes(name)) return;
    this.branch.set(name);
    try {
      localStorage.setItem(STORAGE_KEY, name);
    } catch {
      // Not remembered on this device.
    }
  }

  /** Asks the phone for its position and picks the closest branch. Resolves with its distance in km. */
  findNearest(): Promise<{ name: string; km: number }> {
    return new Promise((resolve, reject) => {
      if (!('geolocation' in navigator)) {
        reject(new Error('Location is not available on this device. Pick a branch from the list.'));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const found = nearestBranch(this.branches, this.config.branchPoints ?? {}, {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          });
          if (!found) {
            reject(new Error('Branch locations are not set up yet. Pick a branch from the list.'));
            return;
          }
          this.set(found.name);
          resolve(found);
        },
        () => reject(new Error('Could not get your location. Pick a branch from the list.')),
        { timeout: 8000, maximumAge: 5 * 60 * 1000 },
      );
    });
  }

  private read(): string {
    try {
      localStorage.removeItem(OLD_LOCATION_KEY);
      const saved = localStorage.getItem(STORAGE_KEY) ?? '';
      return this.branches.includes(saved) ? saved : '';
    } catch {
      return '';
    }
  }
}
