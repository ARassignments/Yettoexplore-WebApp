import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { BookingService } from '../../services/booking.service';
import { AuthService } from '../../services/auth.service';
import { Booking } from '../../core/models/booking.model';

@Component({
  selector: 'app-my-bookings',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './my-bookings.component.html',
  styleUrl: './my-bookings.component.css',
})
export class MyBookingsComponent implements OnInit {
  bookings: Booking[] = [];
  isLoading = true;
  selectedTicketBooking: Booking | null = null;
  feedbackMessage = '';

  constructor(
    private bookingService: BookingService,
    public auth: AuthService
  ) {}

  ngOnInit(): void {
    this.loadBookings();
  }

  loadBookings(): void {
    this.isLoading = true;
    this.bookingService.getUserBookings().subscribe({
      next: res => {
        this.bookings = res.data || [];
        this.isLoading = false;
      },
      error: () => {
        this.bookings = [];
        this.isLoading = false;
      },
    });
  }

  openTicketModal(booking: Booking): void {
    this.selectedTicketBooking = booking;
  }

  closeTicketModal(): void {
    this.selectedTicketBooking = null;
  }

  printTicket(): void {
    window.print();
  }

  cancelBooking(booking: Booking): void {
    if (confirm(`Are you sure you want to cancel booking ${booking.booking_number}?`)) {
      this.bookingService.cancelBooking(booking.id, 'User requested cancellation').subscribe({
        next: res => {
          this.feedbackMessage = res?.message || `Booking ${booking.booking_number} has been cancelled.`;
          this.loadBookings();
        },
        error: err => {
          this.feedbackMessage = err?.error?.message || 'Unable to cancel booking at this time.';
        },
      });
    }
  }
}
