import { Component, OnInit, OnDestroy, HostListener, ViewChild, ElementRef, NgZone, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TourService } from '../../services/tour.service';
import { BookingService } from '../../services/booking.service';
import { AuthService } from '../../services/auth.service';
import { ReviewService, TourReviewItem, TourReviewSummary } from '../../services/review.service';
import { WishlistService } from '../../services/wishlist.service';
import { TourBatch } from '../../core/models/tour.model';

@Component({
  selector: 'app-tour-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './tour-detail.component.html',
  styleUrl: './tour-detail.component.css'
})
export class TourDetailComponent implements OnInit, OnDestroy {
  @ViewChild('sidebarCol') sidebarColRef?: ElementRef<HTMLElement>;
  @ViewChild('sidebarPanel') sidebarPanelRef?: ElementRef<HTMLElement>;
  @ViewChild('lightboxHost') lightboxHostRef?: ElementRef<HTMLElement>;
  @ViewChild('gallerySwiperEl') gallerySwiperElRef?: ElementRef<HTMLElement>;
  @ViewChild('reviewModalHost') reviewModalHostRef?: ElementRef<HTMLElement>;
  private stickyRafId: number | null = null;
  private lastStickyY = -1;
  private countdownInterval: any = null;
  nowMs = signal<number>(Date.now());
  private lightboxMountedOnBody = false;
  private reviewModalMountedOnBody = false;
  private gallerySwiper: any = null;

  tour = signal<any | null>(null);
  relatedTours = signal<any[]>([]);
  isWishlisted = computed<boolean>(() => this.wishlist.isWishlisted(this.tour()?.id));
  shareNotice = signal<string>('');
  isLoading = signal<boolean>(true);
  notFound = signal<boolean>(false);
  selectedBatchId = signal<number | null>(null);
  customTravelDate = signal<string>(this.defaultFutureDate(7));
  bookingError = signal<string>('');

  adultsCount = signal<number>(1);
  childrenCount = signal<number>(0);
  infantsCount = signal<number>(0);
  showPriceBreakdown = signal<boolean>(false);
  selectedOptionIndex = signal<number>(0);

  // Lightbox gallery modal & inline slider
  galleryModalOpen = signal<boolean>(false);
  activeGalleryIndex = signal<number>(0);
  heroSlideIndex = signal<number>(0);

  // Interactive FAQ & Itinerary accordions (single-open)
  openFaqIndex = signal<number>(0);
  openItineraryDay = signal<number | null>(1);

  // Live Customer Reviews state
  reviews = signal<TourReviewItem[]>([]);
  reviewsLoading = signal<boolean>(false);
  reviewsSort = signal<'newest' | 'highest' | 'lowest' | 'helpful'>('newest');
  reviewsMeta = signal<{ current_page: number; last_page: number; per_page: number; total: number }>({
    current_page: 1,
    last_page: 1,
    per_page: 5,
    total: 0,
  });
  reviewSummary = signal<TourReviewSummary>({
    overall_rating: 0,
    total_reviews: 0,
    categories: {
      guide: { label: 'Guide', score: 0, pct: 0 },
      service: { label: 'Service', score: 0, pct: 0 },
      transportation: { label: 'Transportation', score: 0, pct: 0 },
      organization: { label: 'Organization', score: 0, pct: 0 },
    },
  });
  expandedReviewIds = signal<number[]>([]);
  helpfulMarkedIds = signal<number[]>([]);

  // Leave a Review Modal
  reviewModalOpen = signal<boolean>(false);
  reviewSubmitting = signal<boolean>(false);
  reviewFormError = signal<string>('');
  reviewSuccessNotice = signal<string>('');
  reviewForm = {
    reviewer_name: '',
    reviewer_email: '',
    title: '',
    comment: '',
    guide_rating: 5,
    service_rating: 5,
    transportation_rating: 5,
    organization_rating: 5,
  };
  readonly starScale = [1, 2, 3, 4, 5];

