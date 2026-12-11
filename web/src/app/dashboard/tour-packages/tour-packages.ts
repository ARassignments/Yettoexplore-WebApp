import { Component, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminService } from '../../services/admin.service';
import { AuthService } from '../../services/auth.service';
import { SweetAlertService } from '../../services/sweetalert.service';
import { TablePaginationComponent } from '../shared/table-pagination/table-pagination.component';

export interface TourItineraryFormItem {
  day_number: number;
  title: string;
  description: string;
  meal_plan: string;
  hotel_name: string;
  activitiesText: string;
}

export interface TourPackageOptionStayForm {
  area: string;
  nights: number;
  hotel_name: string;
}

export interface TourPackageOptionForm {
  name: string;
  price_per_pax: number;
  min_pax: number | null;
  badge: string;
  stays: TourPackageOptionStayForm[];
}

export interface TourBatchFormItem {
  id?: number;
  start_date: string;
  end_date: string;
  total_seats: number;
  available_seats: number;
  price_override: number | null;
  guide_name: string;
  status: 'open' | 'full' | 'cancelled' | 'completed';
}

export interface TourExtraServiceFormItem {
  name: string;
  description: string;
  price: number;
  icon: string;
}

export interface TourFormModel {
  id?: number;
  title: string;
  destination_id: number | null;
  category: string;
  difficulty: 'Easy' | 'Moderate' | 'Challenging' | 'Strenuous';
  duration_days: number;
  duration_nights: number;
  group_size_min: number;
  group_size_max: number;
  base_price: number | null;
  discount_price: number | null;
  meeting_point: string;
  live_guide_languages: string[];
  mobile_ticket: string;
  cover_image: string;
  brochure_url: string;
  gallery: { url: string; title: string }[];
  overview: string;
  highlights: string[];
  show_highlights: boolean;
  inclusions: string[];
  exclusions: string[];
  cancellation_policy: string;
  show_cancellation_policy: boolean;
  faqs: { question: string; answer: string }[];
  show_faqs: boolean;
  extra_services: TourExtraServiceFormItem[];
  package_options: TourPackageOptionForm[];
  itineraries: TourItineraryFormItem[];
  batches: TourBatchFormItem[];
  status: 'active' | 'draft' | 'coming_soon' | 'sold_out' | 'discontinued' | 'archived';
  launch_at: string;
  is_featured: boolean;
}

@Component({
  selector: 'app-tour-packages',
  standalone: true,
  imports: [CommonModule, FormsModule, TablePaginationComponent],
  templateUrl: './tour-packages.html',
  styleUrl: './tour-packages.css',
})
export class TourPackagesComponent implements OnInit {
  loading = signal<boolean>(true);
  saving = signal<boolean>(false);
  deleting = signal<boolean>(false);

  destinations = signal<any[]>([]);
  searchQuery = signal<string>('');
  statusFilter = signal<string>('all');
  categoryFilter = signal<string>('all');
  currentPage = signal<number>(1);
  pageSize = signal<number>(10);

  // Modal states
  formModalOpen = signal<boolean>(false);
  isEditMode = signal<boolean>(false);
  activeModalTab = signal<'basic' | 'options' | 'media' | 'lists' | 'itinerary' | 'extras' | 'batches'>('basic');
  readonly modalTabOrder: ('basic' | 'options' | 'media' | 'lists' | 'itinerary' | 'extras' | 'batches')[] = [
    'basic',
    'options',
    'media',
    'lists',
    'itinerary',
    'extras',
    'batches',
  ];
  uploadingCover = signal<boolean>(false);
  uploadingGallery = signal<boolean>(false);
  uploadingBrochure = signal<boolean>(false);

  // Drag & Drop state for Package Options
  dragHandleOptionIndex = signal<number | null>(null);
  draggedOptionIndex = signal<number | null>(null);
  dragOverOptionIndex = signal<number | null>(null);

  // Drag & Drop state for Itinerary Days
  dragHandleDayIndex = signal<number | null>(null);
  draggedDayIndex = signal<number | null>(null);
  dragOverDayIndex = signal<number | null>(null);

  // Drag & Drop state for Gallery Photos
  dragHandleGalleryIndex = signal<number | null>(null);
  draggedGalleryIndex = signal<number | null>(null);
  dragOverGalleryIndex = signal<number | null>(null);

  // Drag & Drop state for FAQs
  dragHandleFaqIndex = signal<number | null>(null);
  draggedFaqIndex = signal<number | null>(null);
  dragOverFaqIndex = signal<number | null>(null);

  newGuideLanguage = '';
  readonly extraServiceIcons = [
    { label: 'Airport Transfer (Car)', value: 'assets/user/img/tour/details/icon-1.svg' },
    { label: 'Souvenir / Gift Bag', value: 'assets/user/img/tour/details/icon-2.svg' },
    { label: 'Photography / Drone', value: 'assets/user/img/tour/details/icon-3.svg' },
    { label: 'Childcare / Family Care', value: 'assets/user/img/tour/details/icon-4.svg' },
  ];
  deleteModalOpen = signal<boolean>(false);
  tourToDelete = signal<any | null>(null);

