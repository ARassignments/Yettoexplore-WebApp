import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  LegalSettingsModel,
  PlatformAdminService,
  SupportSettingsModel,
} from '../../services/platform-admin.service';
import { SweetAlertService } from '../../services/sweetalert.service';

@Component({
  selector: 'app-dashboard-support-settings',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './support-settings.html',
  styleUrl: './support-settings.css',
})
export class DashboardSupportSettingsComponent implements OnInit {
  activeTab = signal<'support' | 'legal'>('support');
  loadingSupport = signal<boolean>(true);
  loadingLegal = signal<boolean>(true);
  savingSupport = signal<boolean>(false);
  savingLegal = signal<boolean>(false);

  supportForm: SupportSettingsModel = {
    brand_name: 'Yet To Explore',
    tagline: '',
    support_email: '',
    support_phone: '',
    whatsapp_number: '',
    office_address: '',
    office_hours: '',
    facebook_url: '',
    instagram_url: '',
    youtube_url: '',
    footer_credit: '',
  };

  legalForm: LegalSettingsModel = {
    terms_title: 'Terms & Conditions',
    terms_content: '',
    privacy_title: 'Privacy Policy',
    privacy_content: '',
    refund_title: 'Refund & Cancellation Policy',
    refund_content: '',
    last_updated: null,
  };

  constructor(
    private platformApi: PlatformAdminService,
    private swal: SweetAlertService
  ) {}

  ngOnInit(): void {
    this.loadSupport();
    this.loadLegal();
  }

  loadSupport(): void {
    this.loadingSupport.set(true);
    this.platformApi.getSupportSettings().subscribe({
      next: res => {
        if (res?.data) this.supportForm = { ...this.supportForm, ...res.data };
        this.loadingSupport.set(false);
      },
      error: () => {
        this.loadingSupport.set(false);
        this.swal.error('Failed to load support settings.');
      },
    });
  }

  loadLegal(): void {
    this.loadingLegal.set(true);
    this.platformApi.getLegalSettings().subscribe({
      next: res => {
        if (res?.data) this.legalForm = { ...this.legalForm, ...res.data };
        this.loadingLegal.set(false);
      },
      error: () => {
        this.loadingLegal.set(false);
        this.swal.error('Failed to load legal policies.');
      },
    });
  }

  saveSupport(): void {
    if (!this.supportForm.brand_name.trim() || !this.supportForm.support_email.trim()) {
      this.swal.warning('Brand Name and Support Email are required.');
      return;
    }
    this.savingSupport.set(true);
    this.platformApi.updateSupportSettings(this.supportForm).subscribe({
      next: res => {
        this.savingSupport.set(false);
        if (res?.data) this.supportForm = { ...this.supportForm, ...res.data };
        this.swal.success(res?.message || 'Support settings saved.');
      },
      error: err => {
        this.savingSupport.set(false);
        this.swal.error(err?.error?.message || 'Failed to save support settings.');
      },
    });
  }

  saveLegal(): void {
    if (!this.legalForm.terms_content.trim() || !this.legalForm.privacy_content.trim()) {
      this.swal.warning('Terms & Conditions and Privacy Policy content are required.');
      return;
    }
    this.savingLegal.set(true);
    this.platformApi.updateLegalSettings(this.legalForm).subscribe({
      next: res => {
        this.savingLegal.set(false);
        if (res?.data) this.legalForm = { ...this.legalForm, ...res.data };
        this.swal.success(res?.message || 'Legal policies updated.');
      },
      error: err => {
        this.savingLegal.set(false);
        this.swal.error(err?.error?.message || 'Failed to save legal policies.');
      },
    });
  }
}
