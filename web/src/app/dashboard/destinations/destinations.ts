import { Component, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { AdminService } from '../../services/admin.service';
import { SweetAlertService } from '../../services/sweetalert.service';
import { TablePaginationComponent } from '../shared/table-pagination/table-pagination.component';

export interface DestinationFormModel {
  id?: number;
  name: string;
  country_id: number | null;
  country: string;
  city: string;
  image: string;
  weather: string;
  best_time_to_visit: string;
  description: string;
  is_featured: boolean;
}

@Component({
  selector: 'app-destinations',
  standalone: true,
  imports: [CommonModule, FormsModule, TablePaginationComponent],
  templateUrl: './destinations.html',
  styleUrl: './destinations.css',
})
export class DestinationsComponent implements OnInit {
  loading = signal<boolean>(true);
  saving = signal<boolean>(false);
  deleting = signal<boolean>(false);
  uploadingImage = signal<boolean>(false);

  searchQuery = signal<string>('');
  countryFilter = signal<string>('all');
  currentPage = signal<number>(1);
  pageSize = signal<number>(10);

  formModalOpen = signal<boolean>(false);
  isEditMode = signal<boolean>(false);
  deleteModalOpen = signal<boolean>(false);
  destinationToDelete = signal<any | null>(null);

  toastMessage = signal<string>('');
  toastType = signal<'success' | 'danger'>('success');
  formError = signal<string>('');

  formData: DestinationFormModel = this.createEmptyForm();

  filteredDestinations = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const countryF = this.countryFilter();
    let list = this.adminService.destinations();

    if (countryF !== 'all') {
      list = list.filter(d => String(d.country_id || '') === countryF || (d.country || '').toLowerCase() === countryF.toLowerCase());
    }

    if (q) {
      list = list.filter(
        d =>
          (d.name && d.name.toLowerCase().includes(q)) ||
          (d.city && d.city.toLowerCase().includes(q)) ||
          (d.country && d.country.toLowerCase().includes(q))
      );
    }
    return list;
  });

  paginatedDestinations = computed(() => {
    const list = this.filteredDestinations();
    const size = this.pageSize();
    if (size <= 0) return list;
    const maxPage = Math.max(1, Math.ceil(list.length / size));
    const page = Math.min(this.currentPage(), maxPage);
    const start = (page - 1) * size;
    return list.slice(start, start + size);
  });

  constructor(public adminService: AdminService, private swal: SweetAlertService, private http: HttpClient) {}

  ngOnInit(): void {
    this.adminService.getCountries().subscribe();
    this.adminService.getCities().subscribe();
    this.loadDestinations();
  }

  get availableCitiesForSelectedCountry(): any[] {
    if (!this.formData.country_id) {
      return this.adminService.cities();
    }
    return this.adminService.cities().filter(c => Number(c.country_id) === Number(this.formData.country_id));
  }

  onCountryChange(): void {
    const valid = this.availableCitiesForSelectedCountry.some(c => c.name === this.formData.city);
    if (!valid) {
      this.formData.city = this.availableCitiesForSelectedCountry[0]?.name || '';
    }
  }

  private createEmptyForm(): DestinationFormModel {
    return {
      name: '',
      country_id: null,
      country: 'Pakistan',
      city: '',
      image: '',
      weather: 'Alpine Cool (10°C - 24°C)',
      best_time_to_visit: 'April to October',
      description: '',
      is_featured: false,
    };
  }

  loadDestinations(force = false): void {
    this.loading.set(this.adminService.destinations().length === 0 || force);
    this.adminService.getDestinations(force).subscribe({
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
      this.formData.country = firstCountry.name;
    }
    this.formModalOpen.set(true);
  }

  openEditModal(dest: any): void {
    this.isEditMode.set(true);
    this.formError.set('');
    this.formData = {
      id: dest.id,
      name: dest.name || '',
      country_id: dest.country_id || dest.country_model?.id || null,
      country: dest.country || 'Pakistan',
      city: dest.city || '',
      image: dest.image || '',
      weather: dest.weather || '',
      best_time_to_visit: dest.best_time_to_visit || '',
      description: dest.description || '',
      is_featured: !!dest.is_featured,
    };
    this.formModalOpen.set(true);
  }

  closeFormModal(): void {
    this.formModalOpen.set(false);
    this.formError.set('');
  }

  onImageFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    this.uploadingImage.set(true);
    this.http.post<{ success: boolean; data?: { url: string } }>(`${environment.apiUrl}/destinations/upload-image`, fd).subscribe({
      next: res => {
        this.uploadingImage.set(false);
        if (res?.data?.url) {
          this.formData.image = res.data.url;
          this.showToast('Destination image uploaded!');
        }
        input.value = '';
      },
      error: err => {
        this.uploadingImage.set(false);
        this.showToast(err?.error?.message || 'Failed to upload image.', 'danger');
        input.value = '';
      },
    });
  }

  submitForm(): void {
    const cleanName = this.formData.name.trim();
    if (!cleanName) {
      this.formError.set('Destination name is required.');
      return;
    }

    const selectedCountry = this.adminService.countries().find(c => c.id === this.formData.country_id);
    const targetCountryName = (selectedCountry?.name || this.formData.country || 'Pakistan').trim();
    const cleanCity = this.formData.city.trim();

    const editingId = this.isEditMode() ? this.formData.id : null;
    const duplicateDest = this.adminService.destinations().some(d => {
      if (d.id === editingId) return false;
      const sameName = (d.name || '').trim().toLowerCase() === cleanName.toLowerCase();
      const sameCountry = this.formData.country_id
        ? Number(d.country_id) === Number(this.formData.country_id)
        : (d.country || '').trim().toLowerCase() === targetCountryName.toLowerCase();
      const sameCity = (d.city || '').trim().toLowerCase() === cleanCity.toLowerCase();
      return sameName && sameCountry && sameCity;
    });

    if (duplicateDest) {
      const loc = cleanCity ? `${cleanCity}, ${targetCountryName}` : targetCountryName;
      this.formError.set(`Destination '${cleanName}' already exists in ${loc}.`);
      return;
    }

    this.saving.set(true);
    this.formError.set('');

    const payload = {
      name: cleanName,
      country_id: this.formData.country_id,
      country: targetCountryName,
      city: cleanCity || null,
      image: this.formData.image.trim() || null,
      weather: this.formData.weather.trim() || null,
      best_time_to_visit: this.formData.best_time_to_visit.trim() || null,
      description: this.formData.description.trim() || null,
      is_featured: this.formData.is_featured,
    };

    const req$ = this.isEditMode() && this.formData.id
      ? this.adminService.updateDestination(this.formData.id, payload)
      : this.adminService.createDestination(payload);

    req$.subscribe({
      next: res => {
        this.saving.set(false);
        this.formModalOpen.set(false);
        this.showToast(res?.message || (this.isEditMode() ? 'Destination updated successfully.' : 'Destination created successfully.'));
        this.loadDestinations();
      },
      error: err => {
        this.saving.set(false);
        this.formError.set(err?.error?.message || 'Failed to save destination.');
      },
    });
  }

  async openDeleteModal(dest: any): Promise<void> {
    if (this.deleting()) return;
    const confirmed = await this.swal.confirmDelete(
      `Are you sure you want to delete "${dest.name}"?`,
      'Delete Destination?'
    );
    if (!confirmed) return;

    this.destinationToDelete.set(dest);
    this.confirmDelete();
  }

  closeDeleteModal(): void {
    this.deleteModalOpen.set(false);
    this.destinationToDelete.set(null);
  }

  confirmDelete(): void {
    const dest = this.destinationToDelete();
    if (!dest) return;

    this.deleting.set(true);
    this.adminService.deleteDestination(dest.id).subscribe({
      next: res => {
        this.deleting.set(false);
        this.closeDeleteModal();
        this.showToast(res?.message || 'Destination deleted successfully.');
        this.loadDestinations();
      },
      error: err => {
        this.deleting.set(false);
        this.closeDeleteModal();
        this.showToast(err?.error?.message || 'Failed to delete destination.', 'danger');
      },
    });
  }
}
