import { Injectable, computed, effect, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map, tap } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';

const STORAGE_KEY = 'yte_wishlist_ids';

@Injectable({
  providedIn: 'root',
})
export class WishlistService {
  private readonly apiUrl = environment.apiUrl;

  wishlistIds = signal<number[]>(this.readLocalIds());
  wishlistCount = computed(() => this.wishlistIds().length);
  loadingTours = signal<boolean>(false);

  private syncedForUserId: number | null = null;

  constructor(private http: HttpClient, private auth: AuthService) {
    // Automatically sync guest localStorage favourites into DB when user logs in,
    // and revert to local guest state on logout.
    effect(() => {
      const user = this.auth.currentUser();
      const isAuthed = this.auth.isAuthenticated();

      if (isAuthed && user?.id) {
        if (this.syncedForUserId !== user.id) {
          this.syncedForUserId = user.id;
          this.syncGuestAndFetchServer();
        }
      } else {
        if (this.syncedForUserId !== null) {
          this.syncedForUserId = null;
          this.wishlistIds.set(this.readLocalIds());
        }
      }
    });
  }

  isWishlisted(tourId: number | null | undefined): boolean {
    if (!tourId) return false;
    return this.wishlistIds().includes(Number(tourId));
  }

  toggle(tourId: number): boolean {
    const id = Number(tourId);
    if (!id) return false;

    const currentlySaved = this.wishlistIds().includes(id);
    const nextIds = currentlySaved
      ? this.wishlistIds().filter(x => x !== id)
      : [id, ...this.wishlistIds()];

    // Optimistic instant UI update
    this.wishlistIds.set(nextIds);

    if (this.auth.isAuthenticated()) {
      this.http
        .post<{ success: boolean; wishlisted: boolean; ids: number[] }>(
          `${this.apiUrl}/wishlist/toggle`,
          { tour_id: id }
        )
        .subscribe({
          next: res => {
            if (res?.success && Array.isArray(res.ids)) {
              this.wishlistIds.set(res.ids.map(Number));
            }
          },
          error: () => {
            // Rollback on failure
            this.wishlistIds.set(
              currentlySaved
                ? [id, ...this.wishlistIds().filter(x => x !== id)]
                : this.wishlistIds().filter(x => x !== id)
            );
          },
        });
    } else {
      this.writeLocalIds(nextIds);
    }

    return !currentlySaved;
  }

  clearAll(): void {
    if (this.auth.isAuthenticated()) {
      const current = [...this.wishlistIds()];
      current.forEach(id => this.toggle(id));
    } else {
      this.wishlistIds.set([]);
      this.writeLocalIds([]);
    }
  }

  /**
   * Fetches full tour objects for the Saved / Favourite Tours page
   * (works seamlessly for both logged-in users via DB and guests via localStorage IDs).
   */
  loadFavouriteTours(): Observable<any[]> {
    this.loadingTours.set(true);

    if (this.auth.isAuthenticated()) {
      return this.http
        .get<{ success: boolean; ids: number[]; data: any[] }>(`${this.apiUrl}/wishlist`)
        .pipe(
          tap(res => {
            if (res?.success && Array.isArray(res.ids)) {
              this.wishlistIds.set(res.ids.map(Number));
            }
            this.loadingTours.set(false);
          }),
          map(res => (Array.isArray(res?.data) ? res.data : [])),
          catchError(() => {
            this.loadingTours.set(false);
            return of([]);
          })
        );
    }

    const ids = this.wishlistIds();
    if (ids.length === 0) {
      this.loadingTours.set(false);
      return of([]);
    }

    return this.http
      .get<{ success: boolean; ids: number[]; data: any[] }>(
        `${this.apiUrl}/wishlist/tours`,
        { params: { ids: ids.join(',') } }
      )
      .pipe(
        tap(() => this.loadingTours.set(false)),
        map(res => (Array.isArray(res?.data) ? res.data : [])),
        catchError(() => {
          this.loadingTours.set(false);
          return of([]);
        })
      );
  }

  private syncGuestAndFetchServer(): void {
    const localIds = this.readLocalIds();
    if (localIds.length > 0) {
      this.http
        .post<{ success: boolean; ids: number[] }>(`${this.apiUrl}/wishlist/sync`, {
          tour_ids: localIds,
        })
        .subscribe({
          next: res => {
            if (res?.success && Array.isArray(res.ids)) {
              this.wishlistIds.set(res.ids.map(Number));
              this.writeLocalIds([]); // Cleared once merged into DB
            }
          },
          error: () => {},
        });
    } else {
      this.http
        .get<{ success: boolean; ids: number[] }>(`${this.apiUrl}/wishlist`)
        .subscribe({
          next: res => {
            if (res?.success && Array.isArray(res.ids)) {
              this.wishlistIds.set(res.ids.map(Number));
            }
          },
          error: () => {},
        });
    }
  }

  private readLocalIds(): number[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return Array.from(
        new Set(parsed.map((n: any) => Number(n)).filter((n: number) => Number.isInteger(n) && n > 0))
      );
    } catch {
      return [];
    }
  }

  private writeLocalIds(ids: number[]): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
    } catch {
      // ignore storage quota errors
    }
  }
}
