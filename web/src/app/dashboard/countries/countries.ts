import { Component, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService } from '../../services/admin.service';
import { SweetAlertService } from '../../services/sweetalert.service';
import { TablePaginationComponent } from '../shared/table-pagination/table-pagination.component';

export interface CountryFormModel {
  id?: number;
  name: string;
  code: string;
  region: string;
  currency: string;
  flag_image: string;
  is_active: boolean;
}

@Component({
  selector: 'app-countries',
  standalone: true,
  imports: [CommonModule, FormsModule, TablePaginationComponent],
  templateUrl: './countries.html',
  styleUrl: './countries.css',
})
export class CountriesComponent implements OnInit {
  loading = signal<boolean>(true);
  saving = signal<boolean>(false);
  deleting = signal<boolean>(false);

  searchQuery = signal<string>('');
  statusFilter = signal<string>('all');
  currentPage = signal<number>(1);
  pageSize = signal<number>(10);

  formModalOpen = signal<boolean>(false);
  isEditMode = signal<boolean>(false);
  deleteModalOpen = signal<boolean>(false);
  countryToDelete = signal<any | null>(null);

  toastMessage = signal<string>('');
  toastType = signal<'success' | 'danger'>('success');
  formError = signal<string>('');

  regions = ['South Asia', 'Middle East', 'Europe', 'Europe & Asia', 'Southeast Asia', 'North America', 'Africa', 'Oceania'];

  formData: CountryFormModel = this.createEmptyForm();

  filteredCountries = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const status = this.statusFilter();
    let list = this.adminService.countries();

    if (status === 'active') {
      list = list.filter(c => !!c.is_active);
    } else if (status === 'inactive') {
      list = list.filter(c => !c.is_active);
    }

    if (q) {
      list = list.filter(
        c =>
          (c.name && c.name.toLowerCase().includes(q)) ||
          (c.code && c.code.toLowerCase().includes(q)) ||
          (c.region && c.region.toLowerCase().includes(q))
      );
    }
    return list;
  });

  paginatedCountries = computed(() => {
    const list = this.filteredCountries();
    const size = this.pageSize();
    if (size <= 0) return list;
    const maxPage = Math.max(1, Math.ceil(list.length / size));
    const page = Math.min(this.currentPage(), maxPage);
    const start = (page - 1) * size;
    return list.slice(start, start + size);
  });

  constructor(public adminService: AdminService, private swal: SweetAlertService) {}

  ngOnInit(): void {
    this.loadCountries();
  }

  private createEmptyForm(): CountryFormModel {
    return {
      name: '',
      code: '',
      region: 'South Asia',
      currency: 'USD',
      flag_image: '',
      is_active: true,
    };
  }

  loadCountries(force = false): void {
    this.loading.set(this.adminService.countries().length === 0 || force);
    this.adminService.getCountries(force).subscribe({
      next: () => this.loading.set(false),
      error: () => this.loading.set(false),
    });
  }

  showToast(message: string, type: 'success' | 'danger' = 'success'): void {
    if (type === 'danger') {
      this.swal.error(message);
    } else {
      this.swal.success(message);
    }
  }

  openCreateModal(): void {
    this.isEditMode.set(false);
    this.formError.set('');
    this.formData = this.createEmptyForm();
    this.formModalOpen.set(true);
  }

  openEditModal(country: any): void {
    this.isEditMode.set(true);
    this.formError.set('');
    this.formData = {
      id: country.id,
      name: country.name || '',
      code: country.code || '',
      region: country.region || 'South Asia',
      currency: country.currency || 'USD',
      flag_image: country.flag_image || '',
      is_active: country.is_active !== false,
    };
    this.formModalOpen.set(true);
  }

  closeFormModal(): void {
    this.formModalOpen.set(false);
    this.formError.set('');
  }

  submitForm(): void {
    const cleanName = this.formData.name.trim();
    const cleanCode = this.formData.code.trim().toUpperCase();
    if (!cleanName || !cleanCode) {
      this.formError.set('Country name and ISO code are required.');
      return;
    }

    const editingId = this.isEditMode() ? this.formData.id : null;
    const duplicateName = this.adminService.countries().some(
      c => c.id !== editingId && (c.name || '').trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicateName) {
      this.formError.set(`Country '${cleanName}' already exists.`);
      return;
    }

    const duplicateCode = this.adminService.countries().some(
      c => c.id !== editingId && (c.code || '').trim().toUpperCase() === cleanCode
    );
    if (duplicateCode) {
      this.formError.set(`ISO code '${cleanCode}' is already assigned to another country.`);
      return;
    }

    this.saving.set(true);
    this.formError.set('');

    const payload = {
      name: cleanName,
      code: cleanCode,
      region: this.formData.region,
      currency: (this.formData.currency || 'USD').trim().toUpperCase(),
      flag_image: this.formData.flag_image.trim() || null,
      is_active: this.formData.is_active,
    };

    const req$ = this.isEditMode() && this.formData.id
      ? this.adminService.updateCountry(this.formData.id, payload)
      : this.adminService.createCountry(payload);

    req$.subscribe({
      next: res => {
        this.saving.set(false);
        this.formModalOpen.set(false);
        this.showToast(res?.message || (this.isEditMode() ? 'Country updated successfully.' : 'Country created successfully.'));
        this.loadCountries();
      },
      error: err => {
        this.saving.set(false);
        this.formError.set(err?.error?.message || 'Failed to save country.');
      },
    });
  }

  async openDeleteModal(country: any): Promise<void> {
    if (this.deleting()) return;
    const confirmed = await this.swal.confirmDelete(
      `Are you sure you want to delete "${country.name}"?`,
      'Delete Country?'
    );
    if (!confirmed) return;

    this.countryToDelete.set(country);
    this.confirmDelete();
  }

  closeDeleteModal(): void {
    this.deleteModalOpen.set(false);
    this.countryToDelete.set(null);
  }

  confirmDelete(): void {
    const country = this.countryToDelete();
    if (!country) return;

    this.deleting.set(true);
    this.adminService.deleteCountry(country.id).subscribe({
      next: res => {
        this.deleting.set(false);
        this.closeDeleteModal();
        this.showToast(res?.message || 'Country deleted successfully.');
        this.loadCountries();
      },
      error: err => {
        this.deleting.set(false);
        this.closeDeleteModal();
        this.showToast(err?.error?.message || 'Failed to delete country.', 'danger');
      },
    });
  }
}