  get currentTabIndex(): number {
    return this.modalTabOrder.indexOf(this.activeModalTab());
  }

  prevModalTab(): void {
    const idx = this.currentTabIndex;
    if (idx > 0) this.activeModalTab.set(this.modalTabOrder[idx - 1]);
  }

  nextModalTab(): void {
    const idx = this.currentTabIndex;
    if (idx < this.modalTabOrder.length - 1) this.activeModalTab.set(this.modalTabOrder[idx + 1]);
  }

  // Quick-add input buffers for list tabs
  newGalleryUrl = '';
  newHighlightText = '';
  newInclusionText = '';
  newExclusionText = '';

  // Feedback alerts
  toastMessage = signal<string>('');
  toastType = signal<'success' | 'danger'>('success');
  formError = signal<string>('');

  categories = ['Adventure', 'Luxury', 'Cultural', 'Family', 'Honeymoon', 'Trekking', 'Corporate'];
  difficulties: TourFormModel['difficulty'][] = ['Easy', 'Moderate', 'Challenging', 'Strenuous'];

  formData: TourFormModel = this.createEmptyForm();

  isSuperAdmin = computed(() => this.auth.currentUser()?.role === 'super_admin');

  filteredTours = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const status = this.statusFilter();
    const cat = this.categoryFilter();
    let list = this.adminService.tours();

