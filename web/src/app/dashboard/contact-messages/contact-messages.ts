import { Component, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ContactService, ContactMessageItem } from '../../services/contact.service';
import { SweetAlertService } from '../../services/sweetalert.service';
import { TablePaginationComponent } from '../shared/table-pagination/table-pagination.component';

@Component({
  selector: 'app-dashboard-contact-messages',
  standalone: true,
  imports: [CommonModule, FormsModule, TablePaginationComponent],
  template: `
    <div class="page-header">
      <div class="add-item d-flex">
        <div class="page-title">
          <h4>Contact Messages</h4>
          <h6>View and respond to customer enquiries submitted via Contact Us</h6>
        </div>
      </div>
      <div class="page-btn d-flex gap-2 align-items-center">
        <span *ngIf="newCount() > 0" class="badge bg-danger px-3 py-2 fs-12">
          {{ newCount() }} New
        </span>
        <button type="button" class="btn btn-outline-secondary d-flex align-items-center gap-1" (click)="loadMessages()">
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
                   placeholder="Search name, email, country or subject..."
                   [ngModel]="searchTerm()"
                   (ngModelChange)="onSearchChange($event)">
          </div>
        </div>

        <div class="d-flex table-dropdown my-xl-auto right-content align-items-center flex-wrap row-gap-2 gap-2">
          <select class="form-select form-select-sm" style="width: auto;" [ngModel]="statusFilter()" (ngModelChange)="onStatusFilterChange($event)">
            <option value="all">All Statuses</option>
            <option value="new">New</option>
            <option value="read">Read</option>
            <option value="replied">Replied</option>
            <option value="archived">Archived</option>
          </select>
        </div>
      </div>

      <div class="card-body p-0">
        <div class="table-responsive">
          <table class="table datatable mb-0">
            <thead class="thead-light">
              <tr>
                <th style="width: 56px;">#</th>
                <th>Sender</th>
                <th>Country</th>
                <th>Subject &amp; Message</th>
                <th>Status</th>
                <th>Received</th>
                <th class="no-sort text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngIf="loading()">
                <td colspan="7" class="text-center py-4 text-muted">Loading contact messages...</td>
              </tr>
              <tr *ngIf="!loading() && pagedMessages().length === 0">
                <td colspan="7" class="text-center py-4 text-muted">No contact messages found.</td>
              </tr>
              <tr *ngFor="let msg of pagedMessages(); let i = index" [class.table-light]="msg.status === 'new'">
                <td class="text-muted fw-medium">{{ rowStartIndex() + i + 1 }}</td>
                <td>
                  <div class="fw-semibold text-dark">
                    {{ msg.title ? msg.title + ' ' : '' }}{{ msg.first_name }} {{ msg.last_name }}
                  </div>
                  <div class="fs-12 text-muted">{{ msg.email }}</div>
                  <div class="fs-11 text-muted" *ngIf="msg.phone">{{ msg.phone }}</div>
                </td>
                <td class="text-dark fs-13">{{ msg.country || '—' }}</td>
                <td style="max-width: 320px;">
                  <div class="fw-semibold text-dark fs-13">{{ msg.subject || 'General Enquiry' }}</div>
                  <div class="text-muted fs-12 text-wrap">
                    {{ msg.message.length > 110 ? (msg.message.slice(0, 110) + '...') : msg.message }}
                  </div>
                </td>
                <td>
                  <span class="badge"
                        [ngClass]="{
                          'bg-danger': msg.status === 'new',
                          'bg-info text-dark': msg.status === 'read',
                          'bg-success': msg.status === 'replied',
                          'bg-secondary': msg.status === 'archived'
                        }">
                    {{ msg.status | titlecase }}
                  </span>
                </td>
                <td class="text-muted fs-13">{{ msg.created_at | date:'MMM d, y, h:mm a' }}</td>
                <td class="text-end">
                  <div class="d-inline-flex gap-1">
                    <button type="button" class="btn btn-sm btn-outline-primary" title="View / Manage" (click)="openDetail(msg)">
                      <i class="ti ti-eye"></i>
                    </button>
                    <a class="btn btn-sm btn-outline-success"
                       title="Reply via Email"
                       [href]="'mailto:' + msg.email + '?subject=Re: ' + (msg.subject || 'YettoExplore Enquiry')"
                       (click)="markReplied(msg)">
                      <i class="ti ti-mail-forward"></i>
                    </a>
                    <button type="button" class="btn btn-sm btn-outline-danger" title="Delete" (click)="deleteMessage(msg)">
                      <i class="ti ti-trash"></i>
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <app-table-pagination
          [totalItems]="filteredMessages().length"
          [pageSize]="pageSize()"
          [currentPage]="currentPage()"
          (pageChange)="currentPage.set($event)"
          (pageSizeChange)="onPageSizeChange($event)">
        </app-table-pagination>
      </div>
    </div>

    <!-- View & Manage Enquiry Modal -->
    <div *ngIf="selectedMessage() as sel" class="modal fade show d-block" style="background: rgba(15,23,42,0.55);" (click)="closeDetail()">
      <div class="modal-dialog modal-dialog-centered modal-lg" (click)="$event.stopPropagation()">
        <div class="modal-content">
          <div class="modal-header">
            <div>
              <h5 class="modal-title mb-0">{{ sel.subject || 'Customer Enquiry' }}</h5>
              <small class="text-muted">Ref: ENQ-{{ sel.id }} &bull; {{ sel.created_at | date:'medium' }}</small>
            </div>
            <button type="button" class="btn-close" (click)="closeDetail()"></button>
          </div>
          <div class="modal-body">
            <div class="row g-3 mb-3">
              <div class="col-md-6">
                <div class="p-3 bg-light rounded">
                  <div class="fs-12 text-muted">Sender</div>
                  <div class="fw-semibold">{{ sel.title ? sel.title + ' ' : '' }}{{ sel.first_name }} {{ sel.last_name }}</div>
                  <div class="fs-13">{{ sel.email }}</div>
                  <div class="fs-13" *ngIf="sel.phone">{{ sel.phone }}</div>
                </div>
              </div>
              <div class="col-md-6">
                <div class="p-3 bg-light rounded">
                  <div class="fs-12 text-muted">Details</div>
                  <div class="fs-13">Country: <strong>{{ sel.country || '—' }}</strong></div>
                  <div class="fs-13">Newsletter Opt-in: <strong>{{ sel.newsletter_opt_in ? 'Yes' : 'No' }}</strong></div>
                </div>
              </div>
            </div>

            <div class="mb-3">
              <label class="form-label fw-semibold">Customer Message</label>
              <div class="p-3 border rounded bg-white" style="white-space: pre-wrap;">{{ sel.message }}</div>
            </div>

            <div class="row g-3">
              <div class="col-md-4">
                <label class="form-label fw-semibold">Status</label>
                <select class="form-select" [(ngModel)]="editStatus">
                  <option value="new">New</option>
                  <option value="read">Read</option>
                  <option value="replied">Replied</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
              <div class="col-md-8">
                <label class="form-label fw-semibold">Internal Admin Notes</label>
                <textarea rows="2" class="form-control" placeholder="Add follow-up notes..." [(ngModel)]="editNotes"></textarea>
              </div>
            </div>
          </div>
          <div class="modal-footer justify-content-between">
            <a class="btn btn-outline-success"
               [href]="'mailto:' + sel.email + '?subject=Re: ' + (sel.subject || 'YettoExplore Enquiry')"
               (click)="editStatus = 'replied'">
              <i class="ti ti-mail-forward me-1"></i> Reply by Email
            </a>
            <div class="d-flex gap-2">
              <button type="button" class="btn btn-secondary" (click)="closeDetail()">Close</button>
              <button type="button" class="btn btn-primary" [disabled]="saving()" (click)="saveDetail()">
                {{ saving() ? 'Saving...' : 'Save Changes' }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class DashboardContactMessagesComponent implements OnInit {
  messages = signal<ContactMessageItem[]>([]);
  loading = signal<boolean>(true);
  searchTerm = signal<string>('');
  statusFilter = signal<string>('all');
  toastMessage = signal<string>('');

  currentPage = signal<number>(1);
  pageSize = signal<number>(10);

  selectedMessage = signal<ContactMessageItem | null>(null);
  editStatus: 'new' | 'read' | 'replied' | 'archived' = 'read';
  editNotes = '';
  saving = signal<boolean>(false);

  newCount = computed(() => this.messages().filter(m => m.status === 'new').length);

  filteredMessages = computed(() => {
    const q = this.searchTerm().trim().toLowerCase();
    const st = this.statusFilter();
    return this.messages().filter(m => {
      if (st !== 'all' && m.status !== st) return false;
      if (!q) return true;
      return (
        `${m.first_name} ${m.last_name}`.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        (m.country || '').toLowerCase().includes(q) ||
        (m.subject || '').toLowerCase().includes(q) ||
        m.message.toLowerCase().includes(q)
      );
    });
  });

  rowStartIndex = computed(() => (this.pageSize() <= 0 ? 0 : (this.currentPage() - 1) * this.pageSize()));

  pagedMessages = computed(() => {
    const list = this.filteredMessages();
    const size = this.pageSize();
    if (size <= 0) return list;
    const start = (this.currentPage() - 1) * size;
    return list.slice(start, start + size);
  });

  constructor(private contactService: ContactService, private swal: SweetAlertService) {}

  ngOnInit(): void {
    this.loadMessages();
  }

  loadMessages(): void {
    this.loading.set(true);
    this.contactService.getMessages().subscribe({
      next: res => {
        this.messages.set(res?.data || []);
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

  openDetail(msg: ContactMessageItem): void {
    this.selectedMessage.set(msg);
    this.editStatus = msg.status === 'new' ? 'read' : msg.status;
    this.editNotes = msg.admin_notes || '';

    if (msg.status === 'new') {
      this.contactService.updateMessage(msg.id, { status: 'read' }).subscribe({
        next: res => {
          if (res?.success) {
            this.messages.update(list => list.map(m => (m.id === msg.id ? { ...m, status: 'read' } : m)));
          }
        },
      });
    }
  }

  closeDetail(): void {
    this.selectedMessage.set(null);
  }

  saveDetail(): void {
    const sel = this.selectedMessage();
    if (!sel || this.saving()) return;
    this.saving.set(true);

    this.contactService
      .updateMessage(sel.id, { status: this.editStatus, admin_notes: this.editNotes })
      .subscribe({
        next: res => {
          this.saving.set(false);
          if (res?.success && res.data) {
            this.messages.update(list => list.map(m => (m.id === sel.id ? res.data : m)));
            this.closeDetail();
            this.showToast('Contact message updated.');
          }
        },
        error: () => {
          this.saving.set(false);
        },
      });
  }

  markReplied(msg: ContactMessageItem): void {
    if (msg.status === 'replied') return;
    this.contactService.updateMessage(msg.id, { status: 'replied' }).subscribe({
      next: res => {
        if (res?.success && res.data) {
          this.messages.update(list => list.map(m => (m.id === msg.id ? res.data : m)));
        }
      },
    });
  }

  async deleteMessage(msg: ContactMessageItem): Promise<void> {
    const ok = await this.swal.confirmDelete(
      `Delete message from ${msg.first_name} ${msg.last_name}?`,
      'Delete Message?'
    );
    if (!ok) return;
    this.contactService.deleteMessage(msg.id).subscribe({
      next: res => {
        if (res?.success) {
          this.messages.update(list => list.filter(m => m.id !== msg.id));
          this.showToast('Contact message deleted.');
        }
      },
      error: err => {
        this.swal.error(err?.error?.message || 'Failed to delete contact message.');
      },
    });
  }

  private showToast(msg: string): void {
    this.swal.success(msg);
  }
}
