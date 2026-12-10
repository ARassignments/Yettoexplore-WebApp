import { Component, OnInit, OnDestroy, HostListener, ViewChild, ElementRef, NgZone, signal, computed } from '@angular/core';
import { CommonModule, Location } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { TourService, TourPaginationMeta, TourQueryParams } from '../../services/tour.service';
import { Tour, Destination } from '../../core/models/tour.model';

export interface SortOption {
  value: string;
  label: string;
}

@Component({
  selector: 'app-tours',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './tours.component.html',
  styleUrl: './tours.component.css'
})
export class ToursComponent implements OnInit, OnDestroy {
  @ViewChild('mapCol') mapColRef?: ElementRef<HTMLElement>;
  @ViewChild('mapPanel') mapPanelRef?: ElementRef<HTMLElement>;
  private stickyRafId: number | null = null;
  private lastStickyY = -1;
  private filterDebounceTimer: any = null;

  // Server-paginated tours & metadata
  tours = signal<Tour[]>([]);
  destinations = signal<Destination[]>([]);
  countries = signal<any[]>([]);
  cities = signal<any[]>([]);
  isLoading = signal<boolean>(true);

  // Hero "Where" Country -> City dropdown
  whereDropdownOpen = signal<boolean>(false);

  // Hero "Date" Togo-style Calendar Range Picker
  calendarOpen = signal<boolean>(false);
  calendarMonth = signal<Date>(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  startDate = signal<Date | null>(null);
  endDate = signal<Date | null>(null);
  hoverDate = signal<Date | null>(null);
  readonly weekDays = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

  // Hero "Who" Travelers Dropdown (Adults / Children / Infants + Class)
  whoDropdownOpen = signal<boolean>(false);
  adultsCount = signal<number>(1);
  childrenCount = signal<number>(0);
  infantsCount = signal<number>(0);
  travelClass = signal<string>('Standard');
  readonly travelClasses = ['Standard', 'Comfort', 'Luxury', 'Private VIP'];
  meta = signal<TourPaginationMeta>({
    current_page: 1,
    last_page: 1,
    per_page: 9,
    total: 0,
    from: 0,
    to: 0,
  });

  // View mode: Grid (tour-grid.html) or List (tour-list.html) + Sticky Map
  viewMode = signal<'grid' | 'list'>('grid');
  mapOpen = signal<boolean>(false);
  selectedMapTour = signal<Tour | null>(null);

  // Top hero search bar
  searchQuery = signal<string>('');
  travelDate = signal<string>('');
  guestsCount = signal<number | null>(null);

  // Global catalog price bounds (from backend price_range)
  priceBounds = signal<{ min: number; max: number }>({ min: 0, max: 5000 });

  priceStep = computed(() => {
    const max = this.priceBounds().max;
    if (max > 20000) return 500;
    if (max > 5000) return 100;
    if (max > 1000) return 50;
    return 10;
  });

  // Active Min / Max slider values (null = full catalog range)
  minPrice = signal<number | null>(null);
  maxPrice = signal<number | null>(null);

  sliderMin = computed(() => this.minPrice() ?? this.priceBounds().min);
  sliderMax = computed(() => this.maxPrice() ?? this.priceBounds().max);

  sliderMinPercent = computed(() => {
    const { min, max } = this.priceBounds();
    if (max <= min) return 0;
    return Math.min(100, Math.max(0, ((this.sliderMin() - min) / (max - min)) * 100));
  });

  sliderMaxPercent = computed(() => {
    const { min, max } = this.priceBounds();
    if (max <= min) return 100;
    return Math.min(100, Math.max(0, ((this.sliderMax() - min) / (max - min)) * 100));
  });

  // Sidebar filters
  selectedDestinationIds = signal<number[]>([]);
  selectedCategories = signal<string[]>([]);
  selectedDifficulties = signal<string[]>([]);
  selectedDurations = signal<string[]>([]);

  // Sort dropdown (Angular-owned so nice-select cannot hijack it)
  sortDropdownOpen = signal<boolean>(false);
  sortBy = signal<string>('popular');
  readonly sortOptions: SortOption[] = [
    { value: 'popular', label: 'Popular' },
    { value: 'best_seller', label: 'Best seller' },
    { value: 'newest', label: 'Newest' },
    { value: 'price_low', label: 'Price: Low to High' },
    { value: 'price_high', label: 'Price: High to Low' },
    { value: 'title_asc', label: 'Title: A to Z' },
    { value: 'title_desc', label: 'Title: Z to A' },
  ];

  currentSortLabel = computed(() =>
    this.sortOptions.find(o => o.value === this.sortBy())?.label || 'Popular'
  );

  // Server-side pagination state
  currentPage = signal<number>(1);
  readonly pageSize = 9;

  totalPages = computed(() => Math.max(1, this.meta().last_page));
  totalItems = computed(() => this.meta().total);

  visiblePages = computed<(number | string)[]>(() => {
    const total = this.totalPages();
    const current = this.currentPage();
    if (total <= 7) {
      return Array.from({ length: total }, (_, i) => i + 1);
    }
    const pages: (number | string)[] = [1];
    if (current > 3) pages.push('...');
    const start = Math.max(2, current - 1);
    const end = Math.min(total - 1, current + 1);
    for (let i = start; i <= end; i++) pages.push(i);
    if (current < total - 2) pages.push('...');
    pages.push(total);
    return pages;
  });

  // Wishlist toggle & per-card image slider active index
  wishlistIds = signal<number[]>([]);
  cardSlideIndex = signal<Record<number, number>>({});

  // Pointer drag/swipe state per card
  private dragTourId: number | null = null;
  private dragStartX = 0;
  dragOffsetPx = signal<Record<number, number>>({});

  private readonly fallbackGallery = [
    'assets/user/img/tour/home-9/thumb-1.jpg',
    'assets/user/img/tour/home-9/thumb-2.jpg',
    'assets/user/img/tour/home-9/thumb-3.jpg',
    'assets/user/img/tour/home-9/thumb-4.jpg',
  ];

  // Sidebar collapsible widgets state
  openWidgets = signal<Record<string, boolean>>({
    price: true,
    destinations: true,
    styles: true,
    difficulty: true,
    duration: true,
  });

  readonly categories = ['Adventure', 'Luxury', 'Cultural', 'Family', 'Trekking', 'Honeymoon'];
  readonly difficulties = ['Easy', 'Moderate', 'Challenging', 'Strenuous'];
  readonly durations = [
    { key: '1-3', label: '1 - 3 days' },
    { key: '4-6', label: '4 - 6 days' },
    { key: '7+', label: '7+ days' },
  ];

  hasActiveFilters = computed(() =>
    !!this.searchQuery().trim() ||
    (this.minPrice() !== null && this.minPrice()! > this.priceBounds().min) ||
    (this.maxPrice() !== null && this.maxPrice()! < this.priceBounds().max) ||
    this.selectedDestinationIds().length > 0 ||
    this.selectedCategories().length > 0 ||
    this.selectedDifficulties().length > 0 ||
    this.selectedDurations().length > 0 ||
    (this.guestsCount() !== null && Number(this.guestsCount()) > 0)
  );

  activeMapTour = computed<Tour | null>(() => {
    return this.selectedMapTour() || this.tours()[0] || null;
  });

  // Grouped Countries -> Cities for the "Where" dropdown (filtered by searchQuery)
  groupedLocations = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const countryList = this.countries();
    const cityList = this.cities();

    return countryList
      .map(c => {
        const countryCities = cityList.filter(ct => Number(ct.country_id) === Number(c.id));
        if (!q) {
          return { country: c, cities: countryCities };
        }
        const countryMatches = (c.name || '').toLowerCase().includes(q);
        const matchingCities = countryMatches
          ? countryCities
          : countryCities.filter(ct => (ct.name || '').toLowerCase().includes(q));
        return { country: c, cities: matchingCities, matches: countryMatches || matchingCities.length > 0 };
      })
      .filter((g: any) => !q || g.matches);
  });

  formattedDateRange = computed(() => {
    const s = this.startDate();
    const e = this.endDate();
    const fmt = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    if (s && e) return `${fmt(s)} - ${fmt(e)}`;
    if (s) return `${fmt(s)} - ...`;
    return '';
  });

  totalTravelers = computed(() => this.adultsCount() + this.childrenCount() + this.infantsCount());

  formattedWhoSummary = computed(() => {
    const a = this.adultsCount();
    const c = this.childrenCount();
    const i = this.infantsCount();
    const total = a + c + i;
    if (c === 0 && i === 0) {
      return `${a} ${a === 1 ? 'adult' : 'adults'} · ${this.travelClass()}`;
    }
    return `${total} guests · ${this.travelClass()}`;
  });

  calendarMonthsView = computed(() => {
    const base = this.calendarMonth();
    const next = new Date(base.getFullYear(), base.getMonth() + 1, 1);
    return [this.buildMonthGrid(base), this.buildMonthGrid(next)];
  });

  activeMapEmbedUrl = computed<SafeResourceUrl>(() => {
    const t = this.activeMapTour();
    const parts = [
      t?.destination?.name,
      t?.destination?.city,
      t?.destination?.country,
    ].filter(Boolean);
    const query = parts.length > 0 ? parts.join(', ') : (t?.meeting_point || 'Islamabad, Pakistan');
    const url = `https://maps.google.com/maps?q=${encodeURIComponent(query)}&t=&z=10&ie=UTF8&iwloc=&output=embed`;
    return this.sanitizer.bypassSecurityTrustResourceUrl(url);
  });

  constructor(
    private tourService: TourService,
    private route: ActivatedRoute,
    private router: Router,
    private location: Location,
    private sanitizer: DomSanitizer,
    private ngZone: NgZone
  ) {}

  ngOnDestroy(): void {
    this.stopStickyLoop();
    if (this.filterDebounceTimer) clearTimeout(this.filterDebounceTimer);
  }

  @HostListener('document:click')
  closeDropdowns(): void {
    if (this.sortDropdownOpen()) this.sortDropdownOpen.set(false);
    if (this.whereDropdownOpen()) this.whereDropdownOpen.set(false);
    if (this.calendarOpen()) this.calendarOpen.set(false);
    if (this.whoDropdownOpen()) this.whoDropdownOpen.set(false);
  }

  ngOnInit(): void {
    this.tourService.getDestinations().subscribe({
      next: res => this.destinations.set(res.data || []),
      error: () => this.destinations.set([]),
    });
    this.tourService.getCountries().subscribe({
      next: res => this.countries.set(res.data || []),
      error: () => this.countries.set([]),
    });
    this.tourService.getCities().subscribe({
      next: res => this.cities.set(res.data || []),
      error: () => this.cities.set([]),
    });

    // Hydrate initial filter/page state from URL query params
    const params = this.route.snapshot.queryParams;
    if (params['search']) this.searchQuery.set(params['search']);
    if (params['destination_ids']) {
      this.selectedDestinationIds.set(
        String(params['destination_ids']).split(',').map(Number).filter(n => !isNaN(n) && n > 0)
      );
    } else if (params['destination_id']) {
      this.selectedDestinationIds.set([Number(params['destination_id'])]);
    }
    if (params['categories']) {
      this.selectedCategories.set(String(params['categories']).split(',').filter(Boolean));
    } else if (params['category']) {
      this.selectedCategories.set([params['category']]);
    }
    if (params['difficulties']) {
      this.selectedDifficulties.set(String(params['difficulties']).split(',').filter(Boolean));
    }
    if (params['durations']) {
      this.selectedDurations.set(String(params['durations']).split(',').filter(Boolean));
    }
    if (params['min_price'] !== undefined && params['min_price'] !== '') {
      this.minPrice.set(Number(params['min_price']));
    }
    if (params['max_price'] !== undefined && params['max_price'] !== '') {
      this.maxPrice.set(Number(params['max_price']));
    }
    if (params['guests']) this.guestsCount.set(Number(params['guests']));
    if (params['sort']) this.sortBy.set(params['sort']);
    if (params['view'] === 'list') this.viewMode.set('list');
    if (params['page']) this.currentPage.set(Math.max(1, Number(params['page']) || 1));

    this.fetchTours(false);
  }

  private buildApiQuery(): TourQueryParams {
    const query: TourQueryParams = {
      page: this.currentPage(),
      per_page: this.pageSize,
      sort_by: this.sortBy(),
    };
    if (this.searchQuery().trim()) query.search = this.searchQuery().trim();
    if (this.selectedDestinationIds().length > 0) {
      query.destination_ids = this.selectedDestinationIds().join(',');
    }
    if (this.selectedCategories().length > 0) {
      query.categories = this.selectedCategories().join(',');
    }
    if (this.selectedDifficulties().length > 0) {
      query.difficulties = this.selectedDifficulties().join(',');
    }
    if (this.selectedDurations().length > 0) {
      query.durations = this.selectedDurations().join(',');
    }
    if (this.minPrice() !== null && this.minPrice()! > this.priceBounds().min) {
      query.min_price = this.minPrice()!;
    }
    if (this.maxPrice() !== null && this.maxPrice()! < this.priceBounds().max) {
      query.max_price = this.maxPrice()!;
    }
    if (this.guestsCount() && Number(this.guestsCount()) > 0) {
      query.guests = Number(this.guestsCount());
    }
    return query;
  }

  private syncUrlQueryParams(): void {
    const qp: Record<string, any> = {};
    if (this.currentPage() > 1) qp['page'] = this.currentPage();
    if (this.searchQuery().trim()) qp['search'] = this.searchQuery().trim();
    if (this.selectedDestinationIds().length > 0) qp['destination_ids'] = this.selectedDestinationIds().join(',');
    if (this.selectedCategories().length > 0) qp['categories'] = this.selectedCategories().join(',');
    if (this.selectedDifficulties().length > 0) qp['difficulties'] = this.selectedDifficulties().join(',');
    if (this.selectedDurations().length > 0) qp['durations'] = this.selectedDurations().join(',');
    if (this.minPrice() !== null && this.minPrice()! > this.priceBounds().min) qp['min_price'] = this.minPrice();
    if (this.maxPrice() !== null && this.maxPrice()! < this.priceBounds().max) qp['max_price'] = this.maxPrice();
    if (this.guestsCount() && Number(this.guestsCount()) > 0) qp['guests'] = this.guestsCount();
    if (this.sortBy() !== 'popular') qp['sort'] = this.sortBy();
    if (this.viewMode() === 'list') qp['view'] = 'list';

    const urlTree = this.router.createUrlTree([], {
      relativeTo: this.route,
      queryParams: qp,
    });
    this.location.replaceState(this.router.serializeUrl(urlTree));
  }

  fetchTours(updateUrl = true): void {
    if (updateUrl) {
      this.syncUrlQueryParams();
    }
    this.isLoading.set(true);
    this.tourService.getTours(this.buildApiQuery()).subscribe({
      next: res => {
        const list = res.data || [];
        this.tours.set(list);
        if (res.meta) {
          this.meta.set(res.meta);
          if (res.meta.current_page !== this.currentPage()) {
            this.currentPage.set(res.meta.current_page);
          }
        } else {
          this.meta.set({
            current_page: 1,
            last_page: 1,
            per_page: this.pageSize,
            total: list.length,
            from: list.length ? 1 : 0,
            to: list.length,
          });
        }
        if (res.price_range && res.price_range.max > 0) {
          this.priceBounds.set(res.price_range);
        }
        this.isLoading.set(false);
      },
      error: () => {
        this.tours.set([]);
        this.isLoading.set(false);
      }
    });
  }

  private scheduleDebouncedFetch(): void {
    if (this.filterDebounceTimer) clearTimeout(this.filterDebounceTimer);
    this.filterDebounceTimer = setTimeout(() => {
      this.currentPage.set(1);
      this.fetchTours(true);
    }, 280);
  }

  onSearchInput(value: string): void {
    this.searchQuery.set(value);
    this.scheduleDebouncedFetch();
  }

  onGuestsInput(value: any): void {
    this.guestsCount.set(value ? +value : null);
    this.scheduleDebouncedFetch();
  }

  onSearchSubmit(): void {
    if (this.filterDebounceTimer) clearTimeout(this.filterDebounceTimer);
    this.whereDropdownOpen.set(false);
    this.calendarOpen.set(false);
    this.whoDropdownOpen.set(false);
    this.currentPage.set(1);
    this.fetchTours(true);
  }

  // ── "Where" Country -> City Dropdown Actions ──
  openWhereDropdown(event: Event): void {
    event.stopPropagation();
    this.calendarOpen.set(false);
    this.whoDropdownOpen.set(false);
    this.sortDropdownOpen.set(false);
    this.whereDropdownOpen.set(true);
  }

  // ── "Who" Travelers Dropdown Actions ──
  toggleWhoDropdown(event: Event): void {
    event.stopPropagation();
    this.whereDropdownOpen.set(false);
    this.calendarOpen.set(false);
    this.sortDropdownOpen.set(false);
    this.whoDropdownOpen.update(v => !v);
  }

  adjustAdults(delta: number, event: Event): void {
    event.stopPropagation();
    this.adultsCount.update(v => Math.min(30, Math.max(1, v + delta)));
  }

  adjustChildren(delta: number, event: Event): void {
    event.stopPropagation();
    this.childrenCount.update(v => Math.min(20, Math.max(0, v + delta)));
  }

  adjustInfants(delta: number, event: Event): void {
    event.stopPropagation();
    this.infantsCount.update(v => Math.min(10, Math.max(0, v + delta)));
  }

  applyTravelers(event: Event): void {
    event.stopPropagation();
    const total = this.totalTravelers();
    this.guestsCount.set(total > 1 ? total : null);
    this.whoDropdownOpen.set(false);
    this.currentPage.set(1);
    this.fetchTours(true);
  }

  selectWhereLocation(name: string, event: Event): void {
    event.stopPropagation();
    this.searchQuery.set(name);
    this.whereDropdownOpen.set(false);
    this.currentPage.set(1);
    this.fetchTours(true);
  }

  // ── Togo-Style Interactive Calendar Range Picker ──
  toggleCalendar(event: Event): void {
    event.stopPropagation();
    this.whereDropdownOpen.set(false);
    this.whoDropdownOpen.set(false);
    this.sortDropdownOpen.set(false);
    this.calendarOpen.update(v => !v);
  }

  prevCalendarMonth(event: Event): void {
    event.stopPropagation();
    const cur = this.calendarMonth();
    this.calendarMonth.set(new Date(cur.getFullYear(), cur.getMonth() - 1, 1));
  }

  nextCalendarMonth(event: Event): void {
    event.stopPropagation();
    const cur = this.calendarMonth();
    this.calendarMonth.set(new Date(cur.getFullYear(), cur.getMonth() + 1, 1));
  }

  private buildMonthGrid(monthDate: Date): { label: string; cells: (Date | null)[] } {
    const year = monthDate.getFullYear();
    const month = monthDate.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (Date | null)[] = [];
    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));
    const label = monthDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    return { label, cells };
  }

  isPastDate(d: Date): boolean {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return d.getTime() < today.getTime();
  }

  isSameDay(a: Date | null, b: Date | null): boolean {
    if (!a || !b) return false;
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  }

  isInRange(d: Date): boolean {
    const s = this.startDate();
    const e = this.endDate() || this.hoverDate();
    if (!s || !e) return false;
    const t = d.getTime();
    const min = Math.min(s.getTime(), e.getTime());
    const max = Math.max(s.getTime(), e.getTime());
    return t > min && t < max;
  }

  selectCalendarDay(d: Date, event: Event): void {
    event.stopPropagation();
    if (this.isPastDate(d)) return;
    const s = this.startDate();
    const e = this.endDate();
    if (!s || (s && e)) {
      this.startDate.set(d);
      this.endDate.set(null);
    } else if (d.getTime() < s.getTime()) {
      this.endDate.set(s);
      this.startDate.set(d);
    } else {
      this.endDate.set(d);
    }
  }

  clearDates(event: Event): void {
    event.stopPropagation();
    this.startDate.set(null);
    this.endDate.set(null);
    this.travelDate.set('');
  }

  applyDates(event: Event): void {
    event.stopPropagation();
    this.travelDate.set(this.formattedDateRange());
    this.calendarOpen.set(false);
  }

  onMinSliderChange(value: number): void {
    const num = Number(value);
    const maxVal = this.sliderMax();
    const clamped = Math.min(num, maxVal);
    this.minPrice.set(clamped <= this.priceBounds().min ? null : clamped);
    this.scheduleDebouncedFetch();
  }

  onMaxSliderChange(value: number): void {
    const num = Number(value);
    const minVal = this.sliderMin();
    const clamped = Math.max(num, minVal);
    this.maxPrice.set(clamped >= this.priceBounds().max ? null : clamped);
    this.scheduleDebouncedFetch();
  }

  toggleSortDropdown(event: Event): void {
    event.stopPropagation();
    this.sortDropdownOpen.update(v => !v);
  }

  selectSort(value: string, event: Event): void {
    event.stopPropagation();
    this.sortBy.set(value);
    this.sortDropdownOpen.set(false);
    this.currentPage.set(1);
    this.fetchTours(true);
  }

  setViewMode(mode: 'grid' | 'list'): void {
    this.viewMode.set(mode);
    this.syncUrlQueryParams();
  }

  openTourOnMap(tour: Tour, event?: Event): void {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    this.selectedMapTour.set(tour);
    this.mapOpen.set(true);
    this.startStickyLoop();
  }

  toggleMapPanel(): void {
    if (!this.mapOpen() && !this.selectedMapTour()) {
      const first = this.tours()[0] || null;
      this.selectedMapTour.set(first);
    }
    const next = !this.mapOpen();
    this.mapOpen.set(next);
    if (next) {
      this.startStickyLoop();
    } else {
      this.stopStickyLoop();
    }
  }

  closeMapPanel(): void {
    this.mapOpen.set(false);
    this.stopStickyLoop();
  }

  /**
   * Keeps the map panel smoothly glued to the viewport even when Togo's GSAP
   * ScrollSmoother transforms #has-smooth-wrap (which disables native CSS sticky).
   */
  private startStickyLoop(): void {
    if (this.stickyRafId !== null) return;
    this.lastStickyY = -1;

    this.ngZone.runOutsideAngular(() => {
      const tick = () => {
        if (!this.mapOpen()) {
          this.stopStickyLoop();
          return;
        }

        const colEl = this.mapColRef?.nativeElement;
        const panelEl = this.mapPanelRef?.nativeElement;

        if (colEl && panelEl && window.innerWidth >= 1200) {
          const smoothWrap = document.getElementById('has-smooth-wrap');
          const hasTransform = smoothWrap && getComputedStyle(smoothWrap).transform !== 'none';

          if (hasTransform) {
            const colRect = colEl.getBoundingClientRect();
            const panelHeight = panelEl.offsetHeight;
            const stickyTop = 96;
            const maxOffset = Math.max(0, colRect.height - panelHeight);
            const targetY = Math.min(Math.max(0, stickyTop - colRect.top), maxOffset);

            if (Math.abs(targetY - this.lastStickyY) > 0.25) {
              this.lastStickyY = targetY;
              panelEl.style.transform = `translate3d(0, ${targetY}px, 0)`;
            }
          } else if (this.lastStickyY !== 0) {
            this.lastStickyY = 0;
            panelEl.style.transform = '';
          }
        }

        this.stickyRafId = requestAnimationFrame(tick);
      };

      this.stickyRafId = requestAnimationFrame(tick);
    });
  }

  private stopStickyLoop(): void {
    if (this.stickyRafId !== null) {
      cancelAnimationFrame(this.stickyRafId);
      this.stickyRafId = null;
    }
    const panelEl = this.mapPanelRef?.nativeElement;
    if (panelEl) {
      panelEl.style.transform = '';
    }
    this.lastStickyY = -1;
  }

  toggleWidget(key: string): void {
    this.openWidgets.update(state => ({ ...state, [key]: !state[key] }));
  }

  toggleDestination(id: number): void {
    this.selectedDestinationIds.update(list =>
      list.includes(id) ? list.filter(x => x !== id) : [...list, id]
    );
    this.currentPage.set(1);
    this.fetchTours(true);
  }

  toggleCategory(cat: string): void {
    this.selectedCategories.update(list =>
      list.includes(cat) ? list.filter(x => x !== cat) : [...list, cat]
    );
    this.currentPage.set(1);
    this.fetchTours(true);
  }

  toggleDifficulty(diff: string): void {
    this.selectedDifficulties.update(list =>
      list.includes(diff) ? list.filter(x => x !== diff) : [...list, diff]
    );
    this.currentPage.set(1);
    this.fetchTours(true);
  }

  toggleDuration(dur: string): void {
    this.selectedDurations.update(list =>
      list.includes(dur) ? list.filter(x => x !== dur) : [...list, dur]
    );
    this.currentPage.set(1);
    this.fetchTours(true);
  }

  toggleWishlist(id: number, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.wishlistIds.update(list =>
      list.includes(id) ? list.filter(x => x !== id) : [...list, id]
    );
  }

  isWishlisted(id: number): boolean {
    return this.wishlistIds().includes(id);
  }

  getTourImages(tour: Tour): string[] {
    const imgs: string[] = [];
    if (tour.cover_image) imgs.push(tour.cover_image);
    const gallery = (tour as any).gallery;
    if (Array.isArray(gallery)) {
      for (const g of gallery) {
        if (typeof g === 'string' && g.trim() && !imgs.includes(g)) {
          imgs.push(g);
        }
      }
    }
    let idx = (Number(tour.id) || 0) % this.fallbackGallery.length;
    while (imgs.length < 3) {
      const candidate = this.fallbackGallery[idx % this.fallbackGallery.length];
      if (!imgs.includes(candidate)) {
        imgs.push(candidate);
      }
      idx++;
    }
    return imgs.slice(0, 5);
  }

  getSlideIndex(tourId: number): number {
    return this.cardSlideIndex()[tourId] || 0;
  }

  setSlideIndex(tourId: number, index: number, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.cardSlideIndex.update(map => ({ ...map, [tourId]: index }));
  }

  prevSlide(tour: Tour, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    const total = this.getTourImages(tour).length;
    const current = this.getSlideIndex(tour.id);
    const next = (current - 1 + total) % total;
    this.cardSlideIndex.update(map => ({ ...map, [tour.id]: next }));
  }

  nextSlide(tour: Tour, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    const total = this.getTourImages(tour).length;
    const current = this.getSlideIndex(tour.id);
    const next = (current + 1) % total;
    this.cardSlideIndex.update(map => ({ ...map, [tour.id]: next }));
  }

  onPointerDown(tourId: number, event: PointerEvent): void {
    const target = event.target as HTMLElement;
    if (target.closest('button')) return;
    this.dragTourId = tourId;
    this.dragStartX = event.clientX;
  }

  onPointerMove(tourId: number, event: PointerEvent): void {
    if (this.dragTourId !== tourId) return;
    const dx = event.clientX - this.dragStartX;
    this.dragOffsetPx.update(map => ({ ...map, [tourId]: dx }));
  }

  onPointerUp(tour: Tour, event: PointerEvent): void {
    if (this.dragTourId !== tour.id) return;
    const dx = event.clientX - this.dragStartX;
    this.dragTourId = null;
    this.dragOffsetPx.update(map => ({ ...map, [tour.id]: 0 }));

    if (Math.abs(dx) >= 35) {
      const total = this.getTourImages(tour).length;
      const current = this.getSlideIndex(tour.id);
      const next = dx < 0 ? (current + 1) % total : (current - 1 + total) % total;
      this.cardSlideIndex.update(map => ({ ...map, [tour.id]: next }));
    }
  }

  onPointerCancel(tourId: number): void {
    if (this.dragTourId !== tourId) return;
    this.dragTourId = null;
    this.dragOffsetPx.update(map => ({ ...map, [tourId]: 0 }));
  }

  getTrackTransform(tourId: number): string {
    const idx = this.getSlideIndex(tourId);
    const offset = this.dragOffsetPx()[tourId] || 0;
    return `translateX(calc(-${idx * 100}% + ${offset}px))`;
  }

  isDragging(tourId: number): boolean {
    return this.dragTourId === tourId;
  }

  discountPercent(tour: Tour): number {
    if (!tour.discount_price || !tour.base_price || tour.discount_price >= tour.base_price) return 0;
    return Math.round(((tour.base_price - tour.discount_price) / tour.base_price) * 100);
  }

  goToPage(page: number): void {
    const target = Math.min(Math.max(1, page), this.totalPages());
    if (target === this.currentPage()) return;
    this.currentPage.set(target);
    this.fetchTours(true);
    window.scrollTo({ top: 320, behavior: 'smooth' });
  }

  resetFilters(): void {
    if (this.filterDebounceTimer) clearTimeout(this.filterDebounceTimer);
    this.searchQuery.set('');
    this.travelDate.set('');
    this.guestsCount.set(null);
    this.adultsCount.set(1);
    this.childrenCount.set(0);
    this.infantsCount.set(0);
    this.travelClass.set('Standard');
    this.minPrice.set(null);
    this.maxPrice.set(null);
    this.selectedDestinationIds.set([]);
    this.selectedCategories.set([]);
    this.selectedDifficulties.set([]);
    this.selectedDurations.set([]);
    this.sortBy.set('popular');
    this.currentPage.set(1);
    this.fetchTours(true);
  }
}
