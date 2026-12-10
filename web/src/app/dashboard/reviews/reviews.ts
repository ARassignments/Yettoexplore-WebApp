import { Component, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ReviewService, TourReviewItem } from '../../services/review.service';
import { SweetAlertService } from '../../services/sweetalert.service';
import { TablePaginationComponent } from '../shared/table-pagination/table-pagination.component';

@Component({
  selector: 'app-dashboard-reviews',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, TablePaginationComponent],
  template: `
    <div class="page-header">
      <div class="add-item d-flex">
        <div class="page-title">
          <h4>Customer Reviews</h4>
          <h6>Moderate traveler ratings &amp; feedback across tour packages</h6>
        </div>
      </div>
      <div class="page-btn d-flex gap-2">
        <button type="button" class="btn btn-outline-secondary d-flex align-items-center gap-1" (click)="loadReviews()">
          <i class="ti ti-refresh"></i> Refresh
        </button>
      </div>
    </div>

    <div *ngIf="toastMessage()" class="alert alert-success alert-dismissible fade show py-2 px-3 mb-3">
      {{ toastMessage() }}
      <button type="button" class="btn-close" (click)="toastMessage.set('')"></button>
    </div>

    <div class="card table-list-card">
      <div class="card-header d-flex align-items-center justify-content-between flex-wrap row-gap-3">
        <div class="search-set">
          <div class="search-input">
            <span class="btn-searchset"><i class="ti ti-search fs-14 feather-search"></i></span>
            <input type="search"
                   class="form-control form-control-sm"
                   placeholder="Search reviewer, tour or comment..."
                   [ngModel]="searchTerm()"
                   (ngModelChange)="onSearchChange($event)">
          </div>
        </div>

        <div class="d-flex table-dropdown my-xl-auto right-content align-items-center flex-wrap row-gap-2 gap-2">
          <select class="form-select form-select-sm" style="width: auto;" [ngModel]="statusFilter()" (ngModelChange)="onStatusFilterChange($event)">
            <option value="all">All Statuses</option>
            <option value="approved">Approved</option>
            <option value="pending">Pending</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
      </div>

      <div class="card-body p-0">
        <div class="table-responsive">
          <table class="table datatable mb-0">
            <thead class="thead-light">
              <tr>
                <th style="width: 56px;">#</th>
                <th>Reviewer</th>
                <th>Tour Package</th>
                <th>Rating</th>
                <th>Review</th>
                <th>Status</th>
                <th>Date</th>
                <th class="no-sort text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngIf="loading()">
                <td colspan="8" class="text-center py-4 text-muted">Loading reviews...</td>
              </tr>
              <tr *ngIf="!loading() && pagedReviews().length === 0">
                <td colspan="8" class="text-center py-4 text-muted">No customer reviews found.</td>
              </tr>
              <tr *ngFor="let rev of pagedReviews(); let i = index">
                <td class="text-muted fw-medium">{{ rowStartIndex() + i + 1 }}</td>
                <td>
                  <div class="fw-semibold text-dark">{{ rev.reviewer_name }}</div>
                  <small class="text-muted" *ngIf="rev.reviewer_email">{{ rev.reviewer_email }}</small>
                  <div *ngIf="rev.is_verified_booking">
                    <span class="badge bg-soft-success text-success fs-11">Verified Booking</span>
                  </div>
                </td>
                <td>
                  <a *ngIf="rev.tour?.slug" [routerLink]="['/tours', rev.tour?.slug]" target="_blank" class="fw-medium text-primary">
                    {{ rev.tour?.title }}
                  </a>
                  <span *ngIf="!rev.tour?.slug" class="text-muted">Tour #{{ rev.tour_id }}</span>
                </td>
                <td>
                  <span class="badge bg-warning text-dark fw-semibold">&#9733; {{ rev.rating | number:'1.1-1' }}</span>
                  <div class="fs-11 text-muted mt-1">
                    G:{{ rev.guide_rating }} &bull; S:{{ rev.service_rating }} &bull; T:{{ rev.transportation_rating }} &bull; O:{{ rev.organization_rating }}
                  </div>
                </td>
                <td style="max-width: 300px;">
                  <div *ngIf="rev.title" class="fw-semibold text-dark fs-13">{{ rev.title }}</div>
                  <div class="text-muted fs-12 text-wrap">{{ rev.comment.length > 120 ? (rev.comment.slice(0, 120) + '...') : rev.comment }}</div>
                </td>
                <td>
                  <span class="badge"
                        [ngClass]="{
                          'bg-success': rev.status === 'approved',
                          'bg-warning text-dark': rev.status === 'pending',
                          'bg-danger': rev.status === 'rejected'
                        }">
                    {{ rev.status | titlecase }}
                  </span>
                </td>
                <td class="text-muted fs-13">{{ rev.created_at | date:'MMM d, y' }}</td>
                <td class="text-end">
                  <div class="d-inline-flex gap-1">
                    <button *ngIf="rev.status !== 'approved'"
                            type="button"
                            class="btn btn-sm btn-outline-success"
                            title="Approve"
                            (click)="changeStatus(rev, 'approved')">
                      <i class="ti ti-check"></i>
                    </button>
                    <button *ngIf="rev.status !== 'rejected'"
                            type="button"
                            class="btn btn-sm btn-outline-warning"
                            title="Reject"
                            (click)="changeStatus(rev, 'rejected')">
                      <i class="ti ti-ban"></i>
                    </button>
                    <button type="button"
                            class="btn btn-sm btn-outline-danger"
                            title="Delete"
                            (click)="deleteReview(rev)">
                      <i class="ti ti-trash"></i>
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <app-table-pagination
          [totalItems]="filteredReviews().length"
          [pageSize]="pageSize()"
          [currentPage]="currentPage()"
          (pageChange)="currentPage.set($event)"
          (pageSizeChange)="onPageSizeChange($event)">
        </app-table-pagination>
      </div>
    </div>
  `,
})
export class DashboardReviewsComponent implements OnInit {
  reviews = signal<TourReviewItem[]>([]);
  loading = signal<boolean>(true);
  searchTerm = signal<string>('');
  statusFilter = signal<string>('all');
  toastMessage = signal<string>('');

