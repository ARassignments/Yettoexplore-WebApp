import { Component, OnInit, AfterViewInit, OnDestroy, ElementRef, ViewChild, signal, computed, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { AdminService, DashboardTab, InventorySubTab } from '../../services/admin.service';
import { AuthService } from '../../services/auth.service';
import { SweetAlertService } from '../../services/sweetalert.service';
import { MaintenanceState, PlatformAdminService } from '../../services/platform-admin.service';
import { TablePaginationComponent } from '../shared/table-pagination/table-pagination.component';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, TablePaginationComponent],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('salesWorldMap') salesWorldMapRef?: ElementRef<HTMLDivElement>;
  @ViewChild('salesAnalyticsChart') salesAnalyticsChartRef?: ElementRef<HTMLDivElement>;
  @ViewChild('bookingsBarChart') bookingsBarChartRef?: ElementRef<HTMLDivElement>;
  private vectorMapInstance: any = null;
  private salesChartInstance: any = null;
  private bookingsChartInstance: any = null;
  private mapInitTimer: any = null;
  private salesChartTimer: any = null;
  private bookingsChartTimer: any = null;
  private viewReady = signal<boolean>(false);

  private readonly COUNTRY_ISO_MAP: Record<string, string> = {
    pakistan: 'PK',
    indonesia: 'ID',
    bali: 'ID',
    uae: 'AE',
    'united arab emirates': 'AE',
    dubai: 'AE',
    turkey: 'TR',
    turkiye: 'TR',
    'saudi arabia': 'SA',
    ksa: 'SA',
    usa: 'US',
    'united states': 'US',
    'united states of america': 'US',
    uk: 'GB',
    'united kingdom': 'GB',
    england: 'GB',
    india: 'IN',
    china: 'CN',
    russia: 'RU',
    malaysia: 'MY',
    thailand: 'TH',
    singapore: 'SG',
    vietnam: 'VN',
    philippines: 'PH',
    azerbaijan: 'AZ',
    baku: 'AZ',
    egypt: 'EG',
    morocco: 'MA',
    algeria: 'DZ',
    qatar: 'QA',
    oman: 'OM',
    jordan: 'JO',
    switzerland: 'CH',
    france: 'FR',
    italy: 'IT',
    spain: 'ES',
    germany: 'DE',
    greece: 'GR',
    canada: 'CA',
    australia: 'AU',
    japan: 'JP',
    'south korea': 'KR',
    nepal: 'NP',
    'sri lanka': 'LK',
    kazakhstan: 'KZ',
    uzbekistan: 'UZ',
    georgia: 'GE',
    brazil: 'BR',
    mexico: 'MX',
    'south africa': 'ZA',
    kenya: 'KE',
  };

  private resolveCountryIso(name: string): string | null {
    const clean = (name || '').trim().toLowerCase();
    if (!clean) return null;
    if (clean.length === 2) return clean.toUpperCase();
    if (this.COUNTRY_ISO_MAP[clean]) return this.COUNTRY_ISO_MAP[clean];
    for (const [key, iso] of Object.entries(this.COUNTRY_ISO_MAP)) {
      if (clean.includes(key)) return iso;
    }
    return null;
  }
  loading = signal<boolean>(true);

  get activeTab() {
    return this.adminService.activeTab;
  }

  get inventorySubTab() {
    return this.adminService.inventorySubTab;
  }

  // Search & Filter signals
  agencySearch = signal<string>('');
  tourSearch = signal<string>('');
  bookingSearch = signal<string>('');
  userSearch = signal<string>('');
  bookingFilterStatus = signal<string>('all');

  // Selected item for modal
  selectedBooking = signal<any | null>(null);

  // Modals visibility signals
  createAgencyModalOpen = signal<boolean>(false);
  isEditAgencyMode = signal<boolean>(false);
  editingAgencyId = signal<number | null>(null);
  agencyModalTab = signal<'info' | 'commercial' | 'owner'>('info');
  savingAgency = signal<boolean>(false);
  agencyFormError = signal<string>('');
  agencyLogoPreview = signal<string>('');
  agencyLogoFile: File | null = null;
  removeAgencyLogoFlag = false;
  extendTrialModalOpen = signal<boolean>(false);
  deleteAgencyTarget = signal<any | null>(null);
  deletingAgency = signal<boolean>(false);
  createTourModalOpen = signal<boolean>(false);
  createInvoiceModalOpen = signal<boolean>(false);
  selectedInvoice = signal<any | null>(null);
  invoiceSearch = signal<string>('');
  invoiceFilterStatus = signal<'all' | 'paid' | 'unpaid'>('all');
  invoicePage = signal<number>(1);
  invoicePageSize = signal<number>(10);

  agencyStatusFilter = signal<'all' | 'active' | 'suspended'>('all');
  agencyPage = signal<number>(1);
  agencyPageSize = signal<number>(10);

  userStatusFilter = signal<'all' | 'active' | 'inactive'>('all');
  userPage = signal<number>(1);
  userPageSize = signal<number>(10);

  bookingPage = signal<number>(1);
  bookingPageSize = signal<number>(10);

  // Super Admin Platform Overview signals
  saMaintenance = signal<MaintenanceState | null>(null);
  saTicketStats = signal<{ total: number; open: number; in_progress: number; resolved: number; urgent_open: number }>({
    total: 0,
    open: 0,
    in_progress: 0,
    resolved: 0,
    urgent_open: 0,
  });
  saRecentTickets = signal<any[]>([]);

  // Success / Notice toast
  toastMessage = signal<string>('');

  // DreamsPOS Analytics Charts (100% Real Database Data)
  chartRange = signal<'1D' | '1W' | '1M' | '3M' | '6M' | '1Y'>('1Y');
  readonly chartRanges: ('1D' | '1W' | '1M' | '3M' | '6M' | '1Y')[] = ['1D', '1W', '1M', '3M', '6M', '1Y'];
  customerPeriod = signal<'All Time' | 'This Month' | 'Today'>('All Time');
  salesYear = signal<number>(new Date().getFullYear());
  countryPeriod = signal<'All Time' | 'This Month' | 'This Week'>('All Time');

  setChartRange(range: '1D' | '1W' | '1M' | '3M' | '6M' | '1Y'): void {
    this.chartRange.set(range);
  }

  cycleCustomerPeriod(): void {
    const order: ('All Time' | 'This Month' | 'Today')[] = ['All Time', 'This Month', 'Today'];
    this.customerPeriod.set(order[(order.indexOf(this.customerPeriod()) + 1) % order.length]);
  }

  cycleCountryPeriod(): void {
    const order: ('All Time' | 'This Month' | 'This Week')[] = ['All Time', 'This Month', 'This Week'];
    this.countryPeriod.set(order[(order.indexOf(this.countryPeriod()) + 1) % order.length]);
  }

  availableYears = computed(() => {
    const curr = new Date().getFullYear();
    const years = new Set<number>([curr, curr - 1]);
    (this.adminService.bookings() || []).forEach(b => {
      const d = this.bookingDate(b);
      if (d) years.add(d.getFullYear());
    });
    return Array.from(years).sort((a, b) => b - a);
  });

  private bookingDate(b: any): Date | null {
    const raw = b?.created_at || b?.travel_date;
    if (!raw) return null;
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  formatCompact(num: number): string {
    const n = Number(num) || 0;
    if (n >= 1000000) return `${(n / 1000000).toFixed(1).replace(/\.0$/, '')}M`;
    if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K`;
    return String(Math.round(n));
  }

  // 1. Bookings & Revenue Stacked Bar Chart (100% Real Bookings)
  analyticsBars = computed(() => {
    const range = this.chartRange();
    const bookings = this.adminService.bookings() || [];
    const now = new Date();
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    interface Bucket {
      label: string;
      paid: number;
      unpaid: number;
      count: number;
    }

    const buckets: Bucket[] = [];

    if (range === '1D') {
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      for (let h = 0; h < 24; h += 2) {
        const lbl = h === 0 ? '12 am' : h < 12 ? `${h} am` : h === 12 ? '12 pm' : `${h - 12} pm`;
        buckets.push({ label: lbl, paid: 0, unpaid: 0, count: 0 });
      }
      bookings.forEach(b => {
        const d = this.bookingDate(b);
        if (d && d >= startOfToday) {
          const idx = Math.min(11, Math.floor(d.getHours() / 2));
          const amt = Number(b.total_amount || 0);
          if (b.payment_status === 'paid') buckets[idx].paid += amt;
          else buckets[idx].unpaid += amt;
          buckets[idx].count += 1;
        }
      });
    } else if (range === '1W') {
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
        buckets.push({ label: dayNames[d.getDay()], paid: 0, unpaid: 0, count: 0 });
      }
      bookings.forEach(b => {
        const d = this.bookingDate(b);
        if (!d) return;
        const diffDays = Math.floor(
          (new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() -
            new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) /
            86400000
        );
        if (diffDays >= 0 && diffDays <= 6) {
          const idx = 6 - diffDays;
          const amt = Number(b.total_amount || 0);
          if (b.payment_status === 'paid') buckets[idx].paid += amt;
          else buckets[idx].unpaid += amt;
          buckets[idx].count += 1;
        }
      });
    } else if (range === '1M') {
      for (let i = 3; i >= 0; i--) {
        buckets.push({ label: `Wk ${4 - i}`, paid: 0, unpaid: 0, count: 0 });
      }
      bookings.forEach(b => {
        const d = this.bookingDate(b);
        if (!d) return;
        const diffDays = Math.floor((now.getTime() - d.getTime()) / 86400000);
        if (diffDays >= 0 && diffDays < 28) {
          const idx = 3 - Math.floor(diffDays / 7);
          const amt = Number(b.total_amount || 0);
          if (b.payment_status === 'paid') buckets[idx].paid += amt;
          else buckets[idx].unpaid += amt;
          buckets[idx].count += 1;
        }
      });
    } else if (range === '3M' || range === '6M') {
      const span = range === '3M' ? 3 : 6;
      const keys: string[] = [];
      for (let i = span - 1; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        keys.push(`${d.getFullYear()}-${d.getMonth()}`);
        buckets.push({ label: monthNames[d.getMonth()], paid: 0, unpaid: 0, count: 0 });
      }
      bookings.forEach(b => {
        const d = this.bookingDate(b);
        if (!d) return;
        const idx = keys.indexOf(`${d.getFullYear()}-${d.getMonth()}`);
        if (idx !== -1) {
          const amt = Number(b.total_amount || 0);
          if (b.payment_status === 'paid') buckets[idx].paid += amt;
          else buckets[idx].unpaid += amt;
          buckets[idx].count += 1;
        }
      });
    } else {
      // 1Y: Jan - Dec of current year
      const yr = now.getFullYear();
      for (let m = 0; m < 12; m++) {
        buckets.push({ label: monthNames[m], paid: 0, unpaid: 0, count: 0 });
      }
      bookings.forEach(b => {
        const d = this.bookingDate(b);
        if (d && d.getFullYear() === yr) {
          const m = d.getMonth();
          const amt = Number(b.total_amount || 0);
          if (b.payment_status === 'paid') buckets[m].paid += amt;
          else buckets[m].unpaid += amt;
          buckets[m].count += 1;
        }
      });
    }

    const maxBucketTotal = Math.max(...buckets.map(b => b.paid + b.unpaid), 0);
    const scaleMax = maxBucketTotal > 0 ? Math.ceil(maxBucketTotal / 100) * 100 : 100;
    const yTicks = [5, 4, 3, 2, 1, 0].map(step => `$${this.formatCompact((scaleMax * step) / 5)}`);

    const items = buckets.map(b => {
      const total = b.paid + b.unpaid;
      const totalPct = total > 0 ? Math.max(6, Math.round((total / scaleMax) * 100)) : 0;
      return {
        label: b.label,
        paid: b.paid,
        unpaid: b.unpaid,
        total,
        count: b.count,
        totalPct,
        paidFlex: b.paid > 0 ? b.paid : 0,
        unpaidFlex: b.unpaid > 0 ? b.unpaid : 0,
      };
    });

    const rangePaid = buckets.reduce((s, b) => s + b.paid, 0);
    const rangePending = buckets.reduce((s, b) => s + b.unpaid, 0);
    const rangeCount = buckets.reduce((s, b) => s + b.count, 0);

    return {
      items,
      yTicks,
      paidRevenue: rangePaid,
      pendingRevenue: rangePending,
      totalBookings: rangeCount,
      hasData: rangeCount > 0,
    };
  });

  // 2. Travelers Overview (100% Real First-Time vs Returning Customers)
  customerOverviewStats = computed(() => {
    const period = this.customerPeriod();
    const allBookings = this.adminService.bookings() || [];
    const now = new Date();

    const filtered = allBookings.filter(b => {
      if (period === 'All Time') return true;
      const d = this.bookingDate(b);
      if (!d) return false;
      if (period === 'Today') {
        return (
          d.getFullYear() === now.getFullYear() &&
          d.getMonth() === now.getMonth() &&
          d.getDate() === now.getDate()
        );
      }
      return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    });

    const userBookingCounts = new Map<string, number>();
    filtered.forEach(b => {
      const key = String(b.user_id || b.user?.email || b.id);
      userBookingCounts.set(key, (userBookingCounts.get(key) || 0) + 1);
    });

    let firstTime = 0;
    let returning = 0;
    userBookingCounts.forEach(cnt => {
      if (cnt > 1) returning += 1;
      else firstTime += 1;
    });

    const totalCustomers = firstTime + returning;
    const firstTimePct = totalCustomers > 0 ? Math.round((firstTime / totalCustomers) * 100) : 0;
    const returningPct = totalCustomers > 0 ? Math.round((returning / totalCustomers) * 100) : 0;

    return {
      firstTime,
      returning,
      firstTimePct,
      returningPct,
      outerDashOffset: 289 - (289 * firstTimePct) / 100,
      innerDashOffset: 195 - (195 * returningPct) / 100,
    };
  });

  // 3. Sales Analytics Area Chart (100% Real Monthly Revenue by Selected Year)
  salesAnalyticsData = computed(() => {
    const year = Number(this.salesYear()) || new Date().getFullYear();
    const bookings = this.adminService.bookings() || [];
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const totals = new Array(12).fill(0);
    const counts = new Array(12).fill(0);

    bookings.forEach(b => {
      const d = this.bookingDate(b);
      if (d && d.getFullYear() === year) {
        const m = d.getMonth();
        totals[m] += Number(b.total_amount || 0);
        counts[m] += 1;
      }
    });

    const maxVal = Math.max(...totals, 0);

    return {
      year,
      months,
      totals,
      counts,
      totalYearRevenue: totals.reduce((a, b) => a + b, 0),
      hasData: maxVal > 0,
    };
  });

  // 4. Sales By Countries (100% Real Destination Country Breakdown)
  salesByCountryData = computed(() => {
    const period = this.countryPeriod();
    const bookings = this.adminService.bookings() || [];
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 86400000);
    const twoWeeksAgo = new Date(now.getTime() - 14 * 86400000);

    let thisPeriodRev = 0;
    let prevPeriodRev = 0;

    const filtered = bookings.filter(b => {
      const d = this.bookingDate(b);
      if (period === 'All Time') return true;
      if (!d) return false;
      if (period === 'This Week') {
        if (d >= weekAgo) {
          thisPeriodRev += Number(b.total_amount || 0);
          return true;
        }
        if (d >= twoWeeksAgo && d < weekAgo) {
          prevPeriodRev += Number(b.total_amount || 0);
        }
        return false;
      }
      const inCurrMonth = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
      const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const inPrevMonth = d.getFullYear() === prevMonthDate.getFullYear() && d.getMonth() === prevMonthDate.getMonth();
      if (inCurrMonth) {
        thisPeriodRev += Number(b.total_amount || 0);
        return true;
      }
      if (inPrevMonth) {
        prevPeriodRev += Number(b.total_amount || 0);
      }
      return false;
    });

    const map = new Map<string, { country: string; bookings: number; revenue: number }>();
    filtered.forEach(b => {
      const country =
        (b.tour?.destination?.country || b.agency?.country_region || 'Unassigned').trim() || 'Unassigned';
      const entry = map.get(country) || { country, bookings: 0, revenue: 0 };
      entry.bookings += 1;
      entry.revenue += Number(b.total_amount || 0);
      map.set(country, entry);
    });

    const list = Array.from(map.values()).sort((a, b) => b.revenue - a.revenue || b.bookings - a.bookings);
    const totalRev = list.reduce((s, x) => s + x.revenue, 0);

    let growthPct: number | null = null;
    if (period !== 'All Time' && prevPeriodRev > 0) {
      growthPct = Math.round(((thisPeriodRev - prevPeriodRev) / prevPeriodRev) * 100);
    }

    const countriesWithIso = list.map(c => ({
      ...c,
      iso: this.resolveCountryIso(c.country),
      sharePct: totalRev > 0 ? Math.round((c.revenue / totalRev) * 100) : 0,
    }));

    return {
      countries: countriesWithIso,
      selectedIsoCodes: countriesWithIso.map(c => c.iso).filter((v): v is string => !!v),
      isoLookup: new Map(
        countriesWithIso.filter(c => !!c.iso).map(c => [c.iso as string, c])
      ),
      totalRev,
      totalBookings: filtered.length,
      growthPct,
    };
  });

  // Super Admin: Create / Edit Agency Form
  newAgencyData = {
    name: '',
    email: '',
    city: 'Islamabad',
    country_region: 'Pakistan',
    address: '',
    currency: 'USD',
    phone: '',
    license_number: '',
    commission_rate: 3,
    status: 'active' as 'active' | 'pending' | 'suspended',
    is_verified: true,
    trial_days: 14,
    is_permanently_free: false,
    owner_name: '',
    owner_email: '',
    owner_password: 'password123',
  };

  // Super Admin: Extend Trial Form
  extendTrialData = {
    agencyId: 0,
    agencyName: '',
    days: 14,
    is_permanently_free: false,
  };

  // Create Tour Form
  newTourData = {
    title: '',
    category: 'Adventure',
    duration_days: 5,
    duration_nights: 4,
    difficulty: 'Moderate',
    base_price: 45000,
    meeting_point: 'Islamabad Airport / Blue Area',
    overview: 'Curated northern expedition with guided transport, luxury stays, and daily meals.',
  };

  // Invoice Form
  newInvoiceData = {
    title: '',
    subtotal: 100000,
    tax_amount: 5000,
    discount_amount: 0,
    currency: 'USD',
    due_date: this.futureDateString(14),
    notes: 'Official SaaS travel invoice.',
  };

  // Role helpers (Strictly 2 Roles: super_admin, agency_owner)
  currentRole = computed(() => this.auth.currentUser()?.role || 'agency_owner');
  isSuperAdmin = computed(() => this.currentRole() === 'super_admin');
  isAgencyOwner = computed(() => this.currentRole() === 'agency_owner');
  displayUserName = computed(() =>
    (this.auth.currentUser()?.name || 'Authorized User').replace(/\s*\([^)]*\)\s*$/, '').trim()
  );

  constructor(
    public adminService: AdminService,
    public auth: AuthService,
    private swal: SweetAlertService,
    private platformApi: PlatformAdminService
  ) {
    effect(() => {
      // Re-render vector map whenever country data, viewReady, or active tab changes
      this.salesByCountryData();
      const tab = this.activeTab();
      if (this.viewReady() && tab === 'overview') {
        this.scheduleVectorMapRender();
      }
    });

    effect(() => {
      // Re-render ApexCharts Sales Analytics whenever year, bookings, or viewReady changes
      this.salesAnalyticsData();
      const tab = this.activeTab();
      if (this.viewReady() && tab === 'overview') {
        this.scheduleSalesChartRender();
      }
    });

    effect(() => {
      // Re-render ApexCharts Bookings & Revenue stacked bar chart whenever range, bookings, or viewReady changes
      this.analyticsBars();
      const tab = this.activeTab();
      if (this.viewReady() && tab === 'overview') {
        this.scheduleBookingsChartRender();
      }
    });
  }

  ngAfterViewInit(): void {
    this.viewReady.set(true);
    this.refreshOverviewCharts();
  }

  private refreshOverviewCharts(): void {
    if (this.activeTab() !== 'overview') return;
    this.scheduleVectorMapRender();
    this.scheduleSalesChartRender();
    this.scheduleBookingsChartRender();
  }

  ngOnDestroy(): void {
    if (this.mapInitTimer) clearTimeout(this.mapInitTimer);
    if (this.salesChartTimer) clearTimeout(this.salesChartTimer);
    if (this.bookingsChartTimer) clearTimeout(this.bookingsChartTimer);
    this.destroyVectorMap();
    this.destroySalesChart();
    this.destroyBookingsChart();
  }

  private destroyBookingsChart(): void {
    if (this.bookingsChartInstance) {
      try {
        this.bookingsChartInstance.destroy();
      } catch {
        // ignore cleanup error
      }
      this.bookingsChartInstance = null;
    }
    const el = this.bookingsBarChartRef?.nativeElement;
    if (el) el.innerHTML = '';
  }

  private scheduleBookingsChartRender(attempt = 0): void {
    if (this.bookingsChartTimer) clearTimeout(this.bookingsChartTimer);
    this.bookingsChartTimer = setTimeout(() => {
      const el = this.bookingsBarChartRef?.nativeElement;
      const ApexChartsLib = (window as any).ApexCharts;
      if (!el || !ApexChartsLib) {
        if (attempt < 15) this.scheduleBookingsChartRender(attempt + 1);
        return;
      }

      this.destroyBookingsChart();
      const data = this.analyticsBars();

      try {
        this.bookingsChartInstance = new ApexChartsLib(el, {
          series: [
            { name: 'Paid Revenue', data: data.items.map(i => Math.round(i.paid)) },
            { name: 'Pending Revenue', data: data.items.map(i => Math.round(i.unpaid)) },
          ],
          chart: {
            type: 'bar',
            height: 245,
            stacked: true,
            toolbar: { show: false },
            fontFamily: 'inherit',
          },
          colors: ['#FE9F43', '#FFE4CC'],
          plotOptions: {
            bar: {
              horizontal: false,
              columnWidth: data.items.length > 7 ? '48%' : '32%',
              borderRadius: 6,
              borderRadiusApplication: 'end',
            },
          },
          dataLabels: { enabled: false },
          legend: { show: false },
          grid: {
            borderColor: '#E5E7EB',
            strokeDashArray: 4,
            xaxis: { lines: { show: false } },
          },
          xaxis: {
            categories: data.items.map(i => i.label),
            axisBorder: { show: false },
            axisTicks: { show: false },
            labels: {
              style: { colors: '#64748B', fontSize: '12px' },
            },
          },
          yaxis: {
            min: 0,
            labels: {
              style: { colors: '#64748B', fontSize: '12px' },
              formatter: (val: number) => `$${this.formatCompact(val)}`,
            },
          },
          tooltip: {
            y: {
              formatter: (val: number) => `$${Number(val || 0).toLocaleString()}`,
            },
          },
        });
        this.bookingsChartInstance.render();
      } catch {
        if (attempt < 10) this.scheduleBookingsChartRender(attempt + 1);
      }
    }, attempt === 0 ? 120 : 250);
  }

  private destroySalesChart(): void {
    if (this.salesChartInstance) {
      try {
        this.salesChartInstance.destroy();
      } catch {
        // ignore cleanup error
      }
      this.salesChartInstance = null;
    }
    const el = this.salesAnalyticsChartRef?.nativeElement;
    if (el) el.innerHTML = '';
  }

  private scheduleSalesChartRender(attempt = 0): void {
    if (this.salesChartTimer) clearTimeout(this.salesChartTimer);
    this.salesChartTimer = setTimeout(() => {
      const el = this.salesAnalyticsChartRef?.nativeElement;
      const ApexChartsLib = (window as any).ApexCharts;
      if (!el || !ApexChartsLib) {
        if (attempt < 15) this.scheduleSalesChartRender(attempt + 1);
        return;
      }

      this.destroySalesChart();
      const d = this.salesAnalyticsData();

      try {
        this.salesChartInstance = new ApexChartsLib(el, {
          series: [
            {
              name: 'Revenue',
              data: d.totals,
            },
          ],
          chart: {
            type: 'area',
            height: 270,
            toolbar: { show: false },
            zoom: { enabled: false },
            fontFamily: 'inherit',
          },
          colors: ['#FE9F43'],
          dataLabels: { enabled: false },
          stroke: {
            curve: 'straight',
            width: 3,
            colors: ['#FE9F43'],
          },
          fill: {
            type: 'gradient',
            gradient: {
              shadeIntensity: 1,
              opacityFrom: 0.42,
              opacityTo: 0.04,
              stops: [0, 95, 100],
            },
          },
          grid: {
            borderColor: '#E5E7EB',
            strokeDashArray: 0,
            xaxis: { lines: { show: false } },
            yaxis: { lines: { show: true } },
            padding: { left: 8, right: 8 },
          },
          xaxis: {
            categories: d.months,
            axisBorder: { show: false },
            axisTicks: { show: false },
            labels: {
              style: { colors: '#6B7280', fontSize: '12px' },
            },
          },
          yaxis: {
            min: 0,
            labels: {
              style: { colors: '#6B7280', fontSize: '12px' },
              formatter: (val: number) => `$${this.formatCompact(val)}`,
            },
          },
          tooltip: {
            y: {
              formatter: (val: number, opts: any) => {
                const idx = opts?.dataPointIndex ?? 0;
                const cnt = d.counts[idx] ?? 0;
                return `$${Number(val || 0).toLocaleString()} (${cnt} bookings)`;
              },
            },
          },
          markers: {
            size: 0,
            hover: { size: 5, sizeOffset: 2 },
          },
        });
        this.salesChartInstance.render();
      } catch {
        if (attempt < 10) this.scheduleSalesChartRender(attempt + 1);
      }
    }, attempt === 0 ? 120 : 250);
  }

  private destroyVectorMap(): void {
    if (this.vectorMapInstance) {
      try {
        this.vectorMapInstance.destroy();
      } catch {
        // ignore cleanup error
      }
      this.vectorMapInstance = null;
    }
    const el = this.salesWorldMapRef?.nativeElement;
    if (el) {
      el.innerHTML = '';
    }
  }

  private scheduleVectorMapRender(attempt = 0): void {
    if (this.mapInitTimer) clearTimeout(this.mapInitTimer);
    this.mapInitTimer = setTimeout(() => {
      const el = this.salesWorldMapRef?.nativeElement;
      const JsVectorMap = (window as any).jsVectorMap;
      if (!el || !JsVectorMap) {
        if (attempt < 15) {
          this.scheduleVectorMapRender(attempt + 1);
        }
        return;
      }

      this.destroyVectorMap();
      const data = this.salesByCountryData();

      try {
        this.vectorMapInstance = new JsVectorMap({
          selector: '#sales_world_map',
          map: 'world_merc',
          zoomButtons: true,
          zoomOnScroll: true,
          zoomMax: 12,
          zoomMin: 1,
          zoomStep: 1.5,
          draggable: true,
          regionsSelectable: false,
          selectedRegions: data.selectedIsoCodes,
          regionStyle: {
            initial: {
              fill: '#ECECEC',
              fillOpacity: 1,
              stroke: '#ffffff',
              strokeWidth: 0.6,
            },
            hover: {
              fill: '#fe9f43',
              fillOpacity: 1,
            },
            selected: {
              fill: '#0f172a',
              fillOpacity: 1,
            },
            selectedHover: {
              fill: '#fe9f43',
              fillOpacity: 1,
            },
          },
          onRegionTooltipShow: (_event: any, tooltip: any, code: string) => {
            const info = data.isoLookup.get(code);
            if (info) {
              tooltip.text(
                `<strong>${info.country}</strong><br/>$${info.revenue.toLocaleString()} (${info.bookings} bookings • ${info.sharePct}%)`,
                true
              );
            }
          },
        });
      } catch {
        // Retry once if map script is still finishing registration
        if (attempt < 10) {
          this.scheduleVectorMapRender(attempt + 1);
        }
      }
    }, attempt === 0 ? 120 : 250);
  }

  resetVectorMapZoom(): void {
    if (this.vectorMapInstance?.reset) {
      this.vectorMapInstance.reset();
    } else {
      this.scheduleVectorMapRender();
    }
  }

  ngOnInit(): void {
    if (this.auth.isAuthenticated() && !this.auth.currentUser()) {
      this.auth.getProfile().subscribe({
        next: () => this.loadAllData(false),
        error: () => this.loadAllData(false),
      });
    } else {
      this.loadAllData(false);
    }
  }

  private defaultFlightForm() {
    const dep = new Date(Date.now() + 48 * 3600 * 1000);
    dep.setHours(8, 0, 0, 0);
    const arr = new Date(dep.getTime() + 75 * 60 * 1000);
    const toLocalInput = (d: Date) => {
      const pad = (n: number) => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    };
    return {
      flight_number: '',
      airline_name: 'PIA Mountain Express',
      departure_airport: 'ISB',
      departure_city: 'Islamabad',
      arrival_airport: 'KDU',
      arrival_city: 'Skardu',
      departure_time: toLocalInput(dep),
      arrival_time: toLocalInput(arr),
      cabin_class: 'Economy',
      adult_price: 24500,
      total_seats: 40,
    };
  }

  private futureDateString(days: number): string {
    const d = new Date(Date.now() + days * 86400 * 1000);
    return d.toISOString().split('T')[0];
  }

  showToast(msg: string, type?: 'success' | 'error' | 'warning'): void {
    const inferred: 'success' | 'error' | 'warning' =
      type ||
      (/^(failed|error|unable|cannot)/i.test(msg.trim())
        ? 'error'
        : /^please\b/i.test(msg.trim())
          ? 'warning'
          : 'success');

    if (inferred === 'error') {
      this.swal.error(msg);
    } else if (inferred === 'warning') {
      this.swal.warning(msg);
    } else {
      this.swal.success(msg);
    }
  }

  /**
   * Parallel role-isolated data loader (1 parallel RTT instead of sequential waterfall):
   * - Super Admin queries /api/v1/admin/*
   * - Agency Owner queries /api/v1/agency/*
   */
  loadAllData(force = false): void {
    this.loading.set(true);

    if (this.isSuperAdmin()) {
      forkJoin([
        this.adminService.getOverview(force),
        this.adminService.getAgencies(force),
        this.adminService.getUsers(force),
      ]).subscribe({
        next: () => {
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });

      this.platformApi.getMaintenance().subscribe({
        next: res => {
          if (res?.data) this.saMaintenance.set(res.data);
        },
        error: () => {},
      });

      this.platformApi.getAdminTickets().subscribe({
        next: res => {
          if (res?.stats) this.saTicketStats.set(res.stats);
          if (Array.isArray(res?.data)) this.saRecentTickets.set(res.data.slice(0, 5));
        },
        error: () => {},
      });
      return;
    }

    // Agency Owner Workspace (all requests fired in parallel; served from cache when fresh)
    forkJoin([
      this.adminService.getTrialStatus(force),
      this.adminService.getAgencyOverview(force),
      this.adminService.getAgencyTours(force),
      this.adminService.getAgencyBookings(undefined, force),
      this.adminService.getDestinations(force),
      this.adminService.getInvoices(force),
    ]).subscribe({
      next: () => {
        this.loading.set(false);
        this.refreshOverviewCharts();
      },
      error: () => this.loading.set(false),
    });
  }

  onLogout(): void {
    this.auth.logout().subscribe();
  }

  setTab(tab: DashboardTab): void {
    this.activeTab.set(tab);
  }

  setInventorySubTab(subTab: InventorySubTab): void {
    this.inventorySubTab.set(subTab);
  }

  // --- Super Admin Agency Actions ---
  toggleAgencyVerification(agency: any): void {
    if (!this.isSuperAdmin()) return;
    const nextState = !agency.is_verified;
    agency.is_verified = nextState;
    this.adminService.updateAgency(agency.id, { is_verified: nextState }).subscribe();
  }

  toggleAgencyStatus(agency: any, status: string): void {
    if (!this.isSuperAdmin()) return;
    agency.status = status;
    this.adminService.updateAgency(agency.id, { status }).subscribe();
  }

  openCreateAgencyModal(): void {
    this.isEditAgencyMode.set(false);
    this.editingAgencyId.set(null);
    this.agencyModalTab.set('info');
    this.agencyFormError.set('');
    this.newAgencyData = {
      name: '',
      email: '',
      city: 'Islamabad',
      country_region: 'Pakistan',
      address: '',
      currency: 'USD',
      phone: '',
      license_number: '',
      commission_rate: 3,
      status: 'active',
      is_verified: true,
      trial_days: 14,
      is_permanently_free: false,
      owner_name: '',
      owner_email: '',
      owner_password: 'password123',
    };
    this.agencyLogoPreview.set('');
    this.agencyLogoFile = null;
    this.removeAgencyLogoFlag = false;
    this.createAgencyModalOpen.set(true);
    document.body.style.overflow = 'hidden';
  }

  openEditAgencyModal(agency: any): void {
    this.isEditAgencyMode.set(true);
    this.editingAgencyId.set(agency.id);
    this.agencyModalTab.set('info');
    this.agencyFormError.set('');
    this.newAgencyData = {
      name: agency.name || '',
      email: agency.email || '',
      city: agency.city || '',
      country_region: agency.country_region || 'Pakistan',
      address: agency.address || '',
      currency: agency.currency || 'USD',
      phone: agency.phone || '',
      license_number: agency.license_number || '',
      commission_rate: Number(agency.commission_rate ?? 3),
      status: agency.status || 'active',
      is_verified: !!agency.is_verified,
      trial_days: 14,
      is_permanently_free: !!agency.is_permanently_free,
      owner_name: '',
      owner_email: '',
      owner_password: '',
    };
    this.agencyLogoPreview.set(agency.logo || '');
    this.agencyLogoFile = null;
    this.removeAgencyLogoFlag = false;
    this.createAgencyModalOpen.set(true);
    document.body.style.overflow = 'hidden';
  }

  onAgencyLogoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      this.swal.warning('Agency logo must be under 2 MB.');
      input.value = '';
      return;
    }
    this.agencyLogoFile = file;
    this.removeAgencyLogoFlag = false;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        this.agencyLogoPreview.set(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  removeAgencyLogo(): void {
    this.agencyLogoFile = null;
    this.removeAgencyLogoFlag = true;
    this.agencyLogoPreview.set('');
  }

  closeAgencyModal(): void {
    this.createAgencyModalOpen.set(false);
    this.agencyFormError.set('');
    document.body.style.overflow = '';
  }

  submitCreateAgency(): void {
    if (!this.newAgencyData.name.trim() || !this.newAgencyData.email.trim()) {
      this.agencyFormError.set('Agency Name and Contact Email are required.');
      this.agencyModalTab.set('info');
      return;
    }

    if (!this.isEditAgencyMode() && (!this.newAgencyData.owner_name.trim() || !this.newAgencyData.owner_email.trim())) {
      this.agencyFormError.set('Please fill Primary Agency Owner Name and Login Email.');
      this.agencyModalTab.set('owner');
      return;
    }

    this.savingAgency.set(true);
    this.agencyFormError.set('');

    if (this.isEditAgencyMode() && this.editingAgencyId()) {
      const fd = new FormData();
      fd.append('name', this.newAgencyData.name.trim());
      fd.append('email', this.newAgencyData.email.trim());
      fd.append('phone', this.newAgencyData.phone.trim());
      fd.append('city', this.newAgencyData.city.trim());
      fd.append('country_region', this.newAgencyData.country_region.trim());
      fd.append('address', this.newAgencyData.address.trim());
      fd.append('currency', this.newAgencyData.currency.trim() || 'USD');
      fd.append('license_number', this.newAgencyData.license_number.trim());
      fd.append('commission_rate', String(Number(this.newAgencyData.commission_rate) || 0));
      fd.append('status', this.newAgencyData.status);
      fd.append('is_verified', this.newAgencyData.is_verified ? '1' : '0');
      fd.append('is_permanently_free', this.newAgencyData.is_permanently_free ? '1' : '0');
      if (this.removeAgencyLogoFlag) {
        fd.append('remove_logo', '1');
      } else if (this.agencyLogoFile) {
        fd.append('logo_file', this.agencyLogoFile);
      }
      this.adminService.updateAgency(this.editingAgencyId()!, fd).subscribe({
        next: res => {
          this.savingAgency.set(false);
          this.closeAgencyModal();
          this.showToast(res.message || 'Agency updated successfully!');
          this.adminService.getAgencies(true).subscribe();
        },
        error: err => {
          this.savingAgency.set(false);
          this.agencyFormError.set(err.error?.message || 'Failed to update agency.');
        },
      });
      return;
    }

    const createFd = new FormData();
    createFd.append('name', this.newAgencyData.name.trim());
    createFd.append('email', this.newAgencyData.email.trim());
    createFd.append('phone', this.newAgencyData.phone.trim());
    createFd.append('city', this.newAgencyData.city.trim());
    createFd.append('country_region', this.newAgencyData.country_region.trim());
    createFd.append('address', this.newAgencyData.address.trim());
    createFd.append('currency', this.newAgencyData.currency.trim() || 'USD');
    createFd.append('license_number', this.newAgencyData.license_number.trim());
    createFd.append('commission_rate', String(Number(this.newAgencyData.commission_rate) || 3));
    createFd.append('trial_days', String(Number(this.newAgencyData.trial_days) || 14));
    createFd.append('is_permanently_free', this.newAgencyData.is_permanently_free ? '1' : '0');
    createFd.append('owner_name', this.newAgencyData.owner_name.trim());
    createFd.append('owner_email', this.newAgencyData.owner_email.trim());
    createFd.append('owner_password', this.newAgencyData.owner_password);
    if (this.agencyLogoFile) {
      createFd.append('logo_file', this.agencyLogoFile);
    }

    this.adminService.createAgency(createFd).subscribe({
      next: res => {
        this.savingAgency.set(false);
        this.closeAgencyModal();
        this.showToast(res.message || 'New agency onboarded successfully!');
        this.adminService.getAgencies(true).subscribe();
      },
      error: err => {
        this.savingAgency.set(false);
        this.agencyFormError.set(err.error?.message || 'Failed to create agency.');
      },
    });
  }

  openExtendTrialModal(agency: any): void {
    this.extendTrialData = {
      agencyId: agency.id,
      agencyName: agency.name,
      days: 14,
      is_permanently_free: agency.is_permanently_free || false,
    };
    this.extendTrialModalOpen.set(true);
  }

  submitExtendTrial(): void {
    this.adminService
      .extendTrial(this.extendTrialData.agencyId, {
        days: this.extendTrialData.days,
        extra_days: this.extendTrialData.days,
        is_permanently_free: this.extendTrialData.is_permanently_free,
      })
      .subscribe({
        next: res => {
          this.showToast(res.message || 'Agency trial updated successfully.');
          this.extendTrialModalOpen.set(false);
          this.adminService.getAgencies().subscribe();
        },
        error: err => {
          this.showToast(err.error?.message || 'Failed to update trial.');
        },
      });
  }

  async openDeleteAgencyModal(agency: any): Promise<void> {
    if (this.deletingAgency()) return;
    const confirmed = await this.swal.confirmDelete(
      `Permanently delete ${agency.name} and all related records?`,
      'Delete Agency Permanently?',
      {
        confirmButtonText: 'Yes, Delete Permanently',
        html: `
          <div style="font-size:13.5px; color:#374151; line-height:1.5;">
            <p style="margin-bottom:8px;">Are you sure you want to permanently delete <strong>${agency.name}</strong>?</p>
            <p style="margin:0; font-size:12.5px; color:#dc2626; background:#fef2f2; border:1px solid #fecaca; border-radius:8px; padding:8px 10px;">
              All Tours, Bookings, Reviews, Inventory, Invoices &amp; Agency Users will be permanently removed.
            </p>
          </div>
        `,
      }
    );
    if (!confirmed) return;

    this.deletingAgency.set(true);
    this.adminService.deleteAgency(agency.id).subscribe({
      next: res => {
        this.deletingAgency.set(false);
        this.showToast(res.message || `Agency '${agency.name}' permanently deleted.`);
        this.adminService.getAgencies(true).subscribe();
        this.adminService.getOverview(true).subscribe();
      },
      error: err => {
        this.deletingAgency.set(false);
        this.showToast(err.error?.message || 'Failed to delete agency.', 'error');
      },
    });
  }

  closeDeleteAgencyModal(): void {
    this.deleteAgencyTarget.set(null);
  }

  confirmDeleteAgency(): void {}

  // --- Tour Creation (Agency / Admin) ---
  submitCreateTour(): void {
    if (!this.newTourData.title || !this.newTourData.base_price) {
      this.showToast('Please enter tour title and price.');
      return;
    }
    this.adminService.createAgencyTour(this.newTourData).subscribe({
      next: () => {
        this.showToast('Tour package published successfully.');
        this.createTourModalOpen.set(false);
        if (this.isSuperAdmin()) {
          this.adminService.getTours().subscribe();
        } else {
          this.adminService.getAgencyTours().subscribe();
        }
      },
      error: err => {
        this.showToast(err.error?.message || 'Failed to create tour package.');
      },
    });
  }

  // --- Billing & Invoice Submissions ---
  submitCreateInvoice(): void {
    if (!this.newInvoiceData.title || !this.newInvoiceData.due_date) {
      this.showToast('Please enter title and due date.');
      return;
    }
    this.adminService.createInvoice(this.newInvoiceData).subscribe({
      next: () => {
        this.showToast('Invoice generated successfully.');
        this.createInvoiceModalOpen.set(false);
        this.adminService.getInvoices().subscribe();
      },
      error: err => this.showToast(err.error?.message || 'Failed to generate invoice.'),
    });
  }

  markInvoicePaid(inv: any): void {
    this.adminService.markInvoicePaid(inv.id, 'Bank Wire / IBAN').subscribe({
      next: () => {
        inv.status = 'paid';
        this.showToast(`Invoice #${inv.invoice_number} marked as PAID.`);
      },
      error: err => this.showToast(err.error?.message || 'Failed to mark invoice paid.'),
    });
  }

  // --- Tour & User Actions (Super Admin) ---
  toggleTourFeatured(tour: any): void {
    if (!this.isSuperAdmin()) return;
    const nextState = !tour.is_featured;
    tour.is_featured = nextState;
    this.adminService.updateTour(tour.id, { is_featured: nextState }).subscribe();
  }

  toggleTourStatus(tour: any, status: string): void {
    if (!this.isSuperAdmin()) return;
    tour.status = status;
    this.adminService.updateTour(tour.id, { status }).subscribe();
  }

  toggleUserStatus(user: any): void {
    if (!this.isSuperAdmin()) return;
    const nextState = !user.is_active;
    user.is_active = nextState;
    this.adminService.updateUser(user.id, { is_active: nextState }).subscribe();
  }

  // Booking Modal
  openBookingPass(booking: any): void {
    this.selectedBooking.set(booking);
  }

  closeBookingPass(): void {
    this.selectedBooking.set(null);
  }

  // Safe Overview Agencies list (never yields [undefined])
  get overviewAgencies(): any[] {
    if (this.isSuperAdmin()) {
      return this.adminService.agencies();
    }
    const ownAgency = this.auth.currentUser()?.agency;
    return ownAgency ? [ownAgency] : [];
  }

  // Filtered lists
  get filteredAgencies(): any[] {
    const q = this.agencySearch().trim().toLowerCase();
    const st = this.agencyStatusFilter();
    let list = this.adminService.agencies() || [];
    if (st !== 'all') {
      list = list.filter(a => (a.status || 'active').toLowerCase() === st);
    }
    if (!q) return list;
    return list.filter(
      a =>
        (a.name && a.name.toLowerCase().includes(q)) ||
        (a.city && a.city.toLowerCase().includes(q)) ||
        (a.email && a.email.toLowerCase().includes(q))
    );
  }

  get paginatedAgencies(): any[] {
    const list = this.filteredAgencies;
    const size = this.agencyPageSize();
    if (size <= 0) return list;
    const maxPage = Math.max(1, Math.ceil(list.length / size));
    const page = Math.min(this.agencyPage(), maxPage);
    const start = (page - 1) * size;
    return list.slice(start, start + size);
  }

  get filteredTours(): any[] {
    const q = this.tourSearch().toLowerCase();
    const list = this.adminService.tours();
    if (!q) return list;
    return list.filter(
      t =>
        t.title.toLowerCase().includes(q) ||
        (t.destination?.name && t.destination.name.toLowerCase().includes(q)) ||
        (t.agency?.name && t.agency.name.toLowerCase().includes(q))
    );
  }

  get filteredBookings(): any[] {
    const q = this.bookingSearch().trim().toLowerCase();
    let list = this.adminService.bookings() || [];

    const filterStatus = this.bookingFilterStatus();
    if (filterStatus !== 'all') {
      list = list.filter(b => (b.status || '').toLowerCase() === filterStatus);
    }
    if (!q) return list;
    return list.filter(
      b =>
        (b.booking_number && b.booking_number.toLowerCase().includes(q)) ||
        (b.user?.name && b.user.name.toLowerCase().includes(q)) ||
        (b.tour?.title && b.tour.title.toLowerCase().includes(q)) ||
        (b.agency?.name && b.agency.name.toLowerCase().includes(q))
    );
  }

  get paginatedBookings(): any[] {
    const list = this.filteredBookings;
    const size = this.bookingPageSize();
    if (size <= 0) return list;
    const maxPage = Math.max(1, Math.ceil(list.length / size));
    const page = Math.min(this.bookingPage(), maxPage);
    const start = (page - 1) * size;
    return list.slice(start, start + size);
  }

  get filteredInvoices(): any[] {
    const q = this.invoiceSearch().trim().toLowerCase();
    const st = this.invoiceFilterStatus();
    let list = this.adminService.invoices() || [];
    if (st !== 'all') {
      list = list.filter(inv => (inv.status || '').toLowerCase() === st);
    }
    if (q) {
      list = list.filter(
        inv =>
          (inv.invoice_number && inv.invoice_number.toLowerCase().includes(q)) ||
          (inv.title && inv.title.toLowerCase().includes(q)) ||
          (inv.notes && inv.notes.toLowerCase().includes(q))
      );
    }
    return list;
  }

  get invoiceSummary() {
    const list = this.adminService.invoices() || [];
    const totalAmount = list.reduce((s, i) => s + Number(i.total_amount || 0), 0);
    const paidList = list.filter(i => i.status === 'paid');
    const unpaidList = list.filter(i => i.status !== 'paid');
    const paidAmount = paidList.reduce((s, i) => s + Number(i.total_amount || 0), 0);
    const unpaidAmount = unpaidList.reduce((s, i) => s + Number(i.total_amount || 0), 0);
    return {
      totalCount: list.length,
      paidCount: paidList.length,
      unpaidCount: unpaidList.length,
      totalAmount,
      paidAmount,
      unpaidAmount,
    };
  }

  get newInvoiceLiveTotal(): number {
    const sub = Number(this.newInvoiceData.subtotal) || 0;
    const tax = Number(this.newInvoiceData.tax_amount) || 0;
    const disc = Number(this.newInvoiceData.discount_amount) || 0;
    return Math.max(0, sub + tax - disc);
  }

  get paginatedInvoices(): any[] {
    const list = this.filteredInvoices;
    const size = this.invoicePageSize();
    if (size <= 0) return list;
    const maxPage = Math.max(1, Math.ceil(list.length / size));
    const page = Math.min(this.invoicePage(), maxPage);
    const start = (page - 1) * size;
    return list.slice(start, start + size);
  }

  openInvoicePreview(inv: any): void {
    this.selectedInvoice.set(inv);
    document.body.style.overflow = 'hidden';
  }

  closeInvoicePreview(): void {
    this.selectedInvoice.set(null);
    document.body.style.overflow = '';
  }

  cloneInvoice(inv: any): void {
    if (!inv) return;
    this.newInvoiceData = {
      title: `${inv.title || 'Travel Invoice'} (Copy)`,
      subtotal: Number(inv.subtotal || 0),
      tax_amount: Number(inv.tax_amount || 0),
      discount_amount: Number(inv.discount_amount || 0),
      currency: inv.currency || 'USD',
      due_date: this.futureDateString(14),
      notes: inv.notes || '',
    };
    this.closeInvoicePreview();
    this.createInvoiceModalOpen.set(true);
  }

  printCurrentInvoice(): void {
    const sheetEl = document.getElementById('invoicePrintSheet');
    if (!sheetEl) {
      window.print();
      return;
    }

    const invNo = this.selectedInvoice()?.invoice_number || 'Invoice';
    const stylesheets = Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
      .map(link => `<link rel="stylesheet" href="${(link as HTMLLinkElement).href}">`)
      .join('\n');

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc || !iframe.contentWindow) {
      document.body.removeChild(iframe);
      window.print();
      return;
    }

    doc.open();
    doc.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <base href="${document.baseURI}">
  <title>Invoice ${invNo}</title>
  ${stylesheets}
  <style>
    @page {
      size: A4 portrait;
      margin: 10mm;
    }
    html, body {
      margin: 0 !important;
      padding: 0 !important;
      background: #ffffff !important;
      width: 100% !important;
      height: auto !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    #invoicePrintSheet {
      border: none !important;
      box-shadow: none !important;
      margin: 0 !important;
      width: 100% !important;
      max-width: 100% !important;
      background: #ffffff !important;
    }
    #invoicePrintSheet .card-body {
      padding: 6mm 4mm !important;
    }
    .row {
      display: flex !important;
      flex-wrap: wrap !important;
    }
    .col-md-6 { flex: 0 0 50% !important; max-width: 50% !important; }
    .col-md-5 { flex: 0 0 41.6667% !important; max-width: 41.6667% !important; }
    .col-md-7 { flex: 0 0 58.3333% !important; max-width: 58.3333% !important; }
    .col-md-2 { flex: 0 0 16.6667% !important; max-width: 16.6667% !important; }
    .text-md-end { text-align: right !important; }
    .ms-auto { margin-left: auto !important; }
    .table-responsive { overflow: visible !important; }
  </style>
