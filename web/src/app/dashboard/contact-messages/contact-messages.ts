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
      max-width: 720px;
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

    .tkt-label {
      display: block;
      font-size: 12px;
      font-weight: 600;
      color: #374151;
      margin-bottom: 5px;
    }

    .tkt-input {
      border-color: #e2e8f0;
      border-radius: 7px;
      font-size: 13px;
    }

    .tkt-input:focus {
      border-color: #fe9f43;
      box-shadow: 0 0 0 3px rgba(254, 159, 67, 0.15);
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
          <h4 class="fw-bold">
            Contact Messages
            <span *ngIf="newCount() > 0" class="badge bg-danger fs-11 ms-2 align-middle">{{ newCount() }} New</span>
          </h4>
          <h6>View and respond to customer enquiries submitted via Contact Us</h6>
        </div>
      </div>
      <ul class="table-top-head">
        <li>
          <a href="javascript:void(0);" (click)="loadMessages()" title="Refresh">
            <i class="ti ti-refresh"></i>
          </a>
        </li>
      </ul>
    </div>

    <!-- ── Standard DreamsPOS Contact Messages Table Card ── -->
    <div class="card">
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

        <div class="d-flex table-dropdown my-xl-auto right-content align-items-center flex-wrap row-gap-3">
          <div class="dropdown">
            <a href="javascript:void(0);" class="dropdown-toggle btn btn-white btn-md d-inline-flex align-items-center" data-bs-toggle="dropdown">
              {{ statusFilter() === 'all' ? 'Status' : (statusFilter() | titlecase) }}
            </a>
            <ul class="dropdown-menu dropdown-menu-end p-2">
              <li><a href="javascript:void(0);" class="dropdown-item rounded-1" (click)="onStatusFilterChange('all')">All Status</a></li>
              <li><a href="javascript:void(0);" class="dropdown-item rounded-1" (click)="onStatusFilterChange('new')">New</a></li>
              <li><a href="javascript:void(0);" class="dropdown-item rounded-1" (click)="onStatusFilterChange('read')">Read</a></li>
              <li><a href="javascript:void(0);" class="dropdown-item rounded-1" (click)="onStatusFilterChange('replied')">Replied</a></li>
              <li><a href="javascript:void(0);" class="dropdown-item rounded-1" (click)="onStatusFilterChange('archived')">Archived</a></li>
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
                <td colspan="7" class="text-center py-5 text-muted">
                  <i class="ti ti-mail-off fs-32 d-block mb-2"></i>
                  No contact messages found.
                </td>
              </tr>
              <tr *ngFor="let msg of pagedMessages(); let i = index" [class.table-light]="msg.status === 'new'">
                <td class="text-muted fw-medium">{{ rowStartIndex() + i + 1 }}</td>
                <td>
                  <span class="fw-semibold text-gray-9 d-block">
                    {{ msg.title ? msg.title + ' ' : '' }}{{ msg.first_name }} {{ msg.last_name }}
                  </span>
                  <span class="fs-12 text-muted d-block">{{ msg.email }}</span>
                  <span class="fs-11 text-muted" *ngIf="msg.phone">{{ msg.phone }}</span>
                </td>
                <td class="text-dark fs-13">{{ msg.country || '—' }}</td>
                <td style="max-width: 300px;">
                  <span class="fw-semibold text-dark fs-13 d-block">{{ msg.subject || 'General Enquiry' }}</span>
                  <span class="text-muted fs-12 text-wrap">
                    {{ msg.message.length > 100 ? (msg.message.slice(0, 100) + '...') : msg.message }}
                  </span>
                </td>
                <td>
                  <span class="badge fw-medium fs-10"
                        [ngClass]="{
                          'bg-danger': msg.status === 'new',
                          'bg-info': msg.status === 'read',
                          'bg-success': msg.status === 'replied',
                          'bg-secondary': msg.status === 'archived'
                        }">
                    <i class="ti ti-point-filled me-1"></i>{{ msg.status | titlecase }}
                  </span>
                </td>
                <td class="text-muted fs-12">{{ msg.created_at | date:'dd MMM yyyy, h:mm a' }}</td>
                <td class="action-table-data">
                  <div class="edit-delete-action justify-content-end">
                    <a class="me-2 p-2" href="javascript:void(0);" (click)="openDetail(msg)" title="View / Manage">
                      <i class="ti ti-eye fs-16"></i>
                    </a>
                    <a class="me-2 p-2 text-success"
                       [href]="'mailto:' + msg.email + '?subject=Re: ' + (msg.subject || 'YettoExplore Enquiry')"
                       (click)="markReplied(msg)"
                       title="Reply via Email">
                      <i class="ti ti-mail-forward fs-16"></i>
                    </a>
                    <a class="p-2 text-danger" href="javascript:void(0);" (click)="deleteMessage(msg)" title="Delete Message">
                      <i class="ti ti-trash fs-16"></i>
                    </a>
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

    <!-- ── Tickets-Style Centered Modal: View & Manage Enquiry ── -->
    <div *ngIf="selectedMessage() as sel" class="tkt-backdrop" (click)="closeDetail()">
      <div class="tkt-modal" (click)="$event.stopPropagation()">
        <div class="tkt-modal-head">
          <div class="d-flex align-items-center gap-3">
            <span class="tkt-modal-icon"><i class="ti ti-mail-opened fs-20"></i></span>
            <div>
              <h5 class="fw-bold mb-0 text-dark">{{ sel.subject || 'Customer Enquiry' }}</h5>
              <small class="text-muted">Ref: ENQ-{{ sel.id }} &bull; {{ sel.created_at | date:'medium' }}</small>
            </div>
          </div>
          <button type="button" class="tkt-close-btn" (click)="closeDetail()" title="Close">
            <i class="ti ti-x fs-18"></i>
          </button>
        </div>

        <div class="tkt-modal-body">
          <div class="tkt-sub-panel mb-3">
            <div class="row g-3">
              <div class="col-md-6">
                <div class="fs-11 text-muted text-uppercase fw-semibold">Sender</div>
                <div class="fw-semibold text-dark fs-14">{{ sel.title ? sel.title + ' ' : '' }}{{ sel.first_name }} {{ sel.last_name }}</div>
                <div class="fs-12 text-muted">{{ sel.email }}</div>
                <div class="fs-12 text-muted" *ngIf="sel.phone">{{ sel.phone }}</div>
              </div>
              <div class="col-md-6">
                <div class="fs-11 text-muted text-uppercase fw-semibold">Details</div>
                <div class="fs-13 text-dark">Country: <strong>{{ sel.country || '—' }}</strong></div>
                <div class="fs-13 text-dark">Newsletter Opt-in: <strong>{{ sel.newsletter_opt_in ? 'Yes' : 'No' }}</strong></div>
              </div>
            </div>
          </div>

          <div class="tkt-sub-panel mb-3">
            <label class="tkt-label">Customer Message</label>
            <div class="fs-13 text-dark" style="white-space: pre-wrap;">{{ sel.message }}</div>
          </div>

          <div class="tkt-sub-panel">
            <div class="row g-3">
              <div class="col-md-4">
                <label class="tkt-label">Status</label>
                <select class="form-select tkt-input" [(ngModel)]="editStatus">
                  <option value="new">New</option>
                  <option value="read">Read</option>
                  <option value="replied">Replied</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
              <div class="col-md-8">
                <label class="tkt-label">Internal Admin Notes</label>
                <textarea rows="2" class="form-control tkt-input" placeholder="Add follow-up notes..." [(ngModel)]="editNotes"></textarea>
              </div>
            </div>
          </div>
        </div>

        <div class="tkt-modal-foot d-flex align-items-center justify-content-between flex-wrap gap-2">
          <a class="btn btn-outline-success btn-sm px-3"
             [href]="'mailto:' + sel.email + '?subject=Re: ' + (sel.subject || 'YettoExplore Enquiry')"
             (click)="editStatus = 'replied'">
            <i class="ti ti-mail-forward me-1"></i>Reply by Email
          </a>
          <div class="d-flex gap-2">
            <button type="button" class="btn btn-secondary btn-sm px-3" (click)="closeDetail()">Close</button>
            <button type="button" class="btn btn-primary btn-sm px-4 fw-semibold" [disabled]="saving()" (click)="saveDetail()">
              <span *ngIf="saving()" class="spinner-border spinner-border-sm me-1"></span>
              <i *ngIf="!saving()" class="ti ti-device-floppy me-1"></i>{{ saving() ? 'Saving...' : 'Save Changes' }}
            </button>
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
            this.swal.success('Contact message updated.');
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
          this.swal.success('Contact message deleted.');
        }
      },
      error: err => {
        this.swal.error(err?.error?.message || 'Failed to delete contact message.');
      },
    });
  }
}