    if (status !== 'all') {
      list = list.filter(t => t.status === status);
    }
    if (cat !== 'all') {
      list = list.filter(t => (t.category || '').toLowerCase() === cat.toLowerCase());
    }
    if (q) {
      list = list.filter(
        t =>
          (t.title && t.title.toLowerCase().includes(q)) ||
          (t.destination?.name && t.destination.name.toLowerCase().includes(q)) ||
          (t.agency?.name && t.agency.name.toLowerCase().includes(q)) ||
          (t.category && t.category.toLowerCase().includes(q))
      );
    }
    return list;
  });

  paginatedTours = computed(() => {
    const list = this.filteredTours();
    const size = this.pageSize();
    if (size <= 0) return list;
    const maxPage = Math.max(1, Math.ceil(list.length / size));
    const page = Math.min(this.currentPage(), maxPage);
    const start = (page - 1) * size;
    return list.slice(start, start + size);
  });

  constructor(
    public adminService: AdminService,
    public auth: AuthService,
    private swal: SweetAlertService
  ) {}

  ngOnInit(): void {
    this.loadDestinations();
    this.loadTours();
  }

  private createEmptyForm(): TourFormModel {
    return {
      title: '',
      destination_id: null,
      category: 'Adventure',
      difficulty: 'Moderate',
      duration_days: 5,
      duration_nights: 4,
      group_size_min: 1,
      group_size_max: 20,
      base_price: null,
      discount_price: null,
      meeting_point: 'Islamabad Airport / Blue Area',
      live_guide_languages: ['English', 'Urdu'],
      mobile_ticket: 'Yes (QR Pass)',
      cover_image: 'https://images.unsplash.com/photo-1589182373726-e4f658ab50f0?auto=format&fit=crop&w=800&q=80',
      brochure_url: '',
      gallery: [],
      overview: '',
      highlights: [],
      show_highlights: true,
      inclusions: [],
      exclusions: [],
      cancellation_policy: 'You can cancel free of charge up to 48 hours before your scheduled departure for a 100% refund. Cancellations within 48 hours may be rescheduled to another available batch subject to seat availability.',
      show_cancellation_policy: true,
      faqs: [
        {
          question: 'What is included in the tour package price?',
          answer: 'All guided excursions, inter-city private transport, handpicked hotel accommodation, and scheduled meals listed in the inclusions section are covered in your booking.',
        },
        {
          question: 'Can I cancel or reschedule my booking for free?',
          answer: 'Yes — you can cancel for a full refund up to 48 hours before departure, or request a date change to another available departure batch at no extra fee.',
        },
      ],
      show_faqs: true,
      extra_services: [
        {
          name: 'Airport transfers',
          description: 'Private chauffeur pickup and drop-off directly from the airport terminal.',
          price: 30,
          icon: 'assets/user/img/tour/details/icon-1.svg',
        },
        {
          name: 'Photography',
          description: 'Professional travel photographer & drone highlight reel of your trip.',
          price: 30,
          icon: 'assets/user/img/tour/details/icon-3.svg',
        },
      ],
      package_options: [],
      itineraries: [
        {
          day_number: 1,
          title: 'Arrival & Welcome Briefing',
          description: 'Meet your guide at the departure point, check in to your hotel, and enjoy a welcome orientation.',
          meal_plan: 'Dinner',
          hotel_name: '',
          activitiesText: '',
        },
      ],
      batches: [],
      status: 'active',
      launch_at: '',
      is_featured: false,
    };
  }

  // ── Dynamic Builders for Tour Detail Sections ──
  onDurationDaysChange(value: number | string | null): void {
    if (value === null || value === '' || Number.isNaN(Number(value))) return;
    const days = Math.max(1, Math.floor(Number(value)));
    this.formData.duration_nights = Math.max(0, days - 1);
  }

  onDurationNightsChange(value: number | string | null): void {
    if (value === null || value === '' || Number.isNaN(Number(value))) return;
    const nights = Math.max(0, Math.floor(Number(value)));
    this.formData.duration_days = nights + 1;
  }

  addGuideLanguage(): void {
    const raw = this.newGuideLanguage.trim();
    if (!raw) return;
    const parts = raw.split(',').map(p => p.trim()).filter(Boolean);
    for (const lang of parts) {
      if (!this.formData.live_guide_languages.some(l => l.toLowerCase() === lang.toLowerCase())) {
        this.formData.live_guide_languages.push(lang);
      }
    }
    this.newGuideLanguage = '';
  }

  removeGuideLanguage(index: number): void {
    this.formData.live_guide_languages.splice(index, 1);
  }

  addFaq(): void {
    this.formData.faqs.push({ question: '', answer: '' });
  }

  removeFaq(index: number): void {
    this.formData.faqs.splice(index, 1);
  }

  moveFaq(fromIndex: number, toIndex: number): void {
    const list = this.formData.faqs;
    if (toIndex < 0 || toIndex >= list.length || fromIndex === toIndex) return;
    const [moved] = list.splice(fromIndex, 1);
    list.splice(toIndex, 0, moved);
  }

  enableFaqDrag(index: number, event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, input, textarea, select, a')) {
      this.dragHandleFaqIndex.set(null);
      return;
    }
    this.dragHandleFaqIndex.set(index);
  }

  disableFaqDrag(): void {
    if (this.draggedFaqIndex() === null) {
      this.dragHandleFaqIndex.set(null);
    }
  }

  onFaqDragStart(index: number, event: DragEvent): void {
    this.draggedFaqIndex.set(index);
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', String(index));
    }
  }

  onFaqDragOver(index: number, event: DragEvent): void {
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'move';
    }
    if (this.dragOverFaqIndex() !== index) {
      this.dragOverFaqIndex.set(index);
    }
  }

  onFaqDragLeave(index: number, event: DragEvent): void {
    const currentTarget = event.currentTarget as HTMLElement | null;
    const relatedTarget = event.relatedTarget as Node | null;
    if (currentTarget && relatedTarget && currentTarget.contains(relatedTarget)) {
      return;
    }
    if (this.dragOverFaqIndex() === index) {
      this.dragOverFaqIndex.set(null);
    }
  }

  onFaqDrop(targetIndex: number, event: DragEvent): void {
    event.preventDefault();
    const fromIndex = this.draggedFaqIndex();
    this.draggedFaqIndex.set(null);
    this.dragOverFaqIndex.set(null);
    this.dragHandleFaqIndex.set(null);
    if (fromIndex !== null && fromIndex !== targetIndex) {
      this.moveFaq(fromIndex, targetIndex);
    }
  }

  onFaqDragEnd(): void {
    this.draggedFaqIndex.set(null);
    this.dragOverFaqIndex.set(null);
    this.dragHandleFaqIndex.set(null);
  }

  addGalleryUrl(): void {
    const url = this.newGalleryUrl.trim();
    if (!url) return;
    if (!this.formData.gallery.some(g => g.url === url)) {
      this.formData.gallery.push({ url, title: '' });
    }
    this.newGalleryUrl = '';
  }

  removeGalleryUrl(index: number): void {
    this.formData.gallery.splice(index, 1);
  }

  addHighlight(): void {
    const val = this.newHighlightText.trim();
    if (!val) return;
    this.formData.highlights.push(val);
    this.newHighlightText = '';
  }

  removeHighlight(index: number): void {
    this.formData.highlights.splice(index, 1);
  }

  addInclusion(): void {
    const val = this.newInclusionText.trim();
    if (!val) return;
    this.formData.inclusions.push(val);
    this.newInclusionText = '';
  }

  removeInclusion(index: number): void {
    this.formData.inclusions.splice(index, 1);
  }

  addExclusion(): void {
    const val = this.newExclusionText.trim();
    if (!val) return;
    this.formData.exclusions.push(val);
    this.newExclusionText = '';
  }

  removeExclusion(index: number): void {
    this.formData.exclusions.splice(index, 1);
  }

  addItineraryDay(): void {
    const nextDay = this.formData.itineraries.length + 1;
    this.formData.itineraries.push({
      day_number: nextDay,
      title: `Day ${nextDay} Exploration`,
      description: '',
      meal_plan: 'Breakfast',
      hotel_name: '',
      activitiesText: '',
    });
  }

  private syncItineraryDayNumbers(): void {
    this.formData.itineraries.forEach((item, i) => (item.day_number = i + 1));
  }

  duplicateItineraryDay(index: number): void {
    const src = this.formData.itineraries[index];
    if (!src) return;
    const cloned: TourItineraryFormItem = {
      day_number: index + 2,
      title: src.title.trim() ? `${src.title.trim()} (Copy)` : `Day ${index + 2} Exploration`,
      description: src.description || '',
      meal_plan: src.meal_plan || '',
      hotel_name: src.hotel_name || '',
      activitiesText: src.activitiesText || '',
    };
    this.formData.itineraries.splice(index + 1, 0, cloned);
    this.syncItineraryDayNumbers();
    this.showToast(`Duplicated Day ${index + 1} as Day ${index + 2}.`);
  }

  moveItineraryDay(fromIndex: number, toIndex: number): void {
    const list = this.formData.itineraries;
    if (toIndex < 0 || toIndex >= list.length || fromIndex === toIndex) return;
    const [moved] = list.splice(fromIndex, 1);
    list.splice(toIndex, 0, moved);
    this.syncItineraryDayNumbers();
  }

  enableDayDrag(index: number, event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, input, textarea, select, a')) {
      this.dragHandleDayIndex.set(null);
      return;
    }
    this.dragHandleDayIndex.set(index);
  }

  disableDayDrag(): void {
    if (this.draggedDayIndex() === null) {
      this.dragHandleDayIndex.set(null);
    }
  }

  onDayDragStart(index: number, event: DragEvent): void {
    this.draggedDayIndex.set(index);
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', String(index));
    }
  }

  onDayDragOver(index: number, event: DragEvent): void {
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'move';
    }
    if (this.dragOverDayIndex() !== index) {
      this.dragOverDayIndex.set(index);
    }
  }

  onDayDragLeave(index: number, event: DragEvent): void {
    const currentTarget = event.currentTarget as HTMLElement | null;
    const relatedTarget = event.relatedTarget as Node | null;
    if (currentTarget && relatedTarget && currentTarget.contains(relatedTarget)) {
      return;
    }
    if (this.dragOverDayIndex() === index) {
      this.dragOverDayIndex.set(null);
    }
  }

  onDayDrop(targetIndex: number, event: DragEvent): void {
    event.preventDefault();
    const fromIndex = this.draggedDayIndex();
    this.draggedDayIndex.set(null);
    this.dragOverDayIndex.set(null);
    this.dragHandleDayIndex.set(null);
    if (fromIndex !== null && fromIndex !== targetIndex) {
      this.moveItineraryDay(fromIndex, targetIndex);
    }
  }

  onDayDragEnd(): void {
    this.draggedDayIndex.set(null);
    this.dragOverDayIndex.set(null);
    this.dragHandleDayIndex.set(null);
  }

  // ── Package Options (Multi-Hotel Tiers like Option 1–4) ──
  addPackageOption(): void {
    const nextNum = this.formData.package_options.length + 1;
    this.formData.package_options.push({
      name: `Option ${nextNum}`,
      price_per_pax: Number(this.formData.base_price) || 399,
      min_pax: Number(this.formData.group_size_min) > 1 ? Number(this.formData.group_size_min) : null,
      badge: '',
      stays: [
        { area: '', nights: 2, hotel_name: '' },
      ],
    });
  }

  removePackageOption(index: number): void {
    this.formData.package_options.splice(index, 1);
  }

  duplicatePackageOption(index: number): void {
    const src = this.formData.package_options[index];
    if (!src) return;
    const nextNum = this.formData.package_options.length + 1;
    const cloned: TourPackageOptionForm = {
      name: /^Option\s+\d+$/i.test(src.name.trim()) ? `Option ${nextNum}` : `${src.name.trim()} (Copy)`,
      price_per_pax: Number(src.price_per_pax) || 0,
      min_pax: src.min_pax ?? null,
      badge: src.badge || '',
      stays: (src.stays || []).map(st => ({
        area: st.area || '',
        nights: Number(st.nights) || 1,
        hotel_name: st.hotel_name || '',
      })),
    };
    this.formData.package_options.splice(index + 1, 0, cloned);
    this.showToast(`Duplicated "${src.name}" as "${cloned.name}".`);
  }

  movePackageOption(fromIndex: number, toIndex: number): void {
    const list = this.formData.package_options;
    if (toIndex < 0 || toIndex >= list.length || fromIndex === toIndex) return;
    const [moved] = list.splice(fromIndex, 1);
    list.splice(toIndex, 0, moved);
  }

  enableOptionDrag(index: number, event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, input, textarea, select, a')) {
      this.dragHandleOptionIndex.set(null);
      return;
    }
    this.dragHandleOptionIndex.set(index);
  }

  disableOptionDrag(): void {
    if (this.draggedOptionIndex() === null) {
      this.dragHandleOptionIndex.set(null);
    }
  }

  onOptionDragStart(index: number, event: DragEvent): void {
    this.draggedOptionIndex.set(index);
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', String(index));
    }
  }

  onOptionDragOver(index: number, event: DragEvent): void {
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'move';
    }
    if (this.dragOverOptionIndex() !== index) {
      this.dragOverOptionIndex.set(index);
    }
  }

  onOptionDragLeave(index: number, event: DragEvent): void {
    const currentTarget = event.currentTarget as HTMLElement | null;
    const relatedTarget = event.relatedTarget as Node | null;
    if (currentTarget && relatedTarget && currentTarget.contains(relatedTarget)) {
      return;
    }
    if (this.dragOverOptionIndex() === index) {
      this.dragOverOptionIndex.set(null);
    }
  }

  onOptionDrop(targetIndex: number, event: DragEvent): void {
    event.preventDefault();
    const fromIndex = this.draggedOptionIndex();
    this.draggedOptionIndex.set(null);
    this.dragOverOptionIndex.set(null);
    this.dragHandleOptionIndex.set(null);
    if (fromIndex !== null && fromIndex !== targetIndex) {
      this.movePackageOption(fromIndex, targetIndex);
    }
  }

  onOptionDragEnd(): void {
    this.draggedOptionIndex.set(null);
    this.dragOverOptionIndex.set(null);
    this.dragHandleOptionIndex.set(null);
  }

  addOptionStay(optionIndex: number): void {
    this.formData.package_options[optionIndex]?.stays.push({
      area: '',
      nights: 2,
      hotel_name: '',
    });
  }

  removeOptionStay(optionIndex: number, stayIndex: number): void {
    this.formData.package_options[optionIndex]?.stays.splice(stayIndex, 1);
  }

  // ── Direct File Uploads (Cover, Gallery, Flyer/Brochure) ──
  onCoverFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.uploadingCover.set(true);
    this.adminService.uploadTourMedia(file).subscribe({
      next: res => {
        this.uploadingCover.set(false);
        if (res?.data?.url) {
          this.formData.cover_image = res.data.url;
          this.showToast('Cover image uploaded!');
        }
        input.value = '';
      },
      error: err => {
        this.uploadingCover.set(false);
        this.showToast(err?.error?.message || 'Failed to upload cover image.', 'danger');
        input.value = '';
      },
    });
  }

  onGalleryFilesSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files || []);
    if (!files.length) return;
    this.uploadingGallery.set(true);
    let remaining = files.length;
    files.forEach(file => {
      this.adminService.uploadTourMedia(file).subscribe({
        next: res => {
          if (res?.data?.url && !this.formData.gallery.some(g => g.url === res.data.url)) {
            this.formData.gallery.push({ url: res.data.url, title: '' });
          }
          remaining--;
          if (remaining <= 0) {
            this.uploadingGallery.set(false);
            this.showToast('Gallery photo(s) uploaded!');
          }
        },
        error: () => {
          remaining--;
          if (remaining <= 0) this.uploadingGallery.set(false);
        },
      });
    });
    input.value = '';
  }

  moveGalleryPhoto(fromIndex: number, toIndex: number): void {
    const list = this.formData.gallery;
    if (toIndex < 0 || toIndex >= list.length || fromIndex === toIndex) return;
    const [moved] = list.splice(fromIndex, 1);
    list.splice(toIndex, 0, moved);
  }

  enableGalleryDrag(index: number, event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, input, textarea, select, a')) {
      this.dragHandleGalleryIndex.set(null);
      return;
    }
    this.dragHandleGalleryIndex.set(index);
  }

  disableGalleryDrag(): void {
    if (this.draggedGalleryIndex() === null) {
      this.dragHandleGalleryIndex.set(null);
    }
  }

  onGalleryDragStart(index: number, event: DragEvent): void {
    this.draggedGalleryIndex.set(index);
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', String(index));
    }
  }

  onGalleryDragOver(index: number, event: DragEvent): void {
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'move';
    }
    if (this.dragOverGalleryIndex() !== index) {
      this.dragOverGalleryIndex.set(index);
    }
  }

  onGalleryDragLeave(index: number, event: DragEvent): void {
    const currentTarget = event.currentTarget as HTMLElement | null;
    const relatedTarget = event.relatedTarget as Node | null;
    if (currentTarget && relatedTarget && currentTarget.contains(relatedTarget)) {
      return;
    }
    if (this.dragOverGalleryIndex() === index) {
      this.dragOverGalleryIndex.set(null);
    }
  }

  onGalleryDrop(targetIndex: number, event: DragEvent): void {
    event.preventDefault();
    const fromIndex = this.draggedGalleryIndex();
    this.draggedGalleryIndex.set(null);
    this.dragOverGalleryIndex.set(null);
    this.dragHandleGalleryIndex.set(null);
    if (fromIndex !== null && fromIndex !== targetIndex) {
      this.moveGalleryPhoto(fromIndex, targetIndex);
    }
  }

  onGalleryDragEnd(): void {
    this.draggedGalleryIndex.set(null);
    this.dragOverGalleryIndex.set(null);
    this.dragHandleGalleryIndex.set(null);
  }

  onBrochureFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.uploadingBrochure.set(true);
    this.adminService.uploadTourMedia(file).subscribe({
      next: res => {
        this.uploadingBrochure.set(false);
        if (res?.data?.url) {
          this.formData.brochure_url = res.data.url;
          this.showToast('Package flyer / brochure uploaded!');
        }
        input.value = '';
      },
      error: err => {
        this.uploadingBrochure.set(false);
        this.showToast(err?.error?.message || 'Failed to upload brochure.', 'danger');
        input.value = '';
      },
    });
  }

  removeItineraryDay(index: number): void {
    this.formData.itineraries.splice(index, 1);
    this.formData.itineraries.forEach((item, i) => (item.day_number = i + 1));
  }

  addBatch(): void {
    const daysAhead = 14 + this.formData.batches.length * 14;
    const start = new Date(Date.now() + daysAhead * 86400 * 1000);
    const end = new Date(start.getTime() + Math.max(0, (Number(this.formData.duration_days) || 5) - 1) * 86400 * 1000);
    const toYmd = (d: Date) => d.toISOString().split('T')[0];
    const seats = Number(this.formData.group_size_max) || 20;

    this.formData.batches.push({
      start_date: toYmd(start),
      end_date: toYmd(end),
      total_seats: seats,
      available_seats: seats,
      price_override: null,
      guide_name: '',
      status: 'open',
    });
  }

  removeBatch(index: number): void {
    this.formData.batches.splice(index, 1);
  }

  addExtraService(): void {
    this.formData.extra_services.push({
      name: '',
      description: '',
      price: 30,
      icon: 'assets/user/img/tour/details/icon-1.svg',
    });
  }

  removeExtraService(index: number): void {
    this.formData.extra_services.splice(index, 1);
  }

  loadPresetExtraServices(): void {
    this.formData.extra_services = [
      {
        name: 'Airport transfers',
        description: 'Private chauffeur pickup and drop-off directly from the airport terminal.',
        price: 30,
        icon: 'assets/user/img/tour/details/icon-1.svg',
      },
      {
        name: 'Souvenir package',
        description: 'Curated local artisan crafts and keepsake box delivered to your hotel.',
        price: 30,
        icon: 'assets/user/img/tour/details/icon-2.svg',
      },
      {
        name: 'Photography',
        description: 'Professional travel photographer & drone highlight reel of your trip.',
        price: 30,
        icon: 'assets/user/img/tour/details/icon-3.svg',
      },
      {
        name: 'Childcare services',
        description: 'Certified family-friendly care support during guided excursions.',
        price: 30,
        icon: 'assets/user/img/tour/details/icon-4.svg',
      },
    ];
  }

  private toDateTimeLocal(val: string): string {
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return String(val).slice(0, 16);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  trackByIndex(index: number): number {
    return index;
  }

  loadDestinations(): void {
    this.adminService.getDestinations().subscribe(res => {
      if (res?.data) {
        this.destinations.set(res.data);
      }
    });
  }

  loadTours(force = false): void {
    this.loading.set(this.adminService.tours().length === 0 || force);
    const req$ = this.isSuperAdmin()
      ? this.adminService.getTours(force)
      : this.adminService.getAgencyTours(force);

    req$.subscribe({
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
    this.activeModalTab.set('basic');
    this.onOptionDragEnd();
    this.onDayDragEnd();
    this.formError.set('');
    this.newGalleryUrl = '';
    this.newHighlightText = '';
    this.newInclusionText = '';
    this.newExclusionText = '';
    this.formData = this.createEmptyForm();
    const firstDest = this.destinations()[0];
    if (firstDest) {
      this.formData.destination_id = firstDest.id;
    }
    this.formModalOpen.set(true);
    document.body.style.overflow = 'hidden';
  }

  openEditModal(tour: any): void {
    this.isEditMode.set(true);
    this.activeModalTab.set('basic');
    this.onOptionDragEnd();
    this.onDayDragEnd();
    this.formError.set('');
    this.newGalleryUrl = '';
    this.newHighlightText = '';
    this.newInclusionText = '';
    this.newExclusionText = '';

    const toDateStr = (val: any) => (val ? String(val).slice(0, 10) : '');

    this.formData = {
      id: tour.id,
      title: tour.title || '',
      destination_id: tour.destination_id || tour.destination?.id || null,
      category: tour.category || 'Adventure',
      difficulty: tour.difficulty || 'Moderate',
      duration_days: Number(tour.duration_days ?? 5),
      duration_nights: Number(tour.duration_nights ?? 4),
      group_size_min: Number(tour.group_size_min ?? 1),
      group_size_max: Number(tour.group_size_max ?? 20),
      base_price: Number(tour.base_price ?? 0),
      discount_price: tour.discount_price !== null && tour.discount_price !== undefined ? Number(tour.discount_price) : null,
      meeting_point: tour.meeting_point || '',
      live_guide_languages: typeof tour.live_guide === 'string' && tour.live_guide.trim() !== ''
        ? tour.live_guide.split(',').map((s: string) => s.trim()).filter(Boolean)
        : [],
      mobile_ticket: tour.mobile_ticket ?? 'Yes (QR Pass)',
      cover_image: tour.cover_image || '',
      brochure_url: tour.brochure_url || '',
      gallery: Array.isArray(tour.gallery)
        ? tour.gallery
            .map((g: any) =>
              typeof g === 'string'
                ? { url: g.trim(), title: '' }
                : { url: String(g?.url || '').trim(), title: String(g?.title || '').trim() }
            )
            .filter((g: { url: string; title: string }) => g.url !== '')
        : [],
      overview: tour.overview || '',
      highlights: Array.isArray(tour.highlights) ? [...tour.highlights] : [],
      show_highlights: tour.show_highlights !== undefined && tour.show_highlights !== null ? !!tour.show_highlights : true,
      inclusions: Array.isArray(tour.inclusions) ? [...tour.inclusions] : [],
      exclusions: Array.isArray(tour.exclusions) ? [...tour.exclusions] : [],
      cancellation_policy: tour.cancellation_policy ?? 'You can cancel free of charge up to 48 hours before your scheduled departure for a 100% refund. Cancellations within 48 hours may be rescheduled to another available batch subject to seat availability.',
      show_cancellation_policy: tour.show_cancellation_policy !== undefined && tour.show_cancellation_policy !== null ? !!tour.show_cancellation_policy : true,
      faqs: Array.isArray(tour.faqs)
        ? tour.faqs
            .map((f: any) => ({
              question: String(f?.question ?? f?.q ?? '').trim(),
              answer: String(f?.answer ?? f?.a ?? '').trim(),
            }))
            .filter((f: { question: string; answer: string }) => f.question !== '')
        : [],
      show_faqs: tour.show_faqs !== undefined && tour.show_faqs !== null ? !!tour.show_faqs : true,
      extra_services: Array.isArray(tour.extra_services)
        ? tour.extra_services.map((s: any) => ({
            name: s.name || '',
            description: s.description || '',
            price: Number(s.price ?? 0),
            icon: s.icon || 'assets/user/img/tour/details/icon-1.svg',
          }))
        : [],
      package_options: Array.isArray(tour.package_options)
        ? tour.package_options.map((opt: any) => ({
            name: opt.name || '',
            price_per_pax: Number(opt.price_per_pax ?? 0),
            min_pax: opt.min_pax ? Number(opt.min_pax) : null,
            badge: opt.badge || '',
            stays: Array.isArray(opt.stays)
              ? opt.stays.map((st: any) => ({
                  area: st.area || '',
                  nights: Number(st.nights ?? 1),
                  hotel_name: st.hotel_name || '',
                }))
              : [],
          }))
        : [],
      itineraries: Array.isArray(tour.itineraries)
        ? tour.itineraries.map((it: any, idx: number) => ({
            day_number: Number(it.day_number ?? idx + 1),
            title: it.title || '',
            description: it.description || '',
            meal_plan: it.meal_plan || '',
            hotel_name: it.hotel_name || '',
            activitiesText: Array.isArray(it.activities) ? it.activities.join('\n') : '',
          }))
        : [],
      batches: Array.isArray(tour.batches)
        ? tour.batches.map((b: any) => ({
            id: b.id,
            start_date: toDateStr(b.start_date),
            end_date: toDateStr(b.end_date),
            total_seats: Number(b.total_seats ?? tour.group_size_max ?? 20),
            available_seats: Number(b.available_seats ?? b.total_seats ?? 20),
            price_override: b.price_override !== null && b.price_override !== undefined ? Number(b.price_override) : null,
            guide_name: b.guide_name || '',
            status: b.status || 'open',
          }))
        : [],
      status: tour.status || 'active',
      launch_at: tour.launch_at ? this.toDateTimeLocal(tour.launch_at) : '',
      is_featured: !!tour.is_featured,
    };
    this.formModalOpen.set(true);
    document.body.style.overflow = 'hidden';
  }

  closeFormModal(): void {
    this.formModalOpen.set(false);
    this.formError.set('');
    document.body.style.overflow = '';
  }

  get lowestOptionPrice(): number | null {
    const prices = (this.formData.package_options || [])
      .filter(o => o.name.trim() !== '' && o.price_per_pax !== null && o.price_per_pax !== undefined && Number(o.price_per_pax) >= 0)
      .map(o => Number(o.price_per_pax));
    return prices.length > 0 ? Math.min(...prices) : null;
  }

  submitForm(): void {
    if (!this.formData.title.trim()) {
      this.formError.set('Tour package title is required.');
      return;
    }

    const optMin = this.lowestOptionPrice;
    const rawBase = this.formData.base_price;
    const effectiveBase =
      rawBase !== null && rawBase !== undefined && String(rawBase) !== '' && Number(rawBase) >= 0
        ? Number(rawBase)
        : optMin;

    if (effectiveBase === null || effectiveBase < 0) {
      this.formError.set('Please enter a Base Price ($ USD) or add at least one Package Option with a price.');
      return;
    }

    this.saving.set(true);
    this.formError.set('');

    const payload: any = {
      title: this.formData.title.trim(),
      destination_id: this.formData.destination_id,
      category: this.formData.category,
      difficulty: this.formData.difficulty,
      duration_days: Number(this.formData.duration_days) || 1,
      duration_nights: Number(this.formData.duration_nights) || 0,
      group_size_min: Number(this.formData.group_size_min) || 1,
      group_size_max: Number(this.formData.group_size_max) || 20,
      base_price: effectiveBase,
      discount_price: this.formData.discount_price ? Number(this.formData.discount_price) : null,
      meeting_point: this.formData.meeting_point.trim(),
      live_guide: this.formData.live_guide_languages.map(l => l.trim()).filter(Boolean).join(', '),
      mobile_ticket: (this.formData.mobile_ticket || '').trim(),
      cover_image: this.formData.cover_image.trim() || undefined,
      brochure_url: this.formData.brochure_url.trim() || null,
      gallery: this.formData.gallery
        .filter(g => g.url && g.url.trim() !== '')
        .map(g => ({ url: g.url.trim(), title: (g.title || '').trim() })),
      overview: this.formData.overview.trim(),
      highlights: this.formData.highlights.map(h => h.trim()).filter(Boolean),
      show_highlights: !!this.formData.show_highlights,
      inclusions: this.formData.inclusions.map(i => i.trim()).filter(Boolean),
      exclusions: this.formData.exclusions.map(e => e.trim()).filter(Boolean),
      cancellation_policy: (this.formData.cancellation_policy || '').trim(),
      show_cancellation_policy: !!this.formData.show_cancellation_policy,
      faqs: this.formData.faqs
        .filter(f => f.question.trim() !== '')
        .map(f => ({ question: f.question.trim(), answer: (f.answer || '').trim() })),
      show_faqs: !!this.formData.show_faqs,
      extra_services: this.formData.extra_services
        .filter(s => s.name.trim() !== '')
        .map(s => ({
          name: s.name.trim(),
          description: (s.description || '').trim(),
          price: Number(s.price) || 0,
          icon: s.icon || 'assets/user/img/tour/details/icon-1.svg',
        })),
      package_options: this.formData.package_options
        .filter(opt => opt.name.trim() !== '')
        .map(opt => ({
          name: opt.name.trim(),
          price_per_pax: Number(opt.price_per_pax) || 0,
          min_pax: opt.min_pax ? Number(opt.min_pax) : null,
          badge: (opt.badge || '').trim() || null,
          stays: (opt.stays || [])
            .filter(st => st.hotel_name.trim() !== '')
            .map(st => ({
              area: (st.area || '').trim(),
              nights: Number(st.nights) || 1,
              hotel_name: st.hotel_name.trim(),
            })),
        })),
      itineraries: this.formData.itineraries
        .filter(it => it.title.trim() !== '')
        .map((it, idx) => ({
          day_number: idx + 1,
          title: it.title.trim(),
          description: (it.description || '').trim(),
          meal_plan: (it.meal_plan || '').trim() || null,
          hotel_name: (it.hotel_name || '').trim() || null,
          activities: (it.activitiesText || '')
            .split('\n')
            .map(line => line.replace(/^[•\-*]\s*/, '').trim())
            .filter(Boolean),
        })),
      batches: this.formData.batches
        .filter(b => b.start_date)
        .map(b => ({
          id: b.id,
          start_date: b.start_date,
          end_date: b.end_date || null,
          total_seats: Number(b.total_seats) || Number(this.formData.group_size_max) || 20,
          available_seats: Number(b.available_seats ?? b.total_seats) || Number(this.formData.group_size_max) || 20,
          price_override: b.price_override ? Number(b.price_override) : null,
          guide_name: (b.guide_name || '').trim() || null,
          status: b.status || 'open',
        })),
      status: this.formData.status,
      launch_at: this.formData.status === 'coming_soon' && this.formData.launch_at ? this.formData.launch_at : null,
    };

    if (this.isSuperAdmin()) {
      payload.is_featured = this.formData.is_featured;
    }

    const req$ = this.isEditMode() && this.formData.id
      ? this.adminService.updateTourFull(this.formData.id, payload, this.isSuperAdmin())
      : this.adminService.createTour(payload, this.isSuperAdmin());

    req$.subscribe({
      next: res => {
        this.saving.set(false);
        this.closeFormModal();
        this.showToast(
          res?.message || (this.isEditMode() ? 'Tour package updated successfully!' : 'Tour package created successfully!')
        );
        this.loadTours();
      },
      error: err => {
        this.saving.set(false);
        this.formError.set(err?.error?.message || 'Failed to save tour package. Please check the fields.');
      },
    });
  }

  async openDeleteModal(tour: any): Promise<void> {
    if (this.deleting()) return;
    const confirmed = await this.swal.confirmDelete(
      `Are you sure you want to delete "${tour.title}"?`,
      'Delete Tour Package?'
    );
    if (!confirmed) return;

    this.tourToDelete.set(tour);
    this.confirmDelete();
  }

  closeDeleteModal(): void {
    this.deleteModalOpen.set(false);
    this.tourToDelete.set(null);
  }

  confirmDelete(): void {
    const tour = this.tourToDelete();
    if (!tour) return;

    this.deleting.set(true);
    this.adminService.deleteTour(tour.id, this.isSuperAdmin()).subscribe({
      next: res => {
        this.deleting.set(false);
        this.closeDeleteModal();
        this.showToast(res?.message || 'Tour package deleted successfully.');
        this.loadTours();
      },
      error: err => {
        this.deleting.set(false);
        this.closeDeleteModal();
        this.showToast(err?.error?.message || 'Failed to delete tour package.', 'danger');
      },
    });
  }
}