</head>
<body>
  ${sheetEl.outerHTML}
</body>
</html>`);
    doc.close();

    const triggerPrint = () => {
      const win = iframe.contentWindow;
      if (!win) return;
      win.focus();
      win.print();
      setTimeout(() => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }, 1000);
    };

    const images = Array.from(doc.images || []);
    if (images.length === 0) {
      setTimeout(triggerPrint, 250);
    } else {
      let loaded = 0;
      let printed = false;
      const done = () => {
        loaded++;
        if (!printed && loaded >= images.length) {
          printed = true;
          setTimeout(triggerPrint, 200);
        }
      };
      images.forEach(img => {
        if (img.complete) {
          done();
        } else {
          img.onload = done;
          img.onerror = done;
        }
      });
      setTimeout(() => {
        if (!printed) {
          printed = true;
          triggerPrint();
        }
      }, 1500);
    }
  }

  get filteredUsers(): any[] {
    const q = this.userSearch().trim().toLowerCase();
    const st = this.userStatusFilter();
    const myId = this.auth.currentUser()?.id;
    let list = (this.adminService.users() || []).filter(u => !myId || u.id !== myId);
    if (st === 'active') list = list.filter(u => !!u.is_active);
    if (st === 'inactive') list = list.filter(u => !u.is_active);
    if (!q) return list;
    return list.filter(
      u =>
        (u.name && u.name.toLowerCase().includes(q)) ||
        (u.email && u.email.toLowerCase().includes(q)) ||
        (u.role && u.role.toLowerCase().includes(q)) ||
        (u.agency?.name && u.agency.name.toLowerCase().includes(q))
    );
  }

  get paginatedUsers(): any[] {
    const list = this.filteredUsers;
    const size = this.userPageSize();
    if (size <= 0) return list;
    const maxPage = Math.max(1, Math.ceil(list.length / size));
    const page = Math.min(this.userPage(), maxPage);
    const start = (page - 1) * size;
    return list.slice(start, start + size);
  }
}
