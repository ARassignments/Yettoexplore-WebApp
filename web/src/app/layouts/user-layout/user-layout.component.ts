import { Component, OnInit, OnDestroy, ChangeDetectorRef, HostListener } from '@angular/core';
import { RouterOutlet, RouterLink, RouterLinkActive } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ScriptLoaderService } from '../../services/script-loader.service';
import { StyleLoaderService } from '../../services/style-loader.service';
import { PreloaderService } from '../../services/preloader.service';
import { AuthService } from '../../services/auth.service';
import { WishlistService } from '../../services/wishlist.service';
import { TourService } from '../../services/tour.service';
import { MaintenanceState, PlatformAdminService } from '../../services/platform-admin.service';
import { Router, NavigationStart, NavigationEnd, NavigationCancel, NavigationError } from '@angular/router';
import { filter } from 'rxjs/operators';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-user-layout',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './user-layout.component.html',
  styleUrl: './user-layout.component.css'
})
export class UserLayoutComponent implements OnInit, OnDestroy {

  isReady = false;
  isNavigating = false;
  maintenance: MaintenanceState | null = null;
  private routerSub!: Subscription;

  // Dynamic Destinations Megamenu (only destinations with available tours)
  megaDestinationsLoading = true;
  megaDestinations: any[] = [];
  megaCountries: string[] = [];
  activeMegaCountry = 'all';

  // Floating WhatsApp Chat Box (+60173992201)
  whatsappOpen = false;
  whatsappMessage = '';
  readonly whatsappNumber = '60173992201';
  readonly whatsappQuickPrompts = [
    'Hi, I want to inquire about a tour package.',
    'Can you share custom trip pricing?',
    'I need help with my booking.'
  ];

  toggleWhatsappChat(): void {
    if (this.whatsappOpen) {
      this.closeWhatsappChat();
    } else {
      this.whatsappOpen = true;
      if (typeof window !== 'undefined' && window.innerWidth <= 767) {
        document.body.style.overflow = 'hidden';
      }
    }
  }

  closeWhatsappChat(): void {
    this.whatsappOpen = false;
    if (typeof document !== 'undefined') {
      document.body.style.overflow = '';
    }
  }

  @HostListener('window:scroll')
  onWindowScroll(): void {
    if (this.whatsappOpen && typeof window !== 'undefined' && window.innerWidth >= 768) {
      this.closeWhatsappChat();
      this.cdr.detectChanges();
    }
  }

