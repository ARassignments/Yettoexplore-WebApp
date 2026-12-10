import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import {
  Booking,
  CreateBookingRequest,
  BookingInitResponse,
} from '../core/models/booking.model';
import { ApiResponse } from '../core/models/api-response.model';

@Injectable({ providedIn: 'root' })
export class BookingService {
  private readonly apiUrl = `${environment.apiUrl}/bookings`;

  bookingDraft = signal<Partial<CreateBookingRequest> | null>(this.getStoredDraft());

  constructor(private http: HttpClient) {}

  setBookingDraft(draft: Partial<CreateBookingRequest>): void {
    this.bookingDraft.set(draft);
    if (typeof window !== 'undefined') {
      localStorage.setItem('yte_booking_draft', JSON.stringify(draft));
    }
  }

  getBookingDraft(): Partial<CreateBookingRequest> | null {
    return this.bookingDraft();
  }

  clearBookingDraft(): void {
    this.bookingDraft.set(null);
    if (typeof window !== 'undefined') {
      localStorage.removeItem('yte_booking_draft');
    }
  }

  private getStoredDraft(): Partial<CreateBookingRequest> | null {
    if (typeof window !== 'undefined') {
      try {
        const d = localStorage.getItem('yte_booking_draft');
        return d ? JSON.parse(d) : null;
      } catch {
        return null;
      }
    }
    return null;
  }

  initiateBooking(payload: CreateBookingRequest): Observable<ApiResponse<BookingInitResponse>> {
    return this.http.post<ApiResponse<BookingInitResponse>>(`${this.apiUrl}/initiate`, payload).pipe(
      tap(() => this.clearBookingDraft())
    );
  }

  getUserBookings(): Observable<ApiResponse<Booking[]>> {
    return this.http.get<ApiResponse<Booking[]>>(`${this.apiUrl}/my-bookings`);
  }

  getBookingDetails(id: number | string): Observable<ApiResponse<Booking>> {
    return this.http.get<ApiResponse<Booking>>(`${this.apiUrl}/${id}`);
  }

  cancelBooking(id: number, reason: string): Observable<ApiResponse<Booking>> {
    return this.http.post<ApiResponse<Booking>>(`${this.apiUrl}/${id}/cancel`, { reason });
  }
}
