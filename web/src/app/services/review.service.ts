import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface TourReviewItem {
  id: number;
  tour_id: number;
  agency_id?: number | null;
  user_id?: number | null;
  reviewer_name: string;
  reviewer_email?: string | null;
  reviewer_avatar?: string | null;
  rating: number;
  guide_rating: number;
  service_rating: number;
  transportation_rating: number;
  organization_rating: number;
  title?: string | null;
  comment: string;
  status: 'approved' | 'pending' | 'rejected';
  is_verified_booking: boolean;
  helpful_count: number;
  created_at: string;
  tour?: { id: number; title: string; slug: string };
}

export interface ReviewCategoryScore {
  label: string;
  score: number;
  pct: number;
}

export interface TourReviewSummary {
  overall_rating: number;
  total_reviews: number;
  categories: {
    guide: ReviewCategoryScore;
    service: ReviewCategoryScore;
    transportation: ReviewCategoryScore;
    organization: ReviewCategoryScore;
  };
}

export interface TourReviewsResponse {
  success: boolean;
  data: TourReviewItem[];
  summary: TourReviewSummary;
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

export interface SubmitReviewPayload {
  reviewer_name: string;
  reviewer_email?: string;
  guide_rating: number;
  service_rating: number;
  transportation_rating: number;
  organization_rating: number;
  title?: string;
  comment: string;
}

@Injectable({
  providedIn: 'root',
})
export class ReviewService {
  private readonly apiUrl = environment.apiUrl;

  constructor(private http: HttpClient) {}

  getTourReviews(
    slugOrId: string | number,
    options?: { page?: number; per_page?: number; sort_by?: string; rating?: number | null }
  ): Observable<TourReviewsResponse> {
    let params = new HttpParams();
    if (options?.page) params = params.set('page', String(options.page));
    if (options?.per_page) params = params.set('per_page', String(options.per_page));
    if (options?.sort_by) params = params.set('sort_by', options.sort_by);
    if (options?.rating) params = params.set('rating', String(options.rating));

    return this.http.get<TourReviewsResponse>(`${this.apiUrl}/tours/${slugOrId}/reviews`, { params });
  }

  submitTourReview(
    slugOrId: string | number,
    payload: SubmitReviewPayload
  ): Observable<{ success: boolean; message: string; data: TourReviewItem; summary: TourReviewSummary }> {
    return this.http.post<{ success: boolean; message: string; data: TourReviewItem; summary: TourReviewSummary }>(
      `${this.apiUrl}/tours/${slugOrId}/reviews`,
      payload
    );
  }

  markHelpful(reviewId: number): Observable<{ success: boolean; data: { id: number; helpful_count: number } }> {
    return this.http.post<{ success: boolean; data: { id: number; helpful_count: number } }>(
      `${this.apiUrl}/reviews/${reviewId}/helpful`,
      {}
    );
  }

  getDashboardReviews(filters?: { status?: string; search?: string; tour_id?: number }): Observable<{ success: boolean; data: TourReviewItem[] }> {
    let params = new HttpParams();
    if (filters?.status && filters.status !== 'all') params = params.set('status', filters.status);
    if (filters?.search) params = params.set('search', filters.search);
    if (filters?.tour_id) params = params.set('tour_id', String(filters.tour_id));

    return this.http.get<{ success: boolean; data: TourReviewItem[] }>(`${this.apiUrl}/reviews`, { params });
  }

  updateReviewStatus(
    reviewId: number,
    status: 'approved' | 'pending' | 'rejected'
  ): Observable<{ success: boolean; message: string; data: TourReviewItem }> {
    return this.http.patch<{ success: boolean; message: string; data: TourReviewItem }>(
      `${this.apiUrl}/reviews/${reviewId}/status`,
      { status }
    );
  }

  deleteReview(reviewId: number): Observable<{ success: boolean; message: string }> {
    return this.http.delete<{ success: boolean; message: string }>(`${this.apiUrl}/reviews/${reviewId}`);
  }
}
