import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { PlatformAdminService } from '../../services/platform-admin.service';
import { SweetAlertService } from '../../services/sweetalert.service';
import { TablePaginationComponent } from '../shared/table-pagination/table-pagination.component';

@Component({
  selector: 'app-dashboard-tickets',
  standalone: true,
  imports: [CommonModule, FormsModule, TablePaginationComponent],
  templateUrl: './tickets.html',
  styleUrl: './tickets.css',
})
export class DashboardTicketsComponent implements OnInit {
  loading = signal<boolean>(true);
  tickets = signal<any[]>([]);
  stats = signal<any>({ total: 0, open: 0, in_progress: 0, resolved: 0, closed: 0, urgent_open: 0 });

  statusFilter = signal<string>('all');
  priorityFilter = signal<string>('all');
  searchQuery = signal<string>('');
  currentPage = signal<number>(1);
  pageSize = signal<number>(10);

  // Active Ticket Modal
  selectedTicket = signal<any | null>(null);
  loadingDetail = signal<boolean>(false);
  replyMessage = '';
  replyStatus = '';
  sendingReply = signal<boolean>(false);

  // Create Ticket Modal
  createModalOpen = signal<boolean>(false);
  creating = signal<boolean>(false);
  newTicket = {
    subject: '',
    category: 'general',
    priority: 'medium',
    message: '',
  };

  constructor(
    private platformApi: PlatformAdminService,
    private swal: SweetAlertService
  ) {}

  ngOnInit(): void {
    this.loadTickets();
  }

  get paginatedTickets(): any[] {
    const list = this.tickets();
    const size = this.pageSize();
    if (size <= 0) return list;
    const maxPage = Math.max(1, Math.ceil(list.length / size));
    const page = Math.min(this.currentPage(), maxPage);
    const start = (page - 1) * size;
    return list.slice(start, start + size);
  }

  loadTickets(): void {
    this.loading.set(true);
    this.platformApi
      .getAdminTickets({
        status: this.statusFilter(),
        priority: this.priorityFilter(),
        search: this.searchQuery(),
      })
      .subscribe({
        next: res => {
          this.tickets.set(res?.data || []);
          if (res?.stats) this.stats.set(res.stats);
          this.currentPage.set(1);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.swal.error('Failed to load support tickets.');
        },
      });
  }

  setStatusFilter(val: string): void {
    this.statusFilter.set(val);
    this.loadTickets();
  }

  setPriorityFilter(val: string): void {
    this.priorityFilter.set(val);
    this.loadTickets();
  }

  openTicket(ticket: any): void {
    this.loadingDetail.set(true);
    this.replyMessage = '';
    this.replyStatus = ticket.status;
    this.platformApi.getAdminTicket(ticket.id).subscribe({
      next: res => {
        this.selectedTicket.set(res?.data || ticket);
        this.replyStatus = res?.data?.status || ticket.status;
        this.loadingDetail.set(false);
      },
      error: () => {
        this.loadingDetail.set(false);
        this.swal.error('Could not load ticket conversation.');
      },
    });
  }

  closeTicketDetail(): void {
    this.selectedTicket.set(null);
    this.replyMessage = '';
  }

  sendReply(): void {
    const ticket = this.selectedTicket();
    if (!ticket || !this.replyMessage.trim() || this.sendingReply()) return;

    this.sendingReply.set(true);
    this.platformApi.replyAdminTicket(ticket.id, this.replyMessage.trim(), this.replyStatus || undefined).subscribe({
      next: res => {
        this.sendingReply.set(false);
        this.replyMessage = '';
        if (res?.data) {
          this.selectedTicket.set(res.data);
          this.replyStatus = res.data.status;
        }
        this.swal.success('Reply sent.');
        this.loadTickets();
      },
      error: err => {
        this.sendingReply.set(false);
        this.swal.error(err?.error?.message || 'Failed to send reply.');
      },
    });
  }

  changeStatus(ticket: any, status: string): void {
    this.platformApi.updateAdminTicketStatus(ticket.id, status).subscribe({
      next: () => {
        ticket.status = status;
        if (this.selectedTicket()?.id === ticket.id) {
          this.selectedTicket.update(t => (t ? { ...t, status } : t));
          this.replyStatus = status;
        }
        this.swal.success(`Ticket marked as ${status.replace('_', ' ')}.`);
        this.loadTickets();
      },
      error: () => this.swal.error('Could not update ticket status.'),
    });
  }

  changePriority(ticket: any, priority: string): void {
    this.platformApi.updateAdminTicketPriority(ticket.id, priority).subscribe({
      next: () => {
        ticket.priority = priority;
        if (this.selectedTicket()?.id === ticket.id) {
          this.selectedTicket.update(t => (t ? { ...t, priority } : t));
        }
        this.swal.success(`Priority changed to ${priority}.`);
        this.loadTickets();
      },
      error: () => this.swal.error('Could not update ticket priority.'),
    });
  }

  async deleteTicket(ticket: any): Promise<void> {
    const ok = await this.swal.confirmDelete(
      `Permanently delete ticket ${ticket.ticket_number}?`,
      'Delete Support Ticket?'
    );
    if (!ok) return;

    this.platformApi.deleteAdminTicket(ticket.id).subscribe({
      next: () => {
        if (this.selectedTicket()?.id === ticket.id) {
          this.selectedTicket.set(null);
        }
        this.swal.success('Support ticket deleted.');
        this.loadTickets();
      },
      error: () => this.swal.error('Failed to delete ticket.'),
    });
  }

  openCreateModal(): void {
    this.newTicket = { subject: '', category: 'general', priority: 'medium', message: '' };
    this.createModalOpen.set(true);
  }

  submitNewTicket(): void {
    if (!this.newTicket.subject.trim() || !this.newTicket.message.trim()) {
      this.swal.warning('Subject and Message are required.');
      return;
    }
    this.creating.set(true);
    this.platformApi.createTicket(this.newTicket).subscribe({
      next: res => {
        this.creating.set(false);
        this.createModalOpen.set(false);
        this.swal.success(res?.message || 'Ticket created.');
        this.loadTickets();
      },
      error: err => {
        this.creating.set(false);
        this.swal.error(err?.error?.message || 'Failed to create ticket.');
      },
    });
  }

  statusBadgeClass(status: string): string {
    switch (status) {
      case 'open': return 'bg-warning-subtle text-warning border border-warning-subtle';
      case 'in_progress': return 'bg-info-subtle text-info border border-info-subtle';
      case 'resolved': return 'bg-success-subtle text-success border border-success-subtle';
      default: return 'bg-light text-muted border';
    }
  }

  priorityBadgeClass(priority: string): string {
    switch (priority) {
      case 'urgent': return 'bg-danger text-white';
      case 'high': return 'bg-danger-subtle text-danger';
      case 'medium': return 'bg-primary-subtle text-primary';
      default: return 'bg-light text-muted border';
    }
  }
}
