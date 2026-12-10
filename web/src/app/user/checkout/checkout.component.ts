import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { BookingService } from '../../services/booking.service';
import { TourService } from '../../services/tour.service';
import { AuthService } from '../../services/auth.service';
import { Tour } from '../../core/models/tour.model';
import { Passenger, CreateBookingRequest } from '../../core/models/booking.model';

@Component({
  selector: 'app-checkout',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './checkout.component.html',
  styleUrl: './checkout.component.css',
})
export class CheckoutComponent implements OnInit {
  tour!: Tour;
  draft: any;
  isLoading = true;
  isSubmitting = false;
  isApplyingCoupon = false;
  bookingSuccess = false;
  confirmedBookingNumber = '';
  paidTotalAmount = 0;

  passengers: Passenger[] = [];
  couponCode = '';
  appliedCouponCode = '';
  discountAmount = 0;
  couponMessage = '';
  couponError = '';
  errorMessage = '';
  paymentMethod: 'credit_card' | 'bank_transfer' | 'easypaisa' | 'jazzcash' | 'cash' = 'credit_card';

  cardDetails = {
    cardNumber: '•••• •••• •••• 4242',
    cardHolder: '',
    expiry: '12/28',
    cvv: '123',
  };

  constructor(
    private bookingService: BookingService,
    private tourService: TourService,
    public auth: AuthService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.draft = this.bookingService.getBookingDraft();
    if (!this.draft || !this.draft.tour_id) {
      const nextWeek = new Date(Date.now() + 7 * 86400 * 1000).toISOString().split('T')[0];
      this.draft = {
        tour_id: 1,
        batch_id: null,
        travel_date: nextWeek,
        adults_count: 1,
        children_count: 0,
        addons: [],
      };
    }

    this.tourService.getTourBySlug(String(this.draft.tour_id)).subscribe({
      next: res => {
        this.tour = res.data;
        if (this.tour) {
          this.draft.tour_id = this.tour.id;
          const maxCap = Number((this.tour as any).group_size_max || this.tour.max_group_size || 20);
          const total = (this.draft.adults_count || 1) + (this.draft.children_count || 0) + (this.draft.infants_count || 0);
          if (total > maxCap) {
            this.errorMessage = `This tour allows a maximum of ${maxCap} travelers. Please adjust your group size.`;
          }
        }
        this.initializePassengers();
        this.isLoading = false;
      },
      error: () => {
        this.errorMessage = 'Unable to load tour package details. Please return to Tours and try again.';
        this.isLoading = false;
      },
    });
  }

  initializePassengers(): void {
    this.passengers = [];
    const user = this.auth.currentUser();

    this.passengers.push({
      full_name: user?.name || '',
      cnic_passport: '',
      phone: user?.phone || '',
      is_lead: true,
      gender: 'Male',
    });

    if (this.cardDetails) {
      this.cardDetails.cardHolder = user?.name || '';
    }

    for (let i = 1; i < (this.draft.adults_count || 1); i++) {
      this.passengers.push({
        full_name: '',
        cnic_passport: '',
        is_lead: false,
        gender: 'Female',
      });
    }

    for (let j = 0; j < (this.draft.children_count || 0); j++) {
      this.passengers.push({
        full_name: '',
        age: 8,
        is_lead: false,
        gender: 'Male',
      });
    }
  }

  get unitPrice(): number {
    if (this.draft?.selected_option?.price_per_pax !== undefined && this.draft?.selected_option?.price_per_pax !== null) {
      return Number(this.draft.selected_option.price_per_pax);
    }
    return Number(this.tour?.discount_price || this.tour?.base_price || 0);
  }

  get childUnitPrice(): number {
    return Number(this.tour?.child_price || Math.round(this.unitPrice * 0.75));
  }

  get subtotal(): number {
    const adults = (this.draft.adults_count || 1) * this.unitPrice;
    const children = (this.draft.children_count || 0) * this.childUnitPrice;
    return adults + children;
  }

  get totalAmount(): number {
    return Math.max(0, this.subtotal);
  }

  onConfirmPayment(): void {
    this.errorMessage = '';
    const lead = this.passengers[0];
    if (!lead?.full_name || !lead?.phone) {
      this.errorMessage = 'Please fill the Lead Traveler full name and contact phone.';
      return;
    }

    const missingPassenger = this.passengers.find(p => !p.full_name?.trim());
    if (missingPassenger) {
      this.errorMessage = 'Please enter the full name for every passenger.';
      return;
    }

    this.isSubmitting = true;

    const bookingRequest: CreateBookingRequest = {
      tour_id: this.tour.id,
      batch_id: this.draft.batch_id || null,
      selected_option_name: this.draft.selected_option_name || this.draft.selected_option?.name || null,
      travel_date: this.draft.travel_date,
      adults_count: this.draft.adults_count,
      children_count: this.draft.children_count || 0,
      payment_method: this.paymentMethod,
      passengers: this.passengers,
      coupon_code: this.appliedCouponCode || undefined,
    };

    this.bookingService.initiateBooking(bookingRequest).subscribe({
      next: res => {
        this.isSubmitting = false;
        const confirmed = res.data?.booking || (res as any).booking;
        this.confirmedBookingNumber = confirmed?.booking_number || '';
        this.paidTotalAmount = Number(confirmed?.total_amount ?? this.totalAmount);
        this.bookingSuccess = true;
      },
      error: err => {
        this.isSubmitting = false;
        this.errorMessage = err?.error?.message || 'Booking could not be completed. Please review your details and try again.';
      },
    });
  }

  goToMyBookings(): void {
    this.router.navigate(['/my-bookings']);
  }
}