  selectedAddons: { id: number; name: string; desc: string; icon: string; price: number; selected: boolean }[] = [
    {
      id: 1,
      name: 'Airport transfers',
      desc: 'Private chauffeur pickup and drop-off directly from the airport terminal.',
      icon: 'assets/user/img/tour/details/icon-1.svg',
      price: 30,
      selected: false,
    },
    {
      id: 2,
      name: 'Souvenir package',
      desc: 'Curated local artisan crafts and keepsake box delivered to your hotel.',
      icon: 'assets/user/img/tour/details/icon-2.svg',
      price: 30,
      selected: false,
    },
    {
      id: 3,
      name: 'Photography',
      desc: 'Professional travel photographer & drone highlight reel of your trip.',
      icon: 'assets/user/img/tour/details/icon-3.svg',
      price: 30,
      selected: false,
    },
    {
      id: 4,
      name: 'Childcare services',
      desc: 'Certified family-friendly care support during guided excursions.',
      icon: 'assets/user/img/tour/details/icon-4.svg',
      price: 30,
      selected: false,
    },
  ];

  readonly faqs = [
    {
      q: 'What is included in the tour package price?',
      a: 'All guided excursions, inter-city private transport, handpicked hotel accommodation, and scheduled meals listed in the inclusions section are covered in your booking.',
    },
    {
      q: 'Can I cancel or reschedule my booking for free?',
      a: 'Yes — you can cancel for a full refund up to 48 hours before departure, or request a date change to another available departure batch at no extra fee.',
    },
    {
      q: 'Are flights and visa assistance included?',
      a: 'Domestic transfers and regional logistics are arranged by your verified travel operator. International airfare and visa fees are optional unless explicitly noted in inclusions.',
    },
    {
      q: 'Is this tour suitable for families and first-time travelers?',
      a: 'Absolutely. Our verified local guides tailor pacing and rest stops to keep both solo adventurers and families comfortable throughout the itinerary.',
    },
  ];

  readonly reviewMetrics = [
    { label: 'Guide', score: '4.9/5', pct: 96 },
    { label: 'Service', score: '4.9/5', pct: 95 },
    { label: 'Transportation', score: '4.7/5', pct: 90 },
    { label: 'Organization', score: '4.8/5', pct: 92 },
  ];

  readonly sampleReviews = [
    {
      name: 'Hamza Tariq',
      date: 'Nov 20, 2026',
      avatar: 'assets/user/img/tour/details/user-1.jpg',
      text: 'An unforgettable journey from start to finish. Our local guide handled every detail seamlessly, the stays were spotless, and the mountain views exceeded every expectation.',
    },
    {
      name: 'Sarah Mitchell',
      date: 'Oct 14, 2026',
      avatar: 'assets/user/img/tour/details/user-2.jpg',
      text: 'Well-organized itinerary with zero hidden costs. Instant confirmation and mobile ticket check-in made the whole trip stress-free. Highly recommend YettoExplore!',
    },
  ];

  private readonly fallbackPhotos = [
    'assets/user/img/tour/details/details-1-1.jpg',
    'assets/user/img/tour/details/details-1-2.jpg',
    'assets/user/img/tour/details/details-1-5.jpg',
  ];

  galleryPhotos = computed<{ url: string; title: string }[]>(() => {
    const t = this.tour();
    const imgs: { url: string; title: string }[] = [];
    const seen = new Set<string>();
    if (Array.isArray(t?.gallery)) {
      for (const g of t.gallery) {
        const url = typeof g === 'string' ? g.trim() : String(g?.url || '').trim();
        const title = typeof g === 'string' ? '' : String(g?.title || '').trim();
        if (url && !seen.has(url)) {
          seen.add(url);
          imgs.push({ url, title });
        }
      }
    }
    if (imgs.length === 0 && t?.cover_image) {
      imgs.push({ url: t.cover_image, title: '' });
    }
    if (imgs.length === 0) {
      imgs.push({ url: this.fallbackPhotos[0], title: '' });
    }
    return imgs;
  });

  currentHeroPhoto = computed<{ url: string; title: string }>(() => {
    const list = this.galleryPhotos();
    if (!list.length) return { url: this.fallbackPhotos[0], title: '' };
    const idx = Math.min(Math.max(0, this.heroSlideIndex()), list.length - 1);
    return list[idx];
  });

  prevHeroSlide(): void {
    const len = this.galleryPhotos().length;
    if (len <= 1) return;
    this.heroSlideIndex.set((this.heroSlideIndex() - 1 + len) % len);
  }

