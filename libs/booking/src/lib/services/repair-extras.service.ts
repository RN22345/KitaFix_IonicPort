import { Injectable, computed, signal } from '@angular/core';

const STORAGE_KEY = 'kf-repair-extras';

function readFavorites(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as { favorites?: unknown };
    return Array.isArray(parsed.favorites) ? parsed.favorites.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * REMOVE-CANDIDATE 4 (docs/Removal_Candidates.md): favourites are kept only in
 * this browser (localStorage). No table, no sync, gone on another device.
 */
@Injectable({ providedIn: 'root' })
export class RepairExtrasService {
  readonly favorites = signal<string[]>(readFavorites());

  isFavorite(id: string): boolean {
    return this.favorites().includes(id);
  }

  toggleFavorite(id: string): void {
    this.favorites.update((list) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id]));
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ favorites: this.favorites() }));
    } catch {
      // Storage blocked: the choice just is not remembered.
    }
  }
}