  sendWhatsappMessage(customText?: string): void {
    const text = (customText ?? this.whatsappMessage).trim()
      || 'Hello Yet To Explore! I would like to inquire about your tours.';
    const url = `https://wa.me/${this.whatsappNumber}?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    if (!customText) {
      this.whatsappMessage = '';
    }
  }

  get displayedMegaDestinations(): any[] {
    const list = this.activeMegaCountry === 'all'
      ? this.megaDestinations
      : this.megaDestinations.filter(d => (d.country || 'Other') === this.activeMegaCountry);
    return list.slice(0, 8);
  }

  selectMegaCountry(country: string, event?: Event): void {
    if (event) event.preventDefault();
    this.activeMegaCountry = country;
    this.cdr.detectChanges();
  }

  get showMaintenanceLock(): boolean {
    if (!this.maintenance?.is_active) return false;
    if (this.auth.isSuperAdmin() || this.isAuthPage) return false;
    return !this.maintenance.allow_public_browsing;
  }

  get showMaintenanceBanner(): boolean {
    if (!this.maintenance) return false;
    if (this.showMaintenanceLock) return false;
    return this.maintenance.is_active || this.maintenance.is_upcoming;
  }

  get isAuthPage(): boolean {
    return this.router.url.includes('/auth') || this.router.url.includes('/login');
  }

  private styles = [
    'https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,100..1000;1,9..40,100..1000&amp;family=Marcellus&amp;family=Outfit:wght@100..900&amp;family=Playfair+Display:ital,wght@0,400..900;1,400..900&amp;family=Jost:ital,wght@0,100..900;1,100..900&amp;display=swap',
    'https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@20,700,1,-25&icon_names=home',
    'https://use.hugeicons.com/font/icons.css',
    'assets/user/css/hover.css',
    'assets/user/css/bootstrap.css',
    'assets/user/css/swiper-bundle.css',
    'assets/user/css/magnific-popup.css',
    'assets/user/css/datepicker.css',
    'assets/user/css/font-awesome-pro.css',
    'assets/user/css/main.css',
  ];

  private scripts = [
    'assets/user/js/swiper-bundle.js',
    'assets/user/js/magnific-popup.js',
    'assets/user/js/nice-select.js',
    'assets/user/js/purecounter.js',
    'assets/user/js/fecha.js',
    'assets/user/js/hotel-datepicker.js',
  ];

  private initScript = [
    'assets/user/js/vendor/incluid-bundle.js',
    'assets/user/js/scripts.js'
  ];

  constructor(
    private scriptLoader: ScriptLoaderService,
    private styleLoader: StyleLoaderService,
    private cdr: ChangeDetectorRef,
    private router: Router,
    public preloader: PreloaderService,
    public auth: AuthService,
    public wishlist: WishlistService,
    private tourService: TourService,
    private platformApi: PlatformAdminService
  ) { }


  async ngOnInit(): Promise<void> {
    this.platformApi.getPublicMaintenanceStatus().subscribe({
      next: res => {
        if (res?.data) {
          this.maintenance = res.data;
          this.cdr.detectChanges();
        }
      },
      error: () => {},
    });

    this.megaDestinationsLoading = true;
    this.tourService.getDestinations().subscribe({
      next: res => {
        const all = Array.isArray(res?.data) ? res.data : [];
        const withTours = all
          .filter((d: any) => Number(d?.tours_count || 0) > 0)
          .sort((a: any, b: any) => Number(b.tours_count || 0) - Number(a.tours_count || 0));
        this.megaDestinations = withTours;
        const countrySet = new Set<string>();
        withTours.forEach((d: any) => {
          const c = (d.country || '').trim();
          if (c) countrySet.add(c);
        });
        this.megaCountries = Array.from(countrySet).slice(0, 6);
        this.megaDestinationsLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.megaDestinationsLoading = false;
        this.cdr.detectChanges();
      },
    });
    try {
      // Load CSS + JS only once
      await this.styleLoader.load(...this.styles);
      await this.scriptLoader.load(...this.scripts);
      await this.scriptLoader.load(...this.initScript);

    } catch (error) {
      console.error('Asset loading failed:', error);
    } finally {
      this.isReady = true;
      this.cdr.detectChanges();
    }

    // ✅ Listen to ALL router events for preloader
    this.routerSub = this.router.events.subscribe(event => {

      if (event instanceof NavigationStart) {
        // Route change started → show preloader
        this.isNavigating = true;
        this.cdr.detectChanges();
      }

      if (
        event instanceof NavigationEnd ||
        event instanceof NavigationCancel ||
        event instanceof NavigationError
      ) {
        // Route change done → reload scripts → hide preloader
        this.reloadInitScript();
      }
    });
  }

  private reloadInitScript(): void {
    setTimeout(async () => {
      try {
        this.scriptLoader.remove(...this.initScript);
        await this.scriptLoader.load(...this.initScript);
      } catch (e) {
        console.warn('scripts.js reload failed:', e);
      } finally {
        // Hide preloader after scripts re-init
        this.isNavigating = false;
        this.cdr.detectChanges();
      }
    }, 0);
  }

  ngOnDestroy(): void {
    if (this.routerSub) {
      this.routerSub.unsubscribe();
    }
    if (typeof document !== 'undefined') {
      document.body.style.overflow = '';
    }
    this.styleLoader.remove(...this.styles);
    this.scriptLoader.remove(...this.scripts, ...this.initScript);
  }
}