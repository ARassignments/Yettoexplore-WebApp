import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MaintenanceState, PlatformAdminService } from '../../services/platform-admin.service';
import { SweetAlertService } from '../../services/sweetalert.service';

@Component({
  selector: 'app-dashboard-maintenance',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './maintenance.html',
  styleUrl: './maintenance.css',
})
export class DashboardMaintenanceComponent implements OnInit {
  loading = signal<boolean>(true);
  saving = signal<boolean>(false);
  toggling = signal<boolean>(false);
  state = signal<MaintenanceState | null>(null);

  form = {
    is_enabled: false,
    title: 'Scheduled System Maintenance',
    message: 'We are upgrading YettoExplore to serve you better. Services will be back online shortly.',
    scheduled_start_at: '',
    scheduled_end_at: '',
    show_banner_before_minutes: 60,
    allow_public_browsing: false,
  };

  constructor(
    private platformApi: PlatformAdminService,
    private swal: SweetAlertService
  ) {}

  ngOnInit(): void {
    this.loadStatus();
  }

  private toLocalInput(iso: string | null | undefined): string {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  loadStatus(): void {
    this.loading.set(true);
    this.platformApi.getMaintenance().subscribe({
      next: res => {
        if (res?.data) {
          this.state.set(res.data);
          this.form = {
            is_enabled: res.data.is_instant,
            title: res.data.title || 'Scheduled System Maintenance',
            message: res.data.message || '',
            scheduled_start_at: this.toLocalInput(res.data.scheduled_start_at),
            scheduled_end_at: this.toLocalInput(res.data.scheduled_end_at),
            show_banner_before_minutes: res.data.show_banner_before_minutes ?? 60,
            allow_public_browsing: !!res.data.allow_public_browsing,
          };
        }
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.swal.error('Failed to load maintenance configuration.');
      },
    });
  }

  toggleInstant(): void {
    if (this.toggling()) return;
    this.toggling.set(true);
    this.platformApi.toggleInstantMaintenance().subscribe({
      next: res => {
        this.toggling.set(false);
        if (res?.data) {
          this.state.set(res.data);
          this.form.is_enabled = res.data.is_instant;
        }
        this.swal.success(res?.message || 'Maintenance status updated.');
      },
      error: err => {
        this.toggling.set(false);
        this.swal.error(err?.error?.message || 'Could not toggle maintenance mode.');
      },
    });
  }

  clearSchedule(): void {
    this.form.scheduled_start_at = '';
    this.form.scheduled_end_at = '';
    this.saveSettings();
  }

  saveSettings(): void {
    if (!this.form.title.trim() || !this.form.message.trim()) {
      this.swal.warning('Title and Maintenance Message are required.');
      return;
    }

    this.saving.set(true);
    this.platformApi
      .updateMaintenance({
        is_enabled: this.form.is_enabled,
        title: this.form.title.trim(),
        message: this.form.message.trim(),
        scheduled_start_at: this.form.scheduled_start_at || null,
        scheduled_end_at: this.form.scheduled_end_at || null,
        show_banner_before_minutes: Number(this.form.show_banner_before_minutes) || 60,
        allow_public_browsing: this.form.allow_public_browsing,
      })
      .subscribe({
        next: res => {
          this.saving.set(false);
          if (res?.data) {
            this.state.set(res.data);
          }
          this.swal.success(res?.message || 'Maintenance settings saved.');
        },
        error: err => {
          this.saving.set(false);
          this.swal.error(err?.error?.message || 'Failed to save maintenance settings.');
        },
      });
  }
}