  currentPage = signal<number>(1);
  pageSize = signal<number>(10);

  filteredReviews = computed(() => {
    const q = this.searchTerm().trim().toLowerCase();
    const st = this.statusFilter();
    return this.reviews().filter(r => {
      if (st !== 'all' && r.status !== st) return false;
      if (!q) return true;
      return (
        r.reviewer_name.toLowerCase().includes(q) ||
        (r.reviewer_email || '').toLowerCase().includes(q) ||
        (r.title || '').toLowerCase().includes(q) ||
        r.comment.toLowerCase().includes(q) ||
        (r.tour?.title || '').toLowerCase().includes(q)
      );
    });
  });

  rowStartIndex = computed(() => {
    if (this.pageSize() <= 0) return 0;
    return (this.currentPage() - 1) * this.pageSize();
  });

  pagedReviews = computed(() => {
    const list = this.filteredReviews();
    const size = this.pageSize();
    if (size <= 0) return list;
    const start = (this.currentPage() - 1) * size;
    return list.slice(start, start + size);
  });

  constructor(private reviewService: ReviewService, private swal: SweetAlertService) {}

  ngOnInit(): void {
    this.loadReviews();
  }

  loadReviews(): void {
    this.loading.set(true);
    this.reviewService.getDashboardReviews().subscribe({
      next: res => {
        this.reviews.set(res?.data || []);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
      },
    });
  }

  onSearchChange(val: string): void {
    this.searchTerm.set(val);
    this.currentPage.set(1);
  }

  onStatusFilterChange(val: string): void {
    this.statusFilter.set(val);
    this.currentPage.set(1);
  }

  onPageSizeChange(size: number): void {
    this.pageSize.set(size);
    this.currentPage.set(1);
  }

  changeStatus(rev: TourReviewItem, status: 'approved' | 'pending' | 'rejected'): void {
    this.reviewService.updateReviewStatus(rev.id, status).subscribe({
      next: res => {
        if (res?.success) {
          this.reviews.update(list => list.map(r => (r.id === rev.id ? { ...r, status } : r)));
          this.showToast(`Review marked as ${status}.`);
        }
      },
    });
  }

  async deleteReview(rev: TourReviewItem): Promise<void> {
    const ok = await this.swal.confirmDelete(`Delete review by ${rev.reviewer_name}?`, 'Delete Review?');
    if (!ok) return;
    this.reviewService.deleteReview(rev.id).subscribe({
      next: res => {
        if (res?.success) {
          this.reviews.update(list => list.filter(r => r.id !== rev.id));
          this.showToast('Review deleted successfully.');
        }
      },
      error: err => {
        this.swal.error(err?.error?.message || 'Failed to delete review.');
      },
    });
  }

  private showToast(msg: string): void {
    this.swal.success(msg);
  }
}
