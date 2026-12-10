import { Component, OnInit, OnDestroy, ChangeDetectorRef, NgZone, signal } from '@angular/core';
import { RouterOutlet, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { ScriptLoaderService } from '../../services/script-loader.service';
import { StyleLoaderService } from '../../services/style-loader.service';
import { PreloaderService } from '../../services/preloader.service';
import { DropdownInitService } from '../../services/dropdown-init.service';
import { Router, NavigationStart, NavigationEnd, NavigationCancel, NavigationError } from '@angular/router';
import { filter } from 'rxjs/operators';
import { Subscription } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { AdminService, DashboardTab, InventorySubTab } from '../../services/admin.service';
import { SweetAlertService } from '../../services/sweetalert.service';

@Component({
  selector: 'app-dashboard-layout',
  standalone: true,   // false if using NgModules
  imports: [CommonModule, RouterOutlet, RouterLink],
  templateUrl: './dashboard-layout.component.html',
  styleUrl: './dashboard-layout.component.css'
})
export class DashboardLayoutComponent implements OnInit, OnDestroy {

  isReady = false;
  isNavigating = false;
  isSidebarCollapsed = false;
  isMobileMenuOpen = false;
  selectedWorkspace: 'Dashboard' | 'CMS' = 'Dashboard';
  private routerSub!: Subscription;

  // Database Migrations & Truncate Manager (Super Admin cPanel Helper)
  migrationsModalOpen = signal<boolean>(false);
  dbModalTab = signal<'migrations' | 'truncate'>('migrations');
  migrationsLoading = signal<boolean>(false);
  migrationsRunning = signal<boolean>(false);
  cacheClearing = signal<boolean>(false);
  migrationStatus = signal<any | null>(null);
  migrationOutput = signal<string>('');
  migrationAlert = signal<string>('');
  migrationAlertType = signal<'success' | 'danger' | 'info'>('info');

  // Truncate Tables State
  tablesLoading = signal<boolean>(false);
  tablesTruncating = signal<boolean>(false);
  truncatableTables = signal<any[]>([]);
  selectedTables = signal<string[]>([]);

  openMigrationsModal(): void {
    if (!this.auth.isSuperAdmin()) return;
    this.migrationsModalOpen.set(true);
    this.dbModalTab.set('migrations');
    this.migrationAlert.set('');
    this.migrationOutput.set('');
    this.selectedTables.set([]);
    this.loadMigrationStatus();
    this.loadTruncatableTables();
  }

  switchDbModalTab(tab: 'migrations' | 'truncate'): void {
    this.dbModalTab.set(tab);
    this.migrationAlert.set('');
    if (tab === 'truncate' && this.truncatableTables().length === 0) {
      this.loadTruncatableTables();
    }
  }

  loadTruncatableTables(): void {
    this.tablesLoading.set(true);
    this.adminService.getTruncatableTables().subscribe({
      next: res => {
        if (res?.success && Array.isArray(res.data)) {
          this.truncatableTables.set(res.data);
        }
        this.tablesLoading.set(false);
      },
      error: err => {
        this.tablesLoading.set(false);
        this.migrationAlertType.set('danger');
        this.migrationAlert.set(err?.error?.message || 'Could not load database tables.');
      },
    });
  }

  isTableSelected(table: string): boolean {
    return this.selectedTables().includes(table);
  }

  toggleTableSelection(table: string): void {
    const curr = this.selectedTables();
    if (curr.includes(table)) {
      this.selectedTables.set(curr.filter(t => t !== table));
    } else {
      this.selectedTables.set([...curr, table]);
    }
  }

  selectAllTables(): void {
    this.selectedTables.set(this.truncatableTables().map(t => t.table));
  }

  clearSelectedTables(): void {
    this.selectedTables.set([]);
  }

  async executeTruncateSelected(): Promise<void> {
    const tables = this.selectedTables();
    if (!tables.length || this.tablesTruncating()) return;

    const ok = await this.swal.confirmDelete(
      `This will permanently empty the selected table(s): ${tables.join(', ')} (along with any dependent child rows). This cannot be undone.`,
      `Truncate ${tables.length} Table(s)?`,
      { confirmButtonText: 'Yes, Truncate Tables' }
    );
    if (!ok) return;

    this.tablesTruncating.set(true);
    this.migrationAlert.set('');
    this.adminService.truncateTables(tables).subscribe({
      next: res => {
        this.tablesTruncating.set(false);
        this.selectedTables.set([]);
        if (Array.isArray(res?.data)) {
          this.truncatableTables.set(res.data);
        }
        this.migrationAlertType.set('success');
        this.migrationAlert.set(res?.message || 'Selected tables truncated successfully.');
        this.swal.success(res?.message || 'Tables truncated.');
      },
      error: err => {
        this.tablesTruncating.set(false);
        this.migrationAlertType.set('danger');
        this.migrationAlert.set(err?.error?.message || 'Failed to truncate selected tables.');
      },
    });
  }

  closeMigrationsModal(): void {
    this.migrationsModalOpen.set(false);
  }

  loadMigrationStatus(): void {
    this.migrationsLoading.set(true);
    this.adminService.getMigrationStatus().subscribe({
      next: res => {
        if (res?.success && res.data) {
          this.migrationStatus.set(res.data);
        }
        this.migrationsLoading.set(false);
      },
      error: err => {
        this.migrationsLoading.set(false);
        this.migrationAlertType.set('danger');
        this.migrationAlert.set(err?.error?.message || 'Could not fetch migration status.');
      },
    });
  }

  executeMigrations(): void {
    if (this.migrationsRunning()) return;
    this.migrationsRunning.set(true);
    this.migrationAlert.set('');

    this.adminService.runMigrations().subscribe({
      next: res => {
        this.migrationsRunning.set(false);
        if (res?.data) {
          this.migrationStatus.set(res.data);
        }
        this.migrationOutput.set(res?.output || '');
        this.migrationAlertType.set(res?.success ? 'success' : 'danger');
        this.migrationAlert.set(res?.message || 'Migrations completed.');
      },
      error: err => {
        this.migrationsRunning.set(false);
        this.migrationOutput.set(err?.error?.output || '');
        this.migrationAlertType.set('danger');
        this.migrationAlert.set(err?.error?.message || 'Migration execution failed.');
      },
    });
  }

  executeClearCache(): void {
    if (this.cacheClearing()) return;
    this.cacheClearing.set(true);
    this.migrationAlert.set('');

    this.adminService.clearSystemCache().subscribe({
      next: res => {
        this.cacheClearing.set(false);
        this.migrationOutput.set(res?.output || '');
        this.migrationAlertType.set(res?.success ? 'success' : 'danger');
        this.migrationAlert.set(res?.message || 'Caches cleared.');
      },
      error: err => {
        this.cacheClearing.set(false);
        this.migrationAlertType.set('danger');
        this.migrationAlert.set(err?.error?.message || 'Failed to clear cache.');
      },
    });
  }

  toggleSidebar(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.isSidebarCollapsed = !this.isSidebarCollapsed;
    if (this.isSidebarCollapsed) {
      document.body.classList.add('mini-sidebar');
      document.body.classList.remove('expand-menu');
    } else {
      document.body.classList.remove('mini-sidebar', 'expand-menu');
    }
  }

  onSidebarMouseEnter(): void {
    if (this.isSidebarCollapsed) {
      document.body.classList.add('expand-menu');
    }
  }

  onSidebarMouseLeave(): void {
    if (this.isSidebarCollapsed) {
      document.body.classList.remove('expand-menu');
    }
  }

  toggleMobileSidebar(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.isMobileMenuOpen = !this.isMobileMenuOpen;
    document.documentElement.classList.toggle('menu-opened', this.isMobileMenuOpen);
  }

  closeMobileSidebar(): void {
    this.isMobileMenuOpen = false;
    document.documentElement.classList.remove('menu-opened');
  }

  selectWorkspace(mode: 'Dashboard' | 'CMS'): void {
    this.selectedWorkspace = mode;
    if (mode === 'Dashboard') {
      this.router.navigate(['/dashboard']);
    }
  }

  get isToursPage(): boolean {
    return this.router.url.startsWith('/dashboard/tours');
  }

  get isCountriesPage(): boolean {
    return this.router.url.startsWith('/dashboard/countries');
  }

  get isCitiesPage(): boolean {
    return this.router.url.startsWith('/dashboard/cities');
  }

  get isDestinationsPage(): boolean {
    return this.router.url.startsWith('/dashboard/destinations');
  }

  get isReviewsPage(): boolean {
    return this.router.url.startsWith('/dashboard/reviews');
  }

  get isMessagesPage(): boolean {
    return this.router.url.startsWith('/dashboard/messages');
  }

  get isTicketsPage(): boolean {
    return this.router.url.startsWith('/dashboard/tickets');
  }

  get isSupportSettingsPage(): boolean {
    return this.router.url.startsWith('/dashboard/support-settings');
  }

  get isMaintenancePage(): boolean {
    return this.router.url.startsWith('/dashboard/maintenance');
  }

  get isProfilePage(): boolean {
    return this.router.url.startsWith('/dashboard/profile');
  }

  get isSubRoutePage(): boolean {
    return (
      this.isToursPage ||
      this.isCountriesPage ||
      this.isCitiesPage ||
      this.isDestinationsPage ||
      this.isReviewsPage ||
      this.isMessagesPage ||
      this.isTicketsPage ||
      this.isSupportSettingsPage ||
      this.isMaintenancePage ||
      this.isProfilePage
    );
  }

  navigateTab(tab: DashboardTab, subTab?: InventorySubTab): void {
    this.selectedWorkspace = 'Dashboard';
    this.adminService.activeTab.set(tab);
    if (subTab) {
      this.adminService.inventorySubTab.set(subTab);
    }
    if (this.router.url !== '/dashboard') {
      this.router.navigate(['/dashboard']);
    }
    this.closeMobileSidebar();
  }

  navigateToRoute(path: string): void {
    this.selectedWorkspace = 'Dashboard';
    this.router.navigate([path]);
    this.closeMobileSidebar();
  }

  navigateToTours(): void {
    this.navigateToRoute('/dashboard/tours');
  }

  private styles = [
    'assets/dashboard/css/bootstrap.min.css',
    'assets/dashboard/css/bootstrap-datetimepicker.min.css',
    'assets/dashboard/css/animate.css',
    'assets/dashboard/plugins/select2/css/select2.min.css',
    'assets/dashboard/plugins/daterangepicker/daterangepicker.css',
    'assets/dashboard/plugins/tabler-icons/tabler-icons.min.css',
    'assets/dashboard/plugins/jsvectormap/css/jsvectormap.min.css',
    'assets/dashboard/plugins/fontawesome/css/fontawesome.min.css',
    'assets/dashboard/plugins/fontawesome/css/all.min.css',
    'assets/dashboard/plugins/%40simonwep/pickr/themes/nano.min.css',
    'assets/dashboard/css/style.css'
  ];

  private scripts = [
    'assets/dashboard/js/feather.min.js',
    'assets/dashboard/js/jquery.slimscroll.min.js',
    'assets/dashboard/plugins/apexchart/apexcharts.min.js',
    'assets/dashboard/plugins/apexchart/chart-data.js',
    'assets/dashboard/plugins/chartjs/chart.min.js',
    'assets/dashboard/plugins/chartjs/chart-data.js',
    'assets/dashboard/js/moment.min.js',
    'assets/dashboard/plugins/daterangepicker/daterangepicker.js',
    'assets/dashboard/plugins/select2/js/select2.min.js',
    'assets/dashboard/plugins/sweetalert/sweetalert2.all.min.js',
    'assets/dashboard/plugins/jsvectormap/js/jsvectormap.min.js',
    'assets/dashboard/plugins/jsvectormap/maps/world-merc.js',
    'assets/dashboard/plugins/%40simonwep/pickr/pickr.es5.min.js',
    'assets/dashboard/js/theme-colorpicker.js',
  ];

  private initScript = [
    'assets/dashboard/js/theme-script.js',
    'assets/dashboard/js/script.js'
  ];

  constructor(
    private scriptLoader: ScriptLoaderService,
    private styleLoader: StyleLoaderService,
    private cdr: ChangeDetectorRef,
    private router: Router,
    private ngZone: NgZone,
    private dropdownInit: DropdownInitService,
    public preloader: PreloaderService,
    public auth: AuthService,
    public adminService: AdminService,
    private swal: SweetAlertService
  ) { }

  logout(): void {
    this.auth.logout().subscribe(() => {
      this.router.navigate(['/auth']);
    });
  }

  async ngOnInit(): Promise<void> {
    try {
      // document.documentElement.setAttribute('data-layout-mode', 'light_mode');
      await this.styleLoader.load(...this.styles);
      await this.scriptLoader.load(...this.scripts);
      await this.scriptLoader.load(...this.initScript);
      // Unbind script.js duplicate sidebar toggle listeners so Angular owns collapse/mobile cleanly
      const win = window as any;
      const $ = win.$ || win.jQuery;
      if ($) {
        $(document).off('click', '#toggle_btn');
        $(document).off('click', '#mobile_btn');
      }
      this.dropdownInit.init(300);
    } catch (error) {
      console.error('Asset loading failed:', error);
    } finally {
      this.isReady = true;
      this.cdr.detectChanges();
    }

    this.routerSub = this.router.events.subscribe(event => {

      if (event instanceof NavigationStart) {
        this.dropdownInit.closeAll();
        this.cleanupPluginDOMs();
      }

      if (
        event instanceof NavigationEnd ||
        event instanceof NavigationCancel ||
        event instanceof NavigationError
      ) {
        this.reloadAndReinit();
      }
    });
  }
  
  private cleanupPluginDOMs(): void {
    try {
      document.querySelectorAll('.daterangepicker').forEach(el => el.remove());
      document.querySelectorAll('.select2-container').forEach(el => el.remove());
      document.querySelectorAll('.pcr-app').forEach(el => el.remove());
      document.querySelectorAll('.tooltip').forEach(el => el.remove());
      document.querySelectorAll('.modal-backdrop').forEach(el => el.remove());
      document.body.classList.remove('modal-open');

      const win = window as any;
      const $ = win.$ || win.jQuery;
      if (!$) return;

      $('select.select2-hidden-accessible').each(function (this: any) {
        try { $(this).select2('destroy'); } catch (e) { }
      });

      $('[data-daterangepicker]').each(function (this: any) {
        try {
          if ($(this).data('daterangepicker')) {
            $(this).data('daterangepicker').remove();
          }
        } catch (e) { }
      });

    } catch (e) {
      console.warn('Cleanup warning:', e);
    }
  }

  private reloadAndReinit(): void {
    setTimeout(() => {
      try {
        // Reinit lightweight UI plugins without wrapping #sidebar in slimScrollDiv or hijacking Angular <select>
        this.ngZone.runOutsideAngular(() => this.reinitOtherPlugins());

        // Reinit Bootstrap dropdown instances for newly rendered views
        this.dropdownInit.init(50);
      } catch (e) {
        console.warn('Reload failed:', e);
      } finally {
        this.isNavigating = false;
        this.cdr.detectChanges();
      }
    }, 50);
  }

  private reinitOtherPlugins(): void {
    try {
      const win = window as any;
      if (win.feather) win.feather.replace();

      document.querySelectorAll('[data-bs-toggle="tooltip"]')
        .forEach((el: any) => {
          try {
            const old = win.bootstrap?.Tooltip?.getInstance(el);
            if (old) old.dispose();
            new win.bootstrap.Tooltip(el);
          } catch (e) { }
        });
    } catch (e) {
      console.warn('Plugin reinit warning:', e);
    }
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  ngOnDestroy(): void {
    document.documentElement.removeAttribute('data-layout-mode');
    document.documentElement.classList.remove('menu-opened');
    document.body.classList.remove('mini-sidebar', 'expand-menu');
    this.dropdownInit.destroy();
    this.cleanupPluginDOMs();
    if (this.routerSub) this.routerSub.unsubscribe();
    this.styleLoader.remove(...this.styles);
    this.scriptLoader.remove(...this.scripts, ...this.initScript);
  }
}