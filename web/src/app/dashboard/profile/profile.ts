import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../services/auth.service';
import { SweetAlertService } from '../../services/sweetalert.service';

@Component({
  selector: 'app-dashboard-profile',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './profile.html',
  styleUrl: './profile.css',
})
export class DashboardProfileComponent implements OnInit {
  loading = signal<boolean>(true);
  savingProfile = signal<boolean>(false);
  savingPassword = signal<boolean>(false);

  avatarPreview = signal<string>('');
  selectedAvatarFile: File | null = null;
  removeAvatarFlag = false;

  showCurrentPass = false;
  showNewPass = false;
  showConfirmPass = false;

  profileForm = {
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    designation: '',
    agency_name: '',
    agency_city: '',
    agency_phone: '',
    agency_address: '',
  };

  passwordForm = {
    current_password: '',
    new_password: '',
    new_password_confirmation: '',
  };

  constructor(
    public auth: AuthService,
    private swal: SweetAlertService
  ) {}

  ngOnInit(): void {
    this.hydrateFromUser(this.auth.currentUser());
    this.auth.getProfile().subscribe({
      next: res => {
        this.hydrateFromUser(res?.data || (res as any)?.user || this.auth.currentUser());
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  private hydrateFromUser(user: any): void {
    if (!user) return;
    const parts = String(user.name || '').trim().split(/\s+/);
    const first = parts[0] || '';
    const last = parts.slice(1).join(' ');

    this.profileForm = {
      first_name: first,
      last_name: last,
      email: user.email || '',
      phone: user.phone || '',
      designation: user.designation || (user.role === 'super_admin' ? 'Platform Super Admin' : 'Agency Owner'),
      agency_name: user.agency?.name || '',
      agency_city: user.agency?.city || '',
      agency_phone: user.agency?.phone || '',
      agency_address: user.agency?.address || '',
    };
    this.avatarPreview.set(user.avatar || '');
    this.selectedAvatarFile = null;
    this.removeAvatarFlag = false;
  }

  onAvatarSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      this.swal.warning('Image must be smaller than 2 MB.');
      input.value = '';
      return;
    }

    this.selectedAvatarFile = file;
    this.removeAvatarFlag = false;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        this.avatarPreview.set(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  removeAvatar(): void {
    this.selectedAvatarFile = null;
    this.removeAvatarFlag = true;
    this.avatarPreview.set('');
  }

  resetProfileForm(): void {
    this.hydrateFromUser(this.auth.currentUser());
  }

  saveProfile(): void {
    const fullName = `${this.profileForm.first_name.trim()} ${this.profileForm.last_name.trim()}`.trim();
    if (!fullName) {
      this.swal.warning('First Name is required.');
      return;
    }

    this.savingProfile.set(true);
    const fd = new FormData();
    fd.append('name', fullName);
    fd.append('phone', this.profileForm.phone.trim());
    fd.append('designation', this.profileForm.designation.trim());
    if (this.removeAvatarFlag) {
      fd.append('remove_avatar', '1');
    } else if (this.selectedAvatarFile) {
      fd.append('avatar_file', this.selectedAvatarFile);
    }

    if (this.auth.isAgencyOwner()) {
      fd.append('agency_name', this.profileForm.agency_name.trim());
      fd.append('agency_city', this.profileForm.agency_city.trim());
      fd.append('agency_phone', this.profileForm.agency_phone.trim());
      fd.append('agency_address', this.profileForm.agency_address.trim());
    }

    this.auth.updateProfile(fd).subscribe({
      next: res => {
        this.savingProfile.set(false);
        this.hydrateFromUser(res?.data || res?.user || this.auth.currentUser());
        this.swal.success(res?.message || 'Profile updated successfully.');
      },
      error: err => {
        this.savingProfile.set(false);
        this.swal.error(err?.error?.message || 'Failed to update profile.');
      },
    });
  }

  savePassword(): void {
    if (!this.passwordForm.current_password || !this.passwordForm.new_password) {
      this.swal.warning('Please enter your current and new password.');
      return;
    }
    if (this.passwordForm.new_password.length < 6) {
      this.swal.warning('New password must be at least 6 characters.');
      return;
    }
    if (this.passwordForm.new_password !== this.passwordForm.new_password_confirmation) {
      this.swal.warning('New password and confirmation do not match.');
      return;
    }

    this.savingPassword.set(true);
    this.auth.changePassword(this.passwordForm).subscribe({
      next: res => {
        this.savingPassword.set(false);
        this.passwordForm = { current_password: '', new_password: '', new_password_confirmation: '' };
        this.swal.success(res?.message || 'Password updated successfully.');
      },
      error: err => {
        this.savingPassword.set(false);
        this.swal.error(err?.error?.message || 'Failed to change password.');
      },
    });
  }
}