  nextHeroSlide(): void {
    const len = this.galleryPhotos().length;
    if (len <= 1) return;
    this.heroSlideIndex.set((this.heroSlideIndex() + 1) % len);
  }

  selectHeroSlide(index: number): void {
    const len = this.galleryPhotos().length;
    if (index >= 0 && index < len) {
      this.heroSlideIndex.set(index);
    }
  }

  launchCountdown = computed<{ days: string; hours: string; mins: string; secs: string; expired: boolean } | null>(() => {
    const t = this.tour();
    if (!t || t.status !== 'coming_soon' || !t.launch_at) return null;
    const target = new Date(t.launch_at).getTime();
    if (Number.isNaN(target)) return null;
    const diff = target - this.nowMs();
    if (diff <= 0) {
      return { days: '00', hours: '00', mins: '00', secs: '00', expired: true };
    }
    const totalSec = Math.floor(diff / 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return {
      days: pad(Math.floor(totalSec / 86400)),
      hours: pad(Math.floor((totalSec % 86400) / 3600)),
      mins: pad(Math.floor((totalSec % 3600) / 60)),
      secs: pad(totalSec % 60),
      expired: false,
    };
  });

  activeFaqs = computed<{ q: string; a: string }[]>(() => {
    const t = this.tour();
    if (!t || t.show_faqs === false) return [];
    if (Array.isArray(t.faqs)) {
      return t.faqs
        .map((f: any) => ({
          q: String(f?.question ?? f?.q ?? '').trim(),
          a: String(f?.answer ?? f?.a ?? '').trim(),
        }))
        .filter((f: { q: string; a: string }) => f.q !== '');
    }
    return this.faqs;
  });

  displayReviewsCount = computed<number>(() => {
    const live = this.reviewSummary().total_reviews;
    if (live > 0) return live;
    return Number(this.tour()?.reviews_count || 0);
  });

  displayRating = computed<number>(() => {
    if (this.displayReviewsCount() <= 0) return 0;
    const live = this.reviewSummary().overall_rating;
    if (live > 0) return Number(live);
    return Number(this.tour()?.rating || 0);
  });

  tourMapUrl = computed<SafeResourceUrl>(() => {
    const t = this.tour();
    const destName = (t?.destination?.name || '').trim();
    const destCountry = (t?.destination?.country || '').trim();
    const destCity = (t?.destination?.city || '').trim();
    const parts: string[] = [];
    if (destName) {
      parts.push(destName);
      if (destCountry && destCountry.toLowerCase() !== destName.toLowerCase()) {
        parts.push(destCountry);
      }
    } else if (destCity) {
      parts.push(destCity);
      if (destCountry) parts.push(destCountry);
    }
    const query = parts.length > 0 ? parts.join(', ') : (t?.meeting_point || 'Islamabad, Pakistan');
    return this.sanitizer.bypassSecurityTrustResourceUrl(
      `https://maps.google.com/maps?q=${encodeURIComponent(query)}&t=&z=9&ie=UTF8&iwloc=&output=embed`
    );
  });

  packageOptions = computed<any[]>(() => {
    const t = this.tour();
    return Array.isArray(t?.package_options) ? t.package_options : [];
  });

  selectedPackageOption = computed<any | null>(() => {
    const opts = this.packageOptions();
    if (!opts.length) return null;
    const idx = Math.min(Math.max(0, this.selectedOptionIndex()), opts.length - 1);
    return opts[idx] || opts[0];
  });

  unitPrice = computed(() => {
    const opt = this.selectedPackageOption();
    if (opt && opt.price_per_pax !== undefined && opt.price_per_pax !== null) {
      return Number(opt.price_per_pax);
    }
    const t = this.tour();
    return Number(t?.discount_price || t?.base_price || 0);
  });

  minAllowedTravelers = computed(() => {
    const optMin = Number(this.selectedPackageOption()?.min_pax || 0);
    const tourMin = Number(this.tour()?.group_size_min || 1);
    return Math.max(1, optMin || tourMin || 1);
  });

  childUnitPrice = computed(() => {
    const t = this.tour();
    if (t?.child_price !== undefined && t?.child_price !== null) {
      return Number(t.child_price);
    }
    return Math.round(this.unitPrice() * 0.5);
  });

  selectedBatch = computed<TourBatch | undefined>(() => {
    const t = this.tour();
    const id = this.selectedBatchId();
    if (!t?.batches?.length || !id) return undefined;
    return t.batches.find((b: TourBatch) => Number(b.id) === Number(id));
  });

  totalTravelers = computed(() => this.adultsCount() + this.childrenCount() + this.infantsCount());

  maxAllowedTravelers = computed(() => {
    const groupMax = this.maxGroupSize;
    const batchSeats = this.selectedBatch()?.available_seats;
    if (batchSeats !== undefined && batchSeats !== null && Number(batchSeats) > 0) {
      return Math.min(groupMax, Number(batchSeats));
    }
    return groupMax;
  });

  isAtMaxTravelers = computed(() => this.totalTravelers() >= this.maxAllowedTravelers());

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private tourService: TourService,
    private bookingService: BookingService,
    private reviewService: ReviewService,
    private sanitizer: DomSanitizer,
    private ngZone: NgZone,
    public auth: AuthService,
    public wishlist: WishlistService
  ) {
    this.countdownInterval = setInterval(() => this.nowMs.set(Date.now()), 1000);
  }

