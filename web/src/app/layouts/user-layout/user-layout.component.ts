import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { RouterOutlet, RouterLink, RouterLinkActive } from '@angular/router';
import { CommonModule } from '@angular/common';
import { ScriptLoaderService } from '../../services/script-loader.service';
import { StyleLoaderService } from '../../services/style-loader.service';
import { PreloaderService } from '../../services/preloader.service';
import { AuthService } from '../../services/auth.service';
import { MaintenanceState, PlatformAdminService } from '../../services/platform-admin.service';
import { Router, NavigationStart, NavigationEnd, NavigationCancel, NavigationError } from '@angular/router';
import { filter } from 'rxjs/operators';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-user-layout',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './user-layout.component.html',
  styleUrl: './user-layout.component.css'
})
export class UserLayoutComponent implements OnInit, OnDestroy {

  isReady = false;
  isNavigating = false;
  maintenance: MaintenanceState | null = null;
  private routerSub!: Subscription;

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
    this.styleLoader.remove(...this.styles);
    this.scriptLoader.remove(...this.scripts, ...this.initScript);
  }
}