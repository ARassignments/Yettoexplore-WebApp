import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, finalize, shareReplay, tap } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { Tour, Destination, TourFilterParams } from '../core/models/tour.model';
import { ApiResponse } from '../core/models/api-response.model';
import { MOCK_TOURS, MOCK_DESTINATIONS } from '../core/mock/mock-data';

export interface TourPaginationMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
  from: number;
  to: number;
}

export interface PaginatedToursResponse extends ApiResponse<Tour[]> {
  meta?: TourPaginationMeta;
  price_range?: { min: number; max: number };
}

export interface TourQueryParams extends TourFilterParams {
  page?: number;
  per_page?: number;
  sort_by?: string;
  destination_ids?: string;
  categories?: string;
  difficulties?: string;
  durations?: string;
  guests?: number;
  statuses?: string;
  countries?: string;
  on_sale?: boolean;
  min_rating?: number;
  languages?: string;
}

interface CacheEntry<T> {
  data: T;
  timestamp: number;
}

@Injectable({ providedIn: 'root' })
export class TourService {
  private readonly apiUrl = `${environment.apiUrl}/tours`;
  private readonly destUrl = `${environment.apiUrl}/destinations`;
  private readonly countriesUrl = `${environment.apiUrl}/countries`;
  private readonly citiesUrl = `${environment.apiUrl}/cities`;
  private readonly TTL_MS = 3 * 60 * 1000; // 3 minutes client cache

  private cache = new Map<string, CacheEntry<any>>();
  private inFlight = new Map<string, Observable<any>>();

  constructor(private http: HttpClient) {}

  private cachedRequest<T>(
    key: string,
    factory: () => Observable<T>,
    force = false
  ): Observable<T> {
    const entry = this.cache.get(key);
    if (!force && entry && Date.now() - entry.timestamp < this.TTL_MS) {
      return of(entry.data);
    }

    if (!force && this.inFlight.has(key)) {
      return this.inFlight.get(key)!;
    }

    const req$ = factory().pipe(
      tap((res: any) => {
        if (res && res.success !== false) {
          this.cache.set(key, { data: res, timestamp: Date.now() });
        }
      }),
      finalize(() => this.inFlight.delete(key)),
      shareReplay(1)
    );

    this.inFlight.set(key, req$);
    return req$;
  }

  getTours(filters?: TourQueryParams): Observable<PaginatedToursResponse> {
    let params = new HttpParams();
    let hasParams = false;
    if (filters) {
      Object.entries(filters)
        .sort(([a], [b]) => a.localeCompare(b))
        .forEach(([key, value]) => {
          if (value !== undefined && value !== null && value !== '') {
            params = params.set(key, value.toString());
            hasParams = true;
          }
        });
    }

    const cacheKey = hasParams ? `tours:${params.toString()}` : 'tours:default';

    return this.cachedRequest<PaginatedToursResponse>(cacheKey, () =>
      this.http.get<PaginatedToursResponse>(this.apiUrl, { params }).pipe(
        catchError(() => {
          const perPage = Number(filters?.per_page || 9);
          const page = Number(filters?.page || 1);
          let filtered = [...MOCK_TOURS];
          if (filters?.destination_id) {
            filtered = filtered.filter(t => t.destination_id === Number(filters.destination_id));
          }
          if (filters?.search) {
            const s = filters.search.toLowerCase();
            filtered = filtered.filter(t => t.title.toLowerCase().includes(s) || t.overview.toLowerCase().includes(s));
          }
          const total = filtered.length;
          const start = (page - 1) * perPage;
          const slice = filtered.slice(start, start + perPage);
          return of({
            success: true,
            data: slice,
            meta: {
              current_page: page,
              last_page: Math.max(1, Math.ceil(total / perPage)),
              per_page: perPage,
              total,
              from: total ? start + 1 : 0,
              to: Math.min(start + perPage, total),
            },
            price_range: { min: 0, max: 5000 },
          });
        })
      )
    );
  }

  getFeaturedTours(): Observable<ApiResponse<Tour[]>> {
    return this.cachedRequest<ApiResponse<Tour[]>>('tours:featured', () =>
      this.http.get<ApiResponse<Tour[]>>(`${this.apiUrl}/featured`).pipe(
        catchError(() => of({ success: true, data: MOCK_TOURS.filter(t => t.is_featured) }))
      )
    );
  }

  getTourBySlug(slug: string): Observable<ApiResponse<Tour>> {
    return this.cachedRequest<ApiResponse<Tour>>(`tour:${slug}`, () =>
      this.http.get<ApiResponse<Tour>>(`${this.apiUrl}/${slug}`).pipe(
        catchError(() => {
          const found = MOCK_TOURS.find(t => t.slug === slug);
          if (found) {
            return of({ success: true, data: found });
          }
          return of({ success: false, data: null as any });
        })
      )
    );
  }

  getDestinations(): Observable<ApiResponse<Destination[]>> {
    return this.cachedRequest<ApiResponse<Destination[]>>('destinations:all', () =>
      this.http.get<ApiResponse<Destination[]>>(this.destUrl).pipe(
        catchError(() => of({ success: true, data: MOCK_DESTINATIONS }))
      )
    );
  }

  getCountries(): Observable<ApiResponse<any[]>> {
    return this.cachedRequest<ApiResponse<any[]>>('countries:all', () =>
      this.http.get<ApiResponse<any[]>>(this.countriesUrl).pipe(
        catchError(() => of({ success: true, data: [] }))
      )
    );
  }

  getCities(): Observable<ApiResponse<any[]>> {
    return this.cachedRequest<ApiResponse<any[]>>('cities:all', () =>
      this.http.get<ApiResponse<any[]>>(this.citiesUrl).pipe(
        catchError(() => of({ success: true, data: [] }))
      )
    );
  }

  // Agency Vendor Operations
  createTour(tourData: Partial<Tour>): Observable<ApiResponse<Tour>> {
    return this.http.post<ApiResponse<Tour>>(this.apiUrl, tourData).pipe(
      tap(() => this.cache.clear())
    );
  }

  updateTour(id: number, tourData: Partial<Tour>): Observable<ApiResponse<Tour>> {
    return this.http.put<ApiResponse<Tour>>(`${this.apiUrl}/${id}`, tourData).pipe(
      tap(() => this.cache.clear())
    );
  }

  deleteTour(id: number): Observable<ApiResponse<null>> {
    return this.http.delete<ApiResponse<null>>(`${this.apiUrl}/${id}`).pipe(
      tap(() => this.cache.clear())
    );
  }
}
