import { Injectable, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, finalize, shareReplay, tap } from 'rxjs/operators';
import { environment } from '../../environments/environment';

export interface AdminStats {
  total_gmv: number;
  total_revenue?: number;
  total_bookings: number;
  confirmed_bookings: number;
  total_agencies?: number;
  verified_agencies?: number;
  total_tours: number;
  active_tours?: number;
  total_users?: number;
  total_agency_owners?: number;
  total_passengers: number;
  total_commission?: number;
}

export type DashboardTab =
  | 'overview'
  | 'agencies'
  | 'inventory'
  | 'tours'
  | 'bookings'
  | 'users';

export type InventorySubTab = 'invoices';

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly apiUrl = `${environment.apiUrl}/admin`;
  private readonly agencyApiUrl = `${environment.apiUrl}/agency`;

  // Client-side TTL cache (Stale-While-Revalidate) + In-flight deduplication
  private readonly DEFAULT_TTL_MS = 3 * 60 * 1000; // 3 minutes for operational data
  private readonly REFERENCE_TTL_MS = 5 * 60 * 1000; // 5 minutes for countries, cities, destinations
  private cacheTimestamps = new Map<string, number>();
  private inFlight = new Map<string, Observable<any>>();

  activeTab = signal<DashboardTab>('overview');
  inventorySubTab = signal<InventorySubTab>('invoices');

  stats = signal<AdminStats | null>(null);
  agencies = signal<any[]>([]);
  tours = signal<any[]>([]);
  countries = signal<any[]>([]);
  cities = signal<any[]>([]);
  destinations = signal<any[]>([]);
  bookings = signal<any[]>([]);
  users = signal<any[]>([]);
  trialStatus = signal<any | null>(null);
  invoices = signal<any[]>([]);
  tenantLockMessage = signal<string | null>(null);

  constructor(private http: HttpClient) {}

  /**
   * Smart cached GET with TTL freshness + in-flight request deduplication.
   * - Fresh cache hit (< ttlMs) & !force -> returns cached data in 0ms with 0 HTTP requests.
   * - Concurrent callers while request is in-flight -> share a single HTTP request via shareReplay(1).
   */
  private cachedGet<T>(
    key: string,
    requestFactory: () => Observable<T>,
    cachedResponseFactory: () => T,
    ttlMs: number = this.DEFAULT_TTL_MS,
    force: boolean = false
  ): Observable<T> {
    const lastFetched = this.cacheTimestamps.get(key);
    if (!force && lastFetched && Date.now() - lastFetched < ttlMs) {
      return of(cachedResponseFactory());
    }

    if (!force && this.inFlight.has(key)) {
      return this.inFlight.get(key)!;
    }

    const obs$ = requestFactory().pipe(
      tap((res: any) => {
        if (res?.success !== false) {
          this.cacheTimestamps.set(key, Date.now());
        }
      }),
      finalize(() => this.inFlight.delete(key)),
      shareReplay(1)
    );

    this.inFlight.set(key, obs$);
    return obs$;
  }

  /**
   * Invalidate specific cache keys after mutations (Create / Update / Delete).
   */
  invalidate(...keys: string[]): void {
    keys.forEach(k => {
      this.cacheTimestamps.delete(k);
      this.inFlight.delete(k);
    });
  }

  /**
   * Completely reset client-side store & cache (called on logout or account switch).
   */
  clearCache(): void {
    this.cacheTimestamps.clear();
    this.inFlight.clear();
    this.stats.set(null);
    this.agencies.set([]);
    this.tours.set([]);
    this.countries.set([]);
    this.cities.set([]);
    this.destinations.set([]);
    this.bookings.set([]);
    this.users.set([]);
    this.trialStatus.set(null);
    this.invoices.set([]);
    this.tenantLockMessage.set(null);
    this.activeTab.set('overview');
  }

  private handleTenantError<T>(fallback: T) {
    return (err: HttpErrorResponse): Observable<T> => {
      if (err.status === 402 || (err.status === 403 && err.error?.code === 'TENANT_LOCKED')) {
        this.tenantLockMessage.set(
          err.error?.message || 'Agency trial has expired. Please contact Super Admin.'
        );
      }
      return of(fallback);
    };
  }

  // =========================================================
  // SUPER ADMIN PLATFORM ENDPOINTS (/api/v1/admin/*)
  // =========================================================

  getOverview(force = false): Observable<any> {
    return this.cachedGet(
      'admin:stats',
      () =>
        this.http.get<any>(`${this.apiUrl}/stats`).pipe(
          tap(res => {
            if (res.stats) this.stats.set(res.stats);
          }),
          catchError(() => of({ success: false, stats: null }))
        ),
      () => ({ success: true, stats: this.stats(), cached: true }),
      this.DEFAULT_TTL_MS,
      force
    );
  }

  getAgencies(force = false): Observable<any> {
    return this.cachedGet(
      'admin:agencies',
      () =>
        this.http.get<any>(`${this.apiUrl}/agencies`).pipe(
          tap(res => {
            if (res.data) this.agencies.set(res.data);
          }),
          catchError(() => of({ success: false, data: [] }))
        ),
      () => ({ success: true, data: this.agencies(), cached: true }),
      this.DEFAULT_TTL_MS,
      force
    );
  }

  createAgency(payload: any): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/agencies`, payload).pipe(
      tap(() => this.invalidate('admin:agencies', 'admin:stats', 'admin:users'))
    );
  }

  updateAgency(id: number, payload: Partial<any>): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/agencies/${id}/update`, payload).pipe(
      tap(() => this.invalidate('admin:agencies', 'admin:stats'))
    );
  }

  extendTrial(id: number, payload: { days?: number; extra_days?: number; is_permanently_free?: boolean }): Observable<any> {
    const daysVal = payload.extra_days ?? payload.days;
    return this.http
      .post<any>(`${this.apiUrl}/agencies/${id}/extend-trial`, {
        days: daysVal,
        extra_days: daysVal,
        is_permanently_free: payload.is_permanently_free,
      })
      .pipe(tap(() => this.invalidate('admin:agencies', 'agency:trial')));
  }

  deleteAgency(id: number): Observable<any> {
    return this.http.delete<any>(`${this.apiUrl}/agencies/${id}`).pipe(
      tap(() =>
        this.invalidate(
          'admin:agencies',
          'admin:stats',
          'admin:tours',
          'admin:bookings',
          'admin:users'
        )
      )
    );
  }

  getTours(force = false): Observable<any> {
    return this.cachedGet(
      'admin:tours',
      () =>
        this.http.get<any>(`${this.apiUrl}/tours`).pipe(
          tap(res => {
            if (res.data) this.tours.set(res.data);
          }),
          catchError(() => of({ success: false, data: [] }))
        ),
      () => ({ success: true, data: this.tours(), cached: true }),
      this.DEFAULT_TTL_MS,
      force
    );
  }

  createTour(payload: any, isSuperAdmin: boolean): Observable<any> {
    const url = isSuperAdmin ? `${this.apiUrl}/tours` : `${this.agencyApiUrl}/tours`;
    return this.http.post<any>(url, payload).pipe(
      tap(() => this.invalidate('admin:tours', 'agency:tours', 'admin:stats', 'agency:stats', 'ref:destinations'))
    );
  }

  updateTourFull(id: number, payload: any, isSuperAdmin: boolean): Observable<any> {
    const url = isSuperAdmin ? `${this.apiUrl}/tours/${id}` : `${this.agencyApiUrl}/tours/${id}`;
    return this.http.put<any>(url, payload).pipe(
      tap(() => this.invalidate('admin:tours', 'agency:tours', 'admin:stats', 'agency:stats'))
    );
  }

  deleteTour(id: number, isSuperAdmin: boolean): Observable<any> {
    const url = isSuperAdmin ? `${this.apiUrl}/tours/${id}` : `${this.agencyApiUrl}/tours/${id}`;
    return this.http.delete<any>(url).pipe(
      tap(() => this.invalidate('admin:tours', 'agency:tours', 'admin:stats', 'agency:stats', 'ref:destinations'))
    );
  }

  uploadTourMedia(file: File): Observable<{ success: boolean; data: { url: string; filename: string } }> {
    const fd = new FormData();
    fd.append('file', file);
    return this.http.post<{ success: boolean; data: { url: string; filename: string } }>(
      `${environment.apiUrl}/tours/upload-media`,
      fd
    );
  }

  // =========================================================
  // COUNTRIES, CITIES & DESTINATIONS (5-MIN REFERENCE CACHE)
  // =========================================================

  getCountries(force = false): Observable<any> {
    return this.cachedGet(
      'ref:countries',
      () =>
        this.http.get<any>(`${environment.apiUrl}/countries`).pipe(
          tap(res => {
            if (res.data) this.countries.set(res.data);
          }),
          catchError(() => of({ success: false, data: [] }))
        ),
      () => ({ success: true, data: this.countries(), cached: true }),
      this.REFERENCE_TTL_MS,
      force
    );
  }

  createCountry(payload: any): Observable<any> {
    return this.http.post<any>(`${environment.apiUrl}/countries`, payload).pipe(
      tap(() => this.invalidate('ref:countries'))
    );
  }

  updateCountry(id: number, payload: any): Observable<any> {
    return this.http.put<any>(`${environment.apiUrl}/countries/${id}`, payload).pipe(
      tap(() => this.invalidate('ref:countries', 'ref:cities', 'ref:destinations'))
    );
  }

  deleteCountry(id: number): Observable<any> {
    return this.http.delete<any>(`${environment.apiUrl}/countries/${id}`).pipe(
      tap(() => this.invalidate('ref:countries', 'ref:cities', 'ref:destinations'))
    );
  }

  getCities(countryId?: number | null, force = false): Observable<any> {
    if (countryId) {
      return this.http.get<any>(`${environment.apiUrl}/cities?country_id=${countryId}`).pipe(
        catchError(() => of({ success: false, data: [] }))
      );
    }

    return this.cachedGet(
      'ref:cities',
      () =>
        this.http.get<any>(`${environment.apiUrl}/cities`).pipe(
          tap(res => {
            if (res.data) this.cities.set(res.data);
          }),
          catchError(() => of({ success: false, data: [] }))
        ),
      () => ({ success: true, data: this.cities(), cached: true }),
      this.REFERENCE_TTL_MS,
      force
    );
  }

  createCity(payload: any): Observable<any> {
    return this.http.post<any>(`${environment.apiUrl}/cities`, payload).pipe(
      tap(() => this.invalidate('ref:cities', 'ref:countries'))
    );
  }

  updateCity(id: number, payload: any): Observable<any> {
    return this.http.put<any>(`${environment.apiUrl}/cities/${id}`, payload).pipe(
      tap(() => this.invalidate('ref:cities', 'ref:countries'))
    );
  }

  deleteCity(id: number): Observable<any> {
    return this.http.delete<any>(`${environment.apiUrl}/cities/${id}`).pipe(
      tap(() => this.invalidate('ref:cities', 'ref:countries'))
    );
  }

  getDestinations(force = false): Observable<any> {
    return this.cachedGet(
      'ref:destinations',
      () =>
        this.http.get<any>(`${environment.apiUrl}/destinations`).pipe(
          tap(res => {
            if (res.data) this.destinations.set(res.data);
          }),
          catchError(() => of({ success: false, data: [] }))
        ),
      () => ({ success: true, data: this.destinations(), cached: true }),
      this.REFERENCE_TTL_MS,
      force
    );
  }

  createDestination(payload: any): Observable<any> {
    return this.http.post<any>(`${environment.apiUrl}/destinations`, payload).pipe(
      tap(() => this.invalidate('ref:destinations', 'ref:countries'))
    );
  }

  updateDestination(id: number, payload: any): Observable<any> {
    return this.http.put<any>(`${environment.apiUrl}/destinations/${id}`, payload).pipe(
      tap(() => this.invalidate('ref:destinations', 'ref:countries'))
    );
  }

  deleteDestination(id: number): Observable<any> {
    return this.http.delete<any>(`${environment.apiUrl}/destinations/${id}`).pipe(
      tap(() => this.invalidate('ref:destinations', 'ref:countries'))
    );
  }

  updateTour(id: number, payload: Partial<any>): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/tours/${id}/update`, payload).pipe(
      tap(() => this.invalidate('admin:tours', 'agency:tours', 'admin:stats'))
    );
  }

  getBookings(status?: string, force = false): Observable<any> {
    const isFiltered = !!status && status !== 'all';
    const url = isFiltered ? `${this.apiUrl}/bookings?status=${status}` : `${this.apiUrl}/bookings`;
    if (isFiltered) {
      return this.http.get<any>(url).pipe(
        tap(res => {
          if (res.data) this.bookings.set(res.data);
        }),
        catchError(() => of({ success: false, data: [] }))
      );
    }

    return this.cachedGet(
      'admin:bookings',
      () =>
        this.http.get<any>(url).pipe(
          tap(res => {
            if (res.data) this.bookings.set(res.data);
          }),
          catchError(() => of({ success: false, data: [] }))
        ),
      () => ({ success: true, data: this.bookings(), cached: true }),
      this.DEFAULT_TTL_MS,
      force
    );
  }

  getUsers(force = false): Observable<any> {
    return this.cachedGet(
      'admin:users',
      () =>
        this.http.get<any>(`${this.apiUrl}/users`).pipe(
          tap(res => {
            if (res.data) this.users.set(res.data);
          }),
          catchError(() => of({ success: false, data: [] }))
        ),
      () => ({ success: true, data: this.users(), cached: true }),
      this.DEFAULT_TTL_MS,
      force
    );
  }

  updateUser(id: number, payload: Partial<any>): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/users/${id}/update`, payload).pipe(
      tap(() => this.invalidate('admin:users'))
    );
  }

  // =========================================================
  // AGENCY TENANT WORKSPACE ENDPOINTS (/api/v1/agency/*)
  // =========================================================

  getAgencyOverview(force = false): Observable<any> {
    return this.cachedGet(
      'agency:stats',
      () =>
        this.http.get<any>(`${this.agencyApiUrl}/stats`).pipe(
          tap(res => {
            this.tenantLockMessage.set(null);
            if (res.stats) this.stats.set(res.stats);
          }),
          catchError(this.handleTenantError({ success: false, stats: null }))
        ),
      () => ({ success: true, stats: this.stats(), cached: true }),
      this.DEFAULT_TTL_MS,
      force
    );
  }

  getAgencyTours(force = false): Observable<any> {
    return this.cachedGet(
      'agency:tours',
      () =>
        this.http.get<any>(`${this.agencyApiUrl}/tours`).pipe(
          tap(res => {
            if (res.data) this.tours.set(res.data);
          }),
          catchError(this.handleTenantError({ success: false, data: [] }))
        ),
      () => ({ success: true, data: this.tours(), cached: true }),
      this.DEFAULT_TTL_MS,
      force
    );
  }

  createAgencyTour(payload: any): Observable<any> {
    return this.http.post<any>(`${this.agencyApiUrl}/tours`, payload).pipe(
      tap(() => this.invalidate('agency:tours', 'admin:tours', 'agency:stats', 'admin:stats'))
    );
  }

  getAgencyBookings(status?: string, force = false): Observable<any> {
    const isFiltered = !!status && status !== 'all';
    const url = isFiltered ? `${this.agencyApiUrl}/bookings?status=${status}` : `${this.agencyApiUrl}/bookings`;
    if (isFiltered) {
      return this.http.get<any>(url).pipe(
        tap(res => {
          if (res.data) this.bookings.set(res.data);
        }),
        catchError(this.handleTenantError({ success: false, data: [] }))
      );
    }

    return this.cachedGet(
      'agency:bookings',
      () =>
        this.http.get<any>(url).pipe(
          tap(res => {
            if (res.data) this.bookings.set(res.data);
          }),
          catchError(this.handleTenantError({ success: false, data: [] }))
        ),
      () => ({ success: true, data: this.bookings(), cached: true }),
      this.DEFAULT_TTL_MS,
      force
    );
  }

  updateAgencyBookingStatus(id: number, payload: { status?: string; payment_status?: string }): Observable<any> {
    return this.http.post<any>(`${this.agencyApiUrl}/bookings/${id}/status`, payload).pipe(
      tap(() => this.invalidate('agency:bookings', 'admin:bookings', 'agency:stats', 'admin:stats'))
    );
  }

  getTrialStatus(force = false): Observable<any> {
    return this.cachedGet(
      'agency:trial',
      () =>
        this.http.get<any>(`${this.agencyApiUrl}/trial-status`).pipe(
          tap(res => {
            if (res.data) this.trialStatus.set(res.data);
          }),
          catchError(() => of({ success: false, data: null }))
        ),
      () => ({ success: true, data: this.trialStatus(), cached: true }),
      this.DEFAULT_TTL_MS,
      force
    );
  }

  // =========================================================
  // INVOICES & BILLING ENDPOINTS
  // =========================================================

  getInvoices(force = false): Observable<any> {
    return this.cachedGet(
      'agency:invoices',
      () =>
        this.http.get<any>(`${this.agencyApiUrl}/invoices`).pipe(
          tap(res => {
            if (res.data) this.invoices.set(res.data);
          }),
          catchError(this.handleTenantError({ success: false, data: [] }))
        ),
      () => ({ success: true, data: this.invoices(), cached: true }),
      this.DEFAULT_TTL_MS,
      force
    );
  }

  createInvoice(payload: any): Observable<any> {
    return this.http.post<any>(`${this.agencyApiUrl}/invoices`, payload).pipe(
      tap(() => this.invalidate('agency:invoices'))
    );
  }

  markInvoicePaid(id: number, paymentMethod: string): Observable<any> {
    return this.http
      .post<any>(`${this.agencyApiUrl}/invoices/${id}/mark-paid`, { payment_method: paymentMethod })
      .pipe(tap(() => this.invalidate('agency:invoices')));
  }

  // =========================================================
  // SYSTEM MAINTENANCE — MIGRATIONS & CACHE (Super Admin ONLY)
  // =========================================================

  getMigrationStatus(): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/migrations/status`);
  }

  runMigrations(): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/migrations/run`, {});
  }

  clearSystemCache(): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/cache/clear`, {});
  }

  getTruncatableTables(): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/tables`);
  }

  truncateTables(tables: string[]): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/tables/truncate`, { tables }).pipe(
      tap(() => this.clearCache())
    );
  }
}