  ngOnDestroy(): void {
    this.stopStickyLoop();
    this.destroyGallerySwiper();
    this.unmountLightboxFromBody();
    this.unmountReviewModalFromBody();
    if (this.countdownInterval) clearInterval(this.countdownInterval);
  }

  @HostListener('document:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    if (this.reviewModalOpen()) {
      if (event.key === 'Escape') this.closeReviewModal();
      return;
    }
    if (!this.galleryModalOpen()) return;
    if (event.key === 'Escape') this.closeGallery();
    else if (event.key === 'ArrowRight') this.nextGalleryPhoto();
    else if (event.key === 'ArrowLeft') this.prevGalleryPhoto();
  }

  ngOnInit(): void {
    this.route.params.subscribe(params => {
      const slug = params['slug'];
      if (slug) {
        this.loadTour(slug);
      } else {
        this.isLoading.set(false);
        this.notFound.set(true);
      }
    });
  }

  private defaultFutureDate(daysAhead: number): string {
    const d = new Date(Date.now() + daysAhead * 86400 * 1000);
    return d.toISOString().split('T')[0];
  }

  loadTour(slug: string): void {
    this.isLoading.set(true);
    this.notFound.set(false);
    this.bookingError.set('');
    this.adultsCount.set(1);
    this.childrenCount.set(0);
    this.infantsCount.set(0);

    this.tourService.getTourBySlug(slug).subscribe({
      next: res => {
        if (res?.success && res.data) {
          this.tour.set(res.data);
          if (Array.isArray(res.data.extra_services) && res.data.extra_services.length > 0) {
            this.selectedAddons = res.data.extra_services.map((svc: any, idx: number) => ({
              id: idx + 1,
              name: svc.name || `Service ${idx + 1}`,
              desc: svc.description || 'Optional travel add-on provided by your verified operator.',
              icon: svc.icon || `assets/user/img/tour/details/icon-${(idx % 4) + 1}.svg`,
              price: Number(svc.price ?? 0),
              selected: false,
            }));
          } else {
            this.selectedAddons = this.selectedAddons.map(a => ({ ...a, selected: false }));
          }
          if (res.data.batches && res.data.batches.length > 0) {
            this.selectedBatchId.set(res.data.batches[0].id);
          } else {
            this.selectedBatchId.set(null);
          }
          // Default to first package option and enforce minimum pax if set
          this.selectedOptionIndex.set(0);
          const minPax = Math.max(
            1,
            Number(res.data.package_options?.[0]?.min_pax || res.data.group_size_min || 1)
          );
          this.adultsCount.set(Math.min(minPax, this.maxAllowedTravelers()));
          this.notFound.set(false);
          this.openItineraryDay.set(res.data.itineraries?.[0]?.day_number ?? 1);
          this.loadRelatedTours(res.data.id);
          this.loadReviews(res.data.slug || res.data.id, 1, false);
          setTimeout(() => this.startStickyLoop(), 120);
        } else {
          this.tour.set(null);
          this.notFound.set(true);
        }
        this.isLoading.set(false);
      },
      error: () => {
        this.tour.set(null);
        this.notFound.set(true);
        this.isLoading.set(false);
      }
    });
  }

  get difficultyLabel(): string {
    const t = this.tour();
    return t?.difficulty || t?.difficulty_level || 'Moderate';
  }

  get agencyName(): string {
    const t = this.tour();
    return t?.agency?.name || t?.agency?.company_name || 'Verified Travel Operator';
  }

  get maxGroupSize(): number {
    const t = this.tour();
    return Number(t?.group_size_max || t?.max_group_size || 20);
  }

  get highlightsList(): string[] {
    const t = this.tour();
    if (Array.isArray(t?.highlights) && t.highlights.length > 0) return t.highlights;
    return [
      'Handpicked scenic viewpoints and curated cultural stops with verified local guides.',
      'Comfortable private ground transportation and carefully vetted boutique accommodations.',
      'Flexible small-group pace with dedicated photography stops and authentic local cuisine.',
    ];
  }

  get inclusionsList(): string[] {
    const t = this.tour();
    if (Array.isArray(t?.inclusions) && t.inclusions.length > 0) return t.inclusions;
    return [
      'Handpicked hotel & resort accommodation',
      'Private air-conditioned transport & fuel',
      'Experienced local English/Urdu tour guide',
      'Daily breakfast & welcome refreshments',
    ];
  }

  get exclusionsList(): string[] {
    const t = this.tour();
    if (Array.isArray(t?.exclusions) && t.exclusions.length > 0) return t.exclusions;
    return [
      'International airfare & personal travel insurance',
      'Personal shopping, laundry, or optional activities',
    ];
  }

  openGallery(index = 0): void {
    this.activeGalleryIndex.set(index);
    this.galleryModalOpen.set(true);
    setTimeout(() => {
      this.mountLightboxOnBody();
      this.initGallerySwiper(index);
    }, 20);
  }

  closeGallery(): void {
    this.destroyGallerySwiper();
    this.galleryModalOpen.set(false);
    this.unmountLightboxFromBody();
  }

  private initGallerySwiper(initialSlide: number): void {
    this.destroyGallerySwiper();
    const SwiperCtor = (window as any)?.Swiper;
    const containerEl = this.gallerySwiperElRef?.nativeElement;
    if (!SwiperCtor || !containerEl) return;

    this.ngZone.runOutsideAngular(() => {
      this.gallerySwiper = new SwiperCtor(containerEl, {
        initialSlide,
        slidesPerView: 1,
        spaceBetween: 20,
        speed: 380,
        grabCursor: true,
        centeredSlides: true,
        observer: true,
        observeParents: true,
        on: {
          slideChange: (swiper: any) => {
            this.ngZone.run(() => {
              this.activeGalleryIndex.set(swiper.activeIndex);
            });
          },
        },
      });
    });
  }

  private destroyGallerySwiper(): void {
    if (this.gallerySwiper) {
      try {
        this.gallerySwiper.destroy(true, true);
      } catch {}
      this.gallerySwiper = null;
    }
  }

  private mountLightboxOnBody(): void {
    const el = this.lightboxHostRef?.nativeElement;
    if (el && el.parentNode !== document.body) {
      document.body.appendChild(el);
      this.lightboxMountedOnBody = true;
      document.body.style.overflow = 'hidden';
    }
  }

  private unmountLightboxFromBody(): void {
    const el = this.lightboxHostRef?.nativeElement;
    if (this.lightboxMountedOnBody && el && el.parentNode === document.body) {
      document.body.removeChild(el);
      this.lightboxMountedOnBody = false;
    }
    if (!this.reviewModalMountedOnBody) {
      document.body.style.overflow = '';
    }
  }

  nextGalleryPhoto(): void {
    if (this.gallerySwiper) {
      if (this.gallerySwiper.isEnd) this.gallerySwiper.slideTo(0);
      else this.gallerySwiper.slideNext();
      return;
    }
    const total = this.galleryPhotos().length;
    this.activeGalleryIndex.update(i => (i + 1) % total);
  }

  prevGalleryPhoto(): void {
    if (this.gallerySwiper) {
      if (this.gallerySwiper.isBeginning) this.gallerySwiper.slideTo(this.galleryPhotos().length - 1);
      else this.gallerySwiper.slidePrev();
      return;
    }
    const total = this.galleryPhotos().length;
    this.activeGalleryIndex.update(i => (i - 1 + total) % total);
  }

  goToGallerySlide(idx: number): void {
    this.activeGalleryIndex.set(idx);
    if (this.gallerySwiper) {
      this.gallerySwiper.slideTo(idx);
    }
  }

  toggleFaq(idx: number): void {
    this.openFaqIndex.set(this.openFaqIndex() === idx ? -1 : idx);
  }

  toggleItineraryDay(dayNumber: number): void {
    this.openItineraryDay.set(this.openItineraryDay() === dayNumber ? null : dayNumber);
  }

  isItineraryDayOpen(dayNumber: number): boolean {
    return this.openItineraryDay() === dayNumber;
  }

  // ── Complete Customer Reviews Module Methods ──
  loadReviews(slugOrId: string | number, page = 1, append = false): void {
    this.reviewsLoading.set(true);
    this.reviewService
      .getTourReviews(slugOrId, {
        page,
        per_page: 5,
        sort_by: this.reviewsSort(),
      })
      .subscribe({
        next: res => {
          if (res?.success) {
            this.reviews.set(append ? [...this.reviews(), ...res.data] : res.data);
            if (res.summary) this.reviewSummary.set(res.summary);
            if (res.meta) this.reviewsMeta.set(res.meta);
          }
          this.reviewsLoading.set(false);
        },
        error: () => {
          this.reviewsLoading.set(false);
        },
      });
  }

  onReviewSortChange(sort: 'newest' | 'highest' | 'lowest' | 'helpful'): void {
    this.reviewsSort.set(sort);
    const t = this.tour();
    if (t) {
      this.loadReviews(t.slug || t.id, 1, false);
    }
  }

  loadMoreReviews(): void {
    const t = this.tour();
    const meta = this.reviewsMeta();
    if (!t || meta.current_page >= meta.last_page) return;
    this.loadReviews(t.slug || t.id, meta.current_page + 1, true);
  }

  isReviewExpanded(id: number): boolean {
    return this.expandedReviewIds().includes(id);
  }

  toggleReviewExpand(id: number): void {
    this.expandedReviewIds.update(ids =>
      ids.includes(id) ? ids.filter(i => i !== id) : [...ids, id]
    );
  }

  getReviewInitials(name: string): string {
    if (!name) return 'TR';
    const parts = name.trim().split(/\s+/);
    return (parts[0][0] + (parts[1]?.[0] || '')).toUpperCase();
  }

  getRoundedStars(rating: number): number {
    return Math.round(Number(rating) || 0);
  }

  markReviewHelpful(rev: TourReviewItem): void {
    if (this.helpfulMarkedIds().includes(rev.id)) return;
    this.helpfulMarkedIds.update(ids => [...ids, rev.id]);
    this.reviewService.markHelpful(rev.id).subscribe({
      next: res => {
        if (res?.success && res.data) {
          this.reviews.update(list =>
            list.map(r => (r.id === rev.id ? { ...r, helpful_count: res.data.helpful_count } : r))
          );
        }
      },
      error: () => {
        this.helpfulMarkedIds.update(ids => ids.filter(i => i !== rev.id));
      },
    });
  }

  get computedDraftOverallRating(): string {
    const avg =
      (this.reviewForm.guide_rating +
        this.reviewForm.service_rating +
        this.reviewForm.transportation_rating +
        this.reviewForm.organization_rating) /
      4;
    return avg.toFixed(1);
  }

  openReviewModal(): void {
    const user = this.auth.currentUser();
    this.reviewForm = {
      reviewer_name: user?.name || '',
      reviewer_email: user?.email || '',
      title: '',
      comment: '',
      guide_rating: 5,
      service_rating: 5,
      transportation_rating: 5,
      organization_rating: 5,
    };
    this.reviewFormError.set('');
    this.reviewModalOpen.set(true);
    setTimeout(() => this.mountReviewModalOnBody(), 0);
  }

  closeReviewModal(): void {
    this.reviewModalOpen.set(false);
    this.unmountReviewModalFromBody();
  }

  private mountReviewModalOnBody(): void {
    const el = this.reviewModalHostRef?.nativeElement;
    if (el && el.parentNode !== document.body) {
      document.body.appendChild(el);
      this.reviewModalMountedOnBody = true;
      document.body.style.overflow = 'hidden';
    }
  }

  private unmountReviewModalFromBody(): void {
    const el = this.reviewModalHostRef?.nativeElement;
    if (this.reviewModalMountedOnBody && el && el.parentNode === document.body) {
      document.body.removeChild(el);
      this.reviewModalMountedOnBody = false;
    }
    if (!this.lightboxMountedOnBody) {
      document.body.style.overflow = '';
    }
  }

  submitReview(): void {
    const t = this.tour();
    if (!t || this.reviewSubmitting()) return;

    if (!this.reviewForm.reviewer_name.trim() || this.reviewForm.reviewer_name.trim().length < 2) {
      this.reviewFormError.set('Please enter your name (at least 2 characters).');
      return;
    }
    if (!this.reviewForm.comment.trim() || this.reviewForm.comment.trim().length < 10) {
      this.reviewFormError.set('Please share a brief review (at least 10 characters).');
      return;
    }

    this.reviewFormError.set('');
    this.reviewSubmitting.set(true);

    this.reviewService
      .submitTourReview(t.slug || t.id, {
        reviewer_name: this.reviewForm.reviewer_name.trim(),
        reviewer_email: this.reviewForm.reviewer_email.trim() || undefined,
        title: this.reviewForm.title.trim() || undefined,
        comment: this.reviewForm.comment.trim(),
        guide_rating: this.reviewForm.guide_rating,
        service_rating: this.reviewForm.service_rating,
        transportation_rating: this.reviewForm.transportation_rating,
        organization_rating: this.reviewForm.organization_rating,
      })
      .subscribe({
        next: res => {
          this.reviewSubmitting.set(false);
          if (res?.success && res.data) {
            this.reviews.update(list => [res.data, ...list]);
            if (res.summary) {
              this.reviewSummary.set(res.summary);
              this.tour.update(curr =>
                curr
                  ? {
                      ...curr,
                      rating: res.summary.overall_rating,
                      reviews_count: res.summary.total_reviews,
                    }
                  : curr
              );
            }
            this.reviewsMeta.update(m => ({ ...m, total: m.total + 1 }));
            this.closeReviewModal();
            this.reviewSuccessNotice.set('Thank you! Your review has been published.');
            setTimeout(() => this.reviewSuccessNotice.set(''), 4500);
          }
        },
        error: err => {
          this.reviewSubmitting.set(false);
          this.reviewFormError.set(
            err?.error?.message || 'Could not submit your review. Please check your details and try again.'
          );
        },
      });
  }

  get addonsTotal(): number {
    return this.selectedAddons
      .filter(a => a.selected)
      .reduce((sum, a) => sum + a.price * this.adultsCount(), 0);
  }

  get totalPrice(): number {
    const adultsTotal = this.adultsCount() * this.unitPrice();
    const childrenTotal = this.childrenCount() * this.childUnitPrice();
    return adultsTotal + childrenTotal + this.addonsTotal;
  }

  incrementAdults(): void {
    if (this.totalTravelers() < this.maxAllowedTravelers()) {
      this.adultsCount.update(v => v + 1);
    }
  }

  selectPackageOption(idx: number): void {
    this.selectedOptionIndex.set(idx);
    const minPax = this.minAllowedTravelers();
    if (this.adultsCount() < minPax) {
      this.adultsCount.set(Math.min(minPax, this.maxAllowedTravelers()));
    }
  }

  decrementAdults(): void {
    if (this.adultsCount() > this.minAllowedTravelers()) {
      this.adultsCount.update(v => v - 1);
    }
  }

  incrementChildren(): void {
    if (this.totalTravelers() < this.maxAllowedTravelers()) {
      this.childrenCount.update(v => v + 1);
    }
  }

  decrementChildren(): void {
    if (this.childrenCount() > 0) {
      this.childrenCount.update(v => v - 1);
    }
  }

  incrementInfants(): void {
    if (this.totalTravelers() < this.maxAllowedTravelers() && this.infantsCount() < 10) {
      this.infantsCount.update(v => v + 1);
    }
  }

  decrementInfants(): void {
    if (this.infantsCount() > 0) {
      this.infantsCount.update(v => v - 1);
    }
  }

  onBatchChange(batchId: number): void {
    this.selectedBatchId.set(batchId);
    // Clamp travelers if newly selected batch has fewer available seats
    const max = this.maxAllowedTravelers();
    while (this.totalTravelers() > max) {
      if (this.infantsCount() > 0) this.infantsCount.update(v => v - 1);
      else if (this.childrenCount() > 0) this.childrenCount.update(v => v - 1);
      else if (this.adultsCount() > 1) this.adultsCount.update(v => v - 1);
      else break;
    }
  }

  discountPercent(): number {
    const t = this.tour();
    if (!t?.discount_price || !t?.base_price || t.discount_price >= t.base_price) return 0;
    return Math.round(((t.base_price - t.discount_price) / t.base_price) * 100);
  }

  onMakeEnquiry(): void {
    const t = this.tour();
    this.router.navigate(['/contact'], {
      queryParams: t?.title ? { subject: `Enquiry: ${t.title}` } : {}
    });
  }

  toggleWishlist(): void {
    const id = this.tour()?.id;
    if (!id) return;
    this.wishlist.toggle(id);
  }

  shareTour(): void {
    const url = window.location.href;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).catch(() => {});
    }
    this.shareNotice.set('Link copied!');
    setTimeout(() => this.shareNotice.set(''), 2500);
  }

  private loadRelatedTours(excludeId: number): void {
    this.tourService.getTours({ page: 1, per_page: 5, sort_by: 'popular' }).subscribe({
      next: res => {
        const list = (res.data || []).filter((item: any) => Number(item.id) !== Number(excludeId)).slice(0, 4);
        this.relatedTours.set(list);
      },
      error: () => this.relatedTours.set([]),
    });
  }

  private startStickyLoop(): void {
    if (this.stickyRafId !== null) return;
    this.lastStickyY = -1;

    this.ngZone.runOutsideAngular(() => {
      const tick = () => {
        const colEl = this.sidebarColRef?.nativeElement;
        const panelEl = this.sidebarPanelRef?.nativeElement;

        if (colEl && panelEl && window.innerWidth >= 992) {
          const smoothWrap = document.getElementById('has-smooth-wrap');
          const hasTransform = smoothWrap && getComputedStyle(smoothWrap).transform !== 'none';

          if (hasTransform) {
            const colRect = colEl.getBoundingClientRect();
            const panelHeight = panelEl.offsetHeight;
            const stickyTop = 124;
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
    const panelEl = this.sidebarPanelRef?.nativeElement;
    if (panelEl) panelEl.style.transform = '';
    this.lastStickyY = -1;
  }

  onProceedToBooking(): void {
    const t = this.tour();
    if (!t) return;
    if (t.status && t.status !== 'active') {
      this.bookingError.set(
        t.status === 'coming_soon'
          ? 'This tour package is coming soon and bookings are not open yet.'
          : t.status === 'sold_out'
            ? 'This tour package is currently sold out.'
            : 'This tour package has been discontinued and cannot be booked.'
      );
      return;
    }

    const batch = this.selectedBatch();
    const travelDate = batch?.start_date || this.customTravelDate();

    if (!travelDate) {
      this.bookingError.set('Please select a departure date to continue.');
      return;
    }

    if (this.totalTravelers() > this.maxAllowedTravelers()) {
      this.bookingError.set(`Maximum ${this.maxAllowedTravelers()} travelers allowed for this departure.`);
      return;
    }

    this.bookingError.set('');

    const selectedOpt = this.selectedPackageOption();
    const draft = {
      tour_id: t.id,
      batch_id: batch?.id ?? null,
      selected_option_name: selectedOpt?.name ?? null,
      selected_option: selectedOpt ?? null,
      travel_date: travelDate,
      adults_count: this.adultsCount(),
      children_count: this.childrenCount(),
      infants_count: this.infantsCount(),
      addons: this.selectedAddons.filter(a => a.selected).map(a => ({ id: a.id, quantity: this.adultsCount() }))
    };

    this.bookingService.setBookingDraft(draft);

    if (!this.auth.isAuthenticated()) {
      this.router.navigate(['/auth'], {
        queryParams: { returnUrl: '/checkout', mode: 'login' }
      });
    } else {
      this.router.navigate(['/checkout']);
    }
  }
}
