import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-table-pagination',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="dt-footer d-flex align-items-center justify-content-between flex-wrap gap-2 px-3 py-2 border-top" *ngIf="totalItems > 0">
      <div class="d-flex align-items-center flex-wrap gap-3">
        <div class="dataTables_length p-0 float-none">
          <label class="mb-0 d-flex align-items-center">
            Row Per Page
            <select
              class="form-select form-select-sm dt-page-select"
              [ngModel]="pageSize"
              (ngModelChange)="onPageSizeChange($event)">
              <option *ngFor="let opt of pageSizeOptions" [ngValue]="opt">{{ opt }}</option>
              <option [ngValue]="-1">All</option>
            </select>
            Entries
          </label>
        </div>
        <div class="dt-range-info fs-13 text-muted">
          Showing <span class="fw-medium text-dark">{{ startItem }}</span> -
          <span class="fw-medium text-dark">{{ endItem }}</span> of
          <span class="fw-medium text-dark">{{ totalItems }}</span> entries
        </div>
      </div>

      <div class="dataTables_paginate paging_simple_numbers p-0 float-none">
        <ul class="pagination mb-0 align-items-center">
          <li class="paginate_button page-item previous" [class.disabled]="safePage <= 1">
            <a href="javascript:void(0);" class="page-link" (click)="goToPage(safePage - 1)" aria-label="Previous">
              <i class="fa fa-angle-left"></i>
            </a>
          </li>

          <ng-container *ngFor="let p of visiblePages">
            <li class="paginate_button page-item disabled" *ngIf="p === '...'">
              <span class="page-link dt-ellipsis">...</span>
            </li>
            <li class="paginate_button page-item" *ngIf="p !== '...'" [class.active]="p === safePage">
              <a href="javascript:void(0);" class="page-link" (click)="goToPage(+p)">{{ p }}</a>
            </li>
          </ng-container>

          <li class="paginate_button page-item next" [class.disabled]="safePage >= totalPages">
            <a href="javascript:void(0);" class="page-link" (click)="goToPage(safePage + 1)" aria-label="Next">
              <i class="fa fa-angle-right"></i>
            </a>
          </li>
        </ul>
      </div>
    </div>
  `,
  styles: [`
    .dt-footer {
      background: #ffffff;
      border-bottom-left-radius: 8px;
      border-bottom-right-radius: 8px;
    }
    .dt-page-select {
      width: auto;
      min-width: 64px;
      border: 1px solid #E6EAED;
      border-radius: 8px;
      margin: 0 8px;
      padding: 4px 26px 4px 10px;
      font-size: 12px;
      color: #212B36;
      cursor: pointer;
    }
    .dt-page-select:focus {
      border-color: #FE9F43;
      box-shadow: none;
    }
    .dataTables_paginate .pagination li {
      margin: 0 4px;
    }
    .dataTables_paginate .pagination li a.page-link {
      background: rgba(145, 158, 171, 0.2);
      border: none;
      border-radius: 85px !important;
      width: 28px;
      height: 28px;
      padding: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      color: #5B6670;
      font-size: 12px;
      font-weight: 500;
      transition: all 0.2s ease;
    }
    .dataTables_paginate .pagination li a.page-link:hover {
      background: #FE9F43;
      color: #ffffff;
    }
    .dataTables_paginate .pagination li.active a.page-link {
      background: #FE9F43;
      border-color: #FE9F43;
      color: #ffffff;
    }
    .dataTables_paginate .pagination li.previous a.page-link,
    .dataTables_paginate .pagination li.next a.page-link {
      background: transparent;
      color: #5B6670;
    }
    .dataTables_paginate .pagination li.previous a.page-link:hover,
    .dataTables_paginate .pagination li.next a.page-link:hover {
      background: #FE9F43;
      color: #ffffff;
    }
    .dataTables_paginate .pagination li.disabled a.page-link {
      opacity: 0.45;
      pointer-events: none;
      background: transparent;
    }
    .dt-ellipsis {
      background: transparent !important;
      border: none !important;
      color: #646B72 !important;
      width: 22px;
      height: 28px;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0;
    }
  `],
})
export class TablePaginationComponent {
  @Input() totalItems = 0;
  @Input() pageSize = 10;
  @Input() currentPage = 1;
  @Input() pageSizeOptions: number[] = [5, 10, 25, 50, 100];

  @Output() pageChange = new EventEmitter<number>();
  @Output() pageSizeChange = new EventEmitter<number>();

  get totalPages(): number {
    if (this.pageSize <= 0) return 1;
    return Math.max(1, Math.ceil(this.totalItems / this.pageSize));
  }

  get safePage(): number {
    return Math.min(Math.max(1, this.currentPage), this.totalPages);
  }

  get startItem(): number {
    if (this.totalItems === 0) return 0;
    if (this.pageSize <= 0) return 1;
    return (this.safePage - 1) * this.pageSize + 1;
  }

  get endItem(): number {
    if (this.pageSize <= 0) return this.totalItems;
    return Math.min(this.safePage * this.pageSize, this.totalItems);
  }

  get visiblePages(): (number | string)[] {
    const total = this.totalPages;
    const current = this.safePage;
    if (total <= 7) {
      return Array.from({ length: total }, (_, i) => i + 1);
    }
    const pages: (number | string)[] = [1];
    if (current > 3) pages.push('...');
    const start = Math.max(2, current - 1);
    const end = Math.min(total - 1, current + 1);
    for (let i = start; i <= end; i++) {
      pages.push(i);
    }
    if (current < total - 2) pages.push('...');
    pages.push(total);
    return pages;
  }

  goToPage(page: number): void {
    const target = Math.min(Math.max(1, page), this.totalPages);
    if (target !== this.safePage) {
      this.pageChange.emit(target);
    }
  }

  onPageSizeChange(newSize: number): void {
    const parsed = Number(newSize);
    const size = parsed === -1 ? -1 : (parsed > 0 ? parsed : 10);
    this.pageSizeChange.emit(size);
    this.pageChange.emit(1);
  }
}
