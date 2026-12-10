import { Component, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService } from '../../services/admin.service';
import { SweetAlertService } from '../../services/sweetalert.service';
import { TablePaginationComponent } from '../shared/table-pagination/table-pagination.component';

export interface CityFormModel {
  id?: number;
  country_id: number | null;
  name: string;
  state_province: string;
  is_active: boolean;
}

@Component({
  selector: 'app-cities',
  standalone: true,
  imports: [CommonModule, FormsModule, TablePaginationComponent],
  templateUrl: './cities.html',
  styleUrl: './cities.css',
})
export class CitiesComponent implements OnInit {
  loading = signal<boolean>(true);
  saving = signal<boolean>(false);
  deleting = signal<boolean>(false);

  searchQuery = signal<string>('');
  countryFilter = signal<string>('all');
  statusFilter = signal<string>('all');
  currentPage = signal<number>(1);
  pageSize = signal<number>(10);

  formModalOpen = signal<boolean>(false);
  isEditMode = signal<boolean>(false);
  deleteModalOpen = signal<boolean>(false);
  cityToDelete = signal<any | null>(null);

  toastMessage = signal<string>('');
  toastType = signal<'success' | 'danger'>('success');
  formError = signal<string>('');

  formData: CityFormModel = this.createEmptyForm();

  filteredCities = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const countryId = this.countryFilter();
    const status = this.statusFilter();
    let list = this.adminService.cities();

    if (countryId !== 'all') {
      list = list.filter(c => String(c.country_id) === countryId);
    }
    if (status === 'active') {
      list = list.filter(c => !!c.is_active);
    } else if (status === 'inactive') {
      list = list.filter(c => !c.is_active);
    }
    if (q) {
      list = list.filter(
        c =>
          (c.name && c.name.toLowerCase().includes(q)) ||
          (c.state_province && c.state_province.toLowerCase().includes(q)) ||
          (c.country?.name && c.country.name.toLowerCase().includes(q))
      );
    }
    return list;
  });

  paginatedCities = computed(() => {
    const list = this.filteredCities();
    const size = this.pageSize();
    if (size <= 0) return list;
    const maxPage = Math.max(1, Math.ceil(list.length / size));
    const page = Math.min(this.currentPage(), maxPage);
    const start = (page - 1) * size;
    return list.slice(start, start + size);
  });

  selectedCountryLabel = computed(() => {
    const id = this.countryFilter();
    if (id === 'all') return 'All Countries';
    return this.adminService.countries().find(c => String(c.id) === id)?.name || 'Country';
  });

  constructor(public adminService: AdminService, private swal: SweetAlertService) {}

  ngOnInit(): void {
    this.adminService.getCountries().subscribe();
    this.loadCities();
  }

  private createEmptyForm(): CityFormModel {
    return {
      country_id: null,
      name: '',
      state_province: '',
      is_active: true,
    };
  }

  loadCities(force = false): void {
    this.loading.set(this.adminService.cities().length === 0 || force);
    this.adminService.getCities(null, force).subscribe({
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
    const firstCountry = this.adminService.countries()[0];
    if (firstCountry) {
      this.formData.country_id = firstCountry.id;
    }
    this.formModalOpen.set(true);
  }

  openEditModal(city: any): void {
    this.isEditMode.set(true);
    this.formError.set('');
    this.formData = {
      id: city.id,
      country_id: city.country_id || city.country?.id || null,
      name: city.name || '',
      state_province: city.state_province || '',
      is_active: city.is_active !== false,
    };
    this.formModalOpen.set(true);
  }

  closeFormModal(): void {
    this.formModalOpen.set(false);
    this.formError.set('');
  }

  submitForm(): void {
    if (!this.formData.country_id) {
      this.formError.set('Please select a parent country.');
      return;
    }
    const cleanName = this.formData.name.trim();
    if (!cleanName) {
      this.formError.set('City name is required.');
      return;
    }

    const editingId = this.isEditMode() ? this.formData.id : null;
    const duplicateCity = this.adminService.cities().some(
      c =>
        c.id !== editingId &&
        Number(c.country_id) === Number(this.formData.country_id) &&
        (c.name || '').trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicateCity) {
      this.formError.set(`City '${cleanName}' already exists in the selected country.`);
      return;
    }

    this.saving.set(true);
    this.formError.set('');

    const payload = {
      country_id: this.formData.country_id,
      name: cleanName,
      state_province: this.formData.state_province.trim() || null,
      is_active: this.formData.is_active,
    };

    const req$ = this.isEditMode() && this.formData.id
      ? this.adminService.updateCity(this.formData.id, payload)
      : this.adminService.createCity(payload);

    req$.subscribe({
      next: res => {
        this.saving.set(false);
        this.formModalOpen.set(false);
        this.showToast(res?.message || (this.isEditMode() ? 'City updated successfully.' : 'City created successfully.'));
        this.loadCities();
      },
      error: err => {
        this.saving.set(false);
        this.formError.set(err?.error?.message || 'Failed to save city.');
      },
    });
  }

  async openDeleteModal(city: any): Promise<void> {
    if (this.deleting()) return;
    const confirmed = await this.swal.confirmDelete(
      `Are you sure you want to delete "${city.name}"?`,
      'Delete City?'
    );
    if (!confirmed) return;

    this.cityToDelete.set(city);
    this.confirmDelete();
  }

  closeDeleteModal(): void {
    this.deleteModalOpen.set(false);
    this.cityToDelete.set(null);
  }

  confirmDelete(): void {
    const city = this.cityToDelete();
    if (!city) return;

    this.deleting.set(true);
    this.adminService.deleteCity(city.id).subscribe({
      next: res => {
        this.deleting.set(false);
        this.closeDeleteModal();
        this.showToast(res?.message || 'City deleted successfully.');
        this.loadCities();
      },
      error: err => {
        this.deleting.set(false);
        this.closeDeleteModal();
        this.showToast(err?.error?.message || 'Failed to delete city.', 'danger');
      },
    });
  }
}
