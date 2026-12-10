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
  styles: [`
    .search-input input {
      padding-left: 32px;
      min-width: 240px;
    }

    /* ── Tickets-Style Centered Modal ── */
    .tkt-backdrop {
      position: fixed;
      inset: 0;
      z-index: 1080;
      background: rgba(15, 23, 42, 0.52);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      animation: tktFade 0.2s ease-out both;
    }

    .tkt-modal {
      width: 100%;
      max-width: 660px;
      max-height: 88vh;
      background: #f7f8fa;
      border-radius: 14px;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      box-shadow: 0 24px 60px rgba(15, 23, 42, 0.26);
      animation: tktSlideIn 0.24s cubic-bezier(0.22, 1, 0.36, 1) both;
    }

    .tkt-modal-head {
      background: #ffffff;
      padding: 16px 22px;
      border-bottom: 1px solid #e5e7eb;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-shrink: 0;
    }

    .tkt-modal-icon {
      width: 40px;
      height: 40px;
      border-radius: 10px;
      background: rgba(254, 159, 67, 0.14);
      color: #fe9f43;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .tkt-close-btn {
      width: 34px;
      height: 34px;
      border-radius: 8px;
      border: 1px solid #e5e7eb;
      background: #ffffff;
      color: #4b5563;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      flex-shrink: 0;
      transition: all 0.18s ease;
    }

    .tkt-close-btn:hover {
      background: #dc2626;
      border-color: #dc2626;
      color: #ffffff;
    }

    .tkt-modal-body {
      padding: 20px 22px;
      overflow-y: auto;
      flex: 1 1 auto;
    }

    .tkt-sub-panel {
      background: #ffffff;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      padding: 16px 18px;
    }

    .tkt-modal-foot {
      padding: 14px 22px;
      border-top: 1px solid #e5e7eb;
      background: #ffffff;
      flex-shrink: 0;
    }

    @keyframes tktFade {
      from { opacity: 0; }
      to { opacity: 1; }
    }

    @keyframes tktSlideIn {
      from { opacity: 0; transform: translateY(14px) scale(0.985); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
  `],
  template: `
    <!-- ── DreamsPOS Page Header ── -->
    <div class="page-header">
      <div class="add-item d-flex">
        <div class="page-title">
          <h4 class="fw-bold">Customer Reviews</h4>
          <h6>Moderate traveler ratings &amp; feedback across tour packages</h6>
        </div>
      </div>
      <ul class="table-top-head">
        <li>
          <a href="javascript:void(0);" (click)="loadReviews()" title="Refresh">
            <i class="ti ti-refresh"></i>
          </a>
        </li>
      </ul>
    </div>

    <!-- ── Standard DreamsPOS Reviews Table Card ── -->
    <div class="card">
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

        <div class="d-flex table-dropdown my-xl-auto right-content align-items-center flex-wrap row-gap-3">
          <div class="dropdown">
            <a href="javascript:void(0);" class="dropdown-toggle btn btn-white btn-md d-inline-flex align-items-center" data-bs-toggle="dropdown">
              {{ statusFilter() === 'all' ? 'Status' : (statusFilter() | titlecase) }}
            </a>
            <ul class="dropdown-menu dropdown-menu-end p-2">
              <li><a href="javascript:void(0);" class="dropdown-item rounded-1" (click)="onStatusFilterChange('all')">All Status</a></li>
              <li><a href="javascript:void(0);" class="dropdown-item rounded-1" (click)="onStatusFilterChange('approved')">Approved</a></li>
              <li><a href="javascript:void(0);" class="dropdown-item rounded-1" (click)="onStatusFilterChange('pending')">Pending</a></li>
              <li><a href="javascript:void(0);" class="dropdown-item rounded-1" (click)="onStatusFilterChange('rejected')">Rejected</a></li>
            </ul>
          </div>
        </div>
      </div>

      <div class="card-body p-0">
        <div class="table-responsive">
          <table class="table mb-0">
            <thead class="thead-light">
              <tr>
                <th style="width: 52px;">#</th>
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
                <td colspan="8" class="text-center py-5 text-muted">
                  <i class="ti ti-star-off fs-32 d-block mb-2"></i>
                  No customer reviews found.
                </td>
              </tr>
              <tr *ngFor="let rev of pagedReviews(); let i = index">
                <td class="text-muted fw-medium">{{ rowStartIndex() + i + 1 }}</td>
                <td>
                  <span class="fw-semibold text-gray-9 d-block">{{ rev.reviewer_name }}</span>
                  <span class="fs-12 text-muted d-block" *ngIf="rev.reviewer_email">{{ rev.reviewer_email }}</span>
                  <span *ngIf="rev.is_verified_booking" class="badge bg-success-transparent text-success fs-10 mt-1">Verified Booking</span>
                </td>
                <td>
                  <a *ngIf="rev.tour?.slug" [routerLink]="['/tours', rev.tour?.slug]" target="_blank" class="fw-semibold text-primary">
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
                <td style="max-width: 280px;">
                  <span *ngIf="rev.title" class="fw-semibold text-dark fs-13 d-block">{{ rev.title }}</span>
                  <span class="text-muted fs-12 text-wrap">{{ rev.comment.length > 100 ? (rev.comment.slice(0, 100) + '...') : rev.comment }}</span>
                </td>
                <td>
                  <span class="badge fw-medium fs-10"
                        [class.bg-success]="rev.status === 'approved'"
                        [class.bg-warning]="rev.status === 'pending'"
                        [class.bg-danger]="rev.status === 'rejected'">
                    <i class="ti ti-point-filled me-1"></i>{{ rev.status | titlecase }}
                  </span>
                </td>
                <td class="text-muted fs-12">{{ rev.created_at | date:'dd MMM yyyy' }}</td>
                <td class="action-table-data">
                  <div class="edit-delete-action justify-content-end">
                    <a class="me-2 p-2" href="javascript:void(0);" (click)="openReviewModal(rev)" title="View Review">
                      <i class="ti ti-eye fs-16"></i>
                    </a>
                    <a *ngIf="rev.status !== 'approved'" class="me-2 p-2 text-success" href="javascript:void(0);" (click)="changeStatus(rev, 'approved')" title="Approve Review">
                      <i class="ti ti-circle-check fs-16"></i>
                    </a>
                    <a *ngIf="rev.status !== 'rejected'" class="me-2 p-2 text-warning" href="javascript:void(0);" (click)="changeStatus(rev, 'rejected')" title="Reject Review">
                      <i class="ti ti-ban fs-16"></i>
                    </a>
                    <a class="p-2 text-danger" href="javascript:void(0);" (click)="deleteReview(rev)" title="Delete Review">
                      <i class="ti ti-trash fs-16"></i>
                    </a>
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

    <!-- ── Tickets-Style Centered Modal: View Review Details ── -->
    <div class="tkt-backdrop" *ngIf="selectedReview() as rev" (click)="selectedReview.set(null)">
      <div class="tkt-modal" (click)="$event.stopPropagation()">
        <div class="tkt-modal-head">
          <div class="d-flex align-items-center gap-3">
            <span class="tkt-modal-icon"><i class="ti ti-star fs-20"></i></span>
            <div>
              <h5 class="fw-bold mb-0 text-dark">{{ rev.title || 'Customer Review' }}</h5>
              <small class="text-muted">Submitted on {{ rev.created_at | date:'medium' }}</small>
            </div>
          </div>
          <button type="button" class="tkt-close-btn" (click)="selectedReview.set(null)" title="Close">
            <i class="ti ti-x fs-18"></i>
          </button>
        </div>

        <div class="tkt-modal-body">
          <div class="tkt-sub-panel mb-3">
            <div class="row g-3">
              <div class="col-md-6">
                <div class="fs-11 text-muted text-uppercase fw-semibold">Reviewer</div>
                <div class="fw-semibold text-dark fs-14">{{ rev.reviewer_name }}</div>
                <div class="fs-12 text-muted" *ngIf="rev.reviewer_email">{{ rev.reviewer_email }}</div>
              </div>
              <div class="col-md-6">
                <div class="fs-11 text-muted text-uppercase fw-semibold">Tour Package</div>
                <div class="fw-semibold text-primary fs-13">{{ rev.tour?.title || ('Tour #' + rev.tour_id) }}</div>
                <span class="badge mt-1 fs-10"
                      [class.bg-success]="rev.status === 'approved'"
                      [class.bg-warning]="rev.status === 'pending'"
                      [class.bg-danger]="rev.status === 'rejected'">
                  {{ rev.status | titlecase }}
                </span>
              </div>
              <div class="col-12 pt-2 border-top">
                <div class="d-flex align-items-center gap-3 flex-wrap fs-12">
                  <span class="badge bg-warning text-dark fw-bold fs-12">&#9733; {{ rev.rating | number:'1.1-1' }} Overall</span>
                  <span class="text-muted">Guide: <strong class="text-dark">{{ rev.guide_rating }}/5</strong></span>
                  <span class="text-muted">Service: <strong class="text-dark">{{ rev.service_rating }}/5</strong></span>
                  <span class="text-muted">Transport: <strong class="text-dark">{{ rev.transportation_rating }}/5</strong></span>
                  <span class="text-muted">Organization: <strong class="text-dark">{{ rev.organization_rating }}/5</strong></span>
                </div>
              </div>
            </div>
          </div>

          <div class="tkt-sub-panel">
            <div class="fs-12 fw-semibold text-muted mb-2">Review Comment</div>
            <div class="fs-13 text-dark" style="white-space: pre-wrap;">{{ rev.comment }}</div>
          </div>
        </div>

        <div class="tkt-modal-foot d-flex align-items-center justify-content-between flex-wrap gap-2">
          <div class="d-flex gap-2">
            <button *ngIf="rev.status !== 'approved'" type="button" class="btn btn-success btn-sm px-3" (click)="changeStatus(rev, 'approved')">
              <i class="ti ti-check me-1"></i>Approve
            </button>
            <button *ngIf="rev.status !== 'rejected'" type="button" class="btn btn-warning btn-sm px-3" (click)="changeStatus(rev, 'rejected')">
              <i class="ti ti-ban me-1"></i>Reject
            </button>
          </div>
          <button type="button" class="btn btn-secondary btn-sm px-3" (click)="selectedReview.set(null)">Close</button>
        </div>
      </div>
    </div>
  `,
})
export class DashboardReviewsComponent implements OnInit {
  reviews = signal<TourReviewItem[]>([]);
  loading = signal<boolean>(true);
  searchTerm = signal<string>('');
  statusFilter = signal<string>('all');
  selectedReview = signal<TourReviewItem | null>(null);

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

  openReviewModal(rev: TourReviewItem): void {
    this.selectedReview.set(rev);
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
          if (this.selectedReview()?.id === rev.id) {
            this.selectedReview.set({ ...rev, status });
          }
          this.swal.success(`Review marked as ${status}.`);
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
          if (this.selectedReview()?.id === rev.id) {
            this.selectedReview.set(null);
          }
          this.swal.success('Review deleted successfully.');
        }
      },
      error: err => {
        this.swal.error(err?.error?.message || 'Failed to delete review.');
      },
    });
  }
}
